"use client";

// Verificação e cadastro do grupo exclusivo. A primeira pergunta decide o
// resto: médico informa o CRM, estudante informa a faculdade, e quem não é da
// medicina não vê o formulário. O convite só chega na resposta do servidor.

import { useState } from "react";

import { rastrear } from "../components/PixelMeta";

type Perfil = "medico" | "estudante" | "outro";

const PERFIS: { id: Perfil; rotulo: string }[] = [
  { id: "medico", rotulo: "Sou médico(a)" },
  { id: "estudante", rotulo: "Estudo medicina" },
  { id: "outro", rotulo: "Nenhum dos dois" },
];

function utmDaSessao(): Record<string, string> {
  try {
    const s = JSON.parse(window.sessionStorage.getItem("cf_origem") ?? "null") as { utm?: Record<string, string> } | null;
    return s?.utm ?? {};
  } catch {
    return {};
  }
}

const campo =
  "w-full rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3.5 text-base text-white placeholder:text-white/45 outline-none focus:border-[#ffcd07] focus:ring-2 focus:ring-[#ffcd07]/30";
const opcao = "text-gray-900";

export default function FormGrupo({ ufs }: { ufs: { uf: string; nome: string }[] }) {
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [convite, setConvite] = useState<string | null>(null);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    const f = new FormData(e.currentTarget);
    try {
      const r = await fetch("/api/grupo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          perfil,
          nome: f.get("nome"),
          email: f.get("email"),
          celular: f.get("celular"),
          crm: f.get("crm"),
          crmUf: f.get("crmUf"),
          faculdade: f.get("faculdade"),
          periodo: f.get("periodo"),
          declaro: f.get("declaro") === "on",
          utm: utmDaSessao(),
        }),
      });
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; mensagem?: string; convite?: string };
      if (!r.ok || !d.ok || !d.convite) {
        setErro(d.mensagem ?? "Não consegui salvar agora. Tente de novo.");
        return;
      }
      rastrear("Lead", { content_name: "Grupo exclusivo", content_category: perfil ?? "" });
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
    <div>
      <fieldset>
        <legend className="mb-3 w-full text-center text-base font-bold text-white">
          Só para a área médica. Você é:
        </legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {PERFIS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={perfil === p.id}
              onClick={() => {
                setPerfil(p.id);
                setErro(null);
              }}
              className={`min-h-12 rounded-xl border px-3 py-3 text-sm font-bold transition ${
                perfil === p.id
                  ? "border-[#ffcd07] bg-[#ffcd07] text-gray-900"
                  : "border-white/20 bg-white/[0.04] text-white hover:border-[#ffcd07]"
              }`}
            >
              {p.rotulo}
            </button>
          ))}
        </div>
      </fieldset>

      {perfil === "outro" && (
        <div className="mt-5 rounded-xl border border-white/15 bg-white/[0.04] p-5 text-center text-sm leading-relaxed text-white/75" role="status">
          Este grupo é exclusivo para médicos e estudantes de medicina. Você pode acompanhar as notícias dos concursos
          de perícia no{" "}
          <a href="/blog" className="font-bold text-[#ffcd07] underline underline-offset-4">
            nosso blog
          </a>
          .
        </div>
      )}

      {(perfil === "medico" || perfil === "estudante") && (
        <form onSubmit={enviar} className="mt-5 space-y-3">
          {perfil === "medico" ? (
            <div key="medico" className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
              <input className={campo} name="crm" inputMode="numeric" placeholder="Número do CRM" aria-label="Número do CRM" required maxLength={10} />
              <select className={campo} name="crmUf" defaultValue="" required aria-label="Estado do CRM">
                <option value="" disabled className={opcao}>
                  UF
                </option>
                {ufs.map((u) => (
                  <option key={u.uf} value={u.uf} className={opcao}>
                    {u.uf}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div key="estudante" className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_10rem] sm:gap-2">
              <input className={campo} name="faculdade" placeholder="Faculdade de medicina" aria-label="Faculdade de medicina" required minLength={3} maxLength={120} />
              <select className={campo} name="periodo" defaultValue="" required aria-label="Período atual">
                <option value="" disabled className={opcao}>
                  Período
                </option>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={i + 1} className={opcao}>
                    {i + 1}º período
                  </option>
                ))}
              </select>
            </div>
          )}
          <input className={campo} name="nome" placeholder="Nome completo" aria-label="Nome completo" autoComplete="name" required minLength={5} />
          <input className={campo} name="email" type="email" placeholder="E-mail" aria-label="E-mail" autoComplete="email" required />
          <input className={campo} name="celular" type="tel" inputMode="tel" placeholder="WhatsApp com DDD" aria-label="WhatsApp com DDD" autoComplete="tel" required />
          <label className="flex cursor-pointer items-start gap-3 py-1 text-sm leading-snug text-white/75">
            <input type="checkbox" name="declaro" required className="mt-0.5 h-5 w-5 shrink-0 accent-[#ffcd07]" />
            {perfil === "medico"
              ? "Declaro que sou médico(a) e que o CRM informado é meu."
              : "Declaro que estou matriculado(a) em um curso de medicina."}
          </label>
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
            {enviando ? "Verificando…" : "Garantir minha vaga"}
          </button>
          <p className="text-center text-xs text-white/50">
            Seus dados servem para conferir o acesso ao grupo e para o Clube Forense falar com você.
          </p>
        </form>
      )}
    </div>
  );
}
