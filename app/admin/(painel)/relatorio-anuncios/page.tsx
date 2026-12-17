// Relatório de anúncios 2026: mês a mês da conta de anúncios do Meta.
//
// É uma foto, não um painel ao vivo: os números foram tirados do Gerenciador de
// Anúncios em 16/12/2026 e ficam em lib/relatorioAnuncios2026.json, com as
// miniaturas em public/relatorio-anuncios-2026. O Meta devolve miniaturas
// pequenas (64 a 128 px), por isso elas aparecem pequenas aqui também.

import { Cartao, Numero } from "../../graficos/Cartao";
import dados from "../../../lib/relatorioAnuncios2026.json";

interface Anuncio {
  nome: string;
  gasto: number;
  alcance: number | null;
  impr: number | null;
  cliques: number | null;
  cpc: number | null;
  ctr: number | null;
  compras: number | null;
  cpa: number | null;
  img?: string;
}

interface Mes {
  chave: string;
  nome: string;
  alcance: number;
  impressoes: number;
  gasto: number;
  cliques: number;
  cpc: number;
  ctr: number;
  compras: number;
  cpa: number | null;
  parcial: boolean;
  principais: Anuncio[];
  melhores: Anuncio[];
  minCompras: number;
  vendas?: { faturas: number; bruto: number; liquido: number };
}

const D = dados as unknown as {
  conta: string;
  periodo: string;
  extraidoEm: string;
  total: {
    alcance: number;
    impressoes: number;
    gasto: number;
    cliques: number;
    cpc: number;
    ctr: number;
    compras: number;
    cpa: number;
  };
  meses: Mes[];
  vendasFonte: string;
  vendasTotal: { faturas: number; bruto: number; liquido: number; gastoMeta: number };
};

const REAIS = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const REAIS0 = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
const INT = new Intl.NumberFormat("pt-BR");
const pct = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}%`);
const rs = (v: number | null) => (v == null ? "—" : REAIS.format(v));
const n = (v: number | null) => (v == null ? "—" : INT.format(v));
const x = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x`;

export const metadata = { title: "Relatório de anúncios 2026 · Painel" };

/** Gasto por mês (barras) com o custo por compra escrito em cada barra. */
function GraficoMeses({ meses }: { meses: Mes[] }) {
  const W = 760;
  const H = 240;
  const base = H - 36;
  const topo = 24;
  const max = Math.max(...meses.map((m) => m.gasto));
  const larg = W / meses.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Gasto por mês em 2026">
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line key={f} x1={0} x2={W} y1={base - (base - topo) * f} y2={base - (base - topo) * f} stroke="#f1f3f5" />
      ))}
      {meses.map((m, i) => {
        const h = ((base - topo) * m.gasto) / max;
        const x = i * larg + larg * 0.2;
        const w = larg * 0.6;
        return (
          <g key={m.chave}>
            <rect x={x} y={base - h} width={w} height={h} rx={3} fill={m.parcial ? "#ffe680" : "#ffcd07"} />
            <text x={x + w / 2} y={base - h - 5} fontSize={10} textAnchor="middle" fill="#374151" fontWeight={600}>
              {REAIS0.format(m.gasto / 1000).replace(/\s?R\$\s?/, "R$ ")}k
            </text>
            <text x={x + w / 2} y={base + 14} fontSize={11} textAnchor="middle" fill="#4b5563">
              {m.nome.slice(0, 3)}
            </text>
            <text x={x + w / 2} y={base + 28} fontSize={9.5} textAnchor="middle" fill="#9ca3af">
              {m.compras} comp.
            </text>
          </g>
        );
      })}
      <line x1={0} x2={W} y1={base} y2={base} stroke="#d1d5db" />
    </svg>
  );
}

/** ROAS bruto por mês (faturamento da Eduzz ÷ gasto no Meta), com o líquido embaixo. */
function GraficoRoas({ meses }: { meses: (Mes & { vendas: NonNullable<Mes["vendas"]> })[] }) {
  const W = 760;
  const H = 240;
  const base = H - 36;
  const topo = 24;
  const roas = meses.map((m) => m.vendas.bruto / m.gasto);
  const max = Math.max(...roas);
  const larg = W / meses.length;
  const yMedia = base - ((base - topo) * (meses.reduce((a, m) => a + m.vendas.bruto, 0) / meses.reduce((a, m) => a + m.gasto, 0))) / max;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="ROAS por mês em 2026">
      {meses.map((m, i) => {
        const h = ((base - topo) * roas[i]) / max;
        const xx = i * larg + larg * 0.2;
        const w = larg * 0.6;
        return (
          <g key={m.chave}>
            <rect x={xx} y={base - h} width={w} height={h} rx={3} fill="#111827" />
            <text x={xx + w / 2} y={base - h - 5} fontSize={10.5} textAnchor="middle" fill="#111827" fontWeight={700}>
              {x(roas[i])}
            </text>
            <text x={xx + w / 2} y={base + 14} fontSize={11} textAnchor="middle" fill="#4b5563">
              {m.nome.slice(0, 3)}
            </text>
            <text x={xx + w / 2} y={base + 28} fontSize={9.5} textAnchor="middle" fill="#9ca3af">
              líq. {x(m.vendas.liquido / m.gasto)}
            </text>
          </g>
        );
      })}
      <line x1={0} x2={W} y1={base} y2={base} stroke="#d1d5db" />
      <line x1={0} x2={W} y1={yMedia} y2={yMedia} stroke="#ffcd07" strokeWidth={1.5} strokeDasharray="5 4" />
      <text x={larg * 2.5} y={yMedia - 5} fontSize={10} textAnchor="middle" fill="#8a6500" stroke="#fff" strokeWidth={3} paintOrder="stroke">
        média do período
      </text>
    </svg>
  );
}

function CartaoAnuncio({ a, destaque }: { a: Anuncio; destaque?: string }) {
  return (
    <li className="flex gap-3 rounded-xl border border-gray-100 bg-gray-50/60 p-3">
      {a.img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={a.img}
          alt={`Miniatura do anúncio ${a.nome}`}
          className="h-24 w-16 shrink-0 rounded-md bg-gray-100 object-contain"
          loading="lazy"
        />
      ) : (
        <span className="h-24 w-16 shrink-0 rounded-md bg-gray-100" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-gray-900" title={a.nome}>
          {a.nome}
        </p>
        {destaque && <p className="text-xs font-semibold text-[#8a6500]">{destaque}</p>}
        <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs text-gray-500" style={{ fontVariantNumeric: "tabular-nums" }}>
          <dt>Gasto</dt>
          <dd className="text-right text-gray-800">{rs(a.gasto)}</dd>
          <dt>Alcance</dt>
          <dd className="text-right text-gray-800">{n(a.alcance)}</dd>
          <dt>CPC</dt>
          <dd className="text-right text-gray-800">{rs(a.cpc)}</dd>
          <dt>CTR</dt>
          <dd className="text-right text-gray-800">{pct(a.ctr)}</dd>
          <dt>Compras</dt>
          <dd className="text-right text-gray-800">{n(a.compras)}</dd>
          <dt>Custo/compra</dt>
          <dd className="text-right text-gray-800">{rs(a.cpa)}</dd>
        </dl>
      </div>
    </li>
  );
}

export default function RelatorioAnunciosPage() {
  const t = D.total;
  const melhorCpc = [...D.meses].sort((a, b) => a.cpc - b.cpc)[0];
  const maisCompras = [...D.meses].sort((a, b) => b.compras - a.compras)[0];
  const maiorGasto = [...D.meses].sort((a, b) => b.gasto - a.gasto)[0];
  const comVendas = D.meses.filter((m): m is Mes & { vendas: NonNullable<Mes["vendas"]> } => !!m.vendas);
  const vt = D.vendasTotal;
  const roasMes = (m: (typeof comVendas)[number]) => m.vendas.bruto / m.gasto;
  const melhorRoas = [...comVendas].sort((a, b) => roasMes(b) - roasMes(a))[0];
  const piorRoas = [...comVendas].sort((a, b) => roasMes(a) - roasMes(b))[0];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8a6500]">Meta Ads</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-gray-900">Relatório de anúncios 2026</h1>
        <p className="mt-1 max-w-3xl text-sm text-gray-500">
          Conta {D.conta}, de {D.periodo}. Em 2026 foram {REAIS0.format(t.gasto)} em anúncios, que trouxeram{" "}
          {INT.format(t.compras)} compras atribuídas pelo Meta, a {REAIS.format(t.cpa)} por compra. O melhor CPC foi em{" "}
          {melhorCpc.nome} ({REAIS.format(melhorCpc.cpc)}); o mês com mais compras foi {maisCompras.nome} (
          {maisCompras.compras}). De janeiro a novembro a Eduzz faturou {REAIS0.format(vt.bruto)} para{" "}
          {REAIS0.format(vt.gastoMeta)} gastos no Meta: ROAS de {x(vt.bruto / vt.gastoMeta)}.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Numero rotulo="Valor gasto" valor={REAIS0.format(t.gasto)} rodape={`maior mês: ${maiorGasto.nome}`} icone="dinheiro" destaque />
        <Numero rotulo="Alcance (contas únicas)" valor={INT.format(t.alcance)} rodape={`${INT.format(t.impressoes)} impressões`} icone="pessoas" />
        <Numero rotulo="CPC (clique no link)" valor={REAIS.format(t.cpc)} rodape={`${INT.format(t.cliques)} cliques · CTR ${pct(t.ctr)}`} icone="relogio" />
        <Numero rotulo="Compras" valor={INT.format(t.compras)} rodape={`${REAIS.format(t.cpa)} por compra`} icone="estrela" />
      </div>

      <Cartao titulo="Gasto por mês" descricao="Barra = valor gasto; embaixo, compras atribuídas no mês. Dezembro vai até o dia 16.">
        <GraficoMeses meses={D.meses} />
      </Cartao>

      <Cartao titulo="Mês a mês" descricao="O alcance de cada mês conta pessoas únicas naquele mês, então a soma dos meses passa do alcance do ano.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm" style={{ fontVariantNumeric: "tabular-nums" }}>
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-400">
                <th className="py-2 pr-3 font-medium">Mês</th>
                <th className="py-2 pr-3 text-right font-medium">Gasto</th>
                <th className="py-2 pr-3 text-right font-medium">Alcance</th>
                <th className="py-2 pr-3 text-right font-medium">Impressões</th>
                <th className="py-2 pr-3 text-right font-medium">Cliques</th>
                <th className="py-2 pr-3 text-right font-medium">CPC</th>
                <th className="py-2 pr-3 text-right font-medium">CTR</th>
                <th className="py-2 pr-3 text-right font-medium">Compras</th>
                <th className="py-2 text-right font-medium">Custo/compra</th>
              </tr>
            </thead>
            <tbody>
              {D.meses.map((m) => (
                <tr key={m.chave} className="border-b border-gray-100 last:border-0">
                  <td className="py-2 pr-3 font-medium text-gray-900">
                    <a href={`#${m.chave}`} className="hover:underline">
                      {m.nome}
                      {m.parcial ? " (até 16)" : ""}
                    </a>
                  </td>
                  <td className="py-2 pr-3 text-right">{REAIS.format(m.gasto)}</td>
                  <td className="py-2 pr-3 text-right">{INT.format(m.alcance)}</td>
                  <td className="py-2 pr-3 text-right">{INT.format(m.impressoes)}</td>
                  <td className="py-2 pr-3 text-right">{INT.format(m.cliques)}</td>
                  <td className="py-2 pr-3 text-right">{REAIS.format(m.cpc)}</td>
                  <td className="py-2 pr-3 text-right">{pct(m.ctr)}</td>
                  <td className="py-2 pr-3 text-right">{m.compras}</td>
                  <td className="py-2 text-right">{rs(m.cpa)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-gray-200 font-semibold text-gray-900">
                <td className="py-2 pr-3">Total</td>
                <td className="py-2 pr-3 text-right">{REAIS.format(t.gasto)}</td>
                <td className="py-2 pr-3 text-right">{INT.format(t.alcance)}</td>
                <td className="py-2 pr-3 text-right">{INT.format(t.impressoes)}</td>
                <td className="py-2 pr-3 text-right">{INT.format(t.cliques)}</td>
                <td className="py-2 pr-3 text-right">{REAIS.format(t.cpc)}</td>
                <td className="py-2 pr-3 text-right">{pct(t.ctr)}</td>
                <td className="py-2 pr-3 text-right">{t.compras}</td>
                <td className="py-2 text-right">{REAIS.format(t.cpa)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Cartao>

      <Cartao
        titulo="Vendas e ROAS — janeiro a novembro"
        descricao={`ROAS = faturamento da Eduzz no mês ÷ valor gasto no Meta no mês. ${D.vendasFonte}.`}
      >
        <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Numero rotulo="Faturamento bruto (Eduzz)" valor={REAIS0.format(vt.bruto)} rodape={`${INT.format(vt.faturas)} faturas pagas`} icone="dinheiro" destaque />
          <Numero rotulo="Ganho líquido (Eduzz)" valor={REAIS0.format(vt.liquido)} rodape="o que ficou depois de taxas e repasses" icone="dinheiro" />
          <Numero rotulo="ROAS bruto" valor={x(vt.bruto / vt.gastoMeta)} rodape={`sobre ${REAIS0.format(vt.gastoMeta)} gastos no Meta`} icone="estrela" destaque />
          <Numero rotulo="ROAS líquido" valor={x(vt.liquido / vt.gastoMeta)} rodape={`melhor mês: ${melhorRoas.nome} (${x(roasMes(melhorRoas))}) · pior: ${piorRoas.nome} (${x(roasMes(piorRoas))})`} icone="estrela" />
        </div>
        <GraficoRoas meses={comVendas} />
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm" style={{ fontVariantNumeric: "tabular-nums" }}>
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-400">
                <th className="py-2 pr-3 font-medium">Mês</th>
                <th className="py-2 pr-3 text-right font-medium">Gasto Meta</th>
                <th className="py-2 pr-3 text-right font-medium">Faturas pagas</th>
                <th className="py-2 pr-3 text-right font-medium">Faturamento bruto</th>
                <th className="py-2 pr-3 text-right font-medium">Ganho líquido</th>
                <th className="py-2 pr-3 text-right font-medium">ROAS bruto</th>
                <th className="py-2 pr-3 text-right font-medium">ROAS líquido</th>
                <th className="py-2 text-right font-medium">Gasto por venda</th>
              </tr>
            </thead>
            <tbody>
              {comVendas.map((m) => (
                <tr key={m.chave} className="border-b border-gray-100 last:border-0">
                  <td className="py-2 pr-3 font-medium text-gray-900">{m.nome}</td>
                  <td className="py-2 pr-3 text-right">{REAIS.format(m.gasto)}</td>
                  <td className="py-2 pr-3 text-right">{m.vendas.faturas}</td>
                  <td className="py-2 pr-3 text-right">{REAIS.format(m.vendas.bruto)}</td>
                  <td className="py-2 pr-3 text-right">{REAIS.format(m.vendas.liquido)}</td>
                  <td className="py-2 pr-3 text-right font-semibold text-gray-900">{x(roasMes(m))}</td>
                  <td className="py-2 pr-3 text-right">{x(m.vendas.liquido / m.gasto)}</td>
                  <td className="py-2 text-right">{REAIS.format(m.gasto / m.vendas.faturas)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-gray-200 font-semibold text-gray-900">
                <td className="py-2 pr-3">Jan–nov</td>
                <td className="py-2 pr-3 text-right">{REAIS.format(vt.gastoMeta)}</td>
                <td className="py-2 pr-3 text-right">{vt.faturas}</td>
                <td className="py-2 pr-3 text-right">{REAIS.format(vt.bruto)}</td>
                <td className="py-2 pr-3 text-right">{REAIS.format(vt.liquido)}</td>
                <td className="py-2 pr-3 text-right">{x(vt.bruto / vt.gastoMeta)}</td>
                <td className="py-2 pr-3 text-right">{x(vt.liquido / vt.gastoMeta)}</td>
                <td className="py-2 text-right">{REAIS.format(vt.gastoMeta / vt.faturas)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-gray-400">
          O faturamento inclui todas as vendas pagas na Eduzz, de qualquer origem (anúncios, orgânico, e-mail, afiliados,
          renovações), então o ROAS aqui mede o retorno geral sobre o investimento em anúncios, não só o que o Meta atribuiu.
          Vendas pela Appmax e dezembro ficam de fora. &quot;Gasto por venda&quot; = gasto no Meta ÷ faturas pagas no mês.
        </p>
      </Cartao>

      {D.meses.map((m) => (
        <section key={m.chave} id={m.chave} className="scroll-mt-6">
          <Cartao
            titulo={`${m.nome} de 2026${m.parcial ? " (até 16/12)" : ""}`}
            descricao={`${REAIS.format(m.gasto)} gastos · ${INT.format(m.alcance)} de alcance · CPC ${REAIS.format(m.cpc)} · CTR ${pct(m.ctr)} · ${m.compras} compras${m.cpa ? ` a ${REAIS.format(m.cpa)}` : ""}${m.vendas ? ` · Eduzz ${REAIS.format(m.vendas.bruto)} · ROAS ${x(m.vendas.bruto / m.gasto)}` : ""}`}
          >
            <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Principais anúncios (maior gasto)</h3>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {m.principais.map((a, i) => (
                    <CartaoAnuncio key={`${a.nome}-${a.gasto}`} a={a} destaque={`${i + 1}º em gasto`} />
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">
                  Melhores anúncios (menor custo por compra)
                </h3>
                <ul className="grid gap-2">
                  {m.melhores.map((a, i) => (
                    <CartaoAnuncio key={`${a.nome}-${a.gasto}`} a={a} destaque={`${i + 1}º · ${rs(a.cpa)} por compra`} />
                  ))}
                </ul>
                <p className="mt-2 text-xs text-gray-400">
                  {m.minCompras > 1
                    ? "Só entram anúncios com 2 compras ou mais no mês."
                    : "Mês com poucas compras: entram anúncios com 1 compra, então o custo por compra varia muito."}
                </p>
              </div>
            </div>
          </Cartao>
        </section>
      ))}

      <p className="pb-6 text-xs text-gray-400">
        Fonte: Gerenciador de Anúncios do Meta, conta {D.conta}, atribuição padrão da conta, extraído em 16/12/2026.
        Compras são as atribuídas pelo Meta (pixel). Nomes repetidos (ex.: &quot;V1&quot;) são anúncios diferentes com o mesmo
        nome. Em novembro e dezembro várias miniaturas aparecem escuras porque o vídeo começa com tela preta.
      </p>
    </div>
  );
}
