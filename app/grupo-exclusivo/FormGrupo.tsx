"use client";

// Inscrição do grupo exclusivo: contato e uma pergunta de perfil. O servidor
// decide o destino: com convite, vai para o grupo; sem convite, para o obrigado.

import { useRouter } from "next/navigation";
import { useState } from "react";

import { rastrear } from "../components/PixelMeta";
import { PERFIS } from "./perfis";

/** De onde a visita veio (ver components/rastro.ts): UTM, site e anúncio. */
function origemDaSessao(): Record<string, string> {
  try {
    const s = JSON.parse(window.sessionStorage.getItem("cf_origem") ?? "null") as {
      utm?: Record<string, string>;
      entrada?: string;
      referencia?: string;
      fbclid?: boolean;
      gclid?: boolean;
    } | null;
    return {
      ...(s?.utm ?? {}),
      ...(s?.entrada ? { entrada: s.entrada } : {}),
      ...(s?.referencia ? { referencia: s.referencia } : {}),
      ...(s?.gclid ? { anuncio: "Google" } : s?.fbclid ? { anuncio: "Meta" } : {}),
    };
  } catch {
    return {};
  }
}

const campo =
  "w-full rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3.5 text-base text-white placeholder:text-white/45 outline-none focus:border-[#ffcd07] focus:ring-2 focus:ring-[#ffcd07]/30";

export default function FormGrupo() {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [convite, setConvite] = useState<string | null>(null);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    const f = new FormData(e.currentTarget);
    const perfil = String(f.get("perfil") ?? "");
    try {
      const r = await fetch("/api/grupo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          perfil,
          nome: f.get("nome"),
          email: f.get("email"),
          celular: f.get("celular"),
          utm: origemDaSessao(),
        }),
      });
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; mensagem?: string; convite?: string };
      if (!r.ok || !d.ok) {
        setErro(d.mensagem ?? "Não consegui salvar agora. Tente de novo.");
        return;
      }
      if (!d.convite) {
        router.push("/grupo-exclusivo/obrigado");
        return;
      }
      // O Lead só conta para quem entra no grupo: assim o anúncio aprende a
      // buscar médicos e estudantes, não curiosos.
      rastrear("Lead", { content_name: "Grupo exclusivo", content_category: perfil });
      setConvite(d.convite);
      // Um respiro para o pixel sair antes de a página trocar.
      const destino = d.convite;
      setTimeout(() => window.location.assign(destino), 1200);
    } catch {
      setErro("Sem conexão. Verifique sua internet e tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  if (convite) {
    return (
      <div className="text-center" role="status">
        <p className="text-2xl font-black text-white">Tudo certo!</p>
        <p className="mt-2 text-white/70">Estamos abrindo o grupo no WhatsApp. Se não abrir, toque no botão:</p>
        <a
          href={convite}
          className="mt-5 block w-full rounded-2xl bg-[#25d366] px-6 py-4 text-base font-black text-gray-900 transition hover:brightness-110"
        >
          Entrar no grupo do WhatsApp
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} className="space-y-3">
      <p className="pb-1 text-center text-xl font-black text-white">Garanta sua vaga</p>
      <input className={campo} name="nome" placeholder="Nome completo" aria-label="Nome completo" autoComplete="name" required minLength={5} />
      <input className={campo} name="email" type="email" placeholder="E-mail" aria-label="E-mail" autoComplete="email" required />
      <input className={campo} name="celular" type="tel" inputMode="tel" placeholder="WhatsApp com DDD" aria-label="WhatsApp com DDD" autoComplete="tel" required />
      <fieldset>
        <legend className="pb-2 pt-2 text-base font-bold text-white">Qual opção combina mais com você?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {PERFIS.map((p) => (
            <label
              key={p.id}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm font-semibold leading-snug text-white transition hover:border-[#ffcd07] has-[:checked]:border-[#ffcd07] has-[:checked]:bg-[#ffcd07]/15 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#ffcd07]/60"
            >
              <input type="radio" name="perfil" value={p.id} required className="h-4 w-4 shrink-0 accent-[#ffcd07]" />
              {p.rotulo}
            </label>
          ))}
        </div>
      </fieldset>
      {erro && (
        <p role="alert" className="rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-300">
          {erro}
        </p>
      )}
      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-2xl bg-[#ffcd07] px-6 py-4 text-base font-black text-gray-900 transition hover:brightness-110 disabled:opacity-60"
      >
        {enviando ? "Enviando…" : "Garantir minha vaga"}
      </button>
      <p className="text-center text-xs text-white/50">
        Ao se inscrever, você aceita receber contato do Clube Forense por WhatsApp e e-mail.
      </p>
    </form>
  );
}
