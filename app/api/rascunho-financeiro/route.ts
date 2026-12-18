// ROTA TEMPORÁRIA: grava os custos do ano no banco uma única vez e é removida
// logo depois. Protegida por uma chave aleatória (só o hash fica aqui).
import { createHash, timingSafeEqual } from "node:crypto";
import { gravarFinanceiro, type Financeiro } from "../../lib/financeiroRepo";

const HASH = "0362e1bf8db3525989d5d1f1712f1f5fa1864ed951372d24bbe3ac1457ff9334";

export async function POST(req: Request) {
  const chave = req.headers.get("x-chave") ?? "";
  const h = Buffer.from(createHash("sha256").update(chave).digest("hex"));
  if (h.length !== HASH.length || !timingSafeEqual(h, Buffer.from(HASH))) return new Response("não", { status: 404 });
  const f = (await req.json()) as Financeiro;
  if (!Array.isArray(f?.meses) || f.meses.length !== 12) return Response.json({ ok: false }, { status: 400 });
  await gravarFinanceiro(f);
  return Response.json({ ok: true, meses: f.meses.length });
}
