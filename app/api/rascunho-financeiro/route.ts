// ROTA TEMPORÁRIA: grava os custos do ano no banco uma única vez e é removida
// logo depois. Protegida por uma chave aleatória (só o hash fica aqui).
import { createHash, timingSafeEqual } from "node:crypto";
import { gravarFinanceiro, type Financeiro } from "../../lib/financeiroRepo";

const HASH = "6e85e6d5fa37004498ef7d68e086ff2543df9402bf8eae9702d18336905effc5";

export async function POST(req: Request) {
  const chave = req.headers.get("x-chave") ?? "";
  const h = Buffer.from(createHash("sha256").update(chave).digest("hex"));
  if (h.length !== HASH.length || !timingSafeEqual(h, Buffer.from(HASH))) return new Response("não", { status: 404 });
  const f = (await req.json()) as Financeiro;
  if (!Array.isArray(f?.meses) || f.meses.length !== 12) return Response.json({ ok: false }, { status: 400 });
  await gravarFinanceiro(f);
  return Response.json({ ok: true, meses: f.meses.length });
}
