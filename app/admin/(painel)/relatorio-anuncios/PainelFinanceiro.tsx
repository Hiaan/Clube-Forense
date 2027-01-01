"use client";

// Guia "Faturamento e lucro" do relatório financeiro: o que saiu do caixa mês a mês, contra o
// faturamento da Eduzz e contra o gasto que o Gerenciador de Anúncios mostra.
//
// Regras de quem conta (combinadas com o Hian):
// - Conta tudo que o Clube paga a terceiros (Eagle, equipe, fatura do cartão Cora).
// - Meta, Google, Panda, as ferramentas (cartão da Clarear e o Claude, que vem na fatura do Cora), o programador e a Antônia contam inteiros, de quem quer
//   que seja o Pix (Clube ou Clarear).
// - A Eagle é paga no mês seguinte ao uso: cada pagamento conta no mês a que se refere.
// - Repasses da Clarear para o Clube não são custo: só mostram a parte dela.
// - Quando só um lado tem comprovante, o outro é estimado pela divisão 60/40.
// - A taxa da plataforma de vendas (Eduzz ~4%, Appmax 2% desde 28/11) é custo.

import { useMemo, useState, type ReactNode } from "react";
import type { CategoriaCusto, Financeiro } from "../../../lib/financeiroRepo";

export interface MesAnuncios {
  chave: string;
  nome: string;
  /** Gasto no Gerenciador de Anúncios do Meta (sem os impostos). */
  gasto: number;
  /** Faturamento bruto da Eduzz no mês, quando houver. */
  bruto: number | null;
}

/** O Meta passou a cobrar impostos por fora em 2026 (“cerca de 12% a 13%”). As faturas de set e out batem com 12%. */
const IMPOSTO_META = 0.12;

/**
 * Taxa da plataforma de vendas, descontada do faturamento: cerca de 4% na Eduzz
 * e 2% na Appmax, que passou a vender a partir de 28/11/2026. Até novembro
 * o faturamento é o da Eduzz; o de dezembro foi informado pelo Hian.
 */
function taxaDeVendas(chave: string): number {
  return chave >= "2026-12" ? 0.02 : 0.04;
}

const CATEGORIAS: { id: CategoriaCusto; rotulo: string; cor: string }[] = [
  { id: "cartao", rotulo: "Cartão Cora (anúncios)", cor: "#ffcd07" },
  { id: "metaPix", rotulo: "Meta por Pix", cor: "#f59e0b" },
  { id: "googlePix", rotulo: "Google por Pix", cor: "#3b82f6" },
  { id: "eagle", rotulo: "Plataforma Eagle", cor: "#a855f7" },
  { id: "equipe", rotulo: "Professores e equipe", cor: "#22c55e" },
  { id: "panda", rotulo: "Panda Vídeo", cor: "#ef4444" },
  { id: "ferramentas", rotulo: "Ferramentas (Clarear e Claude)", cor: "#14b8a6" },
  { id: "taxaVendas", rotulo: "Taxa Eduzz/Appmax", cor: "#0ea5e9" },
  { id: "reembolsos", rotulo: "Reembolsos por fora", cor: "#64748b" },
  { id: "outros", rotulo: "Outros", cor: "#94a3b8" },
];

const BRL0 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function Cartao({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-7 ${className}`}>{children}</div>;
}

function Titulo({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-5">
      <h2 className="text-xl font-semibold tracking-tight text-[var(--ink)] sm:text-2xl">{children}</h2>
      {sub && <p className="mt-1 max-w-3xl text-sm text-[var(--muted)]">{sub}</p>}
    </div>
  );
}

function Kpi({ rotulo, valor, rodape, tom }: { rotulo: string; valor: string; rodape?: string; tom?: "bom" | "ruim" }) {
  const cor = tom === "bom" ? "text-emerald-500" : tom === "ruim" ? "text-red-500" : "text-[var(--ink)]";
  return (
    <Cartao className="!p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">{rotulo}</p>
      <p className={`mt-2 text-2xl font-semibold tabular-nums sm:text-3xl ${cor}`}>{valor}</p>
      {rodape && <p className="mt-1 text-xs text-[var(--muted)]">{rodape}</p>}
    </Cartao>
  );
}

const soma = (o: Partial<Record<CategoriaCusto, number>>) => Object.values(o).reduce<number>((s, v) => s + (v ?? 0), 0);

interface LinhaLucro {
  chave: string;
  i: number;
  nome: string;
  bruto: number;
  total: number;
  resultado: number;
}

/** Divisão do lucro entre os sócios: Clube 60%, Clarear 40%. */
const PARTE_CLUBE = 0.6;

function Divisao({ valor }: { valor: number }) {
  return (
    <span className="ml-1.5 text-xs text-[var(--muted)]">
      (Clube {BRL0.format(valor * PARTE_CLUBE)} · Clarear {BRL0.format(valor * (1 - PARTE_CLUBE))})
    </span>
  );
}

type AbaLucro = "mensal" | "medias" | "margem" | "acumulado";
const PCT = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

/** Abas do lucro: mês a mês, médias, margem e acumulado no ano. */
function AbasLucro({ linhas }: { linhas: LinhaLucro[] }) {
  const [aba, setAba] = useState<AbaLucro>("mensal");
  if (linhas.length === 0) return null;
  const n = linhas.length;
  const fat = linhas.reduce((s, l) => s + l.bruto, 0);
  const custo = linhas.reduce((s, l) => s + l.total, 0);
  const lucro = fat - custo;
  const melhor = linhas.reduce((a, b) => (b.resultado > a.resultado ? b : a));
  const pior = linhas.reduce((a, b) => (b.resultado < a.resultado ? b : a));
  const ordenados = [...linhas].map((l) => l.resultado).sort((a, b) => a - b);
  const mediana = n % 2 ? ordenados[(n - 1) / 2] : (ordenados[n / 2 - 1] + ordenados[n / 2]) / 2;
  const negativos = linhas.filter((l) => l.resultado < 0).length;
  let acc = 0;
  const acumulado = linhas.map((l) => ({ ...l, acc: (acc += l.resultado) }));
  const maxAbs = Math.max(1, ...linhas.map((l) => Math.abs(l.resultado)));
  const maxAcc = Math.max(1, ...acumulado.map((l) => Math.abs(l.acc)));

  const barras = (
    valor: (l: LinhaLucro & { acc?: number }) => number,
    max: number,
    fmt: (v: number) => string,
    dados: (LinhaLucro & { acc?: number })[],
    divisao = false,
  ) => (
    <div className="space-y-2">
      {dados.map((l) => {
        const v = valor(l);
        return (
          <div key={l.chave} className={`grid items-center gap-x-3 gap-y-0.5 text-sm ${divisao ? "grid-cols-[2.5rem_minmax(0,1fr)] sm:grid-cols-[3rem_minmax(0,1fr)_20rem]" : "grid-cols-[3rem_minmax(0,1fr)_7rem]"}`}>
            <span className="text-[var(--muted)]">{MES_CURTO[l.i]}</span>
            <div className="h-3 overflow-hidden rounded-full bg-[var(--soft)]">
              <div className={`h-full rounded-full ${v >= 0 ? "bg-emerald-500" : "bg-red-500"}`} style={{ width: `${(Math.abs(v) / max) * 100}%` }} />
            </div>
            <span className={`tabular-nums ${divisao ? "col-start-2 sm:col-start-auto sm:text-right" : "text-right"}`}>
              <b className={v >= 0 ? "" : "text-red-500"}>{fmt(v)}</b>
              {divisao && <Divisao valor={v} />}
            </span>
          </div>
        );
      })}
    </div>
  );

  return (
    <Cartao>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[var(--ink)] sm:text-2xl">Lucro</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Faturamento menos todos os custos do mês ({n} meses com vendas).</p>
        </div>
        <div role="tablist" className="inline-flex flex-wrap rounded-xl bg-[var(--soft)] p-1 text-sm font-semibold">
          {(
            [
              ["mensal", "Lucro mensal"],
              ["medias", "Médias"],
              ["margem", "Margem"],
              ["acumulado", "Acumulado"],
            ] as const
          ).map(([id, rotulo]) => (
            <button
              key={id}
              role="tab"
              aria-selected={aba === id}
              onClick={() => setAba(id)}
              className={`rounded-lg px-3 py-1.5 ${aba === id ? "bg-[var(--card)] text-[var(--ink)] shadow-sm" : "text-[var(--muted)]"}`}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      {aba === "mensal" && barras((l) => l.resultado, maxAbs, (v) => BRL0.format(v), linhas, true)}

      {aba === "medias" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Lucro médio mensal", BRL0.format(lucro / n), `Clube ${BRL0.format((lucro / n) * PARTE_CLUBE)} · Clarear ${BRL0.format((lucro / n) * (1 - PARTE_CLUBE))}`],
            ["Lucro no período", BRL0.format(lucro), `Clube ${BRL0.format(lucro * PARTE_CLUBE)} · Clarear ${BRL0.format(lucro * (1 - PARTE_CLUBE))}`],
            ["Faturamento médio mensal", BRL0.format(fat / n), ""],
            ["Custo médio mensal", BRL0.format(custo / n), ""],
            ["Margem média", PCT.format(fat ? lucro / fat : 0), "lucro ÷ faturamento no período"],
            ["Lucro mediano", BRL0.format(mediana), "metade dos meses ficou acima disso"],
            ["Melhor mês", `${melhor.nome}: ${BRL0.format(melhor.resultado)}`, `margem ${PCT.format(melhor.resultado / melhor.bruto)}`],
            ["Pior mês", `${pior.nome}: ${BRL0.format(pior.resultado)}`, `margem ${PCT.format(pior.resultado / pior.bruto)}`],
            ["Meses no prejuízo", String(negativos), negativos ? "custos acima do faturamento" : "todos os meses deram lucro"],
          ].map(([r, v, sub]) => (
            <div key={r} className="rounded-2xl bg-[var(--soft)] p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">{r}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{v}</p>
              {sub && <p className="mt-0.5 text-xs text-[var(--muted)]">{sub}</p>}
            </div>
          ))}
        </div>
      )}

      {aba === "margem" && barras((l) => (l.bruto ? l.resultado / l.bruto : 0), 1, (v) => PCT.format(v), linhas)}

      {aba === "acumulado" && (
        <>
          {barras((l) => l.acc ?? 0, maxAcc, (v) => BRL0.format(v), acumulado, true)}
          <p className="mt-3 text-xs text-[var(--muted)]">Lucro somado desde janeiro, mês a mês.</p>
        </>
      )}
    </Cartao>
  );
}

export default function PainelFinanceiro({ fin, anuncios }: { fin: Financeiro | null; anuncios: MesAnuncios[] }) {
  const [aberto, setAberto] = useState<string | null>(null);

  const linhas = useMemo(() => {
    if (!fin) return [];
    return fin.meses.map((m, i) => {
      const a = anuncios.find((x) => x.chave === m.chave);
      const bruto = a?.bruto ?? m.faturamento ?? null;
      const custos = { ...m.custos, taxaVendas: bruto == null ? 0 : bruto * taxaDeVendas(m.chave) };
      const total = soma(custos);
      return { ...m, custos, i, nome: a?.nome ?? m.chave, total, bruto, resultado: bruto == null ? null : bruto - total };
    });
  }, [fin, anuncios]);

  const trafego = useMemo(() => {
    if (!fin) return [];
    return anuncios.map((a, i) => {
      const m = fin.meses.find((x) => x.chave === a.chave);
      const prox = fin.meses[i + 1];
      const pix = m?.custos.metaPix ?? 0;
      // A fatura do Cora que vence no mês seguinte paga os anúncios deste mês.
      const fatura = prox ? (prox.custos.cartao ?? 0) : null;
      const esperado = a.gasto * (1 + IMPOSTO_META);
      const pago = fatura == null ? null : pix + fatura;
      let nota = "";
      if (fatura == null) nota = "A fatura que paga dezembro só vence em janeiro.";
      else if (pago === 0) nota = "Nenhum pagamento achado: a fatura que venceu no mês seguinte veio como mídia oculta na exportação.";
      else if (pago != null && pago < esperado * 0.85)
        nota = "Pago bem abaixo do gasto: faltam comprovantes (Pix ou fatura) desse período na exportação.";
      else if (pago != null && pago > esperado * 1.1) nota = "Pago acima do gasto com impostos: o cartão teve outras compras além do Meta (custo extra).";
      return { ...a, pix, fatura, esperado, pago, extra: pago == null ? null : pago - esperado, google: m?.custos.googlePix ?? 0, nota };
    });
  }, [fin, anuncios]);

  if (!fin) {
    return (
      <Cartao>
        <Titulo sub="Os custos do ano ainda não foram carregados no banco.">Faturamento e lucro</Titulo>
      </Cartao>
    );
  }

  const fat = linhas.reduce((s, l) => s + (l.bruto ?? 0), 0);
  const custo = linhas.reduce((s, l) => s + l.total, 0);
  const custoComFat = linhas.filter((l) => l.bruto != null).reduce((s, l) => s + l.total, 0);
  const trafegoPago = linhas.reduce((s, l) => s + (l.custos.cartao ?? 0) + (l.custos.metaPix ?? 0) + (l.custos.googlePix ?? 0), 0);
  const repasses = linhas.reduce((s, l) => s + l.repasses, 0);
  const maxBarra = Math.max(1, ...linhas.map((l) => Math.max(l.total, l.bruto ?? 0)));
  const porCategoria = CATEGORIAS.map((c) => ({ ...c, valor: linhas.reduce((s, l) => s + (l.custos[c.id] ?? 0), 0) })).filter((c) => c.valor > 0);
  const mesesComFat = linhas.filter((l) => l.bruto != null).length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi rotulo="Faturamento" valor={BRL0.format(fat)} rodape={`${mesesComFat} meses com vendas`} />
        <Kpi rotulo="Custo total" valor={BRL0.format(custo)} rodape="tudo o que saiu, Clube e Clarear" />
        <Kpi
          rotulo="Lucro"
          valor={BRL0.format(fat - custoComFat)}
          rodape="faturamento − custos dos mesmos meses"
          tom={fat - custoComFat >= 0 ? "bom" : "ruim"}
        />
        <Kpi rotulo="Tráfego pago" valor={BRL0.format(trafegoPago)} rodape="já incluído no custo total" />
      </div>

      <AbasLucro linhas={linhas.filter((l) => l.bruto != null && l.resultado != null) as LinhaLucro[]} />

      <Cartao>
        <Titulo sub="Barra clara: faturamento. Barra colorida: custos do mês, por categoria. Toque num mês para ver os números.">
          Faturamento × custos, mês a mês
        </Titulo>
        <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--soft)] ring-1 ring-[var(--line)]" />
            Faturamento
          </span>
          {porCategoria.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1.5">
              <i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: c.cor }} />
              {c.rotulo}
            </span>
          ))}
        </div>
        <div className="grid h-64 grid-cols-12 items-end gap-1 sm:gap-2">
          {linhas.map((l) => (
            <button
              key={l.chave}
              onClick={() => setAberto(aberto === l.chave ? null : l.chave)}
              className={`flex h-full min-w-0 flex-col justify-end rounded-lg pb-1 ${aberto === l.chave ? "bg-[var(--soft)]" : ""}`}
              aria-label={`${l.nome}: faturamento ${l.bruto == null ? "sem dado" : BRL0.format(l.bruto)}, custos ${BRL0.format(l.total)}`}
            >
              <div className="flex h-full items-end justify-center gap-0.5 px-0.5">
                <div className="w-1/2 max-w-5 rounded-t bg-[var(--soft)] ring-1 ring-[var(--line)]" style={{ height: `${((l.bruto ?? 0) / maxBarra) * 100}%` }} />
                <div className="flex w-1/2 max-w-5 flex-col-reverse overflow-hidden rounded-t" style={{ height: `${(l.total / maxBarra) * 100}%` }}>
                  {CATEGORIAS.map((c) =>
                    (l.custos[c.id] ?? 0) > 0 ? (
                      <div key={c.id} style={{ height: `${((l.custos[c.id] ?? 0) / Math.max(1, l.total)) * 100}%`, background: c.cor }} />
                    ) : null,
                  )}
                </div>
              </div>
              <span className="mt-1 block text-center text-[10px] text-[var(--muted)] sm:text-xs">{MES_CURTO[l.i]}</span>
            </button>
          ))}
        </div>
        {aberto &&
          (() => {
            const l = linhas.find((x) => x.chave === aberto)!;
            return (
              <div className="mt-4 rounded-2xl bg-[var(--soft)] p-4 text-sm">
                <p className="font-semibold">{l.nome}</p>
                <div className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                  <span>Faturamento: <b className="tabular-nums">{l.bruto == null ? "—" : BRL0.format(l.bruto)}</b></span>
                  <span>Custos: <b className="tabular-nums">{BRL0.format(l.total)}</b></span>
                  {CATEGORIAS.filter((c) => (l.custos[c.id] ?? 0) > 0).map((c) => (
                    <span key={c.id} className="text-[var(--muted)]">
                      {c.rotulo}: <span className="tabular-nums">{BRL0.format(l.custos[c.id] ?? 0)}</span>
                    </span>
                  ))}
                  <span className="text-[var(--muted)]">Repasses da Clarear: <span className="tabular-nums">{BRL0.format(l.repasses)}</span></span>
                  {l.resultado != null && (
                    <span>
                      Lucro: <b className={`tabular-nums ${l.resultado >= 0 ? "text-emerald-500" : "text-red-500"}`}>{BRL0.format(l.resultado)}</b>
                    </span>
                  )}
                </div>
                {(l.estimados > 0 || l.semComprovante > 0) && (
                  <p className="mt-2 text-xs text-[var(--muted)]">
                    {l.estimados > 0 && `${l.estimados} valor(es) estimado(s) pela divisão 60/40. `}
                    {l.semComprovante > 0 && `${l.semComprovante} valor(es) tirado(s) das mensagens, sem o comprovante na exportação.`}
                  </p>
                )}
              </div>
            );
          })()}
      </Cartao>

      <Cartao>
        <Titulo sub="O Gerenciador mostra o gasto sem impostos; desde 2026 o Meta cobra cerca de 12% por fora. Até março os anúncios eram pagos por Pix; depois, no cartão do Cora, e a fatura que vence num mês paga os anúncios do mês anterior. O que passa do gasto com impostos é custo extra no cartão.">
          Tráfego: Gerenciador × o que foi pago
        </Titulo>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] text-left text-xs uppercase tracking-wider text-[var(--muted)]">
                <th className="py-2 pr-3 font-semibold">Mês do gasto</th>
                <th className="py-2 pr-3 text-right font-semibold">Gerenciador</th>
                <th className="py-2 pr-3 text-right font-semibold">+ impostos (12%)</th>
                <th className="py-2 pr-3 text-right font-semibold">Pago (Pix + fatura)</th>
                <th className="py-2 pr-3 text-right font-semibold">Diferença</th>
                <th className="py-2 pr-3 text-right font-semibold">Google (Pix)</th>
                <th className="py-2 font-semibold">Observação</th>
              </tr>
            </thead>
            <tbody>
              {trafego.map((t) => (
                <tr key={t.chave} className="border-b border-[var(--line)] align-top">
                  <td className="py-2 pr-3 font-medium">{t.nome}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{BRL0.format(t.gasto)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{BRL0.format(t.esperado)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {t.pago == null ? "—" : BRL0.format(t.pago)}
                    {t.pago != null && (
                      <span className="block text-[11px] text-[var(--muted)]">
                        {t.pix > 0 ? `Pix ${BRL0.format(t.pix)}` : ""}
                        {t.pix > 0 && t.fatura ? " + " : ""}
                        {t.fatura ? `fatura ${BRL0.format(t.fatura)}` : ""}
                      </span>
                    )}
                  </td>
                  <td
                    className={`py-2 pr-3 text-right font-semibold tabular-nums ${
                      t.extra == null ? "" : t.extra > t.esperado * 0.1 ? "text-red-500" : t.extra < -t.esperado * 0.15 ? "text-amber-500" : "text-[var(--muted)]"
                    }`}
                  >
                    {t.extra == null ? "—" : `${t.extra > 0 ? "+" : ""}${BRL0.format(t.extra)}`}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{t.google > 0 ? BRL0.format(t.google) : "—"}</td>
                  <td className="py-2 text-xs text-[var(--muted)]">{t.nota}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Cartao>

      <Cartao>
        <Titulo sub="Tudo o que conta como custo, somado por mês. Os repasses da Clarear aparecem à parte: são a parte dela em custos que o Clube pagou, não um custo a mais. A Eagle entra no mês a que se refere: o que se paga num mês é do mês anterior.">
          Custos por mês
        </Titulo>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] text-left text-xs uppercase tracking-wider text-[var(--muted)]">
                <th className="py-2 pr-3 font-semibold">Mês</th>
                {porCategoria.map((c) => (
                  <th key={c.id} className="py-2 pr-3 text-right font-semibold">
                    {c.rotulo}
                  </th>
                ))}
                <th className="py-2 pr-3 text-right font-semibold">Total</th>
                <th className="py-2 pr-3 text-right font-semibold">Faturamento</th>
                <th className="py-2 pr-3 text-right font-semibold">Lucro</th>
                <th className="py-2 text-right font-semibold">Repasses Clarear</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.chave} className="border-b border-[var(--line)]">
                  <td className="py-2 pr-3 font-medium">{l.nome}</td>
                  {porCategoria.map((c) => (
                    <td key={c.id} className="py-2 pr-3 text-right tabular-nums">
                      {(l.custos[c.id] ?? 0) > 0 ? BRL0.format(l.custos[c.id] ?? 0) : "—"}
                    </td>
                  ))}
                  <td className="py-2 pr-3 text-right font-semibold tabular-nums">{BRL0.format(l.total)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{l.bruto == null ? "—" : BRL0.format(l.bruto)}</td>
                  <td className={`py-2 pr-3 text-right font-semibold tabular-nums ${l.resultado == null ? "" : l.resultado >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                    {l.resultado == null ? "—" : BRL0.format(l.resultado)}
                  </td>
                  <td className="py-2 text-right tabular-nums text-[var(--muted)]">{BRL0.format(l.repasses)}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="py-2 pr-3">Ano</td>
                {porCategoria.map((c) => (
                  <td key={c.id} className="py-2 pr-3 text-right tabular-nums">
                    {BRL0.format(c.valor)}
                  </td>
                ))}
                <td className="py-2 pr-3 text-right tabular-nums">{BRL0.format(custo)}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{BRL0.format(fat)}</td>
                <td className={`py-2 pr-3 text-right tabular-nums ${fat - custoComFat >= 0 ? "text-emerald-500" : "text-red-500"}`}>{BRL0.format(fat - custoComFat)}</td>
                <td className="py-2 text-right tabular-nums text-[var(--muted)]">{BRL0.format(repasses)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-[var(--muted)]">
          Fonte: {fin.fonte} Atualizado em {fin.atualizadoEm.split("-").reverse().join("/")}. O detalhe de cada comprovante, com print e conversa, fica no painel de custos
          do Claude.
        </p>
      </Cartao>
    </div>
  );
}
