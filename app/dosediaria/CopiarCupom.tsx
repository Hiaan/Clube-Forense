"use client";

// O cupom com botão de copiar. O link de compra já leva o desconto; copiar é
// para quem prefere digitar no checkout ou guardar o código.

import { useState } from "react";

export default function CopiarCupom({ cupom }: { cupom: string }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(cupom);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* sem permissão: o código continua escrito na tela */
    }
  }

  return (
    <button
      type="button"
      onClick={copiar}
      data-copiar={cupom}
      aria-label={`Copiar o cupom ${cupom}`}
      className="flex w-full items-center justify-between gap-4 rounded-2xl border-2 border-dashed border-[#c4e6ee]/50 bg-[#062733] px-5 py-4 text-left transition hover:border-[#c4e6ee]"
    >
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-[#c4e6ee]/75">
          Cupom do grupo
        </span>
        <span className="block text-2xl font-black tracking-tight text-white sm:text-3xl">
          {cupom}
        </span>
      </span>
      <span
        aria-live="polite"
        data-rotulo
        className="shrink-0 rounded-xl bg-[#c4e6ee] px-4 py-2.5 text-sm font-bold text-[#072f3d]"
      >
        {copiado ? "Copiado" : "Copiar"}
      </span>
    </button>
  );
}
