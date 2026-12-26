// ROTA TEMPORÁRIA: grava as vendas que a Appmax não avisou (16 a 26/12/2026),
// mandadas no corpo. Protegida por chave; removida em seguida.
import { createHash } from "node:crypto";

import { sql } from "../../lib/db";
import { lerAvisoAppmax, vendasComOrigem } from "../../lib/origemVendas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  const chave = request.headers.get("x-chave") ?? "";
  if (createHash("sha256").update(chave).digest("hex") !== "e023a301befb755adaf56758e6daf63ba51366a8b30a349d7d0d716e3bbb8fb3") return new Response(null, { status: 404 });
  // Corrige o horário (3 h adiantado) dos avisos já gravados, relendo cada um.
  const linhas = (await sql().query(
    "select id, criada_em, paga_em, bruto from vendas_appmax where id not like 'eagle-%'", [])) as Record<string, unknown>[];
  const mudou: unknown[] = [];
  for (const l of linhas) {
    const v = lerAvisoAppmax(l.bruto as Record<string, unknown>);
    if (!v) continue;
    const tres = (velha: unknown, nova: string | null) =>
      Boolean(velha && nova && Math.abs(new Date(nova).getTime() - new Date(String(velha)).getTime() - 3 * 3_600_000) < 600_000);
    const c = tres(l.criada_em, v.criadaEm);
    const p = tres(l.paga_em, v.pagaEm);
    if (!c && !p) continue;
    await sql().query(
      `update vendas_appmax set criada_em = criada_em + case when $2 then interval '3 hours' else interval '0' end,
         paga_em = paga_em + case when $3 then interval '3 hours' else interval '0' end where id = $1`, [l.id, c, p]);
    mudou.push({ id: l.id, c, p });
  }
  const depois = (await vendasComOrigem("2026-12-10", "2026-12-27")) ?? [];
  return Response.json({ ok: true, lidas: linhas.length, mudou,
    vendas: depois.filter((v) => !v.id.startsWith("eagle-")).map((v) => ({ id: v.id, em: v.pagaEm ?? v.criadaEm, criada: v.criadaEm, ligacao: v.origem.ligacao, plataforma: v.origem.plataforma, fonte: v.origem.fonte, entrada: v.origem.entrada })) });
}
