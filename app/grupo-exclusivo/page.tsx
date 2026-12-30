// /grupo-exclusivo: a entrada do grupo gratuito do WhatsApp, só para médicos e
// estudantes de medicina. Refaz a página do Wix (www…/grupoexclusivo), que
// falava só do edital do Distrito Federal.

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import BotaoWhatsApp from "../black/BotaoWhatsApp";
import { PROFESSORES } from "../black/professores";
import { ESTADOS } from "../monitor/lib/estados";
import FormGrupo from "./FormGrupo";

export const metadata: Metadata = {
  title: "Grupo exclusivo para médicos | Clube Forense",
  description:
    "Grupo gratuito no WhatsApp para médicos e estudantes de medicina que querem ser médicos legistas: notícias dos concursos, conteúdos e lives com professores que já são legistas.",
  alternates: { canonical: "/grupo-exclusivo" },
};

const VANTAGENS = [
  ["Aprenda com médicos legistas", "Os professores do Clube já exercem o cargo que você quer."],
  ["Informação em primeira mão", "Edital, banca e autorização de concurso assim que saem."],
  ["Conteúdo exclusivo", "Materiais gratuitos de Medicina Legal e avisos das lives."],
  ["Vagas limitadas", "Só médicos e estudantes de medicina entram."],
];

export default function GrupoExclusivoPage() {
  const ufs = ESTADOS.map((e) => ({ uf: e.uf, nome: e.nome })).sort((a, b) => a.uf.localeCompare(b.uf));
  return (
    <div className="min-h-screen overflow-x-clip bg-[#0b0b0d] text-white">
      <div className="relative">
        <div className="pointer-events-none absolute left-1/2 top-0 h-[480px] w-[900px] -translate-x-1/2 rounded-full bg-[#ffcd07]/10 blur-[130px]" />
        <main className="relative">
          <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8">
            <Image src="/logo-fundo-escuro.png" alt="Clube Forense" width={162} height={28} priority className="mx-auto h-7 w-auto lg:mx-0" />
            <div className="mt-10 grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
              <div className="text-center lg:text-left">
                <h1 className="text-[32px] font-black leading-[1.08] tracking-tight sm:text-5xl">
                  Médico, saiba o que esperar dos <span className="text-[#ffcd07]">próximos concursos de legista</span> e
                  comece a se preparar agora
                </h1>
                <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-white/70 lg:mx-0">
                  Entre no nosso grupo exclusivo e gratuito no WhatsApp, com conteúdos, lives e as notícias dos editais
                  de todo o Brasil.
                </p>
                <Image
                  src="/black/hero-professores.webp"
                  alt="Os professores do Clube Forense: Dr. João Paulo, Dra. Erika Anjos e Dr. Miguel Souza"
                  width={1200}
                  height={800}
                  priority
                  className="mx-auto mt-8 hidden h-auto w-full max-w-xl lg:mx-0 lg:block"
                />
              </div>
              <div id="entrar" className="scroll-mt-6 rounded-3xl border-2 border-[#ffcd07] bg-gradient-to-b from-[#1d1a10] to-[#0b0b0d] p-5 sm:p-7">
                <FormGrupo ufs={ufs} />
              </div>
            </div>
          </div>

          <div className="border-y border-white/10 bg-black">
            <ul className="mx-auto grid w-full max-w-6xl gap-x-8 gap-y-7 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
              {VANTAGENS.map(([t, d]) => (
                <li key={t}>
                  <p className="text-base font-black text-[#ffcd07]">{t}</p>
                  <p className="mt-1 text-sm leading-relaxed text-white/65">{d}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white text-gray-900">
            <section className="mx-auto w-full max-w-5xl px-4 py-16">
              <h2 className="text-center text-3xl font-black leading-tight tracking-tight sm:text-4xl">
                Conheça os professores e criadores do Clube Forense
              </h2>
              <div className="mt-10 grid gap-8 md:grid-cols-3">
                {PROFESSORES.map((p) => (
                  <article key={p.nome}>
                    <div className="relative aspect-[424/632] w-full overflow-hidden rounded-2xl bg-gray-100">
                      <Image src={`/black/professores/${p.arquivo}`} alt={p.nome} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover" />
                    </div>
                    <h3 className="mt-4 text-xl font-black">{p.nome}</h3>
                    <p className="mt-0.5 text-sm font-bold text-[#8a6500]">{p.cargo}</p>
                    <p className="mt-2 text-sm leading-relaxed text-gray-600">{p.texto}</p>
                  </article>
                ))}
              </div>
              <div className="mt-12 text-center">
                <a href="#entrar" className="inline-block rounded-2xl bg-[#ffcd07] px-10 py-4 text-base font-black text-gray-900 transition hover:brightness-105">
                  Garantir minha vaga
                </a>
              </div>
            </section>
          </div>
        </main>
      </div>
      <footer className="pb-24 pt-10 text-center text-sm text-white/50">
        <div className="flex justify-center gap-6">
          <Link href="/" className="hover:text-white">Mapa dos concursos</Link>
          <Link href="/blog" className="hover:text-white">Blog</Link>
          <Link href="/preparatorio" className="hover:text-white">Preparatório</Link>
        </div>
        <p className="mt-4 text-xs text-white/40">© {new Date().getFullYear()} Clube Forense · CNPJ 53.323.379/0001-37</p>
      </footer>
      <BotaoWhatsApp elevado={false} mensagem="Olá! Tenho uma dúvida sobre o grupo exclusivo do Clube Forense." />
    </div>
  );
}
