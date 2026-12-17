// Relatório de anúncios 2026: mês a mês da conta de anúncios do Meta cruzado
// com as vendas da Eduzz, em versão interativa para apresentar.
//
// É uma foto, não um painel ao vivo: os números foram tirados do Gerenciador de
// Anúncios em 16/12/2026 e da Eduzz em 17/12/2026 e ficam em
// lib/relatorioAnuncios2026.json, com as miniaturas em
// public/relatorio-anuncios-2026. O Meta devolve miniaturas pequenas (64 a 128 px).

import dados from "../../../lib/relatorioAnuncios2026.json";
import RelatorioInterativo, { type Dados } from "./RelatorioInterativo";

export const metadata = { title: "Relatório de anúncios 2026 · Painel" };

export default function RelatorioAnunciosPage() {
  return (
    <div className="mx-auto max-w-7xl">
      <RelatorioInterativo dados={dados as unknown as Dados} />
    </div>
  );
}
