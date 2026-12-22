// O checklist do que vem no preparatório, num lugar só: a seção de oferta das
// páginas /preparatorio e /preparatorio-xx e a página do grupo Dose Diária
// (/dosediaria) leem daqui. Mudou um item, muda em todas.

import type { ConcursoPreparatorio } from "./concurso";

/** Os itens da capa do preparatório geral (cada estado tem os seus em `itensCapa`). */
export const ITENS_CAPA_GERAL = [
  "Material pré-edital e atualização gratuita pós-edital",
  "Professores médicos-legistas e +240 alunos aprovados",
  "Aulas, questões, eBooks, mapas mentais e grupo com os professores",
];

/** O checklist da oferta: o do concurso, ou o geral quando não há um. */
export function itensDaOferta(c?: Pick<ConcursoPreparatorio, "oferta">): string[] {
  return [
    c?.oferta.primeiroItem ??
      "Material pré-edital completo, com base nas principais matérias do último concurso",
    "Acesso ao grupo de professores (médicos legistas) e alunos",
    "Banco de questões exclusivo, com mais de 25 mil questões e filtro por edital",
    "eBooks, PDFs e material de todas as matérias previstas para o edital",
    "Suporte pós-prova, com auxílio na criação de recursos",
    "Bônus: resumos ilustrados (mapas mentais), minigames, questões impressas comentadas e muito mais",
    "Acesso garantido por 1 ano, ou até a sua prova, se ela for depois disso",
    c
      ? "Pós-edital gratuito incluído"
      : "Pós-edital gratuito incluído, do concurso da sua escolha",
    "Garantia incondicional de 7 dias",
  ];
}
