// ROTA TEMPORÁRIA: lê o financeiro e troca os meses, só se ainda estiverem como
// foram lidos. Protegida por chave aleatória (aqui só o hash); sai depois do uso.
import { createHash } from "node:crypto";
import { gravarFinanceiro, lerFinanceiro, type MesFinanceiro } from "../../lib/financeiroRepo";
export const dynamic = "force-dynamic";
export async function POST(r: Request) {
  const h = createHash("sha256").update(r.headers.get("x-chave") ?? "").digest("hex");
  if (h !== "d1d6d676b66c433f52187a5080ec680d0ab8eefb2a535f3dd288e1f05e809104") return new Response(null, { status: 404 });
  const d = (await r.json()) as { antes?: MesFinanceiro[]; depois?: MesFinanceiro[] };
  const f = await lerFinanceiro();
  if (!f) return Response.json({ ok: false }, { status: 503 });
  if (d.antes && d.depois?.length === 12) {
    if (JSON.stringify(f.meses) !== JSON.stringify(d.antes)) return Response.json({ ok: false }, { status: 409 });
    f.meses = d.depois;
    await gravarFinanceiro(f);
  }
  return Response.json(await lerFinanceiro());
}
