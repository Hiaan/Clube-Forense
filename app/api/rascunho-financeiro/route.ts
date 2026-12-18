// ROTA TEMPORÁRIA: grava os custos do ano no banco uma única vez e é removida
// logo depois. Protegida por uma chave aleatória (só o hash fica aqui).
import { createHash, timingSafeEqual } from "node:crypto";
import { gravarFinanceiro, type Financeiro } from "../../lib/financeiroRepo";

const HASH = "fee7f26d87270c835f2f6ec58fd1e6ffef67f8088dd182fab460521a58a83300";

export async function POST(req: Request) {
  const chave = req.headers.get("x-chave") ?? "";
  const h = Buffer.from(createHash("sha256").update(chave).digest("hex"));
  if (h.length !== HASH.length || !timingSafeEqual(h, Buffer.from(HASH))) return new Response("não", { status: 404 });
  const f = (await req.json()) as Financeiro;
  if (!Array.isArray(f?.meses) || f.meses.length !== 12) return Response.json({ ok: false }, { status: 400 });
  await gravarFinanceiro(f);
  return Response.json({ ok: true, meses: f.meses.length });
}
