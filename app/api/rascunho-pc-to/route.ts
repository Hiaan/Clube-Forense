// ROTA TEMPORÁRIA: grava o molde do post do edital da PC-TO como rascunho.
// Chamada uma vez e removida em seguida.
import { createHash } from "node:crypto";

import { orgaoDaUf } from "../../blog/lib/taxonomia";
import { gravarPost, slugOcupado } from "../../lib/postsRepo";

export const dynamic = "force-dynamic";

const HASH = "ef58c42e1cf34cb0ac02a1aca9943365bc3b1d498dc5db2f73bc6ca96aa4399e";

export async function POST(request: Request): Promise<Response> {
  const chave = request.headers.get("x-chave") ?? "";
  if (createHash("sha256").update(chave).digest("hex") !== HASH) return new Response(null, { status: 404 });
  const slug = "concurso-pc-to-edital-perito-oficial-medicina-legal";
  if (await slugOcupado(slug)) return Response.json({ ok: true, jaExistia: true });
  const id = await gravarPost({
    slug,
    titulo: "Concurso PC-TO: edital publicado com vagas para Perito Oficial em Medicina Legal",
    resumo: "Saiu o edital da Polícia Civil do Tocantins, organizado pelo Cebraspe. Veja as vagas de Perito Oficial na área de Medicina Legal, o salário, as datas de inscrição e de prova e o que cai.",
    corpo: "## O que mudou\n\nA Polícia Civil do Tocantins publicou o edital do concurso que vai preencher 452 vagas imediatas, organizado pelo Cebraspe. É o primeiro concurso da PC-TO desde 2014, e o cargo de **Perito Oficial** tem área específica de **Medicina Legal** — a porta de entrada do médico legista no estado.\n\nO edital foi publicado no Diário Oficial do Tocantins em [PREENCHER: data de publicação]. As inscrições vão de [PREENCHER: início] a [PREENCHER: fim], no site do Cebraspe, com taxa de [PREENCHER: valor da taxa].\n\n## O que já está definido\n\n| O que | Hoje |\n|---|---|\n| Banca | Cebraspe (contrato publicado no Diário Oficial em 16/11/2026) |\n| Cargo | Perito Oficial — área Medicina Legal |\n| Vagas no concurso | 452 imediatas, sem cadastro de reserva (todos os cargos) |\n| Vagas de Perito Oficial | 60 no total; em Medicina Legal: [PREENCHER: vagas da área] |\n| Requisito | Graduação em Medicina [PREENCHER: registro no CRM / outros requisitos] |\n| Salário inicial | [PREENCHER: subsídio do edital] |\n| Inscrições | [PREENCHER: período] |\n| Taxa | [PREENCHER: valor] |\n| Prova objetiva e discursiva | [PREENCHER: data] |\n| Cidades de prova | Palmas, Araguaína e Gurupi [CONFERIR NO EDITAL] |\n\nO Clube acompanha o concurso estado a estado: a situação do Tocantins fica atualizada no mapa, em /?uf=TO.\n\n## As etapas\n\n1. Prova de conhecimentos (objetiva e discursiva)\n2. Avaliação psicológica\n3. Avaliação médica\n4. Avaliação física\n5. Investigação social\n6. Curso de formação\n\n[CONFERIR NO EDITAL: ordem, caráter eliminatório/classificatório e pesos.]\n\n## O que cai para Medicina Legal\n\n[PREENCHER: conhecimentos gerais e específicos do cargo, com o peso de cada bloco. Destacar o quanto os conhecimentos específicos valem na nota da objetiva.]\n\n## O que isso muda para quem estuda\n\nCom o edital na rua, o tempo até a prova é de [PREENCHER: semanas até a prova]. Quem já vinha estudando pelo pré-edital agora ajusta o plano ao conteúdo oficial: priorize os tópicos de Medicina Legal com maior peso, faça questões do Cebraspe (certo ou errado, com desconto por erro) e reserve tempo para treinar a discursiva.\n\n## Como se preparar\n\nO **preparatório do Clube Forense para a PC-TO** já está montado para o cargo de Perito Oficial em Medicina Legal, com professores que são médicos legistas, questões no estilo Cebraspe e o conteúdo do edital organizado por prioridade.\n\n**[Conheça o preparatório para a PC-TO](/preparatorio-to)**\n\n<!-- TEXTO INCOMPLETO. Molde preparado antes do edital (17/12/2026):\n     preencher os trechos [PREENCHER] e [CONFERIR NO EDITAL] com o edital\n     e conferir o salário antes de publicar. -->",
    capaUrl: null,
    capaCredito: null,
    uf: "TO",
    orgao: orgaoDaUf("TO")?.slug ?? null,
    categoria: "edital",
    origem: "manual",
    fonteNome: null,
    fonteUrl: null,
    status: "rascunho",
    publicadoEm: null,
  });
  return Response.json({ ok: Boolean(id), id });
}
