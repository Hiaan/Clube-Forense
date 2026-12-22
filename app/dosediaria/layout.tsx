// Moldura da página do grupo Dose Diária. Fora dos buscadores: a oferta é de
// quem está no grupo, e o endereço circula só por lá.

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Oferta do grupo MedLegal Dose Diária | Clube Forense",
  description:
    "10% de desconto no preparatório para médico legista do seu estado ou no pacote de Medicina Legal, para quem acompanha o grupo MedLegal Dose Diária, do Dr. Miguel Souza.",
  openGraph: {
    title: "Do caso do dia à aprovação: 10% para o grupo Dose Diária",
    description:
      "Oferta do Clube Forense para quem está no grupo do Dr. Miguel Souza.",
    type: "website",
  },
  alternates: { canonical: "/dosediaria" },
  robots: { index: false, follow: false },
};

export default function DoseDiariaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="min-h-screen bg-[#072f3d]">{children}</div>;
}
