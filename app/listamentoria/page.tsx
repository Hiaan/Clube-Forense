import type { Metadata } from "next";

import PaginaLista from "./PaginaLista";

export const metadata: Metadata = {
  title: "Mentoria Clube Forense: lista de espera",
  description:
    "Entre na lista de espera da mentoria do Clube Forense para o concurso de médico legista, com professores que são médicos legistas.",
  alternates: { canonical: "/listamentoria" },
};

export default async function Page({ searchParams }: { searchParams: Promise<{ uf?: string }> }) {
  const { uf } = await searchParams;
  return <PaginaLista ufInicial={typeof uf === "string" ? uf.slice(0, 2) : null} />;
}
