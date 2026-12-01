// O Instagram do Clube vira post do blog.
//
// O PEDIDO: toda notícia que sai no Instagram do Clube (concurso autorizado,
// vagas, edital chegando) tem que sair também no blog, sem ninguém copiar à
// mão. O robô passa de hora em hora (ver app/api/instagram), lê os posts
// novos, decide quais são notícia e escreve o post com as nossas regras de
// sempre (reescreverIA.ts): nada de número inventado, previsão continua
// previsão, recorte no cargo de médico-legista.
//
// POR QUE A IMAGEM VAI JUNTO PARA A IA. No Instagram a notícia costuma estar
// escrita na arte ("40 vagas para médico legista no ES"), e a legenda só
// comenta. Lendo só a legenda, o robô perderia justamente o número principal.
// O modelo lê as artes e devolve o texto que encontrou nelas (`transcricao`);
// é esse texto, mais a legenda, que a auditoria usa como origem — senão todo
// número que só está na arte pareceria inventado.
//
// O QUE NÃO É NOTÍCIA FICA DE FORA, E ISSO É A REGRA, NÃO A EXCEÇÃO.
// Depoimento de aluno, dica de estudo, propaganda do preparatório e aviso de
// live não viram post. O veredito de cada post fica guardado
// (instagram_vistos) para não pagar a mesma pergunta a cada hora.
//
// PUBLICA SOZINHO QUANDO A CONFERÊNCIA PASSA. O auditor (um segundo modelo)
// compara o post com a legenda e a arte; sem nenhum problema apontado, vai ao
// ar na hora. Com problema, vai para a fila de revisão do painel, com o
// motivo guardado — publicar errado é pior que publicar uma hora depois.
//
// O ACESSO. A API oficial do Instagram (Instagram API with Instagram Login)
// pede um token de longa duração da conta do Clube, que vale 60 dias. Ele
// entra uma vez pela variável INSTAGRAM_TOKEN (na Vercel) e, a partir daí, o
// próprio robô renova toda semana e guarda o novo no banco (tabela `sistema`),
// para nunca expirar sem ninguém perceber.

import { createHash } from "node:crypto";

import { put } from "@vercel/blob";

import { orgaoDaUf, aSlug } from "../../blog/lib/taxonomia";
import { blobConfigurado } from "../../lib/blob";
import { bancoConfigurado, garantirEsquema, sql } from "../../lib/db";
import { iaConfigurada, MODELOS, pedirAoClaude } from "../../lib/ia";
import { gravarDoRobo, type PostParaGravar } from "../../lib/postsRepo";
import { ESTADO_POR_UF } from "./estados";
import { extrairFatos } from "./reescrever";
import { auditarComIA, SISTEMA } from "./reescreverIA";

const API = "https://graph.instagram.com";
const VERSAO = "v22.0";

/** Onde o token renovado fica guardado (tabela `sistema`). */
const CHAVE_TOKEN = "instagram_token";

/** Renova o token quando a última renovação passou disto. */
const RENOVAR_A_CADA_DIAS = 7;

/**
 * Até quantos dias para trás o robô olha.
 *
 * Três semanas, e não um dia, para a primeira passada pegar as notícias que já
 * saíram antes de o robô existir — e para um dia de API fora do ar não fazer
 * nenhuma notícia se perder.
 */
const JANELA_DIAS = 21;

/**
 * Quantos posts novos são escritos por passada.
 *
 * Cada um leva de 30 a 60 segundos entre escrita e auditoria, e a função tem
 * cinco minutos. O que sobrar fica para a passada seguinte, uma hora depois.
 */
const POR_PASSADA = 3;

interface MidiaIG {
  id: string;
  caption?: string;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  media_url?: string;
  thumbnail_url?: string;
  permalink: string;
  timestamp: string;
  children?: { data: { media_type: string; media_url?: string; thumbnail_url?: string }[] };
}

export interface ResultadoInstagram {
  configurado: boolean;
  lidos: number;
  novos: number;
  publicados: string[];
  emRevisao: string[];
  naoNoticia: number;
  erro: string | null;
}

/* ------------------------------------------------------------------ token */

interface TokenGuardado {
  token: string;
  renovadoEm: string;
  /** Impressão (sha256) do INSTAGRAM_TOKEN de onde este token descende. */
  origem: string;
}

function impressao(t: string): string {
  return createHash("sha256").update(t).digest("hex").slice(0, 16);
}

async function tokenGuardado(): Promise<TokenGuardado | null> {
  if (!bancoConfigurado()) return null;
  try {
    await garantirEsquema();
    const linhas = (await sql().query("select valor from sistema where chave = $1", [
      CHAVE_TOKEN,
    ])) as Record<string, unknown>[];
    if (!linhas[0]) return null;
    const v = JSON.parse(String(linhas[0].valor)) as Partial<TokenGuardado>;
    return v.token
      ? { token: v.token, renovadoEm: v.renovadoEm ?? "1970-01-01", origem: v.origem ?? "" }
      : null;
  } catch {
    return null;
  }
}

async function guardarToken(t: TokenGuardado): Promise<void> {
  if (!bancoConfigurado()) return;
  await sql().query(
    `insert into sistema (chave, valor) values ($1, $2)
     on conflict (chave) do update set valor = excluded.valor, atualizado_em = now()`,
    [CHAVE_TOKEN, JSON.stringify(t)],
  );
}

/**
 * O token em uso, renovado se estiver velho.
 *
 * O guardado no banco é o mais novo e é o que vale — enquanto descender do
 * INSTAGRAM_TOKEN atual. Se alguém colar um token novo na variável, a
 * impressão muda e o novo passa a valer na hora, sem precisar mexer no banco.
 */
async function tokenEmUso(): Promise<string | null> {
  const daVariavel = process.env.INSTAGRAM_TOKEN?.trim() || null;
  if (!daVariavel) return null;
  const origem = impressao(daVariavel);
  const guardado = await tokenGuardado();

  const atual: TokenGuardado =
    guardado && guardado.origem === origem
      ? guardado
      : { token: daVariavel, renovadoEm: "1970-01-01", origem };

  const dias = (Date.now() - new Date(atual.renovadoEm).getTime()) / 86_400_000;
  if (dias < RENOVAR_A_CADA_DIAS) return atual.token;

  try {
    const r = await fetch(
      `${API}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(atual.token)}`,
      { signal: AbortSignal.timeout(15_000), cache: "no-store" },
    );
    if (r.ok) {
      const d = (await r.json()) as { access_token?: string };
      if (d.access_token) {
        await guardarToken({ token: d.access_token, renovadoEm: new Date().toISOString(), origem });
        return d.access_token;
      }
    } else {
      console.error(`instagram: renovação do token respondeu ${r.status}`);
    }
  } catch (e) {
    // Renovar é manutenção: falhou, usa o atual e tenta na próxima passada.
    console.error("instagram: falha ao renovar o token:", e instanceof Error ? e.message : e);
  }
  return atual.token;
}

/* ------------------------------------------------------------------ leitura */

async function postsRecentes(token: string): Promise<MidiaIG[]> {
  const campos =
    "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp," +
    "children{media_type,media_url,thumbnail_url}";
  const r = await fetch(
    `${API}/${VERSAO}/me/media?fields=${encodeURIComponent(campos)}&limit=25&access_token=${encodeURIComponent(token)}`,
    { signal: AbortSignal.timeout(20_000), cache: "no-store" },
  );
  if (!r.ok) {
    let detalhe = "";
    try {
      const d = (await r.json()) as { error?: { message?: string } };
      detalhe = d.error?.message ?? "";
    } catch {
      /* sem corpo */
    }
    throw new Error(`a API do Instagram respondeu ${r.status}${detalhe ? ` — ${detalhe}` : ""}`);
  }
  const d = (await r.json()) as { data?: MidiaIG[] };
  return d.data ?? [];
}

/** As imagens que a IA lê: as do carrossel, a foto, ou a capa do vídeo. Até 4. */
function imagensDe(m: MidiaIG): string[] {
  const filhos = m.children?.data ?? [];
  const urls = filhos.length
    ? filhos.map((f) => (f.media_type === "VIDEO" ? f.thumbnail_url : f.media_url))
    : [m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url];
  return urls.filter((u): u is string => Boolean(u)).slice(0, 4);
}

async function jaVistos(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const linhas = (await sql().query(
    "select id from instagram_vistos where id = any($1::text[])",
    [ids],
  )) as Record<string, unknown>[];
  return new Set(linhas.map((l) => String(l.id)));
}

async function marcarVisto(
  m: MidiaIG,
  v: { noticia: boolean; motivo: string; slug?: string | null; status?: string | null },
): Promise<void> {
  await sql().query(
    `insert into instagram_vistos (id, permalink, noticia, motivo, slug, status)
     values ($1,$2,$3,$4,$5,$6) on conflict (id) do nothing`,
    [m.id, m.permalink, v.noticia, v.motivo.slice(0, 500), v.slug ?? null, v.status ?? null],
  );
}

/* ------------------------------------------------------------------ escrita */

const INSTRUCOES_INSTAGRAM = `

---

ESTA TAREFA: o material de apuração é um post do INSTAGRAM DO PRÓPRIO CLUBE FORENSE (legenda + as artes, que vêm como imagens). Leia as imagens com atenção: o fato principal costuma estar escrito nelas.

PRIMEIRO decida se o post é NOTÍCIA de concurso: concurso autorizado, edital publicado ou previsto, banca definida, vagas, salário, datas de inscrição ou prova, resultado, nomeação — de qualquer concurso com vaga para médico-legista/perito médico-legal. NÃO é notícia: depoimento de aluno, dica ou conteúdo de estudo, aula, live, propaganda do preparatório ou de promoção, bastidores, meme, felicitação. Na dúvida, não é notícia.

Se NÃO for notícia, responda só:
{"noticia": false, "motivo": "frase curta"}

Se FOR notícia, responda só com:
{"noticia": true, "uf": "MG", "categoria": "noticia", "transcricao": "todo o texto que você leu nas imagens, na ordem", "titulo": "...", "resumo": "...", "corpo": "..."}

- uf: sigla do estado do concurso, em maiúsculas ("PF" não existe: concurso federal usa "DF" só se for a Polícia Civil do DF; para Polícia Federal use null).
- categoria: "edital" quando o post anuncia edital publicado; senão "noticia".
- transcricao: o texto das artes, fiel, sem resumir — é com ele que o seu post vai ser conferido.
- titulo, resumo e corpo: nas regras e no formato descritos acima. Só use fatos que estejam na legenda ou nas artes.`;

interface Escrito {
  noticia: boolean;
  motivo?: string;
  uf?: string | null;
  categoria?: string;
  transcricao?: string;
  titulo?: string;
  resumo?: string;
  corpo?: string;
}

function lerJson(bruto: string): Escrito | null {
  const limpo = bruto.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  try {
    return JSON.parse(limpo) as Escrito;
  } catch {
    // Às vezes vem uma frase antes do objeto: tenta o primeiro { ... } inteiro.
    const a = limpo.indexOf("{");
    const b = limpo.lastIndexOf("}");
    if (a < 0 || b <= a) return null;
    try {
      return JSON.parse(limpo.slice(a, b + 1)) as Escrito;
    } catch {
      return null;
    }
  }
}

/** Guarda a primeira arte no Blob: o link do Instagram expira em dias. */
async function guardarCapa(m: MidiaIG, url: string | undefined): Promise<string | null> {
  if (!url || !blobConfigurado()) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) return null;
    const tipo = r.headers.get("content-type") ?? "image/jpeg";
    const ext = tipo.includes("png") ? "png" : tipo.includes("webp") ? "webp" : "jpg";
    const { url: guardada } = await put(`blog/instagram-${m.id}.${ext}`, await r.arrayBuffer(), {
      access: "public",
      addRandomSuffix: true,
      contentType: tipo,
    });
    return guardada;
  } catch (e) {
    console.error("instagram: falha ao guardar a capa:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Lê um post do Instagram e, se for notícia, grava o post do blog. */
async function processar(
  m: MidiaIG,
): Promise<{ resultado: "publicado" | "revisao" | "nao-noticia" | "falhou"; slug?: string; titulo?: string }> {
  const imagens = imagensDe(m);
  const legenda = (m.caption ?? "").trim();
  const data = m.timestamp.slice(0, 10);

  const prompt = [
    `DATA DO POST NO INSTAGRAM: ${data}.`,
    `UFs válidas: ${Object.keys(ESTADO_POR_UF).join(", ")}.`,
    "Para o link do mapa, use /?uf=UF com a sigla que você escolher.",
    "",
    "LEGENDA DO POST:",
    "<<<",
    legenda.slice(0, 6000) || "(sem legenda)",
    ">>>",
    "",
    `As ${imagens.length} imagem(ns) acima são as artes do post, na ordem.`,
    "Responda só com o JSON.",
  ].join("\n");

  const r = await pedirAoClaude({
    modelo: MODELOS.escrita,
    sistema: SISTEMA + INSTRUCOES_INSTAGRAM,
    prompt,
    imagens,
    prazoMs: 90_000,
  });
  if (!r.texto) {
    console.error(`instagram: IA não respondeu para ${m.permalink}: ${r.erro}`);
    return { resultado: "falhou" };
  }
  const d = lerJson(r.texto);
  if (!d) return { resultado: "falhou" };

  if (!d.noticia) {
    await marcarVisto(m, { noticia: false, motivo: d.motivo ?? "" });
    return { resultado: "nao-noticia" };
  }
  if (!d.titulo?.trim() || !d.corpo?.trim()) return { resultado: "falhou" };

  const uf = d.uf && ESTADO_POR_UF[d.uf.toUpperCase()] ? d.uf.toUpperCase() : null;
  const post = {
    titulo: d.titulo.trim().slice(0, 200),
    resumo: (d.resumo ?? "").trim().slice(0, 400),
    corpo: d.corpo.trim(),
  };

  // A origem para a conferência: legenda + o que estava escrito nas artes.
  const origem = `${legenda}\n\n${d.transcricao ?? ""}`.trim();
  const problemas = await auditarComIA({
    texto: origem,
    ficha: null,
    fatos: extrairFatos(origem),
    post,
  });
  const status = problemas.length ? "revisao" : "publicado";

  const slug = aSlug(`${uf ?? "br"} ${data} ${post.titulo}`).slice(0, 80);
  const capaUrl = await guardarCapa(m, imagens[0]);

  const gravar: PostParaGravar = {
    slug,
    titulo: post.titulo,
    resumo: post.resumo,
    corpo:
      post.corpo +
      // Quem abre a fila de revisão precisa saber por que este não foi ao ar
      // sozinho. Comentário HTML: não aparece para o leitor.
      (problemas.length
        ? `\n\n<!-- CONFERIR ANTES DE PUBLICAR (veio do Instagram ${m.permalink}):\n` +
          problemas.map((p) => `     - ${p}`).join("\n") +
          " -->"
        : ""),
    capaUrl,
    capaCredito: null,
    uf,
    orgao: uf ? (orgaoDaUf(uf)?.slug ?? null) : null,
    categoria: d.categoria === "edital" ? "edital" : "noticia",
    origem: "robo",
    fonteNome: "Instagram do Clube Forense",
    fonteUrl: m.permalink,
    // A data do post do Instagram, para o blog contar a notícia no dia em que
    // ela saiu — e não no dia em que o robô passou.
    publicadoEm: status === "publicado" ? m.timestamp : null,
    status,
  };

  const gravou = await gravarDoRobo(gravar, status);
  await marcarVisto(m, {
    noticia: true,
    motivo: problemas.join(" | "),
    slug: gravou ? slug : null,
    status: gravou ? status : "ja-existia",
  });
  if (!gravou) return { resultado: "falhou" };
  return { resultado: status, slug, titulo: post.titulo };
}

/** A passada: lê o Instagram e transforma as notícias novas em posts. */
export async function postarDoInstagram(): Promise<ResultadoInstagram> {
  const vazio: ResultadoInstagram = {
    configurado: false,
    lidos: 0,
    novos: 0,
    publicados: [],
    emRevisao: [],
    naoNoticia: 0,
    erro: null,
  };
  if (!bancoConfigurado() || !iaConfigurada()) {
    return { ...vazio, erro: "banco ou IA sem configuração" };
  }
  const token = await tokenEmUso();
  if (!token) return { ...vazio, erro: "INSTAGRAM_TOKEN não configurado" };

  const resultado: ResultadoInstagram = { ...vazio, configurado: true };
  try {
    await garantirEsquema();
    const corte = Date.now() - JANELA_DIAS * 86_400_000;
    const midias = (await postsRecentes(token)).filter(
      (m) => new Date(m.timestamp).getTime() >= corte,
    );
    resultado.lidos = midias.length;

    const vistos = await jaVistos(midias.map((m) => m.id));
    // Do mais antigo para o mais novo: o blog fica na mesma ordem do Instagram.
    const novos = midias
      .filter((m) => !vistos.has(m.id))
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    resultado.novos = novos.length;

    for (const m of novos.slice(0, POR_PASSADA)) {
      const r = await processar(m);
      if (r.resultado === "publicado" && r.titulo) resultado.publicados.push(r.titulo);
      else if (r.resultado === "revisao" && r.titulo) resultado.emRevisao.push(r.titulo);
      else if (r.resultado === "nao-noticia") resultado.naoNoticia++;
    }
  } catch (e) {
    resultado.erro = e instanceof Error ? e.message : String(e);
  }
  return resultado;
}
