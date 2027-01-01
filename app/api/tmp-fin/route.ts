// ROTA TEMPORÁRIA: grava o faturamento de um mês. Protegida por chave aleatória
// (aqui só o hash); sai depois do uso.
import { createHash } from "node:crypto";
import { gravarFinanceiro, lerFinanceiro } from "../../lib/financeiroRepo";
export const dynamic = "force-dynamic";
export async function POST(r: Request) {
  const h = createHash("sha256").update(r.headers.get("x-chave") ?? "").digest("hex");
  if (h !== "d1d6d676b66c433f52187a5080ec680d0ab8eefb2a535f3dd288e1f05e809104") return new Response(null, { status: 404 });
  const d = (await r.json()) as { mes: string; faturamento: number };
  const f = await lerFinanceiro();
  const m = f?.meses.find((x) => x.chave === d.mes);
  if (!f || !m || !(d.faturamento > 0)) return Response.json({ ok: false }, { status: 400 });
  m.faturamento = d.faturamento;
  await gravarFinanceiro(f);
  return Response.json(await lerFinanceiro());
}
