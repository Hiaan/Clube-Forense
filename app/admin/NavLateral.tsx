"use client";

// Barra lateral do painel. Cliente por causa do item ativo: só o navegador sabe
// em que rota estamos depois de uma navegação sem recarregar a página.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

import Icone, { type NomeIcone } from "./graficos/Icone";
import { sair } from "./acoes";
import type { Novidades, Secao } from "../lib/novidadesPainel";

/** Qual contagem de novidade cada item mostra (ver lib/novidadesPainel.ts). */
const SECAO: Record<string, Secao> = {
  "/admin/estados": "estados",
  "/admin/posts": "blog",
  "/admin/leads": "leads",
  "/admin/grupo": "grupo",
  "/admin/vendas": "vendas",
  "/admin/origem": "origem",
};

/** Marca a aba como vista agora, no cookie que o servidor lê para contar. */
function marcarVisto(secao: Secao): void {
  try {
    const atual = document.cookie.split("; ").find((c) => c.startsWith("cf_admin_visto="));
    const v = atual ? JSON.parse(decodeURIComponent(atual.split("=")[1])) : {};
    v[secao] = Date.now();
    document.cookie =
      `cf_admin_visto=${encodeURIComponent(JSON.stringify(v))}; Path=/admin; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax`;
  } catch {
    /* sem cookie: segue contando os últimos 7 dias */
  }
}

const ITENS: { href: string; rotulo: string; icone: NomeIcone }[] = [
  { href: "/admin", rotulo: "Dashboard", icone: "painel" },
  { href: "/admin/estados", rotulo: "Estados", icone: "mapa" },
  { href: "/admin/posts", rotulo: "Blog", icone: "texto" },
  { href: "/admin/provas", rotulo: "Provas e ranking", icone: "podio" },
  { href: "/admin/aprovados", rotulo: "Aprovados", icone: "estrela" },
  { href: "/admin/leads", rotulo: "Leads", icone: "pessoas" },
  { href: "/admin/grupo", rotulo: "Leads do grupo", icone: "pessoas" },
  { href: "/admin/vendas", rotulo: "Vendas", icone: "dinheiro" },
  { href: "/admin/origem", rotulo: "Origem das vendas", icone: "estrela" },
  { href: "/admin/relatorio-anuncios", rotulo: "Relatório financeiro", icone: "dinheiro" },
  { href: "/admin/alunoclube", rotulo: "Black dos alunos", icone: "pessoas" },
  { href: "/admin/equipe", rotulo: "Equipe", icone: "pessoas" },
];

const ITEM =
  "flex items-center gap-3 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-medium transition";
const APAGADO = "text-gray-400 hover:bg-white/5 hover:text-white";

export default function NavLateral({
  email,
  novidades = {},
}: {
  email: string | null;
  novidades?: Novidades;
}) {
  const rota = usePathname();

  // Abriu a aba: o que estava ali deixa de ser novidade. O Blog não entra —
  // o número dele é a fila de revisão, que só some revisando.
  useEffect(() => {
    const href = Object.keys(SECAO).find((h) => rota.startsWith(h));
    if (href && SECAO[href] !== "blog") marcarVisto(SECAO[href]);
  }, [rota]);

  // "/admin" só é o item ativo na própria rota; "/admin/estados/MA" é Estados.
  const ativo = (href: string) =>
    href === "/admin" ? rota === "/admin" : rota.startsWith(href);

  return (
    <aside className="flex shrink-0 flex-col bg-[#111827] text-gray-300 lg:sticky lg:top-0 lg:h-screen lg:w-64">
      <div className="border-b border-white/10 px-6 py-5">
        <p className="text-lg font-black tracking-tight text-white">
          Clube<span className="text-[#ffcd07]">Forense</span>
        </p>
        <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#ffcd07]">
          Painel admin
        </p>
      </div>

      <nav className="flex gap-1 overflow-x-auto p-3 lg:flex-col lg:overflow-visible">
        {ITENS.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            aria-current={ativo(i.href) ? "page" : undefined}
            className={`${ITEM} ${ativo(i.href) ? "bg-white/10 text-white" : APAGADO}`}
          >
            <Icone nome={i.icone} />
            {i.rotulo}
            {(() => {
              const s = SECAO[i.href];
              // Na aba aberta o número some: você já está vendo.
              const n = s && !(ativo(i.href) && s !== "blog") ? (novidades[s] ?? 0) : 0;
              return n > 0 ? (
                <span
                  className="ml-auto grid min-w-[1.4rem] place-items-center rounded-full bg-[#ffcd07] px-1.5 py-0.5 text-[11px] font-black text-gray-900"
                  title={s === "blog" ? "Posts esperando revisão" : "Novidades desde a última vez que você abriu"}
                >
                  {n > 99 ? "99+" : n}
                </span>
              ) : null;
            })()}
          </Link>
        ))}
        {/* O painel de engajamento é um artefato do claude.ai: ele lê a
            plataforma de alunos pelo conector Eagle, que só existe lá. Abre
            em outra aba, com a conta que tem o conector. */}
        <a
          href="https://claude.ai/artifact/JEoaFFF6oXuy6e9a6qvtPJ"
          target="_blank"
          rel="noopener noreferrer"
          className={`${ITEM} ${APAGADO}`}
        >
          <Icone nome="pessoas" />
          Engajamento dos alunos
          <span className="ml-auto text-[10px] text-gray-500">↗</span>
        </a>
      </nav>

      <div className="mt-auto border-t border-white/10 p-3">
        {email && (
          <p
            className="truncate px-4 pb-2 pt-3 text-xs text-gray-500"
            title={email}
          >
            {email}
          </p>
        )}

        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className={`${ITEM} ${APAGADO}`}
        >
          <Icone nome="externo" />
          Ver o site
        </a>

        <form action={sair}>
          <button
            type="submit"
            className={`${ITEM} w-full text-left ${APAGADO}`}
          >
            <Icone nome="sair" />
            Sair
          </button>
        </form>
      </div>
    </aside>
  );
}
