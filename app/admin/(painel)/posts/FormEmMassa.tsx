"use client";

// Ações em massa na lista do blog: marcar vários posts e publicar, mandar
// para revisão, tirar do ar ou apagar de uma vez.
//
// A lista continua montada no servidor; este componente só embrulha num
// formulário, conta o que está marcado e mostra a barra. As caixinhas são
// <input name="ids"> dentro da própria lista.

import { useActionState, useEffect, useRef, useState } from "react";

import { postsEmMassaAcao, type Resultado } from "../../acoes";

const ACOES = [
  { acao: "publicar", rotulo: "Publicar", estilo: "bg-[#ffcd07] text-gray-900 hover:brightness-95" },
  { acao: "revisao", rotulo: "Mandar para revisão", estilo: "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50" },
  { acao: "rascunho", rotulo: "Tirar do ar", estilo: "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50" },
  { acao: "apagar", rotulo: "Apagar", estilo: "bg-red-600 text-white hover:bg-red-700" },
] as const;

export default function FormEmMassa({ children, total }: { children: React.ReactNode; total: number }) {
  const [resultado, enviar, pendente] = useActionState<Resultado | null, FormData>(postsEmMassaAcao, null);
  const form = useRef<HTMLFormElement>(null);
  const [marcados, setMarcados] = useState(0);

  const caixas = () =>
    Array.from(form.current?.querySelectorAll<HTMLInputElement>('input[name="ids"]') ?? []);
  const contar = () => setMarcados(caixas().filter((c) => c.checked).length);

  // Depois de cada ação a lista muda (posts somem da aba): zera a contagem.
  useEffect(() => {
    if (!resultado) return;
    const id = setTimeout(() => {
      caixas().forEach((c) => (c.checked = false));
      setMarcados(0);
    });
    return () => clearTimeout(id);
  }, [resultado]);

  return (
    <form
      ref={form}
      action={enviar}
      onChange={contar}
      onSubmit={(e) => {
        const botao = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const acao = botao?.value;
        if (
          acao === "apagar" &&
          !confirm(`Apagar ${marcados} ${marcados === 1 ? "post" : "posts"}? Não dá para desfazer.`)
        ) {
          e.preventDefault();
        }
      }}
    >
      <div className="sticky top-0 z-10 mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-gray-200 bg-white/95 px-4 py-3 backdrop-blur">
        <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
          <input
            type="checkbox"
            className="h-4 w-4 accent-gray-900"
            checked={total > 0 && marcados === total}
            onChange={(e) => {
              caixas().forEach((c) => (c.checked = e.target.checked));
              contar();
            }}
            aria-label="Marcar todos"
          />
          {marcados ? `${marcados} marcado${marcados === 1 ? "" : "s"}` : "Marcar todos"}
        </label>
        <div className="ml-auto flex flex-wrap gap-2">
          {ACOES.map((a) => (
            <button
              key={a.acao}
              type="submit"
              name="acao"
              value={a.acao}
              disabled={!marcados || pendente}
              className={`rounded-xl px-3 py-1.5 text-sm font-bold transition disabled:opacity-40 ${a.estilo}`}
            >
              {a.rotulo}
            </button>
          ))}
        </div>
        {resultado && (
          <p className={`w-full text-sm ${resultado.ok ? "text-green-700" : "text-red-700"}`}>{resultado.mensagem}</p>
        )}
      </div>
      {children}
    </form>
  );
}
