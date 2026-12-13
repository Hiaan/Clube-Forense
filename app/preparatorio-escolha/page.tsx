// /preparatorio-escolha: o mapa para escolher o preparatório do seu concurso.
//
// Quem já sabe o concurso clica no estado e cai na página dele
// (/preparatorio-xx), com o link de compra daquele estado. Quem ainda não sabe
// vai para o preparatório geral. As cores são as do mapa dos concursos — a
// etapa de cada estado vem do monitor. Desde 01/12/2026 sem a Black: preço
// cheio, sem contador.

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import BotaoWhatsApp from "../black/BotaoWhatsApp";
import { reais, reaisComCentavos } from "../black/oferta";
import DadosEstruturados from "../components/DadosEstruturados";
import EventosDeVenda from "../components/EventosDeVenda";
import { grafo } from "../lib/schema";
import { TOTAL_APROVADOS } from "../monitor/lib/aprovados";
import { coletarParaPagina } from "../monitor/lib/coletor";
import { NIVEL_COR, NIVEL_LABEL, NIVEL_TINTA, type Nivel } from "../monitor/lib/tipos";
import {
  ESTADOS_PREPARATORIO,
  caminhoPreparatorio,
} from "../preparatorio/estados";
import { PARCELA, PARCELAS, PRECO_CHEIO } from "../preparatorio/oferta";
import MapaEscolha, { type EstadoNoMapa } from "./MapaEscolha";

// A etapa de cada estado vem do monitor, a cada visita.
export const dynamic = "force-dynamic";

const SITE = "https://mapa.clubeforense.com.br";

export const metadata: Metadata = {
  title: "Escolha o seu concurso de médico legista — preparatório por estado | Clube Forense",
  description: "Clique no estado do seu concurso e veja o preparatório de médico legista dele, com professores que são médicos legistas e o método de mais de 240 aprovados.",
  alternates: { canonical: "/preparatorio-escolha" },
  openGraph: {
    title: "Qual concurso de médico legista você vai prestar?",
    description: "Escolha o estado no mapa e veja o preparatório de médico legista do seu concurso.",
    type: "website",
    images: ["/preparatorio/opengraph-image.jpg"],
  },
  robots: { index: true, follow: true },
};

/** Etapas em que o concurso está andando: o estado ganha destaque na lista. */
const QUENTES: Nivel[] = ["edital", "banca", "comissao", "autorizado"];

export default async function PreparatorioEscolhaPage() {
  const relatorio = await coletarParaPagina();

  const estados: EstadoNoMapa[] = ESTADOS_PREPARATORIO.map((e) => {
    const s = relatorio.estados.find((x) => x.uf === e.uf);
    const nivel: Nivel = s?.nivel ?? "sem";
    return {
      uf: e.uf,
      nome: s?.nome ?? e.uf,
      etapa: nivel === "sem" ? "Pré-edital" : NIVEL_LABEL[nivel],
      cor: nivel === "sem" ? "#3a342e" : NIVEL_COR[nivel],
      tinta: nivel === "sem" ? "#b8afa5" : NIVEL_TINTA[nivel],
      href: caminhoPreparatorio(e.uf),
      quente: QUENTES.includes(nivel),
    };
  });

  return (
    <div className="min-h-screen overflow-x-clip bg-[#0b0b0d] text-white">
      <DadosEstruturados
        json={grafo({
          "@type": "ItemList",
          name: "Preparatórios para médico legista por estado — Clube Forense",
          itemListElement: estados.map((e, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: `Preparatório ${e.nome}`,
            url: `${SITE}${e.href}`,
          })),
        })}
      />

      <div className="relative">
        <div className="pointer-events-none absolute left-1/2 top-0 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-[#ffcd07]/10 blur-[130px]" />

        <section className="relative mx-auto w-full max-w-6xl px-4 pb-16 pt-8">
          <Image
            src="/logo-fundo-escuro.png"
            alt="Clube Forense"
            width={162}
            height={28}
            priority
            className="mx-auto h-7 w-auto lg:mx-0"
          />

          <div className="mt-8 text-center lg:text-left">
            <span className="badge-pulse inline-flex rounded-full border border-[#ffcd07]/30 bg-[#ffcd07]/10 px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.2em] text-[#ffcd07]">
              Escolha o seu concurso
            </span>
            <h1 className="mt-5 text-[30px] font-black leading-[1.08] tracking-tight sm:text-5xl">
              Qual concurso de{" "}
              <span className="text-[#ffcd07]">médico legista</span> você vai
              prestar?
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-white/65 lg:mx-0">
              Clique no estado e veja o preparatório dele, com professores que
              já são médicos legistas e o método de mais de{" "}
              {Math.floor(TOTAL_APROVADOS / 10) * 10} aprovados.
            </p>
          </div>

          <div className="mt-10 grid items-start gap-10 lg:grid-cols-[1.15fr_1fr]">
            <MapaEscolha estados={estados} />

            <div className="space-y-5 lg:sticky lg:top-6">
              {/* Preparatório do estado */}
              <div className="rounded-3xl border-2 border-[#ffcd07] bg-gradient-to-b from-[#1d1a10] to-[#0b0b0d] p-6 shadow-[0_30px_80px_-30px_rgba(255,205,7,0.45)]">
                <p className="text-xs font-black uppercase tracking-[0.2em] text-[#ffcd07]">
                  preparatório do seu concurso
                </p>
                <p className="mt-3 text-base font-semibold text-white/60">
                  {PARCELAS}x de
                </p>
                <p className="text-5xl font-black tracking-tight">
                  {reaisComCentavos(PARCELA.cheio)}
                </p>
                <p className="mt-1 text-sm text-white/60">
                  ou {reais(PRECO_CHEIO)} à vista · garantia de 7 dias
                </p>
                <p className="mt-4 text-sm leading-relaxed text-white/70">
                  Clique no seu estado no mapa: a página dele traz o
                  concurso, os nossos aprovados de lá e o link de compra
                  certo para o seu edital.
                </p>
              </div>

              {/* Ainda sem concurso definido */}
              <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
                <p className="text-xs font-black uppercase tracking-[0.2em] text-[#ffcd07]">
                  ainda não sabe qual concurso?
                </p>
                <p className="mt-2 text-xl font-black leading-tight">
                  Comece pelo preparatório geral e escolha o edital quando ele
                  sair
                </p>
                <Link
                  href="/preparatorio"
                  className="mt-5 block rounded-2xl bg-[#ffcd07] px-6 py-4 text-center text-base font-black uppercase tracking-wide text-gray-900 transition hover:brightness-110"
                >
                  Ver o preparatório geral
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>

      <footer className="border-t border-white/10 py-8 pb-24 text-center text-xs text-white/35">
        © {new Date().getFullYear()} Clube Forense · CNPJ 53.323.379/0001-37
      </footer>

      {/* No celular o mapa e a lista ocupam a tela: a barra fixa lembra o
          preço e leva quem ainda não escolheu ao preparatório geral. */}
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-[#0b0b0d]/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-md items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">
              Toque no seu estado no mapa
            </p>
            <p className="truncate text-sm font-bold text-white">
              {PARCELAS}x de{" "}
              <span className="text-[#ffcd07]">{reaisComCentavos(PARCELA.cheio)}</span>
            </p>
          </div>
          <Link
            href="/preparatorio"
            className="shrink-0 rounded-xl bg-[#ffcd07] px-4 py-3 text-sm font-black uppercase text-gray-900"
          >
            Sem edital ainda
          </Link>
        </div>
      </div>

      <EventosDeVenda produto="Preparatórios — escolha do estado" valor={PRECO_CHEIO} />
      <BotaoWhatsApp
        elevado
        mensagem="Olá! Quero ajuda para escolher o preparatório do meu concurso."
      />
    </div>
  );
}
