// /dosediaria: a oferta do grupo MedLegal Dose Diária, com o mapa para escolher
// o estado. A etapa de cada concurso vem do monitor, a cada visita, como em
// /preparatorio-escolha.

import { coletarParaPagina } from "../monitor/lib/coletor";
import { ESTADO_POR_UF } from "../monitor/lib/estados";
import {
  NIVEL_COR,
  NIVEL_LABEL,
  NIVEL_TINTA,
  type Nivel,
} from "../monitor/lib/tipos";
import { ITENS_CAPA_GERAL, itensDaOferta } from "../preparatorio/checklist";
import type { ConcursoPreparatorio } from "../preparatorio/concurso";
import { concursoDoEstado } from "../preparatorio/concursoDoEstado";
import { ESTADOS_PREPARATORIO, GERAL } from "../preparatorio/estados";
import { CONCURSO_AC } from "../preparatorio-ac/concurso";
import { CONCURSO_TO } from "../preparatorio-to/pagina";
import PaginaDose from "./PaginaDose";
import {
  CHECKOUT_MEDICINA_LEGAL,
  PRECO_MEDICINA_LEGAL,
  PRECO_PREPARATORIO,
  comCupomDoGrupo,
  type EstadoDose,
  type Opcao,
} from "./oferta";

export const dynamic = "force-dynamic";

const ESCRITOS_A_MAO: Record<string, ConcursoPreparatorio> = {
  AC: CONCURSO_AC,
  TO: CONCURSO_TO,
};

const PREPARATORIO_GERAL: Opcao = {
  id: "geral",
  nome: "Ainda não sei (preparatório geral)",
  titulo: "Preparatório geral",
  subtitulo: "Escolha seu edital só quando ele sair e, até lá, estude com:",
  checkout: comCupomDoGrupo(GERAL),
  preco: PRECO_PREPARATORIO,
  itensCapa: ITENS_CAPA_GERAL,
  itens: itensDaOferta(),
};

// O que o acesso do pacote libera na plataforma (conferido em 22/12/2026).
const MEDICINA_LEGAL: Opcao = {
  id: "medicina-legal",
  nome: "Só Medicina Legal",
  titulo: "Pacote Medicina Legal",
  checkout: comCupomDoGrupo(CHECKOUT_MEDICINA_LEGAL),
  preco: PRECO_MEDICINA_LEGAL,
  itens: [
    "Videoaulas de Medicina Legal",
    "Videoaulas de Toxicologia Forense e Genética Forense",
    "Videoaulas de Patologia Clínica e Laboratorial",
    "Banco de questões, flashcards e mapas mentais da plataforma",
  ],
  nota: "As videoaulas das outras matérias do edital ficam no preparatório.",
};

export default async function DoseDiariaPage() {
  const relatorio = await coletarParaPagina();

  const estados: EstadoDose[] = ESTADOS_PREPARATORIO.map((e) => {
    const nome = ESTADO_POR_UF[e.uf]?.nome ?? e.uf;
    const situacao = relatorio.estados.find((x) => x.uf === e.uf) ?? null;
    const nivel: Nivel = situacao?.nivel ?? "sem";
    // Acre e Tocantins têm a ficha escrita à mão; os outros, a do monitor.
    const concurso = ESCRITOS_A_MAO[e.uf] ?? concursoDoEstado(e, situacao, []);
    return {
      id: e.uf,
      nome,
      titulo: `Preparatório ${nome}`,
      checkout: comCupomDoGrupo(e.checkout),
      preco: PRECO_PREPARATORIO,
      // Os mesmos checklists da página /preparatorio-xx, sem cópia.
      subtitulo: concurso.oferta.subtitulo,
      itensCapa: concurso.itensCapa,
      itens: itensDaOferta(concurso),
      etapa: nivel === "sem" ? "Pré-edital" : NIVEL_LABEL[nivel],
      cor: nivel === "sem" ? "#1f6b82" : NIVEL_COR[nivel],
      tinta: nivel === "sem" ? "#eef7f9" : NIVEL_TINTA[nivel],
    };
  });

  return (
    <PaginaDose
      estados={estados}
      geral={PREPARATORIO_GERAL}
      medicinaLegal={MEDICINA_LEGAL}
    />
  );
}
