"use client";

import { useActionState } from "react";

import { convidarAcao, type ResultadoConvite } from "../../acoes";

export default function FormConvidar() {
  const [estado, acao, enviando] = useActionState<ResultadoConvite | null, FormData>(
    convidarAcao,
    null,
  );

  return (
    <div>
      <form action={acao} className="flex flex-col gap-3 sm:flex-row">
        <input
          type="email"
          name="email"
          required
          placeholder="E-mail da pessoa"
          className="flex-1 rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none focus:border-gray-900"
        />
        <button
          disabled={enviando}
          className="rounded-xl bg-gray-900 px-5 py-3 text-sm font-bold text-white hover:bg-gray-800 disabled:opacity-60"
        >
          {enviando ? "Gerando…" : "Gerar convite"}
        </button>
      </form>
      {estado && (
        <div
          className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
            estado.ok ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <p>{estado.mensagem}</p>
          {estado.link && (
            <input
              readOnly
              value={estado.link}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-2 w-full rounded-lg border border-green-300 bg-white px-3 py-2 font-mono text-xs"
            />
          )}
          {estado.link && <p className="mt-2 text-xs">Copie e mande para a pessoa.</p>}
        </div>
      )}
    </div>
  );
}
