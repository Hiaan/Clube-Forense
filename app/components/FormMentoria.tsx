"use client";

// Formulário da lista de espera da mentoria. Registra o Lead no pixel da Meta
// quando a inscrição é salva (e só então).

import { useState } from "react";

import { rastrear } from "./PixelMeta";

function utmDaSessao(): Record<string, string> {
  try {
    const s = JSON.parse(window.sessionStorage.getItem("cf_origem") ?? "null") as { utm?: Record<string, string> } | null;
    return s?.utm ?? {};
  } catch {
    return {};
  }
}

export default function FormMentoria({
  uf,
  nomeMentoria,
  origem,
}: {
  uf: string;
  /** "Mentoria Tocantins" — vai para o pixel e para a mensagem final. */
  nomeMentoria: string;
  origem: "obrigado" | "blog" | "pagina";
}) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    const f = new FormData(e.currentTarget);
    try {
      const r = await fetch("/api/mentoria", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uf,
          origem,
          nome: f.get("nome"),
          email: f.get("email"),
          celular: f.get("celular"),
          utm: utmDaSessao(),
        }),
      });
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; mensagem?: string };
      if (!r.ok || !d.ok) {
        setErro(d.mensagem ?? "Não consegui salvar agora. Tente de novo.");
        return;
      }
      rastrear("Lead", { content_name: nomeMentoria, content_category: "mentoria" });
      setFeito(true);
    } catch {
      setErro("Sem conexão. Verifique sua internet e tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  if (feito) {
    return (
      <div className="rounded-2xl border border-[#ffcd07]/40 bg-[#ffcd07]/10 p-6 text-center">
        <p className="text-2xl font-black text-white">Você está na lista! ✅</p>
        <p className="mt-2 text-white/70">
          Assim que as vagas da {nomeMentoria} abrirem, você fica sabendo primeiro, pelo WhatsApp e
          pelo e-mail.
        </p>
      </div>
    );
  }

  const campo =
    "w-full rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3.5 text-base text-white placeholder:text-white/40 outline-none focus:border-[#ffcd07]";
  return (
    <form onSubmit={enviar} className="space-y-3">
      <input className={campo} name="nome" placeholder="Seu nome completo" autoComplete="name" required minLength={2} />
      <input className={campo} name="email" type="email" placeholder="Seu melhor e-mail" autoComplete="email" required />
      <input
        className={campo}
        name="celular"
        type="tel"
        inputMode="tel"
        placeholder="WhatsApp com DDD"
        autoComplete="tel"
        required
      />
      {erro && <p className="rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-300">{erro}</p>}
      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-2xl bg-[#ffcd07] px-6 py-4 text-base font-black uppercase tracking-wide text-gray-900 transition hover:brightness-110 disabled:opacity-60"
      >
        {enviando ? "Enviando…" : "Entrar na lista de espera"}
      </button>
      <p className="text-center text-xs text-white/40">Sem spam. Só avisamos quando a mentoria abrir.</p>
    </form>
  );
}
