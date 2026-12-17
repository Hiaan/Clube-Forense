// A lista de espera da mentoria de um estado, em dois usos:
//
// - /mentoria-to: página aberta, para o blog e os anúncios;
// - /obrigado-to: a página de obrigado da compra do preparatório do estado.
//   Cada kit na Appmax tem a sua página de obrigado, e é aqui que ela aponta —
//   por isso dá para ser personalizada por estado.
//
// O pixel da Meta já está em todas as páginas (layout); o formulário registra
// o Lead quando a inscrição é salva.

import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import BotaoWhatsApp from "../black/BotaoWhatsApp";
import FormMentoria from "../components/FormMentoria";
import { ESTADO_POR_UF } from "../monitor/lib/estados";
import { brasaoDoEstado, caminhoPreparatorio, estadoPreparatorio } from "../preparatorio/estados";

const DO = new Set(["AC", "AP", "AM", "CE", "DF", "ES", "MA", "MT", "MS", "PA", "PR", "PE", "PI", "RJ", "RN", "RS", "TO"]);
const DA = new Set(["BA", "PB"]);

/** "do Tocantins", "da Bahia", "de Minas Gerais". */
export function doEstado(uf: string): string {
  const nome = ESTADO_POR_UF[uf]?.nome ?? uf;
  return `${DO.has(uf) ? "do" : DA.has(uf) ? "da" : "de"} ${nome}`;
}

export function dadosMentoria(ufBruta: string) {
  const uf = ufBruta.toUpperCase();
  if (uf === "BR") return { uf, nomeMentoria: "Mentoria do Clube Forense", estado: null, titulo: "do seu concurso" };
  const e = estadoPreparatorio(uf);
  if (!e) return null;
  return { uf, nomeMentoria: `Mentoria ${ESTADO_POR_UF[uf]?.nome ?? uf}`, estado: e, titulo: doEstado(uf) };
}

const BENEFICIOS = [
  "Encontros semanais e ao vivo com professores que são médicos legistas",
  "Todo o edital do seu concurso, na ordem do que mais cai",
  "Correção e estratégia para a prova discursiva",
  "Grupo próximo, para tirar dúvida direto com quem já passou",
];

export default function PaginaMentoria({ uf: ufBruta, modo }: { uf: string; modo: "mentoria" | "obrigado" }) {
  const d = dadosMentoria(ufBruta);
  if (!d) notFound();
  const brasao = d.estado ? brasaoDoEstado(d.uf) : undefined;
  const obrigado = modo === "obrigado";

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

          {obrigado && (
            <div className="mt-8 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-4 text-center">
              <p className="text-lg font-black">Compra confirmada! 🎉</p>
              <p className="mt-1 text-sm text-white/70">
                O acesso ao preparatório {d.titulo} chega no seu e-mail. Confira também a caixa de spam.
              </p>
            </div>
          )}

          <div className="mt-8 text-center">
            <span className="inline-flex rounded-full border border-[#ffcd07]/30 bg-[#ffcd07]/10 px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.2em] text-[#ffcd07]">
              {obrigado ? "Mais um passo" : "Lista de espera"}
            </span>
            <h1 className="mt-5 text-[30px] font-black leading-[1.08] tracking-tight sm:text-4xl">
              {obrigado ? (
                <>
                  Você tem interesse na <span className="text-[#ffcd07]">mentoria</span> do seu preparatório?
                </>
              ) : (
                <>
                  <span className="text-[#ffcd07]">{d.nomeMentoria}</span>: entre na lista de espera
                </>
              )}
            </h1>
            <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-white/65">
              A mentoria {d.estado ? `para o concurso ${d.titulo}` : "do Clube Forense"} é o acompanhamento de perto até a
              prova. As vagas são limitadas: quem está na lista fica sabendo primeiro quando abrir.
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
            <FormMentoria uf={d.uf} nomeMentoria={d.nomeMentoria} origem={obrigado ? "obrigado" : "pagina"} />
          </div>

          {!obrigado && d.estado && (
            <p className="mt-8 text-center text-sm text-white/60">
              Ainda não tem o preparatório?{" "}
              <Link href={caminhoPreparatorio(d.uf)} className="font-bold text-[#ffcd07] hover:underline">
                Conheça o preparatório {d.titulo} →
              </Link>
            </p>
          )}
        </main>
      </div>
      <BotaoWhatsApp elevado={false} mensagem={`Olá! Quero saber da ${d.nomeMentoria}.`} />
    </div>
  );
}
