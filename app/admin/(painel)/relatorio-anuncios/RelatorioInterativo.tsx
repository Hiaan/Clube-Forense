"use client";

// Relatório de anúncios 2026, versão interativa para apresentar.
//
// Tudo o que a pessoa personaliza (títulos, destaques, comentários de cada mês,
// tema, cor, seções visíveis, anúncios escondidos) fica salvo no navegador
// (localStorage). Os números vêm de lib/relatorioAnuncios2026.json e não mudam aqui.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";

/* ------------------------------------------------------------------ tipos */

export interface Anuncio {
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
  /** Onde o vídeo do anúncio abre (buscado na Meta; ver lib/linksAnuncios.ts). */
  link?: { ver: string; gerenciador: string; biblioteca: string | null };
}

export interface Mes {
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
  vendas?: { faturas: number; bruto: number };
}

export interface LinhaPublico {
  idade: string;
  genero: string;
  alcance: number;
  impr: number;
  gasto: number;
  cliques: number;
  compras: number;
}

export interface Dados {
  conta: string;
  periodo: string;
  extraidoEm: string;
  vendasFonte: string;
  meses: Mes[];
  publico?: { periodo: string; fonte: string; linhas: LinhaPublico[] };
}

type Metrica = "investXfat" | "vendas" | "roas" | "cpc" | "ctr" | "alcance" | "compras";
type SecaoId = "kpis" | "grafico" | "destaques" | "roas" | "publico" | "mes" | "ranking";

interface Config {
  titulo: string;
  subtitulo: string;
  destaques: string[] | null; // null = gerados automaticamente
  notas: Record<string, string>;
  tema: "claro" | "escuro";
  cor: string;
  secoes: Record<SecaoId, boolean>;
  titulosSecoes: Record<SecaoId, string>;
  ocultos: string[];
}

const PADRAO: Config = {
  titulo: "Resultados de tráfego pago 2026",
  subtitulo: "Clube Forense · Meta Ads × vendas na Eduzz",
  destaques: null,
  notas: {},
  tema: "escuro",
  cor: "#ffcd07",
  secoes: { kpis: true, grafico: true, destaques: true, roas: true, publico: true, mes: true, ranking: true },
  titulosSecoes: {
    kpis: "Visão geral",
    grafico: "Investimento × faturamento",
    destaques: "Destaques",
    roas: "ROAS mês a mês",
    mes: "Raio-x do mês",
    ranking: "Anúncios que mais performaram",
    publico: "Quem compra",
  },
  ocultos: [],
};

const CHAVE_LS = "relatorio-anuncios-2026:v1";
const CORES = ["#ffcd07", "#22c55e", "#3b82f6", "#a855f7", "#f97316", "#ef4444"];

/* ------------------------------------------------------------ formatação */

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const BRL0 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const INT = new Intl.NumberFormat("pt-BR");
const dec = (v: number, c = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
const fx = (v: number) => `${dec(v)}x`;
const pct = (v: number) => `${dec(v)}%`;
const curto = (v: number) =>
  v >= 1_000_000 ? `R$ ${dec(v / 1_000_000, 2)} mi` : v >= 1000 ? `R$ ${dec(v / 1000, 1)} mil` : BRL0.format(v);
const curtoN = (v: number) => (v >= 1_000_000 ? `${dec(v / 1_000_000, 1)} mi` : v >= 1000 ? `${dec(v / 1000, 1)} mil` : INT.format(v));
const abrev = (nome: string) => nome.slice(0, 3);
const chaveAnuncio = (mes: string, a: Anuncio) => `${mes}|${a.nome}|${a.gasto}`;

/* ------------------------------------------------------------------ hooks */

function useConfig() {
  const [cfg, setCfg] = useState<Config>(PADRAO);
  const carregado = useRef(false);
  useEffect(() => {
    let salvo: Partial<Config> | null = null;
    try {
      const bruto = localStorage.getItem(CHAVE_LS);
      if (bruto) salvo = JSON.parse(bruto) as Partial<Config>;
    } catch {
      /* navegador sem localStorage: segue com o padrão */
    }
    // Aplica depois da primeira renderização (a do servidor usa o padrão) e só
    // então libera o salvamento, para não sobrescrever o que estava guardado.
    queueMicrotask(() => {
      if (salvo)
        setCfg({
          ...PADRAO,
          ...salvo,
          secoes: { ...PADRAO.secoes, ...salvo.secoes },
          titulosSecoes: { ...PADRAO.titulosSecoes, ...salvo.titulosSecoes },
        });
      carregado.current = true;
    });
  }, []);
  useEffect(() => {
    if (!carregado.current) return;
    try {
      localStorage.setItem(CHAVE_LS, JSON.stringify(cfg));
    } catch {
      /* ignora */
    }
  }, [cfg]);
  const atualizar = useCallback((p: Partial<Config> | ((c: Config) => Partial<Config>)) => {
    setCfg((c) => ({ ...c, ...(typeof p === "function" ? p(c) : p) }));
  }, []);
  return [cfg, atualizar, () => setCfg(PADRAO)] as const;
}

/** Número que sobe até o valor quando aparece ou muda. */
function useContador(alvo: number, dur = 900) {
  const [v, setV] = useState(alvo);
  const de = useRef(0);
  useEffect(() => {
    const inicio = performance.now();
    const origem = de.current;
    let raf = 0;
    const passo = (t: number) => {
      const p = Math.min(1, (t - inicio) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      setV(origem + (alvo - origem) * e);
      if (p < 1) raf = requestAnimationFrame(passo);
      else de.current = alvo;
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [alvo, dur]);
  return v;
}

/* --------------------------------------------------------- peças básicas */

function Editavel({
  valor,
  onSalvar,
  ativo,
  className,
  multilinha,
}: {
  valor: string;
  onSalvar: (v: string) => void;
  ativo: boolean;
  className?: string;
  multilinha?: boolean;
}) {
  if (!ativo) return <span className={className}>{valor}</span>;
  return (
    <span
      contentEditable
      suppressContentEditableWarning
      onBlur={(e) => onSalvar((e.currentTarget.textContent ?? "").trim())}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !multilinha) {
          e.preventDefault();
          (e.currentTarget as HTMLElement).blur();
        }
      }}
      className={`${className ?? ""} cursor-text rounded-md outline-2 outline-dashed outline-offset-4 outline-[var(--ac)]/60 focus:outline-[var(--ac)]`}
    >
      {valor}
    </span>
  );
}

function Cartao({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div
      className={`rounded-3xl border border-[var(--line)] bg-[var(--card)] p-5 shadow-[0_1px_0_rgba(255,255,255,0.03),0_20px_40px_-24px_rgba(0,0,0,0.35)] sm:p-7 ${className}`}
      style={style}
    >
      {children}
    </div>
  );
}

function TituloSecao({
  id,
  cfg,
  editar,
  onTitulo,
  extra,
  sub,
}: {
  id: SecaoId;
  cfg: Config;
  editar: boolean;
  onTitulo: (id: SecaoId, v: string) => void;
  extra?: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[var(--ink)] sm:text-2xl">
          <Editavel valor={cfg.titulosSecoes[id]} ativo={editar} onSalvar={(v) => onTitulo(id, v || PADRAO.titulosSecoes[id])} />
        </h2>
        {sub && <p className="mt-1 text-sm text-[var(--muted)]">{sub}</p>}
      </div>
      {extra}
    </div>
  );
}

function Abas<T extends string>({ opcoes, valor, onChange }: { opcoes: { id: T; rotulo: string }[]; valor: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-2xl bg-[var(--soft)] p-1 print:hidden">
      {opcoes.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
            valor === o.id ? "bg-[var(--ac)] text-black shadow" : "text-[var(--muted)] hover:text-[var(--ink)]"
          }`}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}

function Sparkline({ valores, cor }: { valores: number[]; cor: string }) {
  if (valores.length < 2) return null;
  const W = 120;
  const H = 32;
  const max = Math.max(...valores);
  const min = Math.min(...valores);
  const pts = valores.map((v, i) => [(i / (valores.length - 1)) * W, H - 3 - ((v - min) / (max - min || 1)) * (H - 6)]);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-8 w-28" aria-hidden>
      <path d={`${d} L${W},${H} L0,${H} Z`} fill={cor} opacity={0.12} />
      <path d={d} fill="none" stroke={cor} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function Kpi({
  rotulo,
  valor,
  formato,
  rodape,
  serie,
  destaque,
}: {
  rotulo: string;
  valor: number;
  formato: (v: number) => string;
  rodape: string;
  serie: number[];
  destaque?: boolean;
}) {
  const v = useContador(valor);
  return (
    <div
      className={`group relative overflow-hidden rounded-3xl border p-5 transition hover:-translate-y-0.5 ${
        destaque ? "border-transparent bg-[var(--ac)] text-black" : "border-[var(--line)] bg-[var(--card)] text-[var(--ink)]"
      }`}
    >
      <p className={`text-[11px] font-bold uppercase tracking-[0.16em] ${destaque ? "text-black/60" : "text-[var(--muted)]"}`}>{rotulo}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums sm:text-[2rem]">{formato(v)}</p>
      <div className="mt-3 flex items-end justify-between gap-2">
        <p className={`text-xs ${destaque ? "text-black/70" : "text-[var(--muted)]"}`}>{rodape}</p>
        <Sparkline valores={serie} cor={destaque ? "#000000" : "var(--ac)"} />
      </div>
    </div>
  );
}

function Miniatura({ a, grande }: { a: Anuncio; grande?: boolean }) {
  const cls = grande ? "h-36 w-24" : "h-24 w-16";
  const imagem = a.img ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={a.img} alt={`Anúncio ${a.nome}`} loading="lazy" className={`${cls} shrink-0 rounded-xl bg-black/80 object-contain`} />
  ) : (
    <span className={`${cls} block shrink-0 rounded-xl bg-[var(--soft)]`} />
  );
  if (!a.link) return imagem;
  // Com o link: clicar na miniatura abre o vídeo do anúncio numa aba nova.
  return (
    <a
      href={a.link.ver}
      target="_blank"
      rel="noopener noreferrer"
      title={`Abrir o vídeo de “${a.nome}”`}
      className="group relative shrink-0"
    >
      {imagem}
      <span className="pointer-events-none absolute inset-0 grid place-items-center rounded-xl bg-black/0 transition group-hover:bg-black/40">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--ac)] text-black opacity-90 shadow transition group-hover:scale-110 group-hover:opacity-100">
          ▶
        </span>
      </span>
    </a>
  );
}

/** Nome do anúncio com o link do vídeo, e os atalhos para o Gerenciador e a Biblioteca. */
function NomeAnuncio({ a, classe }: { a: Anuncio; classe: string }) {
  if (!a.link) {
    return (
      <p className={classe} title={a.nome}>
        {a.nome}
      </p>
    );
  }
  return (
    <>
      <a href={a.link.ver} target="_blank" rel="noopener noreferrer" className={`${classe} block hover:underline`} title={`Abrir o vídeo de “${a.nome}”`}>
        {a.nome}
      </a>
      <p className="text-[11px] print:hidden">
        <a href={a.link.gerenciador} target="_blank" rel="noopener noreferrer" className="text-[var(--muted)] hover:text-[var(--ac)]">
          Gerenciador
        </a>
        {a.link.biblioteca && (
          <>
            {" · "}
            <a href={a.link.biblioteca} target="_blank" rel="noopener noreferrer" className="text-[var(--muted)] hover:text-[var(--ac)]">
              Biblioteca
            </a>
          </>
        )}
      </p>
    </>
  );
}

function Delta({ atual, anterior, inverso, neutro }: { atual: number; anterior?: number; inverso?: boolean; neutro?: boolean }) {
  if (anterior == null || !anterior) return null;
  const d = (atual - anterior) / anterior;
  const bom = inverso ? d < 0 : d > 0;
  return (
    <span className={`ml-1 text-[11px] font-semibold ${neutro ? "text-[var(--muted)]" : bom ? "text-emerald-500" : "text-rose-500"}`}>
      {d > 0 ? "▲" : "▼"} {dec(Math.abs(d) * 100, 0)}%
    </span>
  );
}

/* ---------------------------------------------------------------- gráficos */

const METRICAS: { id: Metrica; rotulo: string }[] = [
  { id: "investXfat", rotulo: "Invest. × Faturamento" },
  { id: "roas", rotulo: "ROAS" },
  { id: "cpc", rotulo: "CPC" },
  { id: "ctr", rotulo: "CTR" },
  { id: "alcance", rotulo: "Alcance" },
  { id: "vendas", rotulo: "Vendas Eduzz × Meta" },
  { id: "compras", rotulo: "Compras (Meta)" },
];

function GraficoPrincipal({
  meses,
  metrica,
  selecionado,
  onSelecionar,
  alto,
}: {
  meses: Mes[];
  metrica: Metrica;
  selecionado: string | null;
  onSelecionar: (chave: string) => void;
  alto?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 1000;
  const H = alto ? 440 : 340;
  const pad = { t: 30, b: 46, l: 8, r: 8 };
  const n = meses.length;
  const col = (W - pad.l - pad.r) / Math.max(n, 1);
  const base = H - pad.b;
  const alturaUtil = base - pad.t;

  const roasDe = (m: Mes) => (m.vendas ? m.vendas.bruto / m.gasto : null);
  const valor = (m: Mes): number | null => {
    switch (metrica) {
      case "roas":
        return roasDe(m);
      case "cpc":
        return m.cpc;
      case "ctr":
        return m.ctr;
      case "alcance":
        return m.alcance;
      case "compras":
        return m.compras;
      default:
        return m.gasto;
    }
  };
  const fmt = (v: number) =>
    metrica === "roas" ? fx(v) : metrica === "cpc" ? BRL.format(v) : metrica === "ctr" ? pct(v) : metrica === "alcance" ? curtoN(v) : metrica === "compras" ? INT.format(v) : curto(v);

  const maxDuplo = Math.max(1, ...meses.map((m) => Math.max(m.gasto, m.vendas?.bruto ?? 0)));
  const maxVendas = Math.max(1, ...meses.map((m) => Math.max(m.compras, m.vendas?.faturas ?? 0)));
  const valores = meses.map(valor);
  const maxSimples = Math.max(1, ...valores.map((v) => v ?? 0));
  const roasVals = meses.map(roasDe);
  const maxRoas = Math.max(1, ...roasVals.map((v) => v ?? 0));
  const yRoas = (v: number) => base - (v / (maxRoas * 1.15)) * alturaUtil;
  const linhaRoas = meses
    .map((m, i) => (roasVals[i] != null ? `${pad.l + col * (i + 0.5)},${yRoas(roasVals[i]!)}` : null))
    .filter(Boolean) as string[];

  const m = hover != null ? meses[hover] : null;

  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none" role="img" aria-label="Gráfico por mês">
        <defs>
          <linearGradient id="gAc" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--ac)" stopOpacity={1} />
            <stop offset="1" stopColor="var(--ac)" stopOpacity={0.55} />
          </linearGradient>
          <linearGradient id="gInk" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--ink)" stopOpacity={0.55} />
            <stop offset="1" stopColor="var(--ink)" stopOpacity={0.25} />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={pad.l} x2={W - pad.r} y1={base - alturaUtil * f} y2={base - alturaUtil * f} stroke="var(--line)" />
        ))}
        {meses.map((mm, i) => {
          const x0 = pad.l + col * i;
          const ativo = hover === i || selecionado === mm.chave;
          const desbotar = hover != null && hover !== i;
          return (
            <g
              key={mm.chave}
              onMouseEnter={() => setHover(i)}
              onClick={() => onSelecionar(mm.chave)}
              className="cursor-pointer"
              style={{ opacity: desbotar ? 0.45 : 1, transition: "opacity .2s" }}
            >
              <rect x={x0} y={pad.t - 10} width={col} height={alturaUtil + 10} fill={ativo ? "var(--soft)" : "transparent"} rx={14} />
              {metrica === "investXfat" ? (
                <>
                  <rect
                    x={x0 + col * 0.18}
                    width={col * 0.3}
                    y={base - (mm.gasto / maxDuplo) * alturaUtil}
                    height={(mm.gasto / maxDuplo) * alturaUtil}
                    rx={6}
                    fill="url(#gInk)"
                    style={{ transition: "all .5s cubic-bezier(.2,.8,.2,1)" }}
                  />
                  {mm.vendas && (
                    <rect
                      x={x0 + col * 0.52}
                      width={col * 0.3}
                      y={base - (mm.vendas.bruto / maxDuplo) * alturaUtil}
                      height={(mm.vendas.bruto / maxDuplo) * alturaUtil}
                      rx={6}
                      fill="url(#gAc)"
                      style={{ transition: "all .5s cubic-bezier(.2,.8,.2,1)" }}
                    />
                  )}
                </>
              ) : metrica === "vendas" ? (
                <>
                  {mm.vendas && (
                    <>
                      <rect
                        x={x0 + col * 0.18}
                        width={col * 0.3}
                        y={base - (mm.vendas.faturas / maxVendas) * alturaUtil}
                        height={(mm.vendas.faturas / maxVendas) * alturaUtil}
                        rx={6}
                        fill="url(#gAc)"
                        style={{ transition: "all .5s cubic-bezier(.2,.8,.2,1)" }}
                      />
                      <text x={x0 + col * 0.33} y={base - (mm.vendas.faturas / maxVendas) * alturaUtil - 7} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--ink)">
                        {mm.vendas.faturas}
                      </text>
                    </>
                  )}
                  <rect
                    x={x0 + col * 0.52}
                    width={col * 0.3}
                    y={base - (mm.compras / maxVendas) * alturaUtil}
                    height={(mm.compras / maxVendas) * alturaUtil}
                    rx={6}
                    fill="url(#gInk)"
                    style={{ transition: "all .5s cubic-bezier(.2,.8,.2,1)" }}
                  />
                  <text x={x0 + col * 0.67} y={base - (mm.compras / maxVendas) * alturaUtil - 7} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--muted)">
                    {mm.compras}
                  </text>
                </>
              ) : (
                valores[i] != null && (
                  <>
                    <rect
                      x={x0 + col * 0.22}
                      width={col * 0.56}
                      y={base - ((valores[i] as number) / maxSimples) * alturaUtil}
                      height={((valores[i] as number) / maxSimples) * alturaUtil}
                      rx={8}
                      fill="url(#gAc)"
                      style={{ transition: "all .5s cubic-bezier(.2,.8,.2,1)" }}
                    />
                    <text
                      x={x0 + col / 2}
                      y={base - ((valores[i] as number) / maxSimples) * alturaUtil - 8}
                      textAnchor="middle"
                      fontSize={13}
                      fontWeight={700}
                      fill="var(--ink)"
                    >
                      {fmt(valores[i] as number)}
                    </text>
                  </>
                )
              )}
              <text x={x0 + col / 2} y={base + 20} textAnchor="middle" fontSize={13} fontWeight={ativo ? 700 : 500} fill={ativo ? "var(--ink)" : "var(--muted)"}>
                {abrev(mm.nome)}
              </text>
              {mm.parcial && (
                <text x={x0 + col / 2} y={base + 36} textAnchor="middle" fontSize={10} fill="var(--muted)">
                  até 16
                </text>
              )}
            </g>
          );
        })}
        {metrica === "investXfat" && linhaRoas.length > 1 && (
          <g pointerEvents="none">
            <polyline points={linhaRoas.join(" ")} fill="none" stroke="var(--ink)" strokeWidth={2.5} strokeLinejoin="round" strokeDasharray="1 0" />
            {meses.map((mm, i) =>
              roasVals[i] != null ? (
                <g key={mm.chave}>
                  <circle cx={pad.l + col * (i + 0.5)} cy={yRoas(roasVals[i]!)} r={hover === i ? 7 : 5} fill="var(--card)" stroke="var(--ink)" strokeWidth={2.5} />
                  <text
                    x={pad.l + col * (i + 0.5)}
                    y={yRoas(roasVals[i]!) - 12}
                    textAnchor="middle"
                    fontSize={13}
                    fontWeight={700}
                    fill="var(--ink)"
                    stroke="var(--card)"
                    strokeWidth={4}
                    paintOrder="stroke"
                  >
                    {fx(roasVals[i]!)}
                  </text>
                </g>
              ) : null,
            )}
          </g>
        )}
        <line x1={pad.l} x2={W - pad.r} y1={base} y2={base} stroke="var(--line)" strokeWidth={1.5} />
      </svg>

      {metrica === "vendas" && (
        <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[var(--muted)]">
          <span className="flex items-center gap-1.5">
            <i className="inline-block h-3 w-3 rounded bg-[var(--ac)]" /> Vendas pagas na Eduzz (todas as origens)
          </span>
          <span className="flex items-center gap-1.5">
            <i className="inline-block h-3 w-3 rounded bg-[var(--ink)] opacity-50" /> Compras atribuídas pelo pixel do Meta
          </span>
          <span className="ml-auto print:hidden">A diferença mostra o que o pixel não rastreou ou veio de outros canais</span>
        </div>
      )}

      {metrica === "investXfat" && (
        <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[var(--muted)]">
          <span className="flex items-center gap-1.5">
            <i className="inline-block h-3 w-3 rounded bg-[var(--ink)] opacity-50" /> Investimento no Meta
          </span>
          <span className="flex items-center gap-1.5">
            <i className="inline-block h-3 w-3 rounded bg-[var(--ac)]" /> Faturamento Eduzz
          </span>
          <span className="flex items-center gap-1.5">
            <i className="inline-block h-3 w-3 rounded-full border-2 border-[var(--ink)]" /> ROAS
          </span>
          <span className="ml-auto print:hidden">Clique num mês para ver o raio-x</span>
        </div>
      )}

      {m && hover != null && (
        <div
          className="pointer-events-none absolute top-2 z-10 w-60 -translate-x-1/2 rounded-2xl border border-[var(--line)] bg-[var(--card)]/95 p-3 text-xs shadow-2xl backdrop-blur"
          style={{ left: `${Math.min(88, Math.max(12, ((hover + 0.5) / n) * 100))}%` }}
        >
          <p className="mb-1.5 text-sm font-semibold text-[var(--ink)]">
            {m.nome} {m.parcial ? "(até 16/12)" : ""}
          </p>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 tabular-nums text-[var(--muted)]">
            <dt>Investimento</dt>
            <dd className="text-right text-[var(--ink)]">{BRL0.format(m.gasto)}</dd>
            <dt>Faturamento</dt>
            <dd className="text-right text-[var(--ink)]">{m.vendas ? BRL0.format(m.vendas.bruto) : "—"}</dd>
            <dt>Lucro</dt>
            <dd className={`text-right font-semibold ${m.vendas && m.vendas.bruto - m.gasto < 0 ? "text-rose-500" : "text-emerald-500"}`}>
              {m.vendas ? BRL0.format(m.vendas.bruto - m.gasto) : "—"}
            </dd>
            <dt>ROAS</dt>
            <dd className="text-right font-semibold text-[var(--ink)]">{m.vendas ? fx(m.vendas.bruto / m.gasto) : "—"}</dd>
            <dt>Vendas Eduzz</dt>
            <dd className="text-right text-[var(--ink)]">{m.vendas?.faturas ?? "—"}</dd>
            <dt>Compras (Meta)</dt>
            <dd className="text-right text-[var(--ink)]">{m.compras}</dd>
            <dt>CPC</dt>
            <dd className="text-right text-[var(--ink)]">{BRL.format(m.cpc)}</dd>
            <dt>CTR</dt>
            <dd className="text-right text-[var(--ink)]">{pct(m.ctr)}</dd>
            <dt>Alcance</dt>
            <dd className="text-right text-[var(--ink)]">{INT.format(m.alcance)}</dd>
          </dl>
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- cálculos */

function resumo(meses: Mes[]) {
  const gasto = meses.reduce((a, m) => a + m.gasto, 0);
  const comVendas = meses.filter((m) => m.vendas);
  const gastoComVendas = comVendas.reduce((a, m) => a + m.gasto, 0);
  const bruto = comVendas.reduce((a, m) => a + (m.vendas?.bruto ?? 0), 0);
  const faturas = comVendas.reduce((a, m) => a + (m.vendas?.faturas ?? 0), 0);
  const cliques = meses.reduce((a, m) => a + m.cliques, 0);
  const impr = meses.reduce((a, m) => a + m.impressoes, 0);
  const compras = meses.reduce((a, m) => a + m.compras, 0);
  return {
    gasto,
    gastoComVendas,
    bruto,
    faturas,
    roas: gastoComVendas ? bruto / gastoComVendas : 0,
    // Faturamento menos o investimento em anúncios, nos meses com vendas (o
    // mesmo recorte do ROAS). Não desconta taxa, imposto nem outros custos.
    lucro: bruto - gastoComVendas,
    cpc: cliques ? gasto / cliques : 0,
    ctr: impr ? (cliques / impr) * 100 : 0,
    cliques,
    impr,
    compras,
    custoVenda: faturas ? gastoComVendas / faturas : 0,
    comprasMetaComVendas: comVendas.reduce((a, m) => a + m.compras, 0),
    comVendas,
  };
}

const IDADES = ["18–24", "25–34", "35–44", "45–54", "55–64", "65+"];

function resumoPublico(linhas: LinhaPublico[]) {
  const soma = (f: (l: LinhaPublico) => boolean) => {
    const ls = linhas.filter(f);
    const gasto = ls.reduce((a, l) => a + l.gasto, 0);
    const compras = ls.reduce((a, l) => a + l.compras, 0);
    const cliques = ls.reduce((a, l) => a + l.cliques, 0);
    const impr = ls.reduce((a, l) => a + l.impr, 0);
    const alcance = ls.reduce((a, l) => a + l.alcance, 0);
    return { gasto, compras, cliques, impr, alcance, cpa: compras ? gasto / compras : null, ctr: impr ? (cliques / impr) * 100 : 0 };
  };
  const total = soma(() => true);
  const generos = {
    Masculino: soma((l) => l.genero === "Masculino"),
    Feminino: soma((l) => l.genero === "Feminino"),
  };
  const idades = IDADES.map((idade) => ({
    idade,
    tudo: soma((l) => l.idade === idade),
    m: soma((l) => l.idade === idade && l.genero === "Masculino"),
    f: soma((l) => l.idade === idade && l.genero === "Feminino"),
  }));
  const combos = linhas
    .filter((l) => IDADES.includes(l.idade) && l.genero !== "Sem categoria")
    .sort((a, b) => b.compras - a.compras);
  const semCategoria = total.compras - generos.Masculino.compras - generos.Feminino.compras;
  // Porcentagens sempre sobre as compras com idade e gênero informados.
  const conhecidas = Math.max(1, generos.Masculino.compras + generos.Feminino.compras);
  return { total, generos, idades, topCombo: combos[0], semCategoria, conhecidas };
}

function destaquesAuto(meses: Mes[], publico?: LinhaPublico[]): string[] {
  const r = resumo(meses);
  const out: string[] = [];
  if (r.comVendas.length) {
    out.push(`Cada R$ 1 investido em anúncios voltou como R$ ${dec(r.roas)} em vendas na Eduzz (ROAS ${fx(r.roas)}).`);
    const melhor = [...r.comVendas].sort((a, b) => b.vendas!.bruto / b.gasto - a.vendas!.bruto / a.gasto)[0];
    out.push(`Melhor retorno em ${melhor.nome}: ROAS ${fx(melhor.vendas!.bruto / melhor.gasto)} com ${curto(melhor.gasto)} investidos.`);
    const fat = [...r.comVendas].sort((a, b) => b.vendas!.bruto - a.vendas!.bruto)[0];
    out.push(`Maior faturamento em ${fat.nome}: ${curto(fat.vendas!.bruto)} em ${fat.vendas!.faturas} vendas.`);
  }
  const cpc = [...meses].sort((a, b) => a.cpc - b.cpc)[0];
  if (cpc) out.push(`Clique mais barato em ${cpc.nome}: CPC de ${BRL.format(cpc.cpc)} e CTR de ${pct(cpc.ctr)}.`);
  const todos = meses.flatMap((m) => m.principais.concat(m.melhores).map((a) => ({ a, m })));
  const top = todos.filter((x) => x.a.compras).sort((x, y) => (y.a.compras ?? 0) - (x.a.compras ?? 0))[0];
  if (top) out.push(`Anúncio campeão de compras: “${top.a.nome}”, ${top.a.compras} compras em ${top.m.nome.toLowerCase()}.`);
  if (publico?.length) {
    const p = resumoPublico(publico);
    const topIdade = [...p.idades].sort((a, b) => b.tudo.compras - a.tudo.compras)[0];
    const lider = p.generos.Masculino.compras >= p.generos.Feminino.compras ? "Homens" : "Mulheres";
    const g = lider === "Homens" ? p.generos.Masculino : p.generos.Feminino;
    out.push(
      `Quem mais compra pelos anúncios: ${lider.toLowerCase()} (${dec((g.compras / p.conhecidas) * 100, 0)}% das compras) e a faixa de ${topIdade.idade} anos (${dec((topIdade.tudo.compras / p.conhecidas) * 100, 0)}%).`,
    );
  }
  return out;
}

/* ------------------------------------------------------------- componente */

export default function RelatorioInterativo({ dados }: { dados: Dados }) {
  const [cfg, atualizar, restaurar] = useConfig();
  const [editar, setEditar] = useState(false);
  const [painel, setPainel] = useState(false);
  const [metrica, setMetrica] = useState<Metrica>("investXfat");
  const [ini, setIni] = useState(0);
  const ultimoComVendas = dados.meses.reduce((u, m, i) => (m.vendas ? i : u), dados.meses.length - 1);
  const [fim, setFim] = useState(ultimoComVendas);
  const [mesSel, setMesSel] = useState<string>(dados.meses.find((m) => m.chave === "2026-10")?.chave ?? dados.meses[0].chave);
  const [ordem, setOrdem] = useState<"compras" | "cpa" | "gasto" | "ctr">("compras");
  const [metPub, setMetPub] = useState<"compras" | "cpa" | "gasto" | "ctr">("compras");
  const [apresentando, setApresentando] = useState(false);
  const [slide, setSlide] = useState(0);
  const raiz = useRef<HTMLDivElement>(null);

  const meses = useMemo(() => dados.meses.slice(Math.min(ini, fim), Math.max(ini, fim) + 1), [dados.meses, ini, fim]);
  const r = useMemo(() => resumo(meses), [meses]);
  const destaques = cfg.destaques ?? destaquesAuto(meses, dados.publico?.linhas);
  const pub = useMemo(() => (dados.publico ? resumoPublico(dados.publico.linhas) : null), [dados.publico]);
  const mes = dados.meses.find((m) => m.chave === mesSel) ?? meses[0];
  const idxMes = dados.meses.findIndex((m) => m.chave === mes.chave);
  const anterior = idxMes > 0 ? dados.meses[idxMes - 1] : undefined;

  const ranking = useMemo(() => {
    const vistos = new Set<string>();
    const lista: { a: Anuncio; m: Mes; k: string }[] = [];
    for (const m of meses)
      for (const a of m.principais.concat(m.melhores)) {
        const k = chaveAnuncio(m.chave, a);
        if (vistos.has(k)) continue;
        vistos.add(k);
        lista.push({ a, m, k });
      }
    const visiveis = editar ? lista : lista.filter((x) => !cfg.ocultos.includes(x.k));
    const ord = {
      compras: (x: (typeof lista)[number]) => -(x.a.compras ?? 0) * 1e6 + (x.a.cpa ?? 1e9) / 1e3,
      cpa: (x: (typeof lista)[number]) => ((x.a.compras ?? 0) >= 2 ? (x.a.cpa ?? 1e9) : 1e9),
      gasto: (x: (typeof lista)[number]) => -x.a.gasto,
      ctr: (x: (typeof lista)[number]) => (x.a.gasto >= 500 ? -(x.a.ctr ?? 0) : 0),
    }[ordem];
    return visiveis.sort((x, y) => ord(x) - ord(y)).slice(0, 12);
  }, [meses, ordem, editar, cfg.ocultos]);

  const tema: CSSProperties =
    cfg.tema === "escuro"
      ? ({
          "--bg": "#0b0d12",
          "--card": "#12151c",
          "--soft": "#1b1f29",
          "--ink": "#f5f6f8",
          "--muted": "#8b93a3",
          "--line": "#232835",
          "--ac": cfg.cor,
          "--ac-ink": cfg.cor,
        } as CSSProperties)
      : ({
          "--bg": "#f4f5f8",
          "--card": "#ffffff",
          "--soft": "#eef0f4",
          "--ink": "#0f1219",
          "--muted": "#6b7280",
          "--line": "#e5e7eb",
          "--ac": cfg.cor,
          "--ac-ink": `color-mix(in srgb, ${cfg.cor} 62%, #000)`,
        } as CSSProperties);

  const tituloSecao = (id: SecaoId, v: string) => atualizar((c) => ({ titulosSecoes: { ...c.titulosSecoes, [id]: v } }));

  /* ---- seções (as mesmas peças servem para a página e para os slides) ---- */

  const secKpis = (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kpi rotulo="Investimento Meta" valor={r.gasto} formato={(v) => BRL0.format(v)} rodape={`${meses.length} meses`} serie={meses.map((m) => m.gasto)} />
      <Kpi
        rotulo="Faturamento Eduzz"
        valor={r.bruto}
        formato={(v) => BRL0.format(v)}
        rodape={`${INT.format(r.faturas)} vendas pagas`}
        serie={r.comVendas.map((m) => m.vendas!.bruto)}
      />
      <Kpi rotulo="ROAS" valor={r.roas} formato={fx} rodape={r.comVendas.length < meses.length ? "só meses com vendas da Eduzz" : "faturamento ÷ investimento"} serie={r.comVendas.map((m) => m.vendas!.bruto / m.gasto)} destaque />
      <Kpi
        rotulo="Lucro (fat. − invest.)"
        valor={r.lucro}
        formato={(v) => BRL0.format(v)}
        rodape={r.comVendas.length < meses.length ? "faturamento − investimento, meses com vendas" : "faturamento − investimento em anúncios"}
        serie={r.comVendas.map((m) => m.vendas!.bruto - m.gasto)}
      />
      <Kpi
        rotulo="Vendas Eduzz"
        valor={r.faturas}
        formato={(v) => INT.format(Math.round(v))}
        rodape="faturas pagas, todas as origens"
        serie={r.comVendas.map((m) => m.vendas!.faturas)}
      />
      <Kpi rotulo="Investimento por venda" valor={r.custoVenda} formato={(v) => BRL.format(v)} rodape="gasto ÷ vendas da Eduzz" serie={r.comVendas.map((m) => m.gasto / m.vendas!.faturas)} />
      <Kpi
        rotulo="Compras atribuídas (Meta)"
        valor={r.compras}
        formato={(v) => INT.format(Math.round(v))}
        rodape={r.faturas ? `pixel rastreou ${dec((r.comprasMetaComVendas / r.faturas) * 100, 0)}% das vendas da Eduzz` : "pelo pixel do Meta"}
        serie={meses.map((m) => m.compras)}
      />
      <Kpi rotulo="CPC médio" valor={r.cpc} formato={(v) => BRL.format(v)} rodape={`${INT.format(r.cliques)} cliques no link`} serie={meses.map((m) => m.cpc)} />
      <Kpi rotulo="CTR médio" valor={r.ctr} formato={pct} rodape={`${curtoN(r.impr)} impressões`} serie={meses.map((m) => m.ctr)} />
    </div>
  );

  const secGrafico = (alto?: boolean) => (
    <Cartao>
      <TituloSecao
        id="grafico"
        cfg={cfg}
        editar={editar}
        onTitulo={tituloSecao}
        sub={
          metrica === "investXfat"
            ? "Barras: investimento e faturamento. Linha: ROAS."
            : metrica === "vendas"
              ? "Vendas reais da Eduzz comparadas com as compras que o pixel do Meta atribuiu."
              : undefined
        }
        extra={<Abas opcoes={METRICAS} valor={metrica} onChange={setMetrica} />}
      />
      <GraficoPrincipal
        meses={meses}
        metrica={metrica}
        selecionado={mesSel}
        alto={alto}
        onSelecionar={(k) => {
          setMesSel(k);
          if (!apresentando) document.getElementById("sec-mes")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />
    </Cartao>
  );

  const secDestaques = (
    <Cartao>
      <TituloSecao
        id="destaques"
        cfg={cfg}
        editar={editar}
        onTitulo={tituloSecao}
        extra={
          editar ? (
            <div className="flex gap-2 print:hidden">
              <button
                onClick={() => atualizar({ destaques: [...destaques, "Novo destaque"] })}
                className="rounded-xl bg-[var(--soft)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)]"
              >
                + Adicionar
              </button>
              {cfg.destaques && (
                <button onClick={() => atualizar({ destaques: null })} className="rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--muted)]">
                  Voltar aos automáticos
                </button>
              )}
            </div>
          ) : undefined
        }
      />
      <ol className="grid gap-3 md:grid-cols-2">
        {destaques.map((d, i) => (
          <li key={i} className="group flex gap-4 rounded-2xl bg-[var(--soft)] p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--ac)] text-sm font-bold text-black">{i + 1}</span>
            <p className="flex-1 text-[15px] leading-relaxed text-[var(--ink)]">
              <Editavel
                valor={d}
                ativo={editar}
                multilinha
                onSalvar={(v) => {
                  const novo = [...destaques];
                  novo[i] = v;
                  atualizar({ destaques: novo.filter(Boolean) });
                }}
              />
            </p>
            {editar && (
              <button
                onClick={() => atualizar({ destaques: destaques.filter((_, j) => j !== i) })}
                className="self-start text-xs text-[var(--muted)] hover:text-rose-500 print:hidden"
                aria-label="Remover destaque"
              >
                ✕
              </button>
            )}
          </li>
        ))}
      </ol>
    </Cartao>
  );

  const maxRoasMes = Math.max(1, ...r.comVendas.map((m) => m.vendas!.bruto / m.gasto));
  const secRoas = (
    <Cartao>
      <TituloSecao id="roas" cfg={cfg} editar={editar} onTitulo={tituloSecao} sub="Faturamento da Eduzz no mês ÷ investimento no Meta no mês." />
      {r.comVendas.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">Sem vendas da Eduzz nos meses escolhidos.</p>
      ) : (
        <div className="space-y-2">
          {r.comVendas.map((m) => {
            const roas = m.vendas!.bruto / m.gasto;
            const acima = roas >= r.roas;
            return (
              <button
                key={m.chave}
                onClick={() => setMesSel(m.chave)}
                className={`grid w-full grid-cols-[76px_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:bg-[var(--soft)] ${
                  mesSel === m.chave ? "bg-[var(--soft)]" : ""
                }`}
              >
                <span className="text-sm font-semibold text-[var(--ink)]">{m.nome}</span>
                <span className="relative block h-7 overflow-hidden rounded-lg bg-[var(--soft)]">
                  <span
                    className="absolute inset-y-0 left-0 block rounded-lg"
                    style={{ width: `${(roas / maxRoasMes) * 100}%`, background: acima ? "var(--ac)" : "color-mix(in srgb, var(--ac) 45%, transparent)", transition: "width .6s cubic-bezier(.2,.8,.2,1)" }}
                  />
                  <span className="absolute inset-y-0 left-2 flex items-center text-xs font-bold text-black">{fx(roas)}</span>
                </span>
                <span className="text-right text-xs leading-tight tabular-nums text-[var(--muted)]">
                  <span className="block text-[var(--ink)]">{curto(m.vendas!.bruto)}</span>
                  {curto(m.gasto)} invest. · {m.vendas!.faturas} vendas
                </span>
              </button>
            );
          })}
          <p className="pt-2 text-xs text-[var(--muted)]">
            Barras fortes = acima da média do período ({fx(r.roas)}). O faturamento inclui todas as vendas pagas na Eduzz, de qualquer origem; dezembro e
            Appmax ficam de fora.
          </p>
        </div>
      )}
    </Cartao>
  );

  const roasSel = mes.vendas ? mes.vendas.bruto / mes.gasto : null;
  const roasAnt = anterior?.vendas ? anterior.vendas.bruto / anterior.gasto : undefined;
  const secMes = (
    <Cartao>
      <TituloSecao
        id="mes"
        cfg={cfg}
        editar={editar}
        onTitulo={tituloSecao}
        extra={
          <div className="flex flex-wrap gap-1 print:hidden">
            {dados.meses.map((m) => (
              <button
                key={m.chave}
                onClick={() => setMesSel(m.chave)}
                className={`rounded-xl px-2.5 py-1 text-xs font-semibold transition ${
                  m.chave === mes.chave ? "bg-[var(--ac)] text-black" : "bg-[var(--soft)] text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                {abrev(m.nome)}
              </button>
            ))}
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1.9fr]">
        <div>
          <p className="text-4xl font-semibold tracking-tight text-[var(--ink)]">
            {mes.nome}
            <span className="ml-2 text-base font-normal text-[var(--muted)]">{mes.parcial ? "até 16/12" : "2026"}</span>
          </p>
          <dl className="mt-5 grid grid-cols-2 gap-3">
            {[
              { r: "Investimento", v: BRL0.format(mes.gasto), d: <Delta atual={mes.gasto} anterior={anterior?.gasto} neutro /> },
              { r: "Faturamento", v: mes.vendas ? BRL0.format(mes.vendas.bruto) : "—", d: mes.vendas ? <Delta atual={mes.vendas.bruto} anterior={anterior?.vendas?.bruto} /> : null },
              {
                r: "Lucro (fat. − invest.)",
                v: mes.vendas ? BRL0.format(mes.vendas.bruto - mes.gasto) : "—",
                d: mes.vendas && anterior?.vendas ? (
                  <Delta atual={mes.vendas.bruto - mes.gasto} anterior={anterior.vendas.bruto - anterior.gasto} />
                ) : null,
              },
              { r: "ROAS", v: roasSel ? fx(roasSel) : "—", d: roasSel ? <Delta atual={roasSel} anterior={roasAnt} /> : null },
              { r: "Vendas Eduzz", v: mes.vendas ? String(mes.vendas.faturas) : "—", d: mes.vendas ? <Delta atual={mes.vendas.faturas} anterior={anterior?.vendas?.faturas} /> : null },
              { r: "CPC", v: BRL.format(mes.cpc), d: <Delta atual={mes.cpc} anterior={anterior?.cpc} inverso /> },
              { r: "CTR", v: pct(mes.ctr), d: <Delta atual={mes.ctr} anterior={anterior?.ctr} /> },
              { r: "Alcance", v: INT.format(mes.alcance), d: <Delta atual={mes.alcance} anterior={anterior?.alcance} /> },
              { r: "Compras (Meta)", v: String(mes.compras), d: <Delta atual={mes.compras} anterior={anterior?.compras} /> },
            ].map((x) => (
              <div key={x.r} className="rounded-2xl bg-[var(--soft)] p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">{x.r}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-[var(--ink)]">
                  {x.v}
                  {x.d}
                </dd>
              </div>
            ))}
          </dl>
          {anterior && <p className="mt-2 text-[11px] text-[var(--muted)]">Setas comparam com {anterior.nome.toLowerCase()}.</p>}
          <div className="mt-5">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Comentário do mês</p>
            {editar ? (
              <textarea
                defaultValue={cfg.notas[mes.chave] ?? ""}
                key={mes.chave}
                onBlur={(e) => atualizar((c) => ({ notas: { ...c.notas, [mes.chave]: e.target.value } }))}
                placeholder="Ex.: lançamento do edital de SC puxou as vendas…"
                rows={3}
                className="w-full rounded-2xl border border-dashed border-[var(--ac)] bg-transparent p-3 text-sm text-[var(--ink)] outline-none"
              />
            ) : cfg.notas[mes.chave] ? (
              <p className="rounded-2xl border-l-4 border-[var(--ac)] bg-[var(--soft)] p-3 text-sm leading-relaxed text-[var(--ink)]">{cfg.notas[mes.chave]}</p>
            ) : (
              <p className="text-sm text-[var(--muted)]">Ative “Editar” para escrever um comentário sobre este mês.</p>
            )}
          </div>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">Maior investimento</p>
            <ul className="space-y-2">
              {mes.principais.slice(0, 4).map((a, i) => (
                <LinhaAnuncio key={chaveAnuncio(mes.chave, a)} a={a} posicao={i + 1} />
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">Menor custo por compra</p>
            <ul className="space-y-2">
              {mes.melhores.map((a, i) => (
                <LinhaAnuncio key={chaveAnuncio(mes.chave, a)} a={a} posicao={i + 1} realce />
              ))}
            </ul>
            {mes.minCompras < 2 && <p className="mt-2 text-[11px] text-[var(--muted)]">Mês com poucas compras: entram anúncios com 1 compra.</p>}
          </div>
        </div>
      </div>
    </Cartao>
  );

  const secPublico = pub ? (
    <Cartao>
      <TituloSecao
        id="publico"
        cfg={cfg}
        editar={editar}
        onTitulo={tituloSecao}
        sub={`Compras atribuídas pelo pixel do Meta por idade e gênero, de ${dados.publico!.periodo}. A Eduzz não informa idade nem gênero.`}
        extra={
          <Abas
            opcoes={[
              { id: "compras", rotulo: "Compras" },
              { id: "cpa", rotulo: "Custo por compra" },
              { id: "gasto", rotulo: "Investimento" },
              { id: "ctr", rotulo: "CTR" },
            ]}
            valor={metPub}
            onChange={setMetPub}
          />
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <div>
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">Gênero</p>
          <div className="mb-4 flex h-12 overflow-hidden rounded-2xl text-sm font-bold">
            {(["Masculino", "Feminino"] as const).map((g, i) => {
              const v = pub.generos[g];
              const tot = pub.generos.Masculino.compras + pub.generos.Feminino.compras;
              const share = tot ? v.compras / tot : 0;
              return (
                <div
                  key={g}
                  className="flex items-center justify-center"
                  style={{
                    width: `${share * 100}%`,
                    background: i === 0 ? "var(--ac)" : "color-mix(in srgb, var(--ink) 18%, var(--card))",
                    color: i === 0 ? "#000" : "var(--ink)",
                    transition: "width .6s",
                  }}
                >
                  {dec(share * 100, 0)}%
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(["Masculino", "Feminino"] as const).map((g, i) => {
              const v = pub.generos[g];
              return (
                <div key={g} className="rounded-2xl bg-[var(--soft)] p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                    <i className="inline-block h-3 w-3 rounded" style={{ background: i === 0 ? "var(--ac)" : "color-mix(in srgb, var(--ink) 30%, var(--card))" }} />
                    {g === "Masculino" ? "Homens" : "Mulheres"}
                  </p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums text-[var(--ink)]">{v.compras}</p>
                  <p className="text-xs text-[var(--muted)]">compras</p>
                  <dl className="mt-3 grid grid-cols-2 gap-y-1 text-xs tabular-nums">
                    <dt className="text-[var(--muted)]">Custo/compra</dt>
                    <dd className="text-right text-[var(--ink)]">{v.cpa ? BRL0.format(v.cpa) : "—"}</dd>
                    <dt className="text-[var(--muted)]">Investimento</dt>
                    <dd className="text-right text-[var(--ink)]">{curto(v.gasto)}</dd>
                    <dt className="text-[var(--muted)]">CTR</dt>
                    <dd className="text-right text-[var(--ink)]">{pct(v.ctr)}</dd>
                  </dl>
                </div>
              );
            })}
          </div>
          {pub.topCombo && (
            <div className="mt-4 rounded-2xl border border-[var(--ac)] p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">Perfil que mais comprou</p>
              <p className="mt-1 text-xl font-semibold text-[var(--ink)]">
                {pub.topCombo.genero === "Masculino" ? "Homens" : "Mulheres"} de {pub.topCombo.idade} anos
              </p>
              <p className="text-sm text-[var(--muted)]">
                {pub.topCombo.compras} compras ({dec((pub.topCombo.compras / pub.conhecidas) * 100, 0)}% do total) a{" "}
                {BRL0.format(pub.topCombo.gasto / Math.max(1, pub.topCombo.compras))} cada
              </p>
            </div>
          )}
        </div>
        <div>
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">Idade</p>
          {(() => {
            const val = (x: ReturnType<typeof resumoPublico>["idades"][number]["tudo"]) =>
              metPub === "compras" ? x.compras : metPub === "cpa" ? (x.cpa ?? 0) : metPub === "gasto" ? x.gasto : x.ctr;
            const fmtV = (v: number) => (metPub === "compras" ? INT.format(v) : metPub === "cpa" ? BRL0.format(v) : metPub === "gasto" ? curto(v) : pct(v));
            const max = Math.max(1, ...pub.idades.map((i) => val(i.tudo)));
            const melhor =
              metPub === "cpa"
                ? [...pub.idades].filter((i) => i.tudo.compras >= 3).sort((a, b) => (a.tudo.cpa ?? 1e9) - (b.tudo.cpa ?? 1e9))[0]?.idade
                : [...pub.idades].sort((a, b) => val(b.tudo) - val(a.tudo))[0]?.idade;
            return (
              <div className="flex h-72 items-end gap-3">
                {pub.idades.map((i) => {
                  const v = val(i.tudo);
                  const h = (v / max) * 100;
                  const top = i.idade === melhor;
                  const totC = i.tudo.compras || 1;
                  return (
                    <div key={i.idade} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                      <span className={`text-sm font-bold tabular-nums ${top ? "text-[var(--ink)]" : "text-[var(--muted)]"}`}>{v ? fmtV(v) : "—"}</span>
                      <div
                        className="relative w-full overflow-hidden rounded-xl"
                        style={{ height: `${Math.max(h, 2)}%`, transition: "height .6s cubic-bezier(.2,.8,.2,1)", outline: top ? "2px solid var(--ac)" : undefined, outlineOffset: 3 }}
                        title={`${i.idade}: ${i.m.compras} homens, ${i.f.compras} mulheres`}
                      >
                        {metPub === "compras" ? (
                          <>
                            <div className="absolute inset-x-0 bottom-0 bg-[var(--ac)]" style={{ height: `${(i.m.compras / totC) * 100}%` }} />
                            <div
                              className="absolute inset-x-0 top-0"
                              style={{ height: `${(i.f.compras / totC) * 100}%`, background: "color-mix(in srgb, var(--ink) 30%, var(--card))" }}
                            />
                          </>
                        ) : (
                          <div className="absolute inset-0" style={{ background: top ? "var(--ac)" : "color-mix(in srgb, var(--ac) 45%, var(--card))" }} />
                        )}
                      </div>
                      <span className={`text-xs ${top ? "font-bold text-[var(--ink)]" : "text-[var(--muted)]"}`}>{i.idade}</span>
                    </div>
                  );
                })}
              </div>
            );
          })()}
          <p className="mt-3 text-xs text-[var(--muted)]">
            {metPub === "compras"
              ? "Em cada barra: amarelo = homens, cinza = mulheres. Passe o mouse para ver os números."
              : metPub === "cpa"
                ? "Contorno = menor custo por compra entre as faixas com 3 compras ou mais."
                : "Contorno = faixa com o maior valor."}{" "}
            {pub.semCategoria > 0 && `${pub.semCategoria} compras ficaram sem idade/gênero informados.`}
          </p>
        </div>
      </div>
    </Cartao>
  ) : null;

  const secRanking = (
    <Cartao>
      <TituloSecao
        id="ranking"
        cfg={cfg}
        editar={editar}
        onTitulo={tituloSecao}
        sub={editar ? "No modo edição, clique no olho para esconder ou mostrar um anúncio." : `Entre os principais de cada mês de ${meses[0]?.nome.toLowerCase()} a ${meses[meses.length - 1]?.nome.toLowerCase()}.`}
        extra={
          <Abas
            opcoes={[
              { id: "compras", rotulo: "Mais compras" },
              { id: "cpa", rotulo: "Menor custo/compra" },
              { id: "ctr", rotulo: "Maior CTR" },
              { id: "gasto", rotulo: "Maior investimento" },
            ]}
            valor={ordem}
            onChange={setOrdem}
          />
        }
      />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {ranking.map(({ a, m, k }, i) => {
          const oculto = cfg.ocultos.includes(k);
          return (
            <li
              key={k}
              className={`relative flex gap-4 rounded-2xl border border-[var(--line)] bg-[var(--soft)]/60 p-3 transition hover:border-[var(--ac)] ${oculto ? "opacity-35" : ""}`}
            >
              <span className="absolute -left-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ac)] text-xs font-bold text-black shadow">{i + 1}</span>
              <Miniatura a={a} grande />
              <div className="min-w-0 flex-1">
                <NomeAnuncio a={a} classe="truncate font-semibold text-[var(--ink)]" />
                <p className="text-xs text-[var(--muted)]">{m.nome}</p>
                <dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-xs tabular-nums">
                  <dt className="text-[var(--muted)]">Compras</dt>
                  <dd className="text-right font-semibold text-[var(--ink)]">{a.compras ?? "—"}</dd>
                  <dt className="text-[var(--muted)]">Custo/compra</dt>
                  <dd className="text-right text-[var(--ink)]">{a.cpa ? BRL0.format(a.cpa) : "—"}</dd>
                  <dt className="text-[var(--muted)]">Investimento</dt>
                  <dd className="text-right text-[var(--ink)]">{BRL0.format(a.gasto)}</dd>
                  <dt className="text-[var(--muted)]">CTR</dt>
                  <dd className="text-right text-[var(--ink)]">{a.ctr != null ? pct(a.ctr) : "—"}</dd>
                  <dt className="text-[var(--muted)]">CPC</dt>
                  <dd className="text-right text-[var(--ink)]">{a.cpc != null ? BRL.format(a.cpc) : "—"}</dd>
                </dl>
              </div>
              {editar && (
                <button
                  onClick={() => atualizar((c) => ({ ocultos: oculto ? c.ocultos.filter((x) => x !== k) : [...c.ocultos, k] }))}
                  className="absolute right-2 top-2 rounded-lg bg-[var(--card)] px-1.5 py-0.5 text-xs print:hidden"
                  aria-label={oculto ? "Mostrar anúncio" : "Esconder anúncio"}
                >
                  {oculto ? "🙈" : "👁"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Cartao>
  );

  /* ------------------------------------------------------ apresentação */

  const slides = useMemo(() => {
    const s: { id: string; titulo: string }[] = [{ id: "capa", titulo: "Capa" }];
    if (cfg.secoes.kpis) s.push({ id: "kpis", titulo: cfg.titulosSecoes.kpis });
    if (cfg.secoes.grafico) s.push({ id: "grafico", titulo: cfg.titulosSecoes.grafico });
    if (cfg.secoes.roas) s.push({ id: "roas", titulo: cfg.titulosSecoes.roas });
    if (cfg.secoes.destaques) s.push({ id: "destaques", titulo: cfg.titulosSecoes.destaques });
    if (cfg.secoes.mes) s.push({ id: "mes", titulo: cfg.titulosSecoes.mes });
    if (cfg.secoes.publico && dados.publico) s.push({ id: "publico", titulo: cfg.titulosSecoes.publico });
    if (cfg.secoes.ranking) s.push({ id: "ranking", titulo: cfg.titulosSecoes.ranking });
    return s;
  }, [cfg.secoes, cfg.titulosSecoes, dados.publico]);

  const abrirApresentacao = () => {
    setSlide(0);
    setApresentando(true);
    setEditar(false);
    setPainel(false);
    raiz.current?.requestFullscreen?.().catch(() => {});
  };
  const fecharApresentacao = useCallback(() => {
    setApresentando(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, []);

  useEffect(() => {
    if (!apresentando) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") setSlide((s) => Math.min(slides.length - 1, s + 1));
      if (e.key === "ArrowLeft" || e.key === "PageUp") setSlide((s) => Math.max(0, s - 1));
      if (e.key === "Escape") fecharApresentacao();
    };
    const saiuTelaCheia = () => {
      if (!document.fullscreenElement) setApresentando(false);
    };
    window.addEventListener("keydown", tecla);
    document.addEventListener("fullscreenchange", saiuTelaCheia);
    return () => {
      window.removeEventListener("keydown", tecla);
      document.removeEventListener("fullscreenchange", saiuTelaCheia);
    };
  }, [apresentando, slides.length, fecharApresentacao]);

  const capa = (grande?: boolean) => (
    <div className={`relative overflow-hidden rounded-[2rem] border border-[var(--line)] bg-[var(--card)] ${grande ? "p-10 sm:p-16" : "p-7 sm:p-10"}`}>
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full blur-3xl"
        style={{ background: "color-mix(in srgb, var(--ac) 35%, transparent)" }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: "linear-gradient(var(--ink) 1px, transparent 1px), linear-gradient(90deg, var(--ink) 1px, transparent 1px)", backgroundSize: "44px 44px" }}
      />
      <div className="relative">
        <p className="inline-flex items-center gap-2 rounded-full bg-[var(--soft)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">
          <i className="h-2 w-2 rounded-full bg-[var(--ac)]" /> {meses[0]?.nome} a {meses[meses.length - 1]?.nome} · 2026
        </p>
        <h1 className={`mt-5 max-w-4xl font-semibold leading-[1.02] tracking-tight text-[var(--ink)] ${grande ? "text-5xl sm:text-7xl" : "text-4xl sm:text-6xl"}`}>
          <Editavel valor={cfg.titulo} ativo={editar} onSalvar={(v) => atualizar({ titulo: v || PADRAO.titulo })} />
        </h1>
        <p className={`mt-4 max-w-2xl text-[var(--muted)] ${grande ? "text-xl" : "text-lg"}`}>
          <Editavel valor={cfg.subtitulo} ativo={editar} onSalvar={(v) => atualizar({ subtitulo: v })} />
        </p>
        <div className="mt-8 flex flex-wrap items-end gap-x-12 gap-y-6">
          <NumeroCapa rotulo="investidos no Meta" valor={r.gasto} fmt={(v) => BRL0.format(v)} />
          {r.comVendas.length > 0 && <NumeroCapa rotulo="faturados na Eduzz" valor={r.bruto} fmt={(v) => BRL0.format(v)} />}
          {r.comVendas.length > 0 && (
            <NumeroCapa
              rotulo={r.comVendas.length < meses.length ? `de ROAS (${abrev(r.comVendas[0].nome).toLowerCase()}–${abrev(r.comVendas[r.comVendas.length - 1].nome).toLowerCase()}, meses com vendas)` : "de ROAS"}
              valor={r.roas}
              fmt={fx}
              cor
            />
          )}
        </div>
      </div>
    </div>
  );

  const renderSlide = (id: string) => {
    switch (id) {
      case "capa":
        return capa(true);
      case "kpis":
        return (
          <div>
            <h2 className="mb-6 text-3xl font-semibold tracking-tight text-[var(--ink)]">{cfg.titulosSecoes.kpis}</h2>
            {secKpis}
          </div>
        );
      case "grafico":
        return secGrafico(true);
      case "roas":
        return secRoas;
      case "destaques":
        return secDestaques;
      case "mes":
        return secMes;
      case "publico":
        return secPublico;
      default:
        return secRanking;
    }
  };

  /* ---------------------------------------------------------- render */

  return (
    <div ref={raiz} style={tema} className="relative -m-2 rounded-[2rem] bg-[var(--bg)] p-3 text-[var(--ink)] sm:-m-4 sm:p-6 print:m-0 print:rounded-none">
      {apresentando ? (
        <div className="fixed inset-0 z-[100] flex flex-col bg-[var(--bg)]" style={tema}>
          <div className="flex items-center justify-between px-6 py-4 text-xs text-[var(--muted)]">
            <span className="font-semibold uppercase tracking-[0.2em]">{slides[slide]?.titulo}</span>
            <div className="flex items-center gap-3">
              <span className="tabular-nums">
                {slide + 1} / {slides.length}
              </span>
              <button onClick={fecharApresentacao} className="rounded-lg bg-[var(--soft)] px-3 py-1.5 font-semibold text-[var(--ink)]">
                Sair (Esc)
              </button>
            </div>
          </div>
          <div className="flex flex-1 overflow-y-auto px-6 pb-6">
            <div key={slides[slide]?.id} className="m-auto w-full max-w-7xl animate-[entrar_.5s_cubic-bezier(.2,.8,.2,1)]">
              {renderSlide(slides[slide]?.id ?? "capa")}
            </div>
          </div>
          <div className="flex items-center justify-center gap-4 pb-5">
            <button onClick={() => setSlide((s) => Math.max(0, s - 1))} className="rounded-full bg-[var(--soft)] px-4 py-2 text-sm font-semibold text-[var(--ink)]" aria-label="Anterior">
              ←
            </button>
            <div className="flex gap-1.5">
              {slides.map((s, i) => (
                <button
                  key={s.id}
                  onClick={() => setSlide(i)}
                  className={`h-2 rounded-full transition-all ${i === slide ? "w-8 bg-[var(--ac)]" : "w-2 bg-[var(--line)]"}`}
                  aria-label={s.titulo}
                />
              ))}
            </div>
            <button
              onClick={() => setSlide((s) => Math.min(slides.length - 1, s + 1))}
              className="rounded-full bg-[var(--ac)] px-4 py-2 text-sm font-semibold text-black"
              aria-label="Próximo"
            >
              →
            </button>
          </div>
        </div>
      ) : null}

      {/* barra de controles */}
      <div className="sticky top-0 z-30 mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--card)]/90 p-2 backdrop-blur print:hidden">
        <div className="flex items-center gap-1.5 px-2 text-xs text-[var(--muted)]">
          <span className="font-semibold">Período</span>
          <select value={ini} onChange={(e) => setIni(Number(e.target.value))} className="rounded-lg bg-[var(--soft)] px-2 py-1 text-[var(--ink)]">
            {dados.meses.map((m, i) => (
              <option key={m.chave} value={i}>
                {m.nome}
              </option>
            ))}
          </select>
          <span>a</span>
          <select value={fim} onChange={(e) => setFim(Number(e.target.value))} className="rounded-lg bg-[var(--soft)] px-2 py-1 text-[var(--ink)]">
            {dados.meses.map((m, i) => (
              <option key={m.chave} value={i}>
                {m.nome}
                {m.parcial ? " (parcial)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-1">
          {[
            { r: "Ano", a: 0, b: dados.meses.length - 1 },
            { r: "Jan–Nov", a: 0, b: ultimoComVendas },
            { r: "1º sem.", a: 0, b: 5 },
            { r: "2º sem.", a: 6, b: dados.meses.length - 1 },
            { r: "Últ. 3 meses", a: Math.max(0, ultimoComVendas - 2), b: ultimoComVendas },
          ].map((p) => (
            <button
              key={p.r}
              onClick={() => {
                setIni(p.a);
                setFim(p.b);
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                ini === p.a && fim === p.b ? "bg-[var(--ink)] text-[var(--bg)]" : "bg-[var(--soft)] text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {p.r}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap gap-1.5">
          <button
            onClick={() => setEditar((v) => !v)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${editar ? "bg-[var(--ac)] text-black" : "bg-[var(--soft)] text-[var(--ink)]"}`}
          >
            {editar ? "✓ Concluir edição" : "✎ Editar"}
          </button>
          <button onClick={() => setPainel((v) => !v)} className="rounded-xl bg-[var(--soft)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)]">
            ⚙ Personalizar
          </button>
          <button onClick={() => window.print()} className="rounded-xl bg-[var(--soft)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)]">
            ⎙ PDF
          </button>
          <button onClick={abrirApresentacao} className="rounded-xl bg-[var(--ink)] px-3 py-1.5 text-xs font-semibold text-[var(--bg)]">
            ▶ Apresentar
          </button>
        </div>
      </div>

      {painel && (
        <div className="mb-4 grid gap-5 rounded-3xl border border-[var(--line)] bg-[var(--card)] p-5 sm:grid-cols-3 print:hidden">
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">Tema</p>
            <div className="flex gap-2">
              {(["escuro", "claro"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => atualizar({ tema: t })}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize ${cfg.tema === t ? "bg-[var(--ac)] text-black" : "bg-[var(--soft)] text-[var(--ink)]"}`}
                >
                  {t}
                </button>
              ))}
            </div>
            <p className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">Cor de destaque</p>
            <div className="flex flex-wrap items-center gap-2">
              {CORES.map((c) => (
                <button
                  key={c}
                  onClick={() => atualizar({ cor: c })}
                  className={`h-7 w-7 rounded-full ring-offset-2 ring-offset-[var(--card)] ${cfg.cor === c ? "ring-2 ring-[var(--ink)]" : ""}`}
                  style={{ background: c }}
                  aria-label={`Cor ${c}`}
                />
              ))}
              <input type="color" value={cfg.cor} onChange={(e) => atualizar({ cor: e.target.value })} className="h-7 w-9 cursor-pointer rounded bg-transparent" aria-label="Outra cor" />
            </div>
          </div>
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">Seções visíveis (página e apresentação)</p>
            <div className="grid gap-1.5">
              {(Object.keys(PADRAO.secoes) as SecaoId[]).map((id) => (
                <label key={id} className="flex items-center gap-2 text-sm text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={cfg.secoes[id]}
                    onChange={(e) => atualizar((c) => ({ secoes: { ...c.secoes, [id]: e.target.checked } }))}
                    className="accent-[var(--ac)]"
                  />
                  {cfg.titulosSecoes[id]}
                </label>
              ))}
            </div>
          </div>
          <div className="flex flex-col justify-between gap-3 text-sm text-[var(--muted)]">
            <p>
              Em <b className="text-[var(--ink)]">Editar</b> você muda o título, o subtítulo, os nomes das seções, os destaques e o comentário de cada mês, e pode
              esconder anúncios do ranking. Fica salvo neste navegador.
            </p>
            <button
              onClick={() => {
                if (window.confirm("Voltar todos os textos, cores e seções ao padrão?")) restaurar();
              }}
              className="self-start rounded-xl bg-[var(--soft)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)]"
            >
              Restaurar padrão
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4">
        {capa()}
        {cfg.secoes.kpis && secKpis}
        {cfg.secoes.grafico && secGrafico()}
        <div className="grid gap-4 xl:grid-cols-2">
          {cfg.secoes.roas && secRoas}
          {cfg.secoes.destaques && secDestaques}
        </div>
        {cfg.secoes.mes && (
          <div id="sec-mes" className="scroll-mt-24">
            {secMes}
          </div>
        )}
        {cfg.secoes.publico && secPublico}
        {cfg.secoes.ranking && secRanking}
        <p className="px-2 pb-2 text-[11px] leading-relaxed text-[var(--muted)]">
          Fontes: Gerenciador de Anúncios do Meta ({dados.conta}, atribuição padrão, extraído em 16/12/2026) e {dados.vendasFonte}. Compras (Meta) são as atribuídas
          pelo pixel; vendas Eduzz são todas as faturas pagas, de qualquer origem. Dezembro vai até o dia 16 e não tem vendas da Eduzz no relatório.
        </p>
      </div>
    </div>
  );
}

function NumeroCapa({ rotulo, valor, fmt, cor }: { rotulo: string; valor: number; fmt: (v: number) => string; cor?: boolean }) {
  const v = useContador(valor, 1300);
  return (
    <div>
      <p className={`text-4xl font-semibold tracking-tight tabular-nums sm:text-6xl ${cor ? "text-[var(--ac-ink)]" : "text-[var(--ink)]"}`}>{fmt(v)}</p>
      <p className="mt-1 text-sm text-[var(--muted)]">{rotulo}</p>
    </div>
  );
}

function LinhaAnuncio({ a, posicao, realce }: { a: Anuncio; posicao: number; realce?: boolean }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-[var(--soft)] p-2.5">
      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${realce ? "bg-[var(--ac)] text-black" : "bg-[var(--line)] text-[var(--ink)]"}`}>
        {posicao}
      </span>
      <Miniatura a={a} />
      <div className="min-w-0 flex-1 text-xs">
        <NomeAnuncio a={a} classe="truncate text-sm font-semibold text-[var(--ink)]" />
        <p className="mt-1 tabular-nums text-[var(--muted)]">
          {BRL0.format(a.gasto)} · {a.compras ?? 0} compras{a.cpa ? ` · ${BRL0.format(a.cpa)}/compra` : ""}
        </p>
        <p className="tabular-nums text-[var(--muted)]">
          CTR {a.ctr != null ? pct(a.ctr) : "—"} · CPC {a.cpc != null ? BRL.format(a.cpc) : "—"}
        </p>
      </div>
    </li>
  );
}
