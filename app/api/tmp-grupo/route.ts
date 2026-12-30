// Temporária: confere e apaga só a inscrição de teste do grupo.
import { createHash } from "node:crypto";
import { sql } from "../../lib/db";
export const dynamic = "force-dynamic";
export async function POST(r: Request) {
  const h = createHash("sha256").update(r.headers.get("x-chave") ?? "").digest("hex");
  if (h !== "b5bacda2937dbac7eedcff22a044b91d5a382fada20ecc5a787cef29cc36ca04") return new Response(null, { status: 404 });
  const l = await sql().query("delete from grupo_exclusivo where email = 'teste-grupo@example.com' returning perfil, nome, celular");
  return Response.json(l);
}
