// A página da oferta para o grupo MedLegal Dose Diária, do professor Miguel.
//
// PERSONALIZADA PARA O GRUPO, VENDIDA PELO CLUBE. As cores e o selo são os do
// grupo (azul-petróleo, traço claro, vermelho da cápsula); o produto, o
// checkout e a garantia são do Clube Forense, e a página diz isso na capa e no
// rodapé. Preço, cupom e prazo moram em oferta.ts.
//
// Os dados saem do page.tsx (os estados e a etapa de cada concurso, do
// monitor); aqui é só a página.

import Image from "next/image";
import Link from "next/link";

import Avatar from "../components/Avatar";
import EventosDeVenda from "../components/EventosDeVenda";
import Depoimentos from "../black/Depoimentos";
import { PROFESSORES } from "../black/professores";
import { PLATAFORMA, reais, reaisComCentavos } from "../black/oferta";
import {
  APROVADOS,
  TOTAL_APROVADOS,
  ordenarMural,
} from "../monitor/lib/aprovados";
import { ESTADO_POR_UF } from "../monitor/lib/estados";
import BarraDose from "./BarraDose";
import Capsula from "./Capsula";
import CopiarCupom from "./CopiarCupom";
import { BotoesDaCapa, EscolhaProvider, SecaoOferta } from "./Escolha";
import {
  CUPOM,
  DESCONTO,
  PRECO_MEDICINA_LEGAL,
  PRECO_PREPARATORIO,
  type EstadoDose,
  type Opcao,
} from "./oferta";

const MIGUEL = PROFESSORES.find((p) => p.arquivo === "miguel.png")!;
const COLEGAS = PROFESSORES.filter((p) => p !== MIGUEL);

/** Da dose ao tratamento: o que o grupo dá e o que o preparatório acrescenta. */
const PASSAGENS = [
  {
    grupo: "Um caso de Medicina Legal por dia",
    curso: "Videoaulas em sequência, com o edital inteiro",
  },
  {
    grupo: "O gabarito comentado do caso",
    curso: "Mais de 25 mil questões, com filtro por edital, e simulados",
  },
  {
    grupo: "O que a banca cobra naquele tema",
    curso:
      "eBooks, PDFs e material de todas as matérias previstas para o edital",
  },
  {
    grupo: "A discussão com os colegas no WhatsApp",
    curso: "Grupo de alunos com os três professores médicos legistas",
  },
];

const DUVIDAS = [
  {
    p: "Como uso o desconto?",
    r: `É só comprar pelo botão desta página: o cupom ${CUPOM} já entra aplicado no checkout. Se preferir, copie o código e digite na hora de pagar.`,
  },
  {
    p: "O grupo Dose Diária continua gratuito?",
    r: "Continua. O preparatório é um curso à parte, do Clube Forense, para quem quer estudar o edital completo.",
  },
  {
    p: "Qual a diferença entre o preparatório e o pacote de Medicina Legal?",
    r: "O preparatório cobre todas as matérias do edital do seu estado, com o pós-edital incluído. O pacote fica só na área médico-legal, para quem quer reforçar essa parte ou já estuda o resto por outro lugar.",
  },
  {
    p: "Ainda não sei qual concurso vou prestar. E agora?",
    r: "Escolha o preparatório geral na lista abaixo do mapa. Você estuda o pré-edital agora e escolhe o concurso do pós-edital quando ele sair.",
  },
  {
    p: "O professor Miguel dá aula no preparatório?",
    r: "Dá. Ele é um dos três professores do Clube Forense, ao lado da Dra. Erika Anjos e do Dr. João Paulo.",
  },
  {
    p: "E se eu não gostar?",
    r: "Você tem sete dias de garantia. Pediu o reembolso dentro do prazo, devolvemos tudo.",
  },
];

export default function PaginaDose({
  estados,
  geral,
  medicinaLegal,
}: {
  estados: EstadoDose[];
  geral: Opcao;
  medicinaLegal: Opcao;
}) {
  const mural = ordenarMural(
    Object.entries(APROVADOS).flatMap(([uf, a]) =>
      a.nomes.map((nome) => ({
        nome,
        uf,
        onde: a.orgao ?? ESTADO_POR_UF[uf]?.nome ?? uf,
      })),
    ),
  ).slice(0, 8);

  return (
    <EscolhaProvider
      estados={estados}
      geral={geral}
      medicinaLegal={medicinaLegal}
    >
      <div className="overflow-x-clip text-[#dcf0f5]">
        {/* ----------------------------------------------------------- capa */}
        <header id="capa" className="relative">
          <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:pb-24">
            <div className="flex items-center justify-between gap-4">
              <Image
                src="/logo-fundo-escuro.png"
                alt="Clube Forense"
                width={162}
                height={28}
                priority
                className="h-7 w-auto"
              />
              {/* No celular a foto fica abaixo da dobra: o selo sobe para cá. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/dosediaria/selo.svg"
                alt=""
                width={80}
                height={80}
                className="h-20 w-20 lg:hidden"
              />
            </div>

            <div className="mt-8 grid items-center gap-14 lg:mt-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
              <div>
                <p className="text-base font-semibold text-[#c4e6ee]">
                  Para quem está no grupo MedLegal Dose Diária
                </p>
                <h1 className="mt-4 text-balance text-[34px] font-black leading-[1.08] tracking-tight text-white sm:text-5xl">
                  Você já toma a dose diária. Agora comece o tratamento
                  completo.
                </h1>
                <p className="mt-5 max-w-xl text-lg leading-relaxed">
                  O grupo do Dr. Miguel Souza ganhou {DESCONTO} de desconto no
                  Clube Forense. Escolha o preparatório para médico legista do
                  seu estado ou só o pacote de Medicina Legal.
                </p>

                <div className="mt-8 grid max-w-md gap-3">
                  <CopiarCupom cupom={CUPOM} />
                  <BotoesDaCapa />
                  <p className="text-sm leading-relaxed text-[#c4e6ee]/80">
                    Preparatório de {reais(PRECO_PREPARATORIO.cheio)} por{" "}
                    <strong className="text-white">
                      {reaisComCentavos(PRECO_PREPARATORIO.comCupom)}
                    </strong>
                    . Medicina Legal de {reais(PRECO_MEDICINA_LEGAL.cheio)} por{" "}
                    <strong className="text-white">
                      {reaisComCentavos(PRECO_MEDICINA_LEGAL.comCupom)}
                    </strong>
                    . Valores à vista, com o desconto já no checkout.
                  </p>
                </div>
              </div>

              <div className="relative mx-auto w-full max-w-[340px]">
                <Image
                  src={`/black/professores/${MIGUEL.arquivo}`}
                  alt="Dr. Miguel Souza, médico legista e professor do Clube Forense"
                  width={424}
                  height={632}
                  priority
                  className="h-auto w-full rounded-3xl"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/dosediaria/selo.svg"
                  alt="Selo do grupo MedLegal Dose Diária"
                  width={150}
                  height={150}
                  className="absolute -left-5 -top-8 h-32 w-32 rounded-full ring-8 ring-[#072f3d] sm:-left-14 sm:h-40 sm:w-40"
                />
              </div>
            </div>
          </div>
        </header>

        {/* ------------------------------------------ da dose ao tratamento */}
        <section className="bg-[#eef7f9] text-[#12414f]">
          <div className="mx-auto w-full max-w-5xl px-4 py-16 sm:py-20">
            <h2 className="max-w-2xl text-balance text-3xl font-black leading-tight tracking-tight text-[#072f3d] sm:text-4xl">
              O caso do dia treina o olhar. A prova cobra o edital inteiro.
            </h2>
            <div className="mt-10 overflow-hidden rounded-3xl border border-[#bfdde5] bg-white">
              <div className="hidden grid-cols-2 bg-[#0b4a5e] text-base font-bold text-white sm:grid">
                <p className="px-6 py-4">No grupo, você já tem</p>
                <p className="border-l border-white/15 px-6 py-4">
                  No preparatório, você passa a ter
                </p>
              </div>
              {PASSAGENS.map((l) => (
                <div
                  key={l.grupo}
                  className="grid border-b border-[#d8eaef] last:border-0 sm:grid-cols-2"
                >
                  <p className="px-6 pt-5 leading-relaxed sm:py-5">
                    <span className="block text-sm font-semibold text-[#3f7485] sm:hidden">
                      No grupo
                    </span>
                    {l.grupo}
                  </p>
                  <p className="flex gap-3 px-6 pb-5 pt-3 font-bold leading-relaxed text-[#072f3d] sm:border-l sm:border-[#d8eaef] sm:py-5">
                    <Capsula />
                    <span>{l.curso}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------ professores */}
        <section className="bg-white text-[#12414f]">
          <div className="mx-auto w-full max-w-5xl px-4 py-16 sm:py-20">
            <h2 className="max-w-2xl text-balance text-3xl font-black leading-tight tracking-tight text-[#072f3d] sm:text-4xl">
              O professor do grupo é um dos três legistas do curso
            </h2>
            <div className="mt-8 grid gap-10 lg:grid-cols-[1.2fr_1fr]">
              <div>
                <p className="text-xl font-black text-[#072f3d]">
                  {MIGUEL.nome}
                </p>
                <p className="font-semibold text-[#3f7485]">{MIGUEL.cargo}</p>
                <p className="mt-4 leading-relaxed">{MIGUEL.texto}</p>
              </div>
              <div className="grid content-start gap-5">
                <p className="font-semibold text-[#072f3d]">
                  No preparatório, você também estuda com:
                </p>
                {COLEGAS.map((p) => (
                  <div key={p.nome} className="flex items-center gap-4">
                    <Image
                      src={`/black/professores/${p.arquivo}`}
                      alt=""
                      width={96}
                      height={96}
                      className="h-24 w-24 shrink-0 rounded-2xl object-cover object-[50%_22%]"
                    />
                    <div>
                      <p className="text-lg font-black text-[#072f3d]">
                        {p.nome}
                      </p>
                      <p className="leading-snug">{p.cargo}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* -------------------------------------------------------- aprovados */}
        <section className="bg-[#eef7f9] text-[#12414f]">
          <div className="mx-auto w-full max-w-5xl px-4 py-16 sm:py-20">
            <h2 className="max-w-2xl text-balance text-3xl font-black leading-tight tracking-tight text-[#072f3d] sm:text-4xl">
              {TOTAL_APROVADOS} aprovados nos últimos concursos para médico
              legista
            </h2>
            <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-4">
              {mural.map((a) => (
                <li key={`${a.uf}-${a.nome}`} className="text-center">
                  <span className="flex justify-center">
                    <Avatar nome={a.nome} size={88} />
                  </span>
                  <p className="mt-3 font-bold leading-tight text-[#072f3d]">
                    {a.nome}
                  </p>
                  <p className="mt-1 text-sm">{a.onde}</p>
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <Depoimentos />
            </div>
          </div>
        </section>

        {/* ----------------------------------------------- escolha e oferta */}
        <SecaoOferta />

        {/* ---------------------------------------------------------- dúvidas */}
        <section className="bg-white text-[#12414f]">
          <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:py-20">
            <h2 className="text-3xl font-black tracking-tight text-[#072f3d] sm:text-4xl">
              Dúvidas do grupo
            </h2>
            <div className="mt-8 divide-y divide-[#d8eaef] border-y border-[#d8eaef]">
              {DUVIDAS.map((f) => (
                <details
                  key={f.p}
                  className="group py-5 [&_summary::-webkit-details-marker]:hidden"
                >
                  <summary className="flex cursor-pointer items-center justify-between gap-4 text-lg font-bold text-[#072f3d]">
                    {f.p}
                    <span
                      aria-hidden
                      className="shrink-0 text-2xl leading-none text-[#c4203a] transition group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 leading-relaxed">{f.r}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <footer className="pb-32 pt-12">
          <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-5 px-4 text-center">
            <Image
              src="/logo-fundo-escuro.png"
              alt="Clube Forense"
              width={162}
              height={28}
              className="h-7 w-auto"
            />
            <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
              <Link href="/" className="hover:text-white">
                Mapa dos concursos
              </Link>
              <a href={PLATAFORMA} className="hover:text-white">
                Área do aluno
              </a>
            </div>
            <p className="max-w-xl text-sm leading-relaxed text-[#c4e6ee]/75">
              Os cursos desta página são do Clube Forense, CNPJ
              53.323.379/0001-37. Este site não faz parte do Google ou do
              Facebook, nem é endossado por eles.
            </p>
          </div>
        </footer>

        <EventosDeVenda
          produto="Clube Forense · Dose Diária"
          valor={PRECO_PREPARATORIO.comCupom}
        />
        <BarraDose />
      </div>
    </EscolhaProvider>
  );
}
