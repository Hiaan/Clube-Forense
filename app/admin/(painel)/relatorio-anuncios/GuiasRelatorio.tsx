"use client";

// As guias do relatório financeiro, lado a lado: "Investimento e retorno" (o
// relatório interativo do tráfego no Meta) e "Faturamento e lucro" (o que entrou
// e o que saiu do caixa no ano). A guia aberta fica no endereço
// (#custos), para o link copiado abrir nela.

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

type Guia = "anuncios" | "custos";

const TEMA: CSSProperties = {
  "--bg": "#f4f5f8",
  "--card": "#ffffff",
  "--soft": "#eef0f4",
  "--ink": "#0f1219",
  "--muted": "#6b7280",
  "--line": "#e5e7eb",
} as CSSProperties;

export default function GuiasRelatorio({ anuncios, custos }: { anuncios: ReactNode; custos: ReactNode }) {
  const [guia, setGuia] = useState<Guia>("anuncios");

  useEffect(() => {
    const ler = () => setGuia(window.location.hash === "#custos" ? "custos" : "anuncios");
    ler();
    window.addEventListener("hashchange", ler);
    return () => window.removeEventListener("hashchange", ler);
  }, []);

  const abrir = (g: Guia) => {
    setGuia(g);
    history.replaceState(null, "", g === "custos" ? "#custos" : window.location.pathname);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight">Relatório financeiro</h1>
        <div role="tablist" className="inline-flex rounded-xl bg-black/5 p-1 text-sm font-semibold">
          {(
            [
              ["anuncios", "Investimento e retorno"],
              ["custos", "Faturamento e lucro"],
            ] as const
          ).map(([id, rotulo]) => (
            <button
              key={id}
              role="tab"
              aria-selected={guia === id}
              onClick={() => abrir(id)}
              className={`rounded-lg px-4 py-2 transition ${guia === id ? "bg-white text-black shadow-sm" : "text-black/60 hover:text-black"}`}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>
      <div hidden={guia !== "anuncios"}>{anuncios}</div>
      <div hidden={guia !== "custos"} style={TEMA} className="rounded-[2rem] bg-[var(--bg)] p-3 text-[var(--ink)] sm:p-6">
        {custos}
      </div>
    </div>
  );
}
