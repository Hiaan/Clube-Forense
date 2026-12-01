import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { consulta, transacao } from "./db";
import { hoje, somarDias } from "./dados";
import type { Empresa } from "./auth";
import { vendasPorAnuncio } from "./eduzz";
import { distancia, emParalelo, hashVisual } from "./semelhanca";
import { avisarLeadsNovos } from "./whatsapp";
import { chamarLeadsNovos } from "./whatsappCliente";

// Integração com a Marketing API da Meta (Gerenciador de Anúncios).
// Usa o token de um "usuário do sistema" do Business Manager da T9 (META_ACCESS_TOKEN),
// com permissão ads_read nas contas de anúncio dos clientes.

// Apps novos só podem usar a versão mais recente da API (chamadas antigas são promovidas).
const VERSAO = process.env.META_API_VERSION ?? "v26.0";
const BASE = (process.env.META_GRAPH_URL ?? "https://graph.facebook.com").replace(/\/$/, "");
export const PLATAFORMA_META = "Meta Ads";

export const metaConfigurado = () => Boolean(process.env.META_ACCESS_TOKEN);

/** Aceita "act_123", "123" ou um link do Gerenciador (…?act=123…) e devolve "act_123". */
export function normalizarConta(valor: string) {
  const v = valor.trim();
  const numero = v.match(/act[_=](\d{3,})/)?.[1] ?? v.match(/^(\d{3,})$/)?.[1];
  return numero ? `act_${numero}` : null;
}

type ErroGraph = { error?: { message?: string; code?: number; error_subcode?: number } };

export async function graph<T>(
  caminho: string,
  parametros: Record<string, string | number> = {},
  opcoes: { metodo?: "GET" | "POST"; token?: string; semProva?: boolean } = {},
): Promise<T> {
  const token = opcoes.token ?? process.env.META_ACCESS_TOKEN;
  if (!token) throw new Error("META_ACCESS_TOKEN não configurado.");
  const url = new URL(caminho.startsWith("http") ? caminho : `${BASE}/${VERSAO}/${caminho.replace(/^\//, "")}`);
  if (!caminho.startsWith("http")) {
    for (const [k, v] of Object.entries(parametros)) url.searchParams.set(k, String(v));
    url.searchParams.set("access_token", token);
    // Prova do segredo do app: impede o uso do token por quem não tem o segredo (token de app dispensa).
    if (process.env.META_APP_SECRET && !token.includes("|") && !opcoes.semProva) {
      url.searchParams.set("appsecret_proof", createHmac("sha256", process.env.META_APP_SECRET).update(token).digest("hex"));
    }
  }
  const resposta = await fetch(url, { method: opcoes.metodo ?? "GET", signal: AbortSignal.timeout(30_000), cache: "no-store" });
  const corpo = (await resposta.json().catch(() => ({}))) as T & ErroGraph;
  if (!resposta.ok || corpo.error) {
    const e = corpo.error;
    throw new Error(`Meta: ${e?.message ?? `HTTP ${resposta.status}`}${e?.code ? ` (código ${e.code})` : ""}`);
  }
  return corpo;
}

/** Percorre a paginação ("paging.next") até o fim. */
export async function todasPaginas<T>(caminho: string, parametros: Record<string, string | number>, limite = 50, token?: string) {
  const itens: T[] = [];
  let pagina = await graph<{ data: T[]; paging?: { next?: string } }>(caminho, parametros, { token });
  itens.push(...pagina.data);
  for (let i = 1; pagina.paging?.next && i < limite; i++) {
    pagina = await graph(pagina.paging.next);
    itens.push(...pagina.data);
  }
  return itens;
}

// ---------- Contas de anúncio ----------

export type ContaAnuncio = { id: string; nome: string; moeda: string; ativa: boolean };

let cacheContas: { quando: number; contas: ContaAnuncio[] } | null = null;

/** Contas de anúncio que o usuário do sistema enxerga (cache de 10 minutos). */
export async function listarContasDeAnuncio(): Promise<ContaAnuncio[]> {
  if (cacheContas && Date.now() - cacheContas.quando < 600_000) return cacheContas.contas;
  const brutas = await todasPaginas<{ id: string; name: string; currency: string; account_status: number }>("me/adaccounts", {
    fields: "name,currency,account_status",
    limit: 200,
  });
  const contas = brutas
    .map((c) => ({ id: c.id, nome: c.name, moeda: c.currency, ativa: c.account_status === 1 }))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  cacheContas = { quando: Date.now(), contas };
  return contas;
}

// ---------- Situação da conta (pagamento, saldo, limite) ----------

export type SituacaoConta = {
  status: number;
  moeda: string;
  /** Saldo pré-pago (PIX/boleto), quando a Meta informa. */
  saldo: number | null;
  /** Quanto falta para o limite de gastos da conta (null se não há limite). */
  limiteRestante: number | null;
};

/** "Saldo disponível (R$1.234,56 BRL)" / "Available balance (R$1,234.56 BRL)" → 1234.56. */
export function valorDoTexto(texto: string | undefined) {
  // Só o valor entre parênteses: "Visa *1234" (cartão) não é saldo.
  const m = (texto ?? "").match(/\(([^)]*\d[^)]*)\)/)?.[1];
  if (!m) return null;
  const bruto = m.replace(/[^\d.,-]/g, "");
  if (!/\d/.test(bruto)) return null;
  // O último separador seguido de 2 dígitos no fim é o decimal; os outros são de milhar.
  const decimal = bruto.match(/[.,](\d{2})$/);
  const inteiro = (decimal ? bruto.slice(0, -3) : bruto).replace(/[.,]/g, "");
  const n = Number(`${inteiro}${decimal ? `.${decimal[1]}` : ""}`);
  return Number.isFinite(n) ? n : null;
}

/**
 * Os valores da conta (gasto, limite) vêm em centavos. O saldo pré-pago sai de outra leitura:
 * se o token não puder ver a forma de pagamento, o status e o limite continuam valendo.
 */
export async function situacaoDaConta(conta: string, token?: string): Promise<SituacaoConta> {
  const c = await graph<{ account_status: number; currency: string; amount_spent?: string; spend_cap?: string; is_prepay_account?: boolean }>(conta, {
    fields: "account_status,currency,amount_spent,spend_cap,is_prepay_account",
  }, { token });
  let saldo: number | null = null;
  if (c.is_prepay_account) {
    const f = await graph<{ funding_source_details?: { display_string?: string } }>(conta, { fields: "funding_source_details" }, { token }).catch(() => null);
    saldo = valorDoTexto(f?.funding_source_details?.display_string);
  }
  const limite = Number(c.spend_cap ?? 0);
  return {
    status: c.account_status,
    moeda: c.currency,
    saldo,
    limiteRestante: limite > 0 ? Math.max(0, (limite - Number(c.amount_spent ?? 0)) / 100) : null,
  };
}

// ---------- Conversão das ações da Meta ----------

type Acao = { action_type: string; value: string };
export type LinhaInsight = {
  date_start: string;
  campaign_name?: string;
  ad_id?: string;
  ad_name?: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  inline_link_clicks?: string;
  actions?: Acao[];
  action_values?: Acao[];
};

const valorDe = (lista: Acao[] | undefined, tipo: string) => {
  const a = lista?.find((x) => x.action_type === tipo);
  return a ? Number(a.value) || 0 : null;
};
const primeiro = (lista: Acao[] | undefined, tipos: string[]) => {
  for (const t of tipos) {
    const v = valorDe(lista, t);
    if (v != null) return v;
  }
  return 0;
};

/**
 * Leads = cadastros (formulário da Meta ou pixel) + conversas iniciadas por mensagem
 * (WhatsApp, Direct, Messenger), que é como a maioria das campanhas de leads roda no Brasil.
 */
export function leadsDe(acoes: Acao[] | undefined) {
  const cadastros = valorDe(acoes, "lead") ?? (valorDe(acoes, "onsite_conversion.lead_grouped") ?? 0) + (valorDe(acoes, "offsite_conversion.fb_pixel_lead") ?? 0);
  const conversas = valorDe(acoes, "onsite_conversion.messaging_conversation_started_7d") ?? 0;
  return Math.round(cadastros + conversas);
}

const TIPOS_COMPRA = ["omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase"];
export const comprasDe = (acoes: Acao[] | undefined) => Math.round(primeiro(acoes, TIPOS_COMPRA));
export const receitaDe = (valores: Acao[] | undefined) => primeiro(valores, TIPOS_COMPRA);

// ---------- Sincronização ----------

export const CAMPOS = "spend,impressions,clicks,inline_link_clicks,actions,action_values";

/** Puxa as métricas por dia e campanha e os anúncios com investimento no período. */
type EmpresaMeta = Pick<Empresa, "id" | "tipo" | "meta_conta" | "vendas_fonte">;

export async function sincronizarEmpresa(empresa: EmpresaMeta, dias = 30) {
  if (!empresa.meta_conta) throw new Error("Conta de anúncio da Meta não vinculada.");
  const fim = hoje();
  const inicio = somarDias(fim, -(dias - 1));
  const periodo = JSON.stringify({ since: inicio, until: fim });

  try {
    const linhas = await todasPaginas<LinhaInsight>(`${empresa.meta_conta}/insights`, {
      level: "campaign",
      time_increment: 1,
      time_range: periodo,
      fields: `campaign_name,${CAMPOS}`,
      limit: 500,
    });

    // Junta linhas iguais (mesmo dia e nome de campanha) antes de gravar.
    const porChave = new Map<string, { data: string; campanha: string; gasto: number; impressoes: number; cliques: number; leads: number; conversoes: number; receita: number }>();
    for (const l of linhas) {
      const campanha = (l.campaign_name ?? "").slice(0, 200);
      const chave = `${l.date_start}|${campanha}`;
      const atual = porChave.get(chave) ?? { data: l.date_start, campanha, gasto: 0, impressoes: 0, cliques: 0, leads: 0, conversoes: 0, receita: 0 };
      atual.gasto += Number(l.spend ?? 0);
      atual.impressoes += Number(l.impressions ?? 0);
      atual.cliques += Number(l.inline_link_clicks ?? l.clicks ?? 0);
      atual.leads += leadsDe(l.actions);
      atual.conversoes += comprasDe(l.actions);
      atual.receita += receitaDe(l.action_values);
      porChave.set(chave, atual);
    }
    const dados = [...porChave.values()];
    // Vendas vindas de outra fonte (Eduzz): a Meta entra só com o investimento, para não contar em dobro.
    if (empresa.vendas_fonte) for (const d of dados) Object.assign(d, { conversoes: 0, receita: 0 });

    await transacao(async (q) => {
      // Substitui o período inteiro: campanhas renomeadas ou apagadas não deixam sobras.
      await q("delete from metricas where empresa_id = $1 and origem = 'meta' and data between $2 and $3", [empresa.id, inicio, fim]);
      if (dados.length) {
        await q(
          `insert into metricas (empresa_id, data, plataforma, campanha, gasto, impressoes, cliques, leads, conversoes, receita, origem)
           select $1, d, $2, c, g, i, cl, le, co, r, 'meta'
             from unnest($3::date[], $4::text[], $5::numeric[], $6::bigint[], $7::bigint[], $8::int[], $9::int[], $10::numeric[])
                  as x(d, c, g, i, cl, le, co, r)
           on conflict (empresa_id, data, plataforma, campanha) do update set
             gasto = excluded.gasto, impressoes = excluded.impressoes, cliques = excluded.cliques, leads = excluded.leads,
             conversoes = excluded.conversoes, receita = excluded.receita, origem = 'meta'`,
          [
            empresa.id,
            PLATAFORMA_META,
            dados.map((d) => d.data),
            dados.map((d) => d.campanha),
            dados.map((d) => Math.round(d.gasto * 100) / 100),
            dados.map((d) => d.impressoes),
            dados.map((d) => d.cliques),
            dados.map((d) => d.leads),
            dados.map((d) => d.conversoes),
            dados.map((d) => Math.round(d.receita * 100) / 100),
          ],
        );
      }
    });

    const { criativos, insights } = await sincronizarAnuncios(empresa, periodo, inicio, fim);
    const leadsFormulario = await importarLeadsDeFormulario(empresa, insights, inicio);
    await avisarLeadsNovos(empresa.id).catch(() => undefined);
    await chamarLeadsNovos(empresa.id).catch(() => undefined);
    await consulta("update empresas set meta_sincronizado_em = now(), meta_erro = null where id = $1", [empresa.id]);
    return { linhas: dados.length, anuncios: criativos, leadsFormulario, inicio, fim };
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : String(erro);
    await consulta("update empresas set meta_erro = $2 where id = $1", [empresa.id, mensagem.slice(0, 500)]);
    throw erro;
  }
}

// ---------- Criativos agrupados por arte ----------

type AnuncioMeta = {
  id: string;
  name?: string;
  created_time?: string;
  effective_status?: string;
  campaign?: { id?: string; name?: string };
  creative?: {
    id?: string;
    image_hash?: string;
    video_id?: string;
    effective_object_story_id?: string;
    image_url?: string;
    thumbnail_url?: string;
    object_type?: string;
  };
};

export type CampanhaDoCriativo = { nome: string; gasto: number; resultados: number; ativa: boolean };

/**
 * A mesma arte costuma rodar em vários anúncios (um por campanha ou conjunto). Ela é
 * reconhecida pelo vídeo, pelo hash da imagem ou pela publicação usada no anúncio.
 */
export function chaveDaArte(a: Pick<AnuncioMeta, "id" | "creative">) {
  const c = a.creative;
  if (c?.video_id) return `video:${c.video_id}`;
  if (c?.image_hash) return `imagem:${c.image_hash}`;
  if (c?.effective_object_story_id) return `post:${c.effective_object_story_id}`;
  if (c?.id) return `criativo:${c.id}`;
  return `anuncio:${a.id}`;
}

/** Anúncios com investimento no período viram cartões na aba Criativos, um por arte. */
async function sincronizarAnuncios(empresa: EmpresaMeta, periodo: string, inicio: string, fim: string) {
  const insights = (
    await todasPaginas<LinhaInsight & { campaign_id?: string }>(`${empresa.meta_conta}/insights`, {
      level: "ad",
      time_range: periodo,
      fields: `ad_id,ad_name,campaign_id,campaign_name,${CAMPOS}`,
      limit: 500,
    })
  ).filter((a) => a.ad_id && Number(a.spend ?? 0) > 0);
  if (!insights.length) return { criativos: 0, insights };

  // Detalhes de cada anúncio: arte, situação e campanha. O parâmetro "ids" foi
  // descontinuado na v26, então a busca é pela lista de anúncios filtrada pelos ids.
  const detalhes = new Map<string, AnuncioMeta>();
  for (let i = 0; i < insights.length; i += 50) {
    const ids = insights.slice(i, i + 50).map((a) => a.ad_id!);
    try {
      const lista = await todasPaginas<AnuncioMeta>(`${empresa.meta_conta}/ads`, {
        fields:
          "id,name,created_time,effective_status,campaign{id,name}," +
          "creative.thumbnail_width(600).thumbnail_height(600){id,image_hash,video_id,effective_object_story_id,image_url,thumbnail_url,object_type}",
        filtering: JSON.stringify([{ field: "id", operator: "IN", value: ids }]),
        limit: 100,
      });
      for (const a of lista) detalhes.set(a.id, a);
    } catch (erro) {
      console.warn("[painel] Meta: não consegui buscar os detalhes dos anúncios", erro);
    }
  }

  const ecommerce = empresa.tipo === "ecommerce";
  // Com vendas na Eduzz, a venda de cada anúncio vem da UTM utm_content (id ou nome do anúncio).
  const vendasEduzz = empresa.vendas_fonte === "eduzz" ? await vendasPorAnuncio(empresa.id, inicio, fim) : null;
  type Grupo = {
    chave: string;
    titulo: string;
    maiorGasto: number;
    formato: string;
    imagem: string | null;
    gasto: number;
    impressoes: number;
    cliques: number;
    resultados: number;
    inicio: string | null;
    anuncios: Set<string>;
    campanhas: Map<string, CampanhaDoCriativo>;
    /** Chaves de arte que formam este cartão (mais de uma quando vídeos iguais foram enviados de novo). */
    chaves: Set<string>;
    videoId: string | null;
    duracao: number | null;
  };
  const grupos = new Map<string, Grupo>();
  for (const a of insights) {
    const d = detalhes.get(a.ad_id!) ?? { id: a.ad_id! };
    const chave = chaveDaArte(d);
    const gasto = Number(a.spend ?? 0);
    const resultados = vendasEduzz
      ? (vendasEduzz.get(a.ad_id!)?.vendas ?? vendasEduzz.get(a.ad_name ?? "")?.vendas ?? 0)
      : ecommerce
        ? comprasDe(a.actions)
        : leadsDe(a.actions);
    const g = grupos.get(chave) ?? {
      chave,
      titulo: "",
      maiorGasto: -1,
      formato: d.creative?.object_type === "VIDEO" || d.creative?.video_id ? "video" : "imagem",
      imagem: null,
      gasto: 0,
      impressoes: 0,
      cliques: 0,
      resultados: 0,
      inicio: null,
      anuncios: new Set<string>(),
      campanhas: new Map<string, CampanhaDoCriativo>(),
      chaves: new Set([chave]),
      videoId: d.creative?.video_id ?? null,
      duracao: null,
    };
    // O nome e a imagem do cartão vêm do anúncio que mais gastou.
    if (gasto > g.maiorGasto) {
      g.maiorGasto = gasto;
      g.titulo = (a.ad_name ?? d.name ?? "Anúncio").slice(0, 150);
      g.imagem = d.creative?.image_url ?? d.creative?.thumbnail_url ?? g.imagem;
    }
    g.gasto += gasto;
    g.impressoes += Number(a.impressions ?? 0);
    g.cliques += Number(a.inline_link_clicks ?? a.clicks ?? 0);
    g.resultados += resultados;
    const criado = d.created_time?.slice(0, 10) ?? null;
    if (criado && (!g.inicio || criado < g.inicio)) g.inicio = criado;
    g.anuncios.add(a.ad_id!);

    const idCampanha = a.campaign_id ?? d.campaign?.id ?? a.campaign_name ?? "?";
    const c = g.campanhas.get(idCampanha) ?? { nome: (a.campaign_name ?? d.campaign?.name ?? "Campanha").slice(0, 200), gasto: 0, resultados: 0, ativa: false };
    c.gasto = Math.round((c.gasto + gasto) * 100) / 100;
    c.resultados += resultados;
    c.ativa ||= d.effective_status === "ACTIVE";
    g.campanhas.set(idCampanha, c);
    grupos.set(chave, g);
  }

  const lista = (await juntarVideosIguais([...grupos.values()])).sort((a, b) => b.gasto - a.gasto).slice(0, 60);
  await transacao(async (q) => {
    // Cartões antigos (um por anúncio) passam a situação e o aprendizado para o cartão da arte.
    const antigos = await q<{ meta_ad_id: string; status: string; nota: string | null }>(
      "select meta_ad_id, status, nota from criativos where empresa_id = $1 and meta_ad_id is not null and meta_chave is null",
      [empresa.id],
    );
    const porAnuncio = new Map(antigos.map((r) => [r.meta_ad_id, r]));
    // Cartões de arte que agora fazem parte de um cartão maior (vídeos iguais reenviados) também passam o que tinham.
    const atuais = await q<{ meta_chave: string; status: string; nota: string | null }>(
      "select meta_chave, status, nota from criativos where empresa_id = $1 and meta_chave is not null",
      [empresa.id],
    );
    const porChave = new Map(atuais.map((r) => [r.meta_chave, r]));
    const herdado = (g: Grupo) => {
      const rs = [
        ...[...g.anuncios].map((id) => porAnuncio.get(id)),
        ...[...g.chaves].map((ch) => porChave.get(ch)),
      ].filter((r): r is NonNullable<typeof r> => Boolean(r));
      const status = rs.some((r) => r.status === "validado") ? "validado" : rs.some((r) => r.status === "reprovado") ? "reprovado" : "teste";
      const notas = [...new Set(rs.map((r) => r.nota).filter(Boolean))].join(" / ");
      return { status, nota: notas || null };
    };
    const linhas = lista.map((g) => ({ ...g, ...herdado(g) }));
    if (antigos.length) await q("delete from criativos where empresa_id = $1 and meta_ad_id is not null and meta_chave is null", [empresa.id]);
    const absorvidas = linhas.flatMap((l) => [...l.chaves].filter((ch) => ch !== l.chave));
    if (absorvidas.length) await q("delete from criativos where empresa_id = $1 and meta_chave = any($2::text[])", [empresa.id, absorvidas]);

    await q(
      `insert into criativos (empresa_id, meta_chave, titulo, status, nota, formato, plataforma, imagem, gasto, resultados, ctr, inicio,
                              meta_campanhas, meta_anuncios, meta_duracao, meta_anuncio_ids)
       select $1, ch, t, st, n, f, $2, im, g, r, c, ini, camp, na, du, ids
         from unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::numeric[], $10::int[], $11::numeric[],
                     $12::date[], $13::jsonb[], $14::int[], $15::numeric[], $16::jsonb[])
              as x(ch, t, st, n, f, im, g, r, c, ini, camp, na, du, ids)
       on conflict (empresa_id, meta_chave) where meta_chave is not null do update set
         titulo = excluded.titulo, formato = excluded.formato, imagem = coalesce(excluded.imagem, criativos.imagem),
         gasto = excluded.gasto, resultados = excluded.resultados, ctr = excluded.ctr,
         status = excluded.status, nota = excluded.nota,
         inicio = coalesce(least(criativos.inicio, excluded.inicio), criativos.inicio, excluded.inicio),
         meta_campanhas = excluded.meta_campanhas, meta_anuncios = excluded.meta_anuncios, meta_duracao = excluded.meta_duracao,
         meta_anuncio_ids = excluded.meta_anuncio_ids, atualizado_em = now()`,
      [
        empresa.id,
        PLATAFORMA_META,
        linhas.map((l) => l.chave),
        linhas.map((l) => l.titulo),
        linhas.map((l) => l.status),
        linhas.map((l) => l.nota),
        linhas.map((l) => l.formato),
        linhas.map((l) => l.imagem),
        linhas.map((l) => Math.round(l.gasto * 100) / 100),
        linhas.map((l) => l.resultados),
        linhas.map((l) => (l.impressoes > 0 ? Math.round((l.cliques / l.impressoes) * 10000) / 100 : null)),
        linhas.map((l) => l.inicio),
        linhas.map((l) => JSON.stringify([...l.campanhas.values()].sort((a, b) => b.gasto - a.gasto))),
        linhas.map((l) => l.anuncios.size),
        linhas.map((l) => l.duracao),
        linhas.map((l) => JSON.stringify([...l.anuncios])),
      ],
    );
  });
  return { criativos: lista.length, insights };

  /**
   * O mesmo vídeo enviado de novo à Meta ganha outro id. Dois cartões de vídeo viram um só
   * quando a duração bate (diferença de até 0,15 s) e a capa é visualmente igual.
   */
  async function juntarVideosIguais(todos: Grupo[]) {
    const videos = todos.filter((g) => g.formato === "video" && g.videoId);
    if (videos.length < 2) return todos;

    const [duracoes, hashes] = await Promise.all([
      emParalelo(videos, 6, async (g) => {
        try {
          const v = await graph<{ length?: number }>(g.videoId!, { fields: "length" });
          return typeof v.length === "number" ? v.length : null;
        } catch {
          return null;
        }
      }),
      emParalelo(videos, 6, (g) => (g.imagem ? hashVisual(g.imagem) : Promise.resolve(null))),
    ]);
    videos.forEach((g, i) => (g.duracao = duracoes[i] != null ? Math.round(duracoes[i]! * 100) / 100 : null));

    // União de grupos parecidos (union-find).
    const pai = videos.map((_, i) => i);
    const raiz = (i: number): number => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
    for (let i = 0; i < videos.length; i++) {
      for (let j = i + 1; j < videos.length; j++) {
        const hi = hashes[i];
        const hj = hashes[j];
        if (hi == null || hj == null) continue;
        const di = videos[i].duracao;
        const dj = videos[j].duracao;
        const mesmaDuracao = di != null && dj != null && Math.abs(di - dj) <= 0.15;
        const d = distancia(hi, hj);
        // Com a duração igual, a capa pode variar um pouco; sem duração, só capas praticamente idênticas.
        if ((mesmaDuracao && d <= 10) || (di == null || dj == null ? d <= 4 : false)) pai[raiz(i)] = raiz(j);
      }
    }

    const juntos = new Map<number, Grupo[]>();
    videos.forEach((g, i) => juntos.set(raiz(i), [...(juntos.get(raiz(i)) ?? []), g]));
    const resultado = todos.filter((g) => !(g.formato === "video" && g.videoId));
    for (const membros of juntos.values()) resultado.push(membros.length === 1 ? membros[0] : unir(membros));
    return resultado;
  }

  function unir(membros: Grupo[]): Grupo {
    const principal = [...membros].sort((a, b) => b.maiorGasto - a.maiorGasto)[0];
    const chaves = new Set(membros.flatMap((m) => [...m.chaves]));
    const campanhas = new Map<string, CampanhaDoCriativo>();
    for (const m of membros) {
      for (const [id, c] of m.campanhas) {
        const atual = campanhas.get(id);
        campanhas.set(
          id,
          atual
            ? { ...atual, gasto: Math.round((atual.gasto + c.gasto) * 100) / 100, resultados: atual.resultados + c.resultados, ativa: atual.ativa || c.ativa }
            : { ...c },
        );
      }
    }
    return {
      ...principal,
      // Chave estável: a menor entre as que formam o cartão, para ele não "pular" entre sincronizações.
      chave: [...chaves].sort()[0],
      chaves,
      gasto: membros.reduce((a, m) => a + m.gasto, 0),
      impressoes: membros.reduce((a, m) => a + m.impressoes, 0),
      cliques: membros.reduce((a, m) => a + m.cliques, 0),
      resultados: membros.reduce((a, m) => a + m.resultados, 0),
      inicio: membros.map((m) => m.inicio).filter((x): x is string => Boolean(x)).sort()[0] ?? null,
      anuncios: new Set(membros.flatMap((m) => [...m.anuncios])),
      campanhas,
      duracao: principal.duracao ?? membros.find((m) => m.duracao != null)?.duracao ?? null,
    };
  }
}

// ---------- Contatos dos formulários de leads (Lead Ads) ----------

type CampoLead = { name: string; values?: string[] };
type LeadMeta = { id: string; created_time: string; field_data?: CampoLead[]; campaign_name?: string; ad_name?: string; form_id?: string; ad_id?: string };

/** Lê nome, e-mail e telefone das respostas do formulário (os nomes dos campos variam por formulário e idioma). */
export function contatoDoLead(campos: CampoLead[] = []) {
  const mapa = Object.fromEntries(campos.map((c) => [c.name.toLowerCase(), (c.values ?? []).join(", ")]));
  const achar = (...nomes: string[]) => nomes.map((n) => mapa[n]).find((v) => v && v.trim()) ?? null;
  const nome = achar("full_name", "nome_completo", "nome", "name") ?? ([achar("first_name", "primeiro_nome"), achar("last_name", "sobrenome")].filter(Boolean).join(" ") || null);
  return {
    nome,
    email: achar("email", "e-mail", "work_email"),
    telefone: achar("phone_number", "telefone", "whatsapp", "celular", "phone"),
    campos: mapa,
  };
}

/** Grava leads de formulário da Meta na aba Leads (sem repetir os que já estão lá). Devolve quantos chegaram. */
async function salvarLeadsMeta(empresaId: number, leads: LeadMeta[]) {
  const linhas = leads.map((l) => {
    const c = contatoDoLead(l.field_data);
    return {
      ...c,
      id: l.id,
      quando: l.created_time,
      campanha: l.campaign_name ?? null,
      dados: { formulario: l.form_id, anuncio: l.ad_name, anuncio_id: l.ad_id ?? null, respostas: c.campos },
    };
  });
  if (linhas.length) {
    await consulta(
      `insert into leads (empresa_id, meta_lead_id, nome, email, whatsapp, origem, campanha, etapa, recebido_em, dados)
       select $1, id, n, e, w, 'Formulário Meta', c, 'novo', q, d
         from unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::timestamptz[], $8::jsonb[]) as x(id, n, e, w, c, q, d)
       on conflict (empresa_id, meta_lead_id) where meta_lead_id is not null do nothing`,
      [
        empresaId,
        linhas.map((l) => l.id),
        linhas.map((l) => l.nome?.slice(0, 120) ?? null),
        linhas.map((l) => l.email?.slice(0, 160) ?? null),
        linhas.map((l) => l.telefone?.slice(0, 40) ?? null),
        linhas.map((l) => l.campanha?.slice(0, 200) ?? null),
        linhas.map((l) => l.quando),
        linhas.map((l) => JSON.stringify(l.dados)),
      ],
    );
  }
  return linhas.length;
}

/**
 * Importa quem preencheu os formulários da Meta para a aba Leads.
 * Precisa da permissão leads_retrieval no token e da Página atribuída ao usuário do sistema.
 */
async function importarLeadsDeFormulario(empresa: Pick<Empresa, "id" | "meta_conta">, insights: (LinhaInsight & { campaign_id?: string })[], inicio: string) {
  const comFormulario = insights.filter((a) => (valorDe(a.actions, "onsite_conversion.lead_grouped") ?? 0) > 0);
  if (!comFormulario.length) {
    await consulta("update empresas set meta_leads_aviso = null where id = $1", [empresa.id]);
    return 0;
  }
  const desde = Math.floor(Date.parse(`${inicio}T00:00:00-03:00`) / 1000);
  const leads: LeadMeta[] = [];
  try {
    const tokens = await tokensDePaginas();
    const paginas = tokens.size && empresa.meta_conta ? await paginasDosAnuncios(empresa.meta_conta, comFormulario.map((a) => a.ad_id!)) : new Map<string, string>();
    for (const a of comFormulario) {
      leads.push(...(await leadsDoAnuncio(a.ad_id!, desde, tokens.get(paginas.get(a.ad_id!) ?? ""))));
    }
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : String(erro);
    const aviso = /permission|permiss|leads_retrieval|\(#(10|200|190|283)\)/i.test(mensagem)
      ? "Os leads de formulário entram na contagem, mas para trazer nome e contato falta a permissão leads_retrieval no token e a Página do cliente atribuída ao usuário do sistema."
      : `Não consegui importar os contatos dos formulários: ${mensagem}`;
    await consulta("update empresas set meta_leads_aviso = $2 where id = $1", [empresa.id, aviso.slice(0, 500)]);
    return 0;
  }

  // A Meta conta os leads mas devolve a lista vazia quando a Página restringe o "Acesso a leads".
  const contados = comFormulario.reduce((soma, a) => soma + (valorDe(a.actions, "onsite_conversion.lead_grouped") ?? 0), 0);
  if (!leads.length && contados > 0) {
    await consulta("update empresas set meta_leads_aviso = $2 where id = $1", [
      empresa.id,
      `A Meta registrou ${contados} lead(s) de formulário no período, mas não liberou os contatos. Na BM dona da Página, em Integrações → Acesso a leads, dê acesso ao usuário do sistema "Painel T9" e ao CRM "T9 Painel".`,
    ]);
    return 0;
  }
  const salvos = await salvarLeadsMeta(empresa.id, leads);
  await consulta("update empresas set meta_leads_aviso = null where id = $1", [empresa.id]);
  return salvos;
}

/** Sincroniza todos os clientes com conta vinculada (usado pelo Cron diário). */
export async function sincronizarTodas() {
  const empresas = await consulta<EmpresaMeta & { nome: string }>(
    "select id, nome, tipo, meta_conta, vendas_fonte from empresas where meta_conta is not null",
  );
  const resultado: { empresa: string; ok: boolean; detalhe: string }[] = [];
  for (const e of empresas) {
    try {
      const r = await sincronizarEmpresa(e);
      resultado.push({ empresa: e.nome, ok: true, detalhe: `${r.linhas} linhas, ${r.anuncios} criativos, ${r.leadsFormulario} leads de formulário` });
    } catch (erro) {
      resultado.push({ empresa: e.nome, ok: false, detalhe: erro instanceof Error ? erro.message : String(erro) });
    }
  }
  return resultado;
}

/** Totais por tipo de ação de uma conta nos últimos 30 dias (para conferir como a Meta reporta leads e compras). */
export async function acoesDaConta(conta: string) {
  const linhas = await graph<{ data: { actions?: Acao[] }[] }>(`${conta}/insights`, { fields: "actions", date_preset: "last_30d", level: "account" });
  return Object.fromEntries((linhas.data[0]?.actions ?? []).map((a) => [a.action_type, Number(a.value)]));
}

/**
 * Para cada anúncio com lead nos últimos 30 dias: quantos leads a Meta conta e quantos o
 * endpoint /leads devolve (só contagem, sem dados pessoais), com o destino da campanha.
 */
export async function leadsPorAnuncioDaConta(conta: string) {
  const linhas = await todasPaginas<LinhaInsight>(`${conta}/insights`, {
    fields: "ad_id,ad_name,actions",
    date_preset: "last_30d",
    level: "ad",
    limit: 200,
  });
  const comLead = linhas.filter((a): a is LinhaInsight & { ad_id: string } => Boolean(a.ad_id) && (valorDe(a.actions, "lead") ?? valorDe(a.actions, "onsite_conversion.lead_grouped") ?? 0) > 0);
  return Promise.all(
    comLead.map(async (a) => {
      const base = { anuncio: a.ad_name, id: a.ad_id, leadsNaMeta: valorDe(a.actions, "lead") ?? valorDe(a.actions, "onsite_conversion.lead_grouped") };
      try {
        const detalhe = await graph<{
          campaign?: { objective?: string };
          adset?: { destination_type?: string; optimization_goal?: string };
          creative?: { effective_object_story_id?: string };
        }>(a.ad_id, {
          fields: "campaign{objective},adset{destination_type,optimization_goal},creative{effective_object_story_id}",
        });
        // A Página do anúncio é o começo do id da publicação ("<página>_<post>"): é dela que vêm os formulários.
        const paginaId = detalhe.creative?.effective_object_story_id?.split("_")[0];
        const pagina = paginaId
          ? await graph<{ name?: string }>(paginaId, { fields: "name" }).then((p) => `${p.name ?? ""} (${paginaId})`).catch(() => paginaId)
          : undefined;
        const leads = await todasPaginas<{ id: string }>(`${a.ad_id}/leads`, { fields: "id", limit: 100 });
        return { ...base, pagina, objetivo: detalhe.campaign?.objective, destino: detalhe.adset?.destination_type, otimizacao: detalhe.adset?.optimization_goal, leadsNoFormulario: leads.length };
      } catch (erro) {
        return { ...base, erro: erro instanceof Error ? erro.message : String(erro) };
      }
    }),
  );
}

/** Confere o token: quem é o usuário do sistema, permissões concedidas e contas visíveis. */
export async function diagnosticoMeta() {
  const eu = await graph<{ id: string; name: string }>("me", { fields: "id,name" });
  const permissoes = await graph<{ data: { permission: string; status: string }[] }>("me/permissions").catch(() => ({ data: [] }));
  cacheContas = null;
  const contas = await listarContasDeAnuncio();
  // Páginas atribuídas ao usuário do sistema e o que ele pode fazer nelas (leads de formulário dependem disso).
  const paginas = await graph<{ data: { id: string; name: string; tasks?: string[] }[] }>("me/accounts", { fields: "name,tasks", limit: 100 }).catch(
    (erro: Error) => ({ data: [], erro: erro.message }),
  );
  return {
    usuario: eu.name,
    permissoes: permissoes.data.filter((p) => p.status === "granted").map((p) => p.permission),
    appsecretProof: Boolean(process.env.META_APP_SECRET),
    contas: contas.map((c) => ({ id: c.id, nome: c.nome, moeda: c.moeda, ativa: c.ativa })),
    paginas: paginas.data.map((p) => ({ id: p.id, nome: p.name, tarefas: p.tasks ?? [] })),
    ...("erro" in paginas ? { erroPaginas: paginas.erro } : {}),
  };
}

// ---------- Leads em tempo real (webhook "leadgen" das Páginas) ----------

/** O token de verificação do webhook sai do segredo do app: não há variável nova para configurar. */
export const tokenDoWebhook = () => createHmac("sha256", process.env.META_APP_SECRET ?? "").update("t9-webhook-leadgen").digest("hex").slice(0, 32);

/** Confere a assinatura (X-Hub-Signature-256) que a Meta põe em cada aviso do webhook. */
export function assinaturaMetaValida(corpo: string, assinatura: string | null) {
  const segredo = process.env.META_APP_SECRET;
  if (!segredo || !assinatura?.startsWith("sha256=")) return false;
  const esperada = Buffer.from(`sha256=${createHmac("sha256", segredo).update(corpo).digest("hex")}`);
  const recebida = Buffer.from(assinatura);
  return esperada.length === recebida.length && timingSafeEqual(esperada, recebida);
}

/**
 * Um lead acabou de chegar (aviso do webhook): busca as respostas, descobre de qual cliente
 * é pela conta de anúncio e grava. Devolve o id do cliente, para o aviso no WhatsApp.
 */
export async function receberLeadDoWebhook(leadgenId: string, adId?: string) {
  const lead = await graph<LeadMeta>(leadgenId, { fields: "id,created_time,field_data,campaign_name,ad_name,form_id,ad_id" });
  const anuncio = lead.ad_id ?? adId;
  if (!anuncio) return null;
  const { account_id } = await graph<{ account_id: string }>(anuncio, { fields: "account_id" });
  const empresas = await consulta<{ id: number }>("select id from empresas where meta_conta = $1", [`act_${account_id}`]);
  for (const e of empresas) await salvarLeadsMeta(e.id, [lead]);
  return empresas.map((e) => e.id);
}

const tokenDoApp = (appId: string) => `${appId}|${process.env.META_APP_SECRET}`;

type PaginaComToken = { id: string; name: string; access_token?: string };

/** Como está a entrega em tempo real: o app assina "leadgen" e quais Páginas mandam avisos para ele. */
export async function situacaoTempoReal(callback: string) {
  if (!process.env.META_APP_SECRET) return { pronto: false, app: false, paginas: [], erro: "META_APP_SECRET não configurado." };
  try {
    const app = await graph<{ id: string }>("app", { fields: "id" });
    const assinaturas = await graph<{ data: { object: string; callback_url: string; active: boolean; fields: { name: string }[] }[] }>(
      `${app.id}/subscriptions`,
      {},
      { token: tokenDoApp(app.id) },
    );
    const pagina = assinaturas.data.find((a) => a.object === "page");
    const appOk = Boolean(pagina?.active && pagina.callback_url.endsWith(new URL(callback).pathname) && pagina.fields.some((f) => f.name === "leadgen"));
    const paginas = await graph<{ data: PaginaComToken[] }>("me/accounts", { fields: "id,name,access_token", limit: 100 });
    const lista = await Promise.all(
      paginas.data.map(async (p) => {
        if (!p.access_token) return { nome: p.name, ativa: false, erro: "sem acesso à Página" };
        try {
          const apps = await graph<{ data: { id: string; subscribed_fields?: string[] }[] }>(`${p.id}/subscribed_apps`, {}, { token: p.access_token });
          return { nome: p.name, ativa: apps.data.some((a) => a.id === app.id && a.subscribed_fields?.includes("leadgen")) };
        } catch (erro) {
          return { nome: p.name, ativa: false, erro: erro instanceof Error ? erro.message : String(erro) };
        }
      }),
    );
    return { pronto: appOk && lista.length > 0 && lista.every((p) => p.ativa), app: appOk, paginas: lista };
  } catch (erro) {
    return { pronto: false, app: false, paginas: [], erro: erro instanceof Error ? erro.message : String(erro) };
  }
}

/** Liga o webhook "leadgen": assina no app e inscreve o app em cada Página que o usuário do sistema enxerga. */
export async function ativarTempoReal(callback: string) {
  if (!process.env.META_APP_SECRET) throw new Error("META_APP_SECRET não configurado.");
  const app = await graph<{ id: string }>("app", { fields: "id" });
  await graph(
    `${app.id}/subscriptions`,
    { object: "page", callback_url: callback, fields: "leadgen", include_values: "true", verify_token: tokenDoWebhook() },
    { metodo: "POST", token: tokenDoApp(app.id) },
  );
  const paginas = await graph<{ data: PaginaComToken[] }>("me/accounts", { fields: "id,name,access_token", limit: 100 });
  const resultado: { nome: string; ok: boolean; erro?: string }[] = [];
  for (const p of paginas.data) {
    try {
      if (!p.access_token) throw new Error("sem acesso à Página");
      await graph(`${p.id}/subscribed_apps`, { subscribed_fields: "leadgen" }, { metodo: "POST", token: p.access_token });
      resultado.push({ nome: p.name, ok: true });
    } catch (erro) {
      resultado.push({ nome: p.name, ok: false, erro: erro instanceof Error ? erro.message : String(erro) });
    }
  }
  return resultado;
}

// ---------- Leads novos de minuto em minuto (rotina chamada pela ponte do WhatsApp) ----------

/**
 * Busca os leads de formulário das últimas horas dos clientes que recebem leads no WhatsApp,
 * grava os novos e manda o aviso. Não depende do relatório de insights (que demora a atualizar):
 * olha direto os anúncios ativos de formulário instantâneo. É a garantia de que o lead chega
 * mesmo sem o webhook da Meta.
 */
export async function verificarLeadsNovos(horas = 3, empresaId?: number) {
  const empresas = await consulta<{ id: number; nome: string; meta_conta: string }>(
    `select id, nome, meta_conta from empresas
      where meta_conta is not null and (whatsapp_leads is not null or wa_cliente_ativo or exists (select 1 from whatsapp_rotas r where r.empresa_id = empresas.id)) and ($1::int is null or id = $1)`,
    [empresaId ?? null],
  );
  const desde = Math.floor(Date.now() / 1000) - horas * 3600;
  const resultado: { empresa: string; leads: number; enviados: number; erro?: string }[] = [];
  for (const e of empresas) {
    try {
      const tokens = await tokensDePaginas();
      const anuncios = await todasPaginas<{ id: string; adset?: { destination_type?: string }; creative?: { effective_object_story_id?: string } }>(`${e.meta_conta}/ads`, {
        fields: "id,adset{destination_type},creative{effective_object_story_id}",
        effective_status: JSON.stringify(["ACTIVE"]),
        limit: 200,
      });
      const leads: LeadMeta[] = [];
      for (const a of anuncios.filter((x) => x.adset?.destination_type === "ON_AD")) {
        const pagina = a.creative?.effective_object_story_id?.split("_")[0] ?? "";
        leads.push(...(await leadsDoAnuncio(a.id, desde, tokens.get(pagina))));
      }
      if (leads.length) await salvarLeadsMeta(e.id, leads);
      const { enviados } = await avisarLeadsNovos(e.id);
      // A primeira mensagem do próprio cliente para o lead (se ele conectou o WhatsApp no painel).
      await chamarLeadsNovos(e.id).catch(() => undefined);
      resultado.push({ empresa: e.nome, leads: leads.length, enviados });
    } catch (erro) {
      resultado.push({ empresa: e.nome, leads: 0, enviados: 0, erro: erro instanceof Error ? erro.message : String(erro) });
    }
  }
  return resultado;
}

// ---------- Páginas conectadas por token (sem passar pela BM) ----------
//
// Quando a Página do cliente não pode ser atribuída ao usuário do sistema (BM restrita, por
// exemplo), quem tem acesso à Página gera um token de usuário pelo app T9 Painel. O painel troca
// por um token de longa duração e guarda o token de cada Página dessa pessoa: token de Página
// derivado de token de usuário de longa duração não expira.

/** Leads de um anúncio, com o token da Página dele quando houver (senão, o do usuário do sistema). */
async function leadsDoAnuncio(anuncio: string, desde: number, tokenDaPagina?: string) {
  const leads = await todasPaginas<LeadMeta>(
    `${anuncio}/leads`,
    {
      fields: "id,created_time,field_data,campaign_name,ad_name,form_id",
      filtering: JSON.stringify([{ field: "time_created", operator: "GREATER_THAN", value: desde }]),
      limit: 100,
    },
    50,
    tokenDaPagina,
  );
  // O id do anúncio vai junto: é por ele (ou pela campanha) que o lead acha a oferta do criativo.
  return leads.map((l) => ({ ...l, ad_id: l.ad_id ?? anuncio }));
}

async function tokensDePaginas() {
  const linhas = await consulta<{ pagina_id: string; token: string }>("select pagina_id, token from meta_paginas");
  return new Map(linhas.map((l) => [l.pagina_id, l.token]));
}

/** Página de cada anúncio (o começo do id da publicação, "<página>_<post>"). */
async function paginasDosAnuncios(conta: string, anuncios: string[]) {
  const mapa = new Map<string, string>();
  for (let i = 0; i < anuncios.length; i += 50) {
    const lote = anuncios.slice(i, i + 50);
    const linhas = await todasPaginas<{ id: string; creative?: { effective_object_story_id?: string } }>(`${conta}/ads`, {
      fields: "id,creative{effective_object_story_id}",
      filtering: JSON.stringify([{ field: "id", operator: "IN", value: lote }]),
      limit: 100,
    });
    for (const l of linhas) {
      const pagina = l.creative?.effective_object_story_id?.split("_")[0];
      if (pagina) mapa.set(l.id, pagina);
    }
  }
  return mapa;
}

export type PaginaConectada = { pagina_id: string; nome: string | null; conectada_por: string | null; atualizado_em: string };

export function paginasConectadas() {
  return consulta<PaginaConectada>("select pagina_id, nome, conectada_por, atualizado_em from meta_paginas order by nome");
}

export async function removerPaginaConectada(paginaId: string) {
  await consulta("delete from meta_paginas where pagina_id = $1", [paginaId]);
}

/**
 * Recebe o token de usuário gerado no Explorador da Graph API (app T9 Painel), troca por um de
 * longa duração e guarda o token de cada Página com permissão de leads. Devolve as Páginas.
 */
export async function conectarPaginasPorToken(tokenUsuario: string) {
  const segredo = process.env.META_APP_SECRET;
  if (!segredo) throw new Error("META_APP_SECRET não configurado.");
  const app = await graph<{ id: string }>("app", { fields: "id" });
  const troca = new URL(`${BASE}/${VERSAO}/oauth/access_token`);
  troca.searchParams.set("grant_type", "fb_exchange_token");
  troca.searchParams.set("client_id", app.id);
  troca.searchParams.set("client_secret", segredo);
  troca.searchParams.set("fb_exchange_token", tokenUsuario);
  const resposta = await fetch(troca, { signal: AbortSignal.timeout(30_000), cache: "no-store" });
  const corpo = (await resposta.json().catch(() => ({}))) as { access_token?: string } & ErroGraph;
  if (!resposta.ok || !corpo.access_token) {
    throw new Error(`Meta: ${corpo.error?.message ?? `HTTP ${resposta.status}`} (o token é do app T9 Painel e foi copiado inteiro?)`);
  }
  const longo = corpo.access_token;
  const eu = await graph<{ name?: string }>("me", { fields: "name" }, { token: longo });
  const paginas = await graph<{ data: { id: string; name: string; access_token?: string; tasks?: string[] }[] }>(
    "me/accounts",
    { fields: "id,name,access_token,tasks", limit: 100 },
    { token: longo },
  );
  const comLeads = paginas.data.filter((p) => p.access_token && (!p.tasks || p.tasks.includes("MANAGE_LEADS") || p.tasks.includes("MANAGE")));
  for (const p of comLeads) {
    await consulta(
      `insert into meta_paginas (pagina_id, nome, token, conectada_por, atualizado_em) values ($1, $2, $3, $4, now())
       on conflict (pagina_id) do update set nome = excluded.nome, token = excluded.token, conectada_por = excluded.conectada_por, atualizado_em = now()`,
      [p.id, p.name, p.access_token, eu.name ?? null],
    );
  }
  return {
    pessoa: eu.name ?? "",
    conectadas: comLeads.map((p) => ({ id: p.id, nome: p.name })),
    semLeads: paginas.data.filter((p) => !comLeads.includes(p)).map((p) => p.name),
  };
}

/**
 * Raio-x (só leitura) das campanhas ativas de uma conta: conjuntos, anúncios, Página e formulário
 * de cada criativo, e se o formulário pode ser lido. Usado para planejar cópias de campanhas.
 */
export async function estruturaDaConta(conta: string) {
  const campanhas = await todasPaginas<{ id: string; name: string; objective: string; status: string; daily_budget?: string; lifetime_budget?: string; bid_strategy?: string }>(
    `${conta}/campaigns`,
    { fields: "id,name,objective,status,daily_budget,lifetime_budget,bid_strategy", effective_status: JSON.stringify(["ACTIVE"]), limit: 100 },
  );
  const saida = [];
  for (const c of campanhas) {
    const conjuntos = await todasPaginas<Record<string, unknown> & { id: string }>(`${c.id}/adsets`, {
      fields: "id,name,status,daily_budget,lifetime_budget,optimization_goal,billing_event,bid_strategy,destination_type,promoted_object,targeting,start_time,end_time",
      effective_status: JSON.stringify(["ACTIVE"]),
      limit: 100,
    });
    const lista = [];
    for (const s of conjuntos) {
      const anuncios = await todasPaginas<{ id: string; name: string; creative?: Record<string, unknown> & { id: string } }>(`${s.id}/ads`, {
        fields: "id,name,status,creative{id,name,object_type,effective_object_story_id,object_story_spec,asset_feed_spec,instagram_user_id,actor_id}",
        effective_status: JSON.stringify(["ACTIVE"]),
        limit: 100,
      });
      lista.push({ ...s, anuncios });
    }
    saida.push({ ...c, conjuntos: lista });
  }
  // Formulários usados: tenta ler as perguntas de cada um.
  const formularios = new Set<string>();
  JSON.stringify(saida, (k, v) => {
    if (k === "lead_gen_form_id" && v) formularios.add(String(v));
    return v;
  });
  const leituraFormularios = [];
  for (const f of formularios) {
    try {
      leituraFormularios.push({ id: f, ...(await graph<Record<string, unknown>>(f, { fields: "id,name,locale,questions,privacy_policy_url,follow_up_action_url,status,page" })) });
    } catch (erro) {
      leituraFormularios.push({ id: f, erro: erro instanceof Error ? erro.message : String(erro) });
    }
  }
  return { campanhas: saida, formularios: leituraFormularios };
}

// ---------- Etapas do CRM → API de Conversões (leads de conversão) ----------
// Cada vez que o cliente move um lead para uma etapa marcada, a Meta recebe um evento com o
// nome da etapa (ex.: "Agendou", "Vendeu"). Com isso a campanha aprende quais leads viram
// negócio e passa a buscar mais gente parecida com eles.

/** Conjuntos de dados (pixels) da conta de anúncio, para escolher no painel. */
export async function listarConjuntosDeDados(conta: string) {
  const brutos = await todasPaginas<{ id: string; name: string }>(`${conta}/adspixels`, { fields: "id,name", limit: 100 }, 5);
  return brutos.map((p) => ({ id: p.id, nome: p.name }));
}

/** Confere se o token consegue usar o conjunto de dados. Devolve o nome dele. */
export async function conferirConjuntoDeDados(dataset: string, token?: string) {
  // Token do próprio cliente (gerado no Gerenciador de Eventos) não é do app da T9: vai sem a prova do segredo.
  const r = await graph<{ id: string; name?: string }>(dataset, { fields: "id,name" }, { token, semProva: Boolean(token) });
  return r.name ?? r.id;
}

export type EventoCrm = {
  /** Id interno (crm_eventos.id), só para devolver o resultado. */
  id: number;
  evento: string;
  eventoId: string;
  quando: Date;
  /** Id do lead no formulário da Meta (15 a 17 dígitos), quando veio de lá. */
  metaLeadId: string | null;
  email: string | null;
  telefone: string | null;
  valor: number | null;
  moeda: string;
};

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

/** Telefone só com dígitos e com o código do país (no Brasil, acrescenta o 55 quando falta). */
export function telefoneParaMeta(bruto: string | null, pais: string) {
  const d = (bruto ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.length < 8) return null;
  return pais === "BR" && d.length <= 11 ? `55${d}` : d;
}

/** Monta o corpo no formato da Meta. O lead_id vai como número inteiro, sem passar por Number (perderia dígitos). */
export function corpoEventosCrm(eventos: EventoCrm[], pais: string) {
  const data = eventos.map((e) => {
    const usuario: Record<string, unknown> = {};
    if (e.metaLeadId && /^\d{6,20}$/.test(e.metaLeadId)) usuario.lead_id = `__LEAD_${e.metaLeadId}__`;
    const email = e.email?.trim().toLowerCase();
    if (email && email.includes("@")) usuario.em = [sha256(email)];
    const telefone = telefoneParaMeta(e.telefone, pais);
    if (telefone) usuario.ph = [sha256(telefone)];
    return {
      event_name: e.evento,
      event_time: Math.floor(e.quando.getTime() / 1000),
      event_id: e.eventoId,
      action_source: "system_generated",
      user_data: usuario,
      custom_data: {
        event_source: "crm",
        lead_event_source: "Painel T9",
        ...(e.valor != null && e.valor > 0 ? { value: e.valor, currency: e.moeda } : {}),
      },
    };
  });
  return JSON.stringify(data).replace(/"__LEAD_(\d+)__"/g, "$1");
}

/** Envia um lote de eventos (até 1000) ao conjunto de dados. Lança erro com a mensagem da Meta. */
export async function enviarEventosCrm(dataset: string, eventos: EventoCrm[], pais: string, tokenProprio?: string | null) {
  const token = tokenProprio || process.env.META_ACCESS_TOKEN;
  if (!token) throw new Error("META_ACCESS_TOKEN não configurado.");
  const corpo = new URLSearchParams({ data: corpoEventosCrm(eventos, pais), access_token: token });
  if (process.env.META_APP_SECRET && !tokenProprio) {
    corpo.set("appsecret_proof", createHmac("sha256", process.env.META_APP_SECRET).update(token).digest("hex"));
  }
  const resposta = await fetch(`${BASE}/${VERSAO}/${encodeURIComponent(dataset)}/events`, {
    method: "POST",
    body: corpo,
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  const r = (await resposta.json().catch(() => ({}))) as ErroGraph & { events_received?: number };
  if (!resposta.ok || r.error) {
    const e = r.error;
    throw new Error(`Meta: ${e?.message ?? `HTTP ${resposta.status}`}${e?.code ? ` (código ${e.code})` : ""}`);
  }
  return r.events_received ?? eventos.length;
}

// ---------- Relatório mensal (consulta na hora, sem gravar) ----------

export type LinhaRelatorioMeta = {
  campanha: string;
  gasto: number;
  alcance: number;
  impressoes: number;
  cliques: number;
  /** Cadastros: formulário da Meta e pixel. */
  cadastros: number;
  /** Conversas iniciadas por mensagem (WhatsApp, Direct, Messenger). */
  conversas: number;
  leads: number;
};

type InsightMes = { campaign_name?: string; spend?: string; reach?: string; impressions?: string; inline_link_clicks?: string; clicks?: string; actions?: Acao[] };

function linhaDoInsight(i: InsightMes): LinhaRelatorioMeta {
  const cadastros = Math.round(valorDe(i.actions, "lead") ?? (valorDe(i.actions, "onsite_conversion.lead_grouped") ?? 0) + (valorDe(i.actions, "offsite_conversion.fb_pixel_lead") ?? 0));
  const conversas = Math.round(valorDe(i.actions, "onsite_conversion.messaging_conversation_started_7d") ?? 0);
  return {
    campanha: i.campaign_name ?? "",
    gasto: Number(i.spend ?? 0),
    alcance: Number(i.reach ?? 0),
    impressoes: Number(i.impressions ?? 0),
    cliques: Number(i.inline_link_clicks ?? i.clicks ?? 0),
    cadastros,
    conversas,
    leads: cadastros + conversas,
  };
}

/**
 * Investimento, alcance e leads de uma conta, por período: o total da conta (alcance sem
 * contar a mesma pessoa duas vezes) e cada campanha. Lido direto da Meta, nada é gravado.
 */
export async function relatorioDaConta(conta: string, inicio: string, fim: string) {
  const periodo = JSON.stringify({ since: inicio, until: fim });
  const campos = "spend,reach,impressions,inline_link_clicks,clicks,actions";
  const [total, campanhas] = await Promise.all([
    graph<{ data: InsightMes[] }>(`${conta}/insights`, { level: "account", time_range: periodo, fields: campos }),
    todasPaginas<InsightMes>(`${conta}/insights`, { level: "campaign", time_range: periodo, fields: `campaign_name,${campos}`, limit: 200 }),
  ]);
  return {
    total: linhaDoInsight(total.data[0] ?? {}),
    campanhas: campanhas.map(linhaDoInsight).filter((c) => c.gasto > 0 || c.leads > 0).sort((a, b) => b.gasto - a.gasto),
  };
}
