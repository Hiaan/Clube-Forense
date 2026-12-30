// Leads do grupo: todos que se inscreveram em /grupo-exclusivo, com o perfil
// que marcaram, de onde vieram e o que já sabemos deles (mapa e compras).

import Link from "next/link";

import { PERFIS, rotuloPerfil, vaiParaOGrupo } from "../../../grupo-exclusivo/perfis";
import { listarGrupo, origemDoLead } from "../../../lib/grupoRepo";
import { ESTADO_POR_UF } from "../../../monitor/lib/estados";

export const dynamic = "force-dynamic";

function quando(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function PainelGrupo({ searchParams }: { searchParams: Promise<{ perfil?: string }> }) {
  const { perfil } = await searchParams;
  const filtro = PERFIS.find((p) => p.id === perfil)?.id ?? null;
  const todos = await listarGrupo(5000);

  if (todos === null) {
    return (
      <>
        <h1 className="text-2xl font-bold text-gray-900">Leads do grupo</h1>
        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800">
          Não consegui ler os leads agora. Tente de novo em instantes.
        </div>
      </>
    );
  }

  const lista = filtro ? todos.filter((g) => g.perfil === filtro) : todos;
  const noGrupo = todos.filter((g) => vaiParaOGrupo(g.perfil)).length;
  const filtros = [
    { id: null, rotulo: "Todos", n: todos.length },
    ...PERFIS.map((p) => ({ id: p.id, rotulo: p.rotulo, n: todos.filter((g) => g.perfil === p.id).length })),
  ];

  return (
    <>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Leads do grupo</h1>
          <p className="mt-1 text-sm text-gray-500">
            {todos.length === 0
              ? "Ninguém se inscreveu ainda."
              : `${todos.length} inscrição(ões): ${noGrupo} de médicos e estudantes (receberam o convite) e ${todos.length - noGrupo} de outros perfis (para contato).`}{" "}
            <a href="/grupo-exclusivo" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-gray-900">
              Ver a página
            </a>
          </p>
        </div>
        {todos.length > 0 && (
          <a
            href="/api/admin/grupo"
            className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-100"
          >
            Baixar CSV
          </a>
        )}
      </header>

      <nav aria-label="Filtrar por perfil" className="mb-5 flex flex-wrap gap-2">
        {filtros.map((f) => (
          <Link
            key={f.id ?? "todos"}
            href={f.id ? `/admin/grupo?perfil=${f.id}` : "/admin/grupo"}
            aria-current={filtro === f.id ? "true" : undefined}
            className={`rounded-full border px-3.5 py-1.5 text-sm transition ${
              filtro === f.id
                ? "border-gray-900 bg-gray-900 font-semibold text-white"
                : "border-gray-200 bg-white text-gray-600 hover:border-gray-400"
            }`}
          >
            {f.rotulo} <span className="tabular-nums opacity-60">{f.n}</span>
          </Link>
        ))}
      </nav>

      {lista.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-5 py-10 text-center text-sm text-gray-500">
          {filtro ? "Ninguém com este perfil ainda." : "As inscrições de mapa.clubeforense.com.br/grupo-exclusivo aparecem aqui."}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table className="w-full min-w-[1040px] text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                {["Nome", "Perfil", "Convite", "WhatsApp", "E-mail", "De onde veio", "Estado", "Já comprou", "Quando"].map((t) => (
                  <th key={t} className="px-3 py-3 font-semibold">{t}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {lista.map((g) => {
                const entra = vaiParaOGrupo(g.perfil);
                return (
                  <tr key={g.email} className="hover:bg-gray-50">
                    <td className="px-3 py-3 font-medium text-gray-900">{g.nome}</td>
                    <td className="px-3 py-3">
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${entra ? "bg-emerald-50 text-emerald-800" : "bg-gray-100 text-gray-600"}`}>
                        {rotuloPerfil(g.perfil)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-gray-600">{entra ? "Recebeu" : "Não"}</td>
                    <td className="px-3 py-3">
                      <a href={`https://wa.me/${g.celular.length <= 11 ? "55" : ""}${g.celular}`} target="_blank" rel="noopener noreferrer" className="text-emerald-700 hover:underline">
                        {g.celular}
                      </a>
                    </td>
                    <td className="px-3 py-3 text-gray-600">{g.email}</td>
                    <td className="max-w-[16rem] truncate px-3 py-3 text-gray-600" title={g.utm ? Object.entries(g.utm).map(([k, v]) => `${k}: ${v}`).join("\n") : undefined}>
                      {origemDoLead(g.utm)}
                    </td>
                    <td className="px-3 py-3 text-gray-600">{g.ufMapa ? (ESTADO_POR_UF[g.ufMapa]?.nome ?? g.ufMapa) : "—"}</td>
                    <td className="max-w-[14rem] truncate px-3 py-3 text-gray-600" title={g.comprou ?? undefined}>{g.comprou ?? "Não"}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-gray-600">{quando(g.criadoEm)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
