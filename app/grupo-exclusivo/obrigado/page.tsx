// Destino de quem se inscreve em /grupo-exclusivo sem ser médico nem estudante
// de medicina. O contato já está salvo no painel (Leads).

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Obrigado pela sua inscrição | Clube Forense",
  robots: { index: false, follow: true },
};

export default function ObrigadoPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#0b0b0d] px-4 py-16 text-center text-white">
      <Image src="/logo-fundo-escuro.png" alt="Clube Forense" width={162} height={28} priority className="h-7 w-auto" />
      <h1 className="mt-10 text-4xl font-black leading-tight tracking-tight sm:text-5xl">
        Obrigado pela sua <span className="text-[#ffcd07]">inscrição</span>
      </h1>
      <p className="mt-5 max-w-lg text-lg leading-relaxed text-white/70">
        Recebemos seus dados. Entraremos em contato quando tivermos conteúdos e novidades que combinem com o seu
        interesse.
      </p>
      <Link
        href="/blog"
        className="mt-8 rounded-2xl bg-[#ffcd07] px-8 py-4 text-base font-black text-gray-900 transition hover:brightness-110"
      >
        Ler as notícias no blog
      </Link>
    </main>
  );
}
