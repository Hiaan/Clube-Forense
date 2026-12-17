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

export interface OpcaoEstado {
  uf: string;
  nome: string;
}

export default function FormMentoria({ ufInicial, opcoes }: { ufInicial: string; opcoes: OpcaoEstado[] }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    const f = new FormData(e.currentTarget);
    const uf = String(f.get("uf") ?? "");
    const nomeMentoria =
      uf === "BR" ? "Mentoria Clube Forense" : `Mentoria ${opcoes.find((o) => o.uf === uf)?.nome ?? uf}`;
    // Quem chegou por um post do blog (?uf=) conta como "blog" na origem.
    const origem = ufInicial ? "blog" : "pagina";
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
      setFeito(nomeMentoria);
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
          Assim que as vagas da {feito} abrirem, você fica sabendo primeiro, pelo WhatsApp e pelo
          e-mail.
        </p>
      </div>
    );
  }

  const campo =
    "w-full rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3.5 text-base text-white placeholder:text-white/40 outline-none focus:border-[#ffcd07]";
  return (
    <form onSubmit={enviar} className="space-y-3">
      <select name="uf" defaultValue={ufInicial} required className={`${campo} appearance-none`} aria-label="Seu concurso">
        <option value="" disabled>
          Para qual concurso?
        </option>
        {opcoes.map((o) => (
          <option key={o.uf} value={o.uf} className="text-gray-900">
            {o.nome}
          </option>
        ))}
      </select>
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
