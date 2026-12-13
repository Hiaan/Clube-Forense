"use client";

import { useState } from "react";

export default function CopiarTexto({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <input
        readOnly
        value={texto}
        onFocus={(e) => e.currentTarget.select()}
        className="flex-1 rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 font-mono text-xs"
      />
      <button
        type="button"
        onClick={() =>
          navigator.clipboard.writeText(texto).then(() => {
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          })
        }
        className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-bold text-white"
      >
        {copiado ? "Copiado" : "Copiar"}
      </button>
    </div>
  );
}
