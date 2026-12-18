// Relatório financeiro 2026, em duas guias:
// - Anúncios: mês a mês da conta de anúncios do Meta cruzado com as vendas da
//   Eduzz, em versão interativa para apresentar.
// - Custos: o que saiu do caixa no ano (lib/financeiroRepo.ts), contra o
//   faturamento e contra o gasto do Gerenciador.
//
// É uma foto, não um painel ao vivo: os números foram tirados do Gerenciador de
// Anúncios em 16/12/2026 e da Eduzz em 17/12/2026 e ficam em
// lib/relatorioAnuncios2026.json, com as miniaturas em
// public/relatorio-anuncios-2026. O Meta devolve miniaturas pequenas (64 a 128 px).

import dados from "../../../lib/relatorioAnuncios2026.json";
import { linksDoRelatorio } from "../../../lib/linksAnuncios";
import { lerFinanceiro } from "../../../lib/financeiroRepo";
import RelatorioInterativo, { type Anuncio, type Dados } from "./RelatorioInterativo";
import GuiasRelatorio from "./GuiasRelatorio";
import PainelFinanceiro from "./PainelFinanceiro";

export const metadata = { title: "Relatório financeiro 2026 · Painel" };

// O link de cada anúncio vem da Meta na hora (guardado por um dia).
export const maxDuration = 60;

export default async function RelatorioAnunciosPage() {
  const base = dados as unknown as Dados;
  const cards = base.meses.flatMap((m) =>
    [...m.principais, ...(m.melhores ?? [])].map((a) => ({ mes: m.chave, nome: a.nome, gasto: a.gasto })),
  );
  const [links, fin] = await Promise.all([linksDoRelatorio(cards), lerFinanceiro()]);
  const comLink = (mes: string) => (a: Anuncio): Anuncio => ({
    ...a,
    link: links[`${mes}|${a.nome}|${a.gasto}`] ?? undefined,
  });
  const enriquecido: Dados = {
    ...base,
    meses: base.meses.map((m) => ({
      ...m,
      principais: m.principais.map(comLink(m.chave)),
      melhores: (m.melhores ?? []).map(comLink(m.chave)),
    })),
  };
  return (
    <div className="mx-auto max-w-7xl">
      <GuiasRelatorio
        anuncios={<RelatorioInterativo dados={enriquecido} />}
        custos={
          <PainelFinanceiro
            fin={fin}
            anuncios={base.meses.map((m) => ({ chave: m.chave, nome: m.nome, gasto: m.gasto, bruto: m.vendas?.bruto ?? null }))}
          />
        }
      />
    </div>
  );
}
