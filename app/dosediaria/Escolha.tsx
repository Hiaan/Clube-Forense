"use client";

// A escolha do grupo: o preparatório de um estado (no mapa, como em
// /preparatorio-escolha) ou só o pacote de Medicina Legal. Aqui o mapa não leva
// a outra página: ele troca o preço e o link de compra na própria oferta, para
// o cupom do grupo ir junto.
//
// O que foi escolhido mora no EscolhaProvider porque três lugares usam: os
// botões da capa, a seção da oferta e a barra do rodapé.

import { createContext, useContext, useState, type ReactNode } from "react";

import { reais, reaisComCentavos } from "../black/oferta";
import {
  MAPA_CENTROIDES,
  MAPA_PATHS,
  MAPA_VIEWBOX,
} from "../components/mapaBrasilPaths";
import Capsula from "./Capsula";
import CopiarCupom from "./CopiarCupom";
import {
  CUPOM,
  DESCONTO,
  PRAZO,
  PRECO_MEDICINA_LEGAL,
  PRECO_PREPARATORIO,
  type EstadoDose,
  type Opcao,
} from "./oferta";

type Modo = "preparatorio" | "medicina-legal";

interface Escolha {
  estados: EstadoDose[];
  geral: Opcao;
  modo: Modo;
  setModo: (m: Modo) => void;
  /** A UF ou "geral"; vazio enquanto a pessoa não escolheu. */
  concurso: string;
  setConcurso: (id: string) => void;
  /** O produto que o botão vende agora; `null` = falta escolher o estado. */
  opcao: Opcao | null;
}

const Contexto = createContext<Escolha | null>(null);

export function useEscolha(): Escolha {
  const e = useContext(Contexto);
  if (!e) throw new Error("useEscolha fora do EscolhaProvider");
  return e;
}

export function EscolhaProvider({
  estados,
  geral,
  medicinaLegal,
  children,
}: {
  estados: EstadoDose[];
  geral: Opcao;
  medicinaLegal: Opcao;
  children: ReactNode;
}) {
  const [modo, setModo] = useState<Modo>("preparatorio");
  const [concurso, setConcurso] = useState("");
  const opcao =
    modo === "medicina-legal"
      ? medicinaLegal
      : concurso === "geral"
        ? geral
        : (estados.find((e) => e.id === concurso) ?? null);

  return (
    <Contexto.Provider
      value={{ estados, geral, modo, setModo, concurso, setConcurso, opcao }}
    >
      {children}
    </Contexto.Provider>
  );
}

/** Os dois caminhos da capa: descem até a oferta já no caminho certo. */
export function BotoesDaCapa() {
  const { setModo } = useEscolha();
  return (
    <>
      <a
        href="#oferta"
        onClick={() => setModo("preparatorio")}
        className="block w-full rounded-2xl bg-[#c4203a] px-6 py-5 text-center text-lg font-black text-white transition hover:bg-[#d92f49]"
      >
        Escolher o meu estado
      </a>
      <a
        href="#oferta"
        onClick={() => setModo("medicina-legal")}
        className="block w-full rounded-2xl border-2 border-[#c4e6ee]/50 px-6 py-4 text-center text-lg font-bold text-white transition hover:border-[#c4e6ee]"
      >
        Quero só Medicina Legal
      </a>
    </>
  );
}

/** Estados pequenos demais para a sigla caber dentro. */
const SEM_SIGLA = new Set(["DF", "SE", "AL", "RJ", "ES", "RN", "PB"]);

function Mapa() {
  const { estados, geral, concurso, setConcurso } = useEscolha();
  const [foco, setFoco] = useState<string | null>(null);
  const porId = new Map(estados.map((e) => [e.id, e]));
  const emFoco = porId.get(foco ?? concurso);
  const etapas = [...new Map(estados.map((e) => [e.etapa, e.cor]))];

  return (
    <div id="mapa" className="scroll-mt-4">
      {/* Clicar no desenho é o atalho; quem usa teclado ou leitor de tela
          escolhe na lista logo abaixo, que faz o mesmo. */}
      <svg viewBox={MAPA_VIEWBOX} className="h-auto w-full" aria-hidden>
        {estados.map((e) => (
          <path
            key={e.id}
            d={MAPA_PATHS[e.id]}
            data-uf={e.id}
            fill={e.id === concurso ? "#ffffff" : e.cor}
            stroke="#0b4a5e"
            strokeWidth={2.5}
            className="cursor-pointer transition-[filter] hover:brightness-110"
            onClick={() => setConcurso(e.id)}
            onMouseEnter={() => setFoco(e.id)}
            onMouseLeave={() => setFoco(null)}
          />
        ))}
        {concurso && MAPA_PATHS[concurso] && (
          <path
            d={MAPA_PATHS[concurso]}
            fill="none"
            stroke="#c4203a"
            strokeWidth={7}
            strokeLinejoin="round"
            pointerEvents="none"
          />
        )}
        {estados
          .filter((e) => !SEM_SIGLA.has(e.id))
          .map((e) => (
            <text
              key={e.id}
              x={MAPA_CENTROIDES[e.id][0]}
              y={MAPA_CENTROIDES[e.id][1]}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={24}
              fontWeight={800}
              fill={e.id === concurso ? "#072f3d" : e.tinta}
              pointerEvents="none"
              style={{ userSelect: "none" }}
            >
              {e.id}
            </text>
          ))}
      </svg>

      <p className="mt-3 min-h-7 text-lg font-bold text-white">
        {emFoco
          ? `${emFoco.nome}: ${emFoco.etapa.toLowerCase()}`
          : concurso === "geral"
            ? "Preparatório geral, para qualquer estado"
            : "Toque no estado do seu concurso"}
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-[#c4e6ee]">
        {etapas.map(([etapa, cor]) => (
          <li key={etapa} className="flex items-center gap-2">
            <span
              className="h-3 w-3 rounded-full"
              style={{ background: cor }}
            />
            {etapa}
          </li>
        ))}
      </ul>

      <label className="mt-6 block">
        <span className="block text-sm font-semibold text-[#c4e6ee]">
          Ou escolha pelo nome
        </span>
        <select
          value={concurso}
          onChange={(ev) => {
            // No celular o toque no mapa deixa o foco no estado: a lista solta.
            setFoco(null);
            setConcurso(ev.target.value);
          }}
          className="mt-2 w-full rounded-2xl border-2 border-[#c4e6ee]/40 bg-[#062733] px-4 py-4 text-lg font-bold text-white focus:border-white focus:outline-none"
        >
          <option value="" disabled>
            Estado do concurso
          </option>
          <option value={geral.id}>{geral.nome}</option>
          {[...estados]
            .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
        </select>
      </label>
    </div>
  );
}

function ListaDeItens({ itens }: { itens: string[] }) {
  return (
    <>
      {itens.map((t) => (
        <li key={t} className="flex gap-3 text-[#c4e6ee]">
          <Capsula />
          <span className="leading-relaxed text-white">{t}</span>
        </li>
      ))}
    </>
  );
}

/** A receita: papel claro, como a que se leva à farmácia. */
function Receita() {
  const { modo, opcao } = useEscolha();
  const preco =
    opcao?.preco ??
    (modo === "medicina-legal" ? PRECO_MEDICINA_LEGAL : PRECO_PREPARATORIO);

  return (
    <div className="rounded-3xl bg-white p-6 text-[#12414f] sm:p-8 lg:sticky lg:top-6">
      <div className="flex items-center gap-4 border-b border-[#d8eaef] pb-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/dosediaria/selo.svg"
          alt=""
          width={64}
          height={64}
          className="h-16 w-16 shrink-0"
        />
        <div aria-live="polite">
          <p className="text-xl font-black leading-tight text-[#072f3d]">
            {opcao?.titulo ?? "Preparatório do seu estado"}
          </p>
          <p className="mt-1 text-sm">
            {PRAZO
              ? `Oferta do grupo, válida até ${PRAZO}`
              : `${DESCONTO} com o cupom ${CUPOM}`}
          </p>
        </div>
      </div>

      <p className="mt-6">
        De <s>{reais(preco.cheio)}</s> por {preco.parcelas}x de
      </p>
      <p className="text-5xl font-black tracking-tight text-[#072f3d] sm:text-6xl">
        {reaisComCentavos(preco.parcela)}
      </p>
      <p className="mt-2 text-lg">
        ou{" "}
        <strong className="text-[#072f3d]">
          {reaisComCentavos(preco.comCupom)}
        </strong>{" "}
        à vista
      </p>
      <p className="mt-1 font-bold text-[#a3172d]">
        Você economiza {reaisComCentavos(preco.cheio - preco.comCupom)}
      </p>

      <div className="mt-6 grid gap-3">
        {opcao ? (
          <a
            href={opcao.checkout}
            data-valor={preco.comCupom}
            target="_blank"
            rel="noopener noreferrer"
            className="block w-full rounded-2xl bg-[#c4203a] px-6 py-5 text-center text-lg font-black text-white transition hover:bg-[#d92f49]"
          >
            Comprar com {DESCONTO} de desconto
          </a>
        ) : (
          <a
            href="#mapa"
            className="block w-full rounded-2xl border-2 border-[#c4203a] px-6 py-5 text-center text-lg font-black text-[#a3172d] transition hover:bg-[#fdf1f3]"
          >
            Escolha o estado para comprar
          </a>
        )}
        <CopiarCupom cupom={CUPOM} />
      </div>
      <p className="mt-5 text-sm leading-relaxed">
        Pagamento pela Appmax, no cartão ou no Pix. Garantia de 7 dias: se não
        gostar, devolvemos todo o seu dinheiro.
      </p>
    </div>
  );
}

const CAMINHOS: { modo: Modo; nome: string; resumo: string }[] = [
  {
    modo: "preparatorio",
    nome: "Preparatório do meu estado",
    resumo: `O edital completo, ${PRECO_PREPARATORIO.parcelas}x de ${reaisComCentavos(PRECO_PREPARATORIO.parcela)}`,
  },
  {
    modo: "medicina-legal",
    nome: "Só Medicina Legal",
    resumo: `O pacote da matéria, ${PRECO_MEDICINA_LEGAL.parcelas}x de ${reaisComCentavos(PRECO_MEDICINA_LEGAL.parcela)}`,
  },
];

export function SecaoOferta() {
  const { modo, setModo, opcao, geral } = useEscolha();
  const { itens, itensCapa = [] } = opcao ?? geral;
  const doPreparatorio = modo === "preparatorio";

  return (
    <section id="oferta" className="scroll-mt-0 bg-[#0b4a5e]">
      <div className="mx-auto w-full max-w-5xl px-4 py-16 sm:py-20">
        <h2 className="max-w-2xl text-balance text-3xl font-black leading-tight tracking-tight text-white sm:text-4xl">
          O que você vai estudar com o desconto do grupo?
        </h2>

        <fieldset className="mt-8 grid gap-3 sm:grid-cols-2">
          <legend className="sr-only">Escolha o curso</legend>
          {CAMINHOS.map((c) => (
            <label
              key={c.modo}
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-5 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-white ${
                modo === c.modo
                  ? "border-white bg-[#072f3d]"
                  : "border-[#c4e6ee]/30 hover:border-[#c4e6ee]/70"
              }`}
            >
              <input
                type="radio"
                name="caminho"
                value={c.modo}
                checked={modo === c.modo}
                onChange={() => setModo(c.modo)}
                className="mt-1 h-5 w-5 shrink-0 accent-[#c4203a]"
              />
              <span>
                <span className="block text-lg font-black leading-tight text-white">
                  {c.nome}
                </span>
                <span className="mt-1 block text-[#c4e6ee]">{c.resumo}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <div className="mt-10 grid items-start gap-10 lg:grid-cols-2 lg:gap-14">
          {doPreparatorio ? (
            <Mapa />
          ) : (
            <div>
              <h3 className="text-2xl font-black text-white">
                O que vem no pacote de Medicina Legal
              </h3>
              <ul className="mt-5 grid gap-4">
                <ListaDeItens itens={itens} />
              </ul>
              {opcao?.nota && (
                <p className="mt-6 leading-relaxed text-[#c4e6ee]">
                  {opcao.nota}
                </p>
              )}
            </div>
          )}
          <Receita />
        </div>

        {doPreparatorio && (
          <div className="mt-14 border-t border-[#c4e6ee]/20 pt-10">
            <h3 className="text-2xl font-black text-white">
              {opcao?.titulo ?? "O que vem no preparatório"}
            </h3>
            <div className="mt-8 grid gap-x-14 gap-y-10 lg:grid-cols-2">
              <div>
                <p className="text-lg font-bold text-white">
                  Para a sua preparação
                </p>
                <ul className="mt-5 grid gap-4">
                  <ListaDeItens itens={itensCapa} />
                </ul>
              </div>
              <div>
                <p className="text-lg font-bold text-white">
                  {opcao?.subtitulo ?? geral.subtitulo}
                </p>
                <ul className="mt-5 grid gap-4">
                  <ListaDeItens itens={itens} />
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
