// Moldura do preparatório da PC-TO: como a do preparatório geral, sem o
// cabeçalho do mapa.

import type { Metadata } from "next";

export const metadata: Metadata = {
  title:
    "Preparatório PC-TO — médico legista da Polícia Civil do Tocantins | Clube Forense",
  description:
    "Edital da Polícia Civil do Tocantins publicado pelo Cebraspe, com prova em 18/4/2027. Prepare-se para médico legista (perito oficial, remuneração inicial de R$ 17.694,68) com professores que já são médicos legistas.",
  openGraph: {
    title: "Preparatório PC-TO · médico legista | Clube Forense",
    description:
      "Edital publicado, prova em 18/4/2027. Prepare-se com professores médicos legistas.",
    type: "website",
  },
  alternates: { canonical: "/preparatorio-to" },
  robots: { index: true, follow: true },
};

export default function PreparatorioTocantinsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="min-h-screen bg-white">{children}</div>;
}
