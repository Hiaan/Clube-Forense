// Exportação dos leads do grupo exclusivo em CSV (mesmo formato de /api/admin/leads).

import { cookies } from "next/headers";

import { rotuloPerfil, vaiParaOGrupo } from "../../../grupo-exclusivo/perfis";
import { NOME_COOKIE_ADMIN, sessaoAdminValida } from "../../../lib/admin";
import { listarGrupo, origemDoLead } from "../../../lib/grupoRepo";

export const dynamic = "force-dynamic";

const COLUNAS = [
  "nome", "perfil", "convite", "whatsapp", "email", "origem", "utm_source", "utm_medium", "utm_campaign",
  "utm_content", "utm_term", "pagina_de_entrada", "estado_no_mapa", "ja_comprou", "inscricao", "atualizacao",
];

/** Escapa para CSV; o apóstrofo impede o Excel de executar texto como fórmula. */
function campo(v: string | null | undefined): string {
  const s = (v ?? "").replace(/^([=+\-@\t])/, "'$1");
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const dataBr = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

export async function GET(): Promise<Response> {
  const jar = await cookies();
  if (!sessaoAdminValida(jar.get(NOME_COOKIE_ADMIN)?.value)) {
    return new Response("Não autorizado", { status: 401 });
  }
  const lista = await listarGrupo(10_000);
  if (lista === null) return new Response("Banco indisponível", { status: 503 });

  const linhas = lista.map((g) =>
    [
      g.nome, rotuloPerfil(g.perfil), vaiParaOGrupo(g.perfil) ? "Recebeu" : "Não", g.celular, g.email,
      origemDoLead(g.utm), g.utm?.utm_source, g.utm?.utm_medium, g.utm?.utm_campaign, g.utm?.utm_content,
      g.utm?.utm_term, g.utm?.entrada, g.ufMapa, g.comprou, dataBr(g.criadoEm), dataBr(g.atualizadoEm),
    ]
      .map(campo)
      .join(";"),
  );
  const csv = "\uFEFF" + [COLUNAS.join(";"), ...linhas].join("\r\n") + "\r\n";
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="leads-grupo-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
