"use client";

import { useActionState } from "react";

import { aceitarConviteAcao, type Resultado } from "../acoes";
import { enviarSemLimpar } from "../enviarSemLimpar";

export default function FormConvite({ token }: { token: string }) {
  const [estado, acao, enviando] = useActionState<Resultado | null, FormData>(
    aceitarConviteAcao,
    null,
  );
  const campo =
    "w-full rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none " +
    "focus:border-gray-900 focus:ring-1 focus:ring-gray-900";

  return (
    <form method="post" onSubmit={enviarSemLimpar(acao)} className="mt-5 flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      <input
        className={campo}
        type="password"
        name="senha"
        placeholder="Nova senha (mín. 10 caracteres)"
        autoComplete="new-password"
        minLength={10}
        required
        autoFocus
      />
      <input
        className={campo}
        type="password"
        name="confirmar"
        placeholder="Repita a senha"
        autoComplete="new-password"
        minLength={10}
        required
      />
      {estado && !estado.ok && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {estado.mensagem}
        </p>
      )}
      <button
        type="submit"
        disabled={enviando}
        className="mt-1 rounded-xl bg-gray-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-gray-800 disabled:opacity-60"
      >
        {enviando ? "Salvando…" : "Criar senha e entrar"}
      </button>
    </form>
  );
}
