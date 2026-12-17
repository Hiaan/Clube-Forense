import type { Metadata } from "next";

import PaginaMentoria, { dadosMentoria } from "../PaginaMentoria";

export async function generateMetadata({ params }: { params: Promise<{ uf: string }> }): Promise<Metadata> {
  const { uf } = await params;
  const d = dadosMentoria(uf);
  if (!d) return {};
  return {
    title: `${d.nomeMentoria}: lista de espera | Clube Forense`,
    description: `Entre na lista de espera da mentoria para o concurso de médico legista ${d.titulo}, com professores que são médicos legistas.`,
    alternates: { canonical: `/mentoria-${d.uf.toLowerCase()}` },
  };
}

export default async function Page({ params }: { params: Promise<{ uf: string }> }) {
  const { uf } = await params;
  return <PaginaMentoria uf={uf} modo="mentoria" />;
}
