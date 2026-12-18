// O preparatório da PC-TO, como dado para a PaginaPreparatorio.

import type { ConcursoPreparatorio } from "../preparatorio/concurso";
import { brasaoDoEstado } from "../preparatorio/estados";
import { DADOS_TO } from "./dados";
import SecaoConcursoTO from "./SecaoConcursoTO";

export const CONCURSO_TO: ConcursoPreparatorio = {
  estado: "Tocantins",
  doEstado: "do Tocantins",
  brasao: brasaoDoEstado("TO"),
  slug: "preparatorio-to",
  sigla: DADOS_TO.sigla,
  orgao: DADOS_TO.orgao,
  cargo: "Médico Legista",
  checkout: DADOS_TO.checkout,
  selo: `Edital publicado · prova em ${DADOS_TO.provaEm}`,
  faixa: `PC-TO · edital publicado · banca ${DADOS_TO.banca} · prova em ${DADOS_TO.provaEm} · médico legista`,
  itensCapa: [
    "Aulas gravadas de Medicina Legal com base nos últimos concursos",
    "eBooks das matérias",
    "Mapas mentais exclusivos (resumos ilustrados)",
    "Banco de questões de concursos anteriores",
    "Suporte dedicado ao aluno",
    "Grupo com professores e alunos para tirar dúvidas",
    "…e muito mais!",
  ],
  ficha: {
    nota: `edital publicado em ${DADOS_TO.editalEm}`,
    titulo: "O concurso da PC-TO para médico legista",
    texto:
      "O edital saiu. Estes são os dados oficiais do cargo de Perito Oficial em Medicina Legal, e é com eles que o seu plano de estudo fecha até a prova.",
    conteudo: <SecaoConcursoTO />,
    botao: "Quero me preparar para a PC-TO",
  },
  urgencia: {
    titulo: (
      <>
        Edital publicado: a prova é em {DADOS_TO.provaEm}.{" "}
        <span className="text-[#ffcd07]">Cada semana conta</span>
      </>
    ),
    texto:
      "São cerca de 17 semanas entre o edital e a prova. Com o nosso material, você estuda a Medicina Legal que vale mais de 70% da nota, na ordem do que mais cai, e treina a discursiva com quem é médico legista.",
  },
  paraQuem: [
    "Vão prestar o concurso da PC-TO para médico legista",
    "Desejam estudar com professores que já são médicos legistas, com uma metodologia validada",
    "Querem usar bem as semanas até a prova e chegar na frente da concorrência",
    "Desejam estabilidade, remuneração inicial de R$ 17,6 mil e a carreira policial",
    "Querem continuar preparados para os próximos concursos de legista do país",
  ],
  oferta: {
    subtitulo: "Tudo o que você leva para estudar para a PC-TO:",
    primeiroItem:
      "Material completo para o edital da PC-TO: o pré-edital e o pós-edital, sem custo extra",
    quadro: "preparatório PC-TO · médico legista",
  },
  schema: {
    nome: "Preparatório para Médico Legista da Polícia Civil do Tocantins (PC-TO) — Clube Forense",
    descricao: `Preparatório para o concurso de médico legista (perito oficial) da PC-TO, com edital publicado pela ${DADOS_TO.banca} e prova em ${DADOS_TO.provaEm}: Medicina Legal com professores que são médicos legistas, material pré-edital com base nos últimos concursos, eBooks, mapas mentais e banco de questões.`,
    assuntos: ["Medicina Legal", "Concurso PC-TO", "Médico legista", "Cebraspe"],
  },
  produto: "Preparatório PC-TO",
  faq: [
    {
      p: "O edital da PC-TO para médico legista já saiu?",
      r: `Sim. O edital do ${DADOS_TO.banca} saiu em ${DADOS_TO.editalEm}: inscrições de ${DADOS_TO.inscricoes}, taxa de ${DADOS_TO.taxa}, provas em ${DADOS_TO.provaEm} e remuneração inicial de R$ 17.694,68 para o perito oficial.`,
    },
  ],
};
