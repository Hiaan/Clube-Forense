// Temporária: confere e apaga só a inscrição de teste do grupo.
import { createHash } from "node:crypto";
import { sql } from "../../lib/db";
export const dynamic = "force-dynamic";
export async function POST(r: Request) {
  const h = createHash("sha256").update(r.headers.get("x-chave") ?? "").digest("hex");
  if (h !== "b2c693139e6c0ad1c899814457ba25742955fec84bb4b984886356699efd32c5") return new Response(null, { status: 404 });
  const l = await sql().query("delete from grupo_exclusivo where email = 'teste-grupo@example.com' returning perfil, crm, crm_uf, faculdade, periodo");
  return Response.json(l);
}
