import type { Metadata } from "next";

import PaginaMentoria from "../../mentoria/PaginaMentoria";

// Página de obrigado da compra: fora do Google.
export const metadata: Metadata = {
  title: "Compra confirmada | Clube Forense",
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ uf: string }> }) {
  const { uf } = await params;
  return <PaginaMentoria uf={uf} modo="obrigado" />;
}
