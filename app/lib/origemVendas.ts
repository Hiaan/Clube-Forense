// De onde veio cada venda: o clique no site, o aviso da Appmax e o anúncio.
//
// Adaptado da aba Vendas do Mapas Med (pacote de 13/12/2026), trocando a Eduzz
// pela Appmax, que é o checkout do Clube desde 26/11/2026.
//
// O CAMINHO DE UMA VENDA
//   1. O anúncio leva ao site com utm_* (ver PARAMETROS_META). O site guarda a
//      primeira e a última visita com UTM (GuardaOrigem.tsx).
//   2. No clique em "comprar", o site gera um código (cid), acrescenta ao link
//      do checkout `trk=<cid>` e as UTM, e grava o clique aqui
//      (checkout_cliques, via /api/clique).
//   3. A Appmax avisa a venda (/api/webhooks/appmax) e grava em vendas_appmax.
//   4. O painel junta as duas pontas:
//      - EXATA: o aviso trouxe o trk e ele bate com um clique;
//      - PROVÁVEL: sem trk, um clique no MESMO KIT até 3 h antes do pagamento
//        (e, se o aviso trouxe UTM, com a mesma campanha e o mesmo anúncio);
//      - SEM ORIGEM: nada bate. Nada é deduzido além disso.
//   5. Quando utm_content é o id do anúncio ({{ad.id}}), o nome, a campanha, o
//      conjunto e a miniatura vêm da Meta, SÓ LEITURA, com o META_ACCESS_TOKEN
//      que o painel já usa para o gasto das campanhas.
//
// A APPMAX NÃO PUBLICA OS CAMPOS DO AVISO. Por isso a leitura aqui procura os
// dados pelo nome (qualquer chave utm_*, trk, id, status, total…) em qualquer
// nível do JSON, e o aviso inteiro fica guardado em `bruto`. A primeira venda
// real mostra o que vem; se faltar algo, ajusta-se só `lerAvisoAppmax`.

import { put } from "@vercel/blob";

import { blobConfigurado } from "./blob";
import { bancoConfigurado, garantirEsquema, sql } from "./db";

/** Parâmetros de URL para colar em cada anúncio da Meta. */
/** Sufixo do URL final para a conta do Google Ads (vale para todas as campanhas). */
export const PARAMETROS_GOOGLE =
  "utm_source=google&utm_medium=cpc&utm_campaign={campaignid}&utm_content={creative}&utm_term={keyword}";

export const PARAMETROS_META =
  "utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.id}}&utm_content={{ad.id}}&utm_term={{adset.id}}";

const ID_ANUNCIO = /^[0-9]{10,20}$/;
const UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;

const limpa = (v: unknown, n = 200): string | null => {
  if (v == null) return null;
  const s = String(v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
  return s || null;
};

/* ------------------------------------------------------------------ clique */

export interface Clique {
  cid: string;
  pagina: string | null;
  kit: string | null;
  valor: number | null;
  utm: Partial<Record<(typeof UTM)[number], string | null>>;
  entrada: string | null;
  referencia: string | null;
  primeira: Record<string, string> | null;
  fbclid: boolean;
  gclid: boolean;
  teste: boolean;
}

/** O kit da Appmax é o último pedaço do caminho do checkout. */
export function kitDoLink(url: string): string | null {
  const m = url.match(/one-checkout\/[^/]+\/(\d+)/);
  return m ? m[1] : null;
}

export async function gravarClique(c: Clique): Promise<boolean> {
  if (!bancoConfigurado()) return false;
  try {
    await garantirEsquema();
    await sql().query(
      `insert into checkout_cliques (cid, pagina, kit, valor, utm_source, utm_medium, utm_campaign,
         utm_content, utm_term, entrada, referencia, primeira, fbclid, teste, gclid)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) on conflict (cid) do nothing`,
      [
        c.cid, c.pagina, c.kit, c.valor,
        c.utm.utm_source ?? null, c.utm.utm_medium ?? null, c.utm.utm_campaign ?? null,
        c.utm.utm_content ?? null, c.utm.utm_term ?? null,
        c.entrada, c.referencia, c.primeira ? JSON.stringify(c.primeira) : null, c.fbclid, c.teste,
        c.gclid,
      ],
    );
    return true;
  } catch (e) {
    console.error("Falha ao gravar clique:", e instanceof Error ? e.message : e);
    return false;
  }
}

/* ------------------------------------------------------------------ Appmax */

/** Procura uma chave (ou várias) em qualquer nível do objeto. */
function achar(o: unknown, nomes: string[], fundo = 0): unknown {
  if (!o || typeof o !== "object" || fundo > 6) return undefined;
  const reg = o as Record<string, unknown>;
  for (const n of nomes) {
    if (reg[n] != null && reg[n] !== "" && typeof reg[n] !== "object") return reg[n];
  }
  for (const v of Object.values(reg)) {
    const r = achar(v, nomes, fundo + 1);
    if (r !== undefined) return r;
  }
  return undefined;
}

function numero(v: unknown): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const t = String(v).trim();
  const n = Number(/,\d{1,2}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

function dataIso(v: unknown): string | null {
  if (v == null || v === "") return null;
  // A Appmax manda "2026-12-14 23:36:09", sem fuso, no horário de Brasília. Lido
  // como UTC, o pagamento caía 3 h antes e não achava o clique que o gerou.
  let t = String(v).trim().replace(" ", "T");
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(t)) t += "-03:00";
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export interface VendaAppmax {
  id: string;
  evento: string | null;
  status: string | null;
  paga: boolean;
  desfeita: boolean;
  valor: number | null;
  produto: string | null;
  kit: string | null;
  clienteNome: string | null;
  clienteEmail: string | null;
  metodo: string | null;
  parcelas: number | null;
  utm: Record<string, string>;
  trk: string | null;
  criadaEm: string | null;
  pagaEm: string | null;
}

/** Lê o aviso da Appmax. `null` quando não há id de pedido. */
export function lerAvisoAppmax(corpo: Record<string, unknown>): VendaAppmax | null {
  const dados = (corpo.data && typeof corpo.data === "object" ? corpo.data : corpo) as Record<string, unknown>;
  const pedido = (dados.order && typeof dados.order === "object" ? dados.order : dados) as Record<string, unknown>;
  const id = limpa(pedido.id ?? dados.id ?? achar(corpo, ["order_id", "pedido_id", "id"]), 40);
  if (!id) return null;

  const evento = limpa(corpo.event ?? corpo.evento ?? achar(corpo, ["event", "evento"]), 60);
  // Só aviso de PEDIDO vira venda. A Appmax manda também eventos de cliente
  // (CustomerCreated, CustomerInterested…), cujo id é do cliente e não de um
  // pedido — gravados aqui, apareceriam como venda pendente.
  if (evento && !/order|pedido|payment|pagament|refund|estorn|charge|boleto|pix|upsell/i.test(evento)) {
    return null;
  }
  const status = limpa(pedido.status ?? achar(corpo, ["status", "situacao"]), 60);
  const sinal = `${evento ?? ""} ${status ?? ""}`;
  const desfeita = /refund|estorn|reembols|chargeback|cancel|devolv/i.test(sinal);
  const paga = !desfeita && /paid|pago|aprovad|approved|integrad|autorizad|conclu/i.test(sinal);

  const cliente = (dados.customer ?? pedido.customer ?? {}) as Record<string, unknown>;
  const nome =
    limpa(cliente.fullname ?? cliente.name, 120) ??
    limpa([cliente.firstname, cliente.lastname].filter(Boolean).join(" "), 120);

  // Só as chaves com prefixo: "source" ou "content" soltos são nomes comuns
  // demais e pegariam outro campo qualquer do pedido.
  const utm: Record<string, string> = {};
  for (const k of UTM) {
    const v = limpa(achar(corpo, [k]), 120);
    if (v) utm[k] = v;
  }

  // O kit é o que liga a venda ao clique no site (o mesmo número do link do
  // checkout). Vem como `bundles: [{ id, name }]` ou num campo solto.
  const bundles = (dados.bundles ?? pedido.bundles) as { id?: unknown; name?: unknown }[] | undefined;
  const primeiro = Array.isArray(bundles) ? bundles[0] : undefined;
  const produtos = primeiro?.name ?? achar(corpo, ["product_name", "bundle_name", "name"]);
  const kit = limpa(primeiro?.id ?? achar(corpo, ["bundle_id", "kit_id", "offer_id"]), 30);

  return {
    id,
    evento,
    status,
    paga,
    desfeita,
    valor: numero(pedido.total ?? achar(corpo, ["total", "total_products", "amount", "value"])),
    produto: limpa(produtos, 160),
    kit,
    clienteNome: nome,
    clienteEmail: limpa(cliente.email ?? achar(corpo, ["email"]), 160)?.toLowerCase() ?? null,
    metodo: limpa(achar(corpo, ["payment_type", "payment_method", "forma_pagamento"]), 40),
    parcelas: numero(achar(corpo, ["installments", "parcelas"])),
    utm,
    trk: limpa(achar(corpo, ["trk", "tracking", "src"]), 40),
    criadaEm: dataIso(achar(corpo, ["created_at", "criado_em", "date"])),
    pagaEm: paga ? (dataIso(achar(corpo, ["paid_at", "pago_em", "approved_at", "updated_at"])) ?? new Date().toISOString()) : null,
  };
}

export async function gravarVendaAppmax(v: VendaAppmax, bruto: unknown): Promise<boolean> {
  if (!bancoConfigurado()) return false;
  try {
    await garantirEsquema();
    // Um aviso "pior" não apaga o melhor: venda paga só deixa de ser paga com
    // estorno; e o que já veio (UTM, trk, data de pagamento) não é trocado por
    // vazio num aviso posterior com menos campos.
    await sql().query(
      `insert into vendas_appmax (id, evento, status, paga, desfeita, valor, produto, kit, cliente_nome,
         cliente_email, metodo, parcelas, utm, trk, criada_em, paga_em, bruto)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       on conflict (id) do update set
         evento = excluded.evento,
         status = coalesce(excluded.status, vendas_appmax.status),
         desfeita = vendas_appmax.desfeita or excluded.desfeita,
         paga = (vendas_appmax.paga or excluded.paga) and not (vendas_appmax.desfeita or excluded.desfeita),
         valor = coalesce(excluded.valor, vendas_appmax.valor),
         produto = coalesce(excluded.produto, vendas_appmax.produto),
         kit = coalesce(excluded.kit, vendas_appmax.kit),
         cliente_nome = coalesce(excluded.cliente_nome, vendas_appmax.cliente_nome),
         cliente_email = coalesce(excluded.cliente_email, vendas_appmax.cliente_email),
         metodo = coalesce(excluded.metodo, vendas_appmax.metodo),
         parcelas = coalesce(excluded.parcelas, vendas_appmax.parcelas),
         utm = case when excluded.utm = '{}'::jsonb then vendas_appmax.utm else excluded.utm end,
         trk = coalesce(excluded.trk, vendas_appmax.trk),
         criada_em = coalesce(vendas_appmax.criada_em, excluded.criada_em),
         paga_em = coalesce(vendas_appmax.paga_em, excluded.paga_em),
         bruto = excluded.bruto,
         atualizado_em = now()`,
      [
        v.id, v.evento, v.status, v.paga, v.desfeita, v.valor, v.produto, v.kit, v.clienteNome,
        v.clienteEmail, v.metodo, v.parcelas, JSON.stringify(v.utm), v.trk,
        v.criadaEm ?? new Date().toISOString(), v.pagaEm, JSON.stringify(bruto),
      ],
    );
    // Venda trazida à mão da plataforma de alunos (id "eagle-…") enquanto a
    // Appmax não avisava: se o aviso verdadeiro chegar depois, ele a substitui.
    if (v.clienteEmail && !v.id.startsWith("eagle-")) {
      await sql().query(
        `delete from vendas_appmax e using vendas_appmax a
          where a.id = $1 and a.paga and e.id like 'eagle-%'
            and lower(e.cliente_email) = lower($2)
            and abs(extract(epoch from e.paga_em - coalesce(a.criada_em, a.paga_em))) < 172800`,
        [v.id, v.clienteEmail],
      );
    }
    return true;
  } catch (e) {
    console.error("Falha ao gravar venda da Appmax:", e instanceof Error ? e.message : e);
    return false;
  }
}

/* ------------------------------------------------------------------ junção */

export interface Anuncio {
  id: string;
  nome: string | null;
  conjunto: string | null;
  conjuntoId: string | null;
  campanha: string | null;
  campanhaId: string | null;
  previa: string | null;
  miniatura: string | null;
  link: string;
  situacao: string;
  erro: string | null;
}

export interface Origem {
  tem: boolean;
  ligacao: "exata" | "provavel" | null;
  fonte: string | null;
  meio: string | null;
  campanha: string | null;
  conteudo: string | null;
  termo: string | null;
  cliqueEm: string | null;
  pagina: string | null;
  entrada: string | null;
  referencia: string | null;
  primeira: Record<string, string> | null;
  fbclid: boolean;
  gclid: boolean;
  /** "google" (Google Ads), "meta" (Facebook/Instagram) ou null. */
  plataforma: "google" | "meta" | null;
  anuncio: Anuncio | null;
}

export interface VendaComOrigem extends VendaAppmax {
  origem: Origem;
}

const linkGerenciador = (id: string, conta: string | null) =>
  "https://adsmanager.facebook.com/adsmanager/manage/ads?" +
  (conta ? `act=${encodeURIComponent(conta)}&` : "") +
  `selected_ad_ids=${encodeURIComponent(id)}`;

function daLinhaVenda(l: Record<string, unknown>): VendaAppmax {
  const d = (x: unknown) => (x ? new Date(String(x)).toISOString() : null);
  return {
    id: String(l.id),
    evento: (l.evento as string) ?? null,
    status: (l.status as string) ?? null,
    paga: Boolean(l.paga),
    desfeita: Boolean(l.desfeita),
    valor: l.valor == null ? null : Number(l.valor),
    produto: (l.produto as string) ?? null,
    kit: (l.kit as string) ?? null,
    clienteNome: (l.cliente_nome as string) ?? null,
    clienteEmail: (l.cliente_email as string) ?? null,
    metodo: (l.metodo as string) ?? null,
    parcelas: l.parcelas == null ? null : Number(l.parcelas),
    utm: (l.utm as Record<string, string>) ?? {},
    trk: (l.trk as string) ?? null,
    criadaEm: d(l.criada_em),
    pagaEm: d(l.paga_em),
  };
}

/** As vendas do período, cada uma com a origem. */
export async function vendasComOrigem(de: string, ate: string): Promise<VendaComOrigem[] | null> {
  if (!bancoConfigurado()) return null;
  try {
    await garantirEsquema();
    const linhas = (await sql().query(
      `select * from vendas_appmax
        where coalesce(paga_em, criada_em) >= ($1::date)::timestamp at time zone 'America/Sao_Paulo'
          and coalesce(paga_em, criada_em) < ($2::date + 1)::timestamp at time zone 'America/Sao_Paulo'
        order by coalesce(paga_em, criada_em) desc limit 500`,
      [de, ate],
    )) as Record<string, unknown>[];
    return await completarOrigem(linhas.map(daLinhaVenda));
  } catch (e) {
    console.error("Falha ao montar a origem das vendas:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Liga cada venda ao clique e ao anúncio (o coração da tela de origem). */
async function completarOrigem(vendas: VendaAppmax[]): Promise<VendaComOrigem[]> {
  {
    const trks = vendas.map((v) => v.trk).filter(Boolean) as string[];
    const exatos = new Map<string, Record<string, unknown>>();
    if (trks.length) {
      const r = (await sql().query("select * from checkout_cliques where cid = any($1::text[])", [
        trks,
      ])) as Record<string, unknown>[];
      for (const c of r) exatos.set(String(c.cid), c);
    }

    const ids = new Set<string>();
    const saida: VendaComOrigem[] = [];
    for (const v of vendas) {
      let k: Record<string, unknown> | null = v.trk ? (exatos.get(v.trk) ?? null) : null;
      let ligacao: Origem["ligacao"] = k ? "exata" : null;
      if (!k) {
        const quando = v.pagaEm ?? v.criadaEm;
        const u = v.utm;
        const r = (await sql().query(
          `select * from checkout_cliques
            where not teste
              and criado_em between $1::timestamptz - interval '3 hours' and $1::timestamptz
              and ($2::text is null or kit = $2)
              and ($3::text is null or utm_campaign = $3)
              and ($4::text is null or utm_content = $4)
              and ($2::text is not null or $3::text is not null or $4::text is not null)
            order by criado_em desc limit 1`,
          [quando, v.kit, u.utm_campaign ?? null, u.utm_content ?? null],
        )) as Record<string, unknown>[];
        if (r[0]) {
          k = r[0];
          ligacao = "provavel";
        }
      }
      const pega = (campo: (typeof UTM)[number]) =>
        v.utm[campo] ?? (k ? ((k[campo] as string) ?? null) : null);
      const conteudo = pega("utm_content");
      const origem: Origem = {
        tem: false,
        ligacao,
        fonte: pega("utm_source"),
        meio: pega("utm_medium"),
        campanha: pega("utm_campaign"),
        conteudo,
        termo: pega("utm_term"),
        cliqueEm: k?.criado_em ? new Date(String(k.criado_em)).toISOString() : null,
        pagina: (k?.pagina as string) ?? null,
        entrada: (k?.entrada as string) ?? null,
        referencia: (k?.referencia as string) ?? null,
        primeira: (k?.primeira as Record<string, string>) ?? null,
        fbclid: Boolean(k?.fbclid),
        gclid: Boolean(k?.gclid),
        plataforma: null,
        anuncio: null,
      };
      // Sem UTM, o código de clique ainda diz de onde veio: a marcação
      // automática do Google (gclid) e o fbclid da Meta.
      if (!origem.fonte && origem.gclid) {
        origem.fonte = "google";
        origem.meio = "cpc (marcação automática)";
      } else if (!origem.fonte && origem.fbclid) {
        origem.fonte = "facebook";
        origem.meio = "paid_social (fbclid)";
      }
      const fonteMin = (origem.fonte ?? "").toLowerCase();
      origem.plataforma =
        origem.gclid || (/google|adwords/.test(fonteMin) && /cpc|ppc|paid|search|display|pmax/.test((origem.meio ?? "").toLowerCase()))
          ? "google"
          : origem.fbclid || /facebook|instagram|fb|ig|meta/.test(fonteMin)
            ? "meta"
            : null;
      origem.tem = Boolean(
        origem.fonte || origem.meio || origem.campanha || origem.conteudo || origem.entrada || origem.referencia,
      );
      saida.push({ ...v, origem });
    }

    for (const v of saida) {
      const c = v.origem.conteudo;
      if (v.origem.plataforma !== "google" && c && ID_ANUNCIO.test(c)) ids.add(c);
    }
    if (ids.size) {
      const r = (await sql().query("select * from meta_anuncios where ad_id = any($1::text[])", [
        [...ids],
      ])) as Record<string, unknown>[];
      const cache = new Map(r.map((a) => [String(a.ad_id), a]));
      for (const v of saida) {
        const id = v.origem.conteudo;
        if (!id || !ID_ANUNCIO.test(id) || v.origem.plataforma === "google") continue;
        const a = cache.get(id);
        const termo = v.origem.termo;
        const camp = v.origem.campanha;
        v.origem.anuncio = {
          id,
          nome: (a?.nome as string) ?? null,
          conjunto: (a?.conjunto as string) ?? null,
          conjuntoId: (a?.conjunto_id as string) ?? (termo && ID_ANUNCIO.test(termo) ? termo : null),
          campanha: (a?.campanha as string) ?? null,
          campanhaId: (a?.campanha_id as string) ?? (camp && ID_ANUNCIO.test(camp) ? camp : null),
          previa: (a?.previa as string) ?? null,
          miniatura: (a?.miniatura_url as string) ?? null,
          link: linkGerenciador(id, (a?.conta_id as string) ?? contaMeta()),
          situacao: (a?.situacao as string) ?? "pendente",
          erro: (a?.erro as string) ?? null,
        };
      }
    }
    return saida;
  }
}

/** Uma venda, para a página de detalhe do comprador. */
export async function vendaComOrigem(id: string): Promise<VendaComOrigem | null> {
  if (!bancoConfigurado()) return null;
  try {
    await garantirEsquema();
    const l = (await sql().query("select * from vendas_appmax where id = $1", [id])) as Record<string, unknown>[];
    if (!l[0]) return null;
    return (await completarOrigem([daLinhaVenda(l[0])]))[0] ?? null;
  } catch (e) {
    console.error("Falha ao ler a venda:", e instanceof Error ? e.message : e);
    return null;
  }
}

export interface Comprador {
  /** As outras compras do mesmo e-mail (mais nova primeiro). */
  outras: VendaAppmax[];
  /** O cadastro no mapa, quando o mesmo e-mail se cadastrou lá. */
  lead: { nome: string; celular: string | null; ufInteresse: string | null; criadoEm: string | null; vezes: number } | null;
}

/** O que mais se sabe do comprador, pelo e-mail. */
export async function comprador(email: string | null, exceto: string): Promise<Comprador> {
  if (!email || !bancoConfigurado()) return { outras: [], lead: null };
  try {
    await garantirEsquema();
    const [outras, leads] = await Promise.all([
      sql().query(
        "select * from vendas_appmax where lower(cliente_email) = lower($1) and id <> $2 order by coalesce(paga_em, criada_em) desc limit 20",
        [email, exceto],
      ) as Promise<Record<string, unknown>[]>,
      sql().query("select * from leads where lower(email) = lower($1)", [email]) as Promise<Record<string, unknown>[]>,
    ]);
    const l = leads[0];
    return {
      outras: outras.map(daLinhaVenda),
      lead: l
        ? {
            nome: String(l.nome ?? ""),
            celular: (l.celular as string) ?? null,
            ufInteresse: (l.uf_interesse as string) ?? null,
            criadoEm: l.criado_em ? new Date(String(l.criado_em)).toISOString() : null,
            vezes: Number(l.vezes ?? 1),
          }
        : null,
    };
  } catch {
    return { outras: [], lead: null };
  }
}

/** Cliques e vendas do período, para os cartões do topo. */
export async function contarCliques(de: string, ate: string): Promise<number> {
  if (!bancoConfigurado()) return 0;
  try {
    await garantirEsquema();
    const r = (await sql().query(
      `select count(*)::int as n from checkout_cliques where not teste
         and criado_em >= ($1::date)::timestamp at time zone 'America/Sao_Paulo'
         and criado_em < ($2::date + 1)::timestamp at time zone 'America/Sao_Paulo'`,
      [de, ate],
    )) as Record<string, unknown>[];
    return Number(r[0]?.n ?? 0);
  } catch {
    return 0;
  }
}

/* ------------------------------------------------------------------ Meta */

function contaMeta(): string | null {
  const id = (process.env.META_AD_ACCOUNT_ID || "").trim().replace(/^act_/, "");
  return id || null;
}

/**
 * Busca na Meta (SÓ LEITURA) os anúncios das vendas que ainda não estão no
 * cache, com erro há mais de 1 h ou com mais de 7 dias. Até 15 por vez.
 */
export async function atualizarAnuncios(): Promise<{ token: boolean; buscados: number }> {
  const tok = process.env.META_ACCESS_TOKEN?.trim();
  if (!tok || !bancoConfigurado()) return { token: Boolean(tok), buscados: 0 };
  await garantirEsquema();
  const versao = process.env.META_API_VERSAO || "v26.0";
  const linhas = (await sql().query(
    `select distinct v.utm->>'utm_content' as id from vendas_appmax v
       left join meta_anuncios m on m.ad_id = v.utm->>'utm_content'
      where v.utm->>'utm_content' ~ '^[0-9]{10,20}$'
        and coalesce(v.utm->>'utm_source', '') !~* 'google|adwords'
        and (m.ad_id is null or (m.situacao <> 'ok' and m.atualizado_em < now() - interval '1 hour')
             or m.atualizado_em < now() - interval '7 days')
     union
     select distinct c.utm_content from checkout_cliques c
       left join meta_anuncios m on m.ad_id = c.utm_content
      where c.utm_content ~ '^[0-9]{10,20}$' and c.criado_em > now() - interval '60 days'
        and not c.gclid and coalesce(c.utm_source, '') !~* 'google|adwords'
        and (m.ad_id is null or (m.situacao <> 'ok' and m.atualizado_em < now() - interval '1 hour')
             or m.atualizado_em < now() - interval '7 days')
     limit 15`,
  )) as { id: string }[];

  let n = 0;
  for (const { id } of linhas) {
    try {
      const r = await fetch(
        `https://graph.facebook.com/${versao}/${id}?fields=name,account_id,preview_shareable_link,` +
          "adset%7Bid,name%7D,campaign%7Bid,name%7D,creative%7Bthumbnail_url,image_url%7D",
        { headers: { Authorization: `Bearer ${tok}` }, signal: AbortSignal.timeout(10_000), cache: "no-store" },
      );
      const d = (await r.json().catch(() => ({}))) as {
        name?: string;
        account_id?: string;
        preview_shareable_link?: string;
        adset?: { id?: string; name?: string };
        campaign?: { id?: string; name?: string };
        creative?: { thumbnail_url?: string; image_url?: string };
        error?: { message?: string; code?: number };
      };
      if (!r.ok || d.error) {
        const msg = `Meta respondeu ${r.status}${d.error?.code ? ` (código ${d.error.code})` : ""}: ${String(d.error?.message ?? "sem detalhe").split(tok).join("***")}`;
        await sql().query(
          `insert into meta_anuncios (ad_id, situacao, erro) values ($1,'erro',$2)
           on conflict (ad_id) do update set situacao='erro', erro=excluded.erro, atualizado_em=now()`,
          [id, msg.slice(0, 300)],
        );
        continue;
      }
      // A miniatura da Meta expira: guarda uma cópia no Blob.
      let mini: string | null = null;
      const iu = d.creative?.thumbnail_url ?? d.creative?.image_url;
      if (iu && blobConfigurado()) {
        try {
          const ir = await fetch(iu, { signal: AbortSignal.timeout(10_000) });
          const tipo = ir.headers.get("content-type") ?? "";
          if (ir.ok && /^image\/(jpeg|png|webp|gif)/.test(tipo)) {
            const b = await ir.arrayBuffer();
            if (b.byteLength <= 400 * 1024) {
              mini = (
                await put(`anuncios/${id}`, b, {
                  access: "public",
                  addRandomSuffix: true,
                  contentType: tipo.split(";")[0],
                })
              ).url;
            }
          }
        } catch {
          /* sem miniatura: segue com o nome */
        }
      }
      await sql().query(
        `insert into meta_anuncios (ad_id, nome, conjunto_id, conjunto, campanha_id, campanha, conta_id,
           previa, miniatura_url, situacao, erro)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'ok',null)
         on conflict (ad_id) do update set nome=excluded.nome, conjunto_id=excluded.conjunto_id,
           conjunto=excluded.conjunto, campanha_id=excluded.campanha_id, campanha=excluded.campanha,
           conta_id=excluded.conta_id, previa=excluded.previa,
           miniatura_url=coalesce(excluded.miniatura_url, meta_anuncios.miniatura_url),
           situacao='ok', erro=null, atualizado_em=now()`,
        [
          id, limpa(d.name), limpa(d.adset?.id, 30), limpa(d.adset?.name), limpa(d.campaign?.id, 30),
          limpa(d.campaign?.name), limpa(d.account_id, 30),
          /^https:\/\//.test(d.preview_shareable_link ?? "") ? limpa(d.preview_shareable_link, 400) : null,
          mini,
        ],
      );
      n++;
    } catch (e) {
      await sql().query(
        `insert into meta_anuncios (ad_id, situacao, erro) values ($1,'erro',$2)
         on conflict (ad_id) do update set situacao='erro', erro=excluded.erro, atualizado_em=now()`,
        [id, `não consegui falar com a Meta: ${e instanceof Error ? e.message : e}`.slice(0, 300)],
      );
    }
  }
  return { token: true, buscados: n };
}
