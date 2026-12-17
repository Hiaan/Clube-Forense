// As perguntas frequentes de um post, lidas do próprio texto.
//
// POR QUE. Busca com IA (Google, ChatGPT, Perplexity) monta a resposta com
// trechos que respondem exatamente a pergunta feita — "quantas vagas para
// médico legista na PC-TO?". Um post que traz essas perguntas, com a resposta
// logo abaixo e marcadas como FAQPage nos dados estruturados, é o que esses
// buscadores preferem citar. O Google também descarta marcação de FAQ que não
// está escrita na página: por isso ela é LIDA do texto, nunca inventada.
//
// O FORMATO no markdown do post:
//
//   ## Perguntas frequentes
//   ### Quantas vagas há para médico legista?
//   Resposta em um ou mais parágrafos.
//   ### Outra pergunta?
//   …
//
// Termina no próximo título "## " ou no fim do texto.

export interface PerguntaDoPost {
  p: string;
  r: string;
}

const TITULO = /^##\s+(perguntas frequentes|perguntas e respostas|d[uú]vidas frequentes)\s*$/i;

/** Tira a marcação markdown que não deve ir para o texto da resposta. */
function semMarcacao(t: string): string {
  return t
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function perguntasDoPost(corpo: string): PerguntaDoPost[] {
  const linhas = corpo.split("\n");
  const inicio = linhas.findIndex((l) => TITULO.test(l.trim()));
  if (inicio < 0) return [];
  const saida: PerguntaDoPost[] = [];
  let atual: { p: string; r: string[] } | null = null;
  for (const l of linhas.slice(inicio + 1)) {
    const t = l.trim();
    if (/^##\s/.test(t)) break;
    const q = t.match(/^###\s+(.+)$/);
    if (q) {
      if (atual && atual.r.join(" ").trim()) saida.push({ p: semMarcacao(atual.p), r: semMarcacao(atual.r.join(" ")) });
      atual = { p: q[1], r: [] };
    } else if (atual) {
      atual.r.push(t);
    }
  }
  if (atual && atual.r.join(" ").trim()) saida.push({ p: semMarcacao(atual.p), r: semMarcacao(atual.r.join(" ")) });
  // Pergunta ou resposta com [PREENCHER] ainda não é resposta: fica de fora.
  return saida.filter((x) => x.p && x.r && !/\[(PREENCHER|CONFERIR)/i.test(`${x.p} ${x.r}`)).slice(0, 12);
}
