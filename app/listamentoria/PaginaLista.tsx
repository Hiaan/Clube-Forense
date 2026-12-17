// /listamentoria: "Você tem interesse na mentoria?" — a lista de espera da
// mentoria, numa página só. A pessoa escolhe o concurso no formulário; quem
// chega de um post do estado (?uf=to) já vem com o estado marcado e o brasão
// dele ao fundo. O pixel da Meta está em todas as páginas (layout) e o
// formulário registra o Lead quando a inscrição é salva.

import Image from "next/image";
import Link from "next/link";

import BotaoWhatsApp from "../black/BotaoWhatsApp";
import FormMentoria, { type OpcaoEstado } from "../components/FormMentoria";
import { ESTADO_POR_UF } from "../monitor/lib/estados";
import { ESTADOS_PREPARATORIO, brasaoDoEstado, caminhoPreparatorio, estadoPreparatorio } from "../preparatorio/estados";

const BENEFICIOS = [
  "Encontros semanais e ao vivo com professores que são médicos legistas",
  "Todo o edital do seu concurso, na ordem do que mais cai",
  "Correção e estratégia para a prova discursiva",
  "Grupo próximo, para tirar dúvida direto com quem já passou",
];

export default function PaginaLista({ ufInicial }: { ufInicial: string | null }) {
  const uf = ufInicial && estadoPreparatorio(ufInicial) ? ufInicial.toUpperCase() : null;
  const nomeUf = uf ? (ESTADO_POR_UF[uf]?.nome ?? uf) : null;
  const brasao = uf ? brasaoDoEstado(uf) : undefined;
  const opcoes: OpcaoEstado[] = [
    ...ESTADOS_PREPARATORIO.map((e) => ({ uf: e.uf, nome: ESTADO_POR_UF[e.uf]?.nome ?? e.uf }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    { uf: "BR", nome: "Ainda não decidi o concurso" },
  ];

  return (
    <div className="min-h-screen overflow-x-clip bg-[#0b0b0d] text-white">
      <div className="relative">
        <div className="pointer-events-none absolute left-1/2 top-0 h-[480px] w-[860px] -translate-x-1/2 rounded-full bg-[#ffcd07]/10 blur-[130px]" />
        {brasao && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={brasao} alt="" aria-hidden className="pointer-events-none absolute -right-10 top-10 w-[300px] opacity-[0.07] sm:w-[380px]" />
        )}
        <main className="relative mx-auto w-full max-w-xl px-4 pb-20 pt-8">
          <Image src="/logo-fundo-escuro.png" alt="Clube Forense" width={162} height={28} priority className="mx-auto h-7 w-auto" />

          <div className="mt-8 text-center">
            <span className="inline-flex rounded-full border border-[#ffcd07]/30 bg-[#ffcd07]/10 px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.2em] text-[#ffcd07]">
              Lista de espera
            </span>
            <h1 className="mt-5 text-[30px] font-black leading-[1.08] tracking-tight sm:text-4xl">
              Você tem interesse na <span className="text-[#ffcd07]">mentoria</span>
              {nomeUf ? ` para o concurso ${nomeUf === "Distrito Federal" ? "do" : ""}` : ""}
              {nomeUf ? <span className="text-[#ffcd07]"> {nomeUf}</span> : ""}?
            </h1>
            <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-white/65">
              A mentoria é o acompanhamento de perto até a prova, com os professores do Clube Forense. As vagas
              são limitadas: quem está na lista fica sabendo primeiro quando abrir.
            </p>
          </div>

          <ul className="mt-7 space-y-2.5">
            {BENEFICIOS.map((b) => (
              <li key={b} className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white/85">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#ffcd07] text-[10px] font-black text-gray-900">✓</span>
                {b}
              </li>
            ))}
          </ul>

          <div className="mt-8 rounded-3xl border-2 border-[#ffcd07] bg-gradient-to-b from-[#1d1a10] to-[#0b0b0d] p-6">
            <p className="mb-4 text-center text-sm font-bold text-white/80">Deixe seu contato:</p>
            <FormMentoria ufInicial={uf ?? ""} opcoes={opcoes} />
          </div>

          {uf && (
            <p className="mt-8 text-center text-sm text-white/60">
              Ainda não tem o preparatório?{" "}
              <Link href={caminhoPreparatorio(uf)} className="font-bold text-[#ffcd07] hover:underline">
                Conheça o preparatório para {nomeUf} →
              </Link>
            </p>
          )}
        </main>
      </div>
      <BotaoWhatsApp elevado={false} mensagem="Olá! Quero saber da mentoria do Clube Forense." />
    </div>
  );
}
