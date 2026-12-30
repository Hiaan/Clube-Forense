// Temporária: confere a leitura e apaga só a inscrição de teste do grupo.
import { createHash } from "node:crypto";
import { sql } from "../../lib/db";
import { listarGrupo } from "../../lib/grupoRepo";
export const dynamic = "force-dynamic";
export async function POST(r: Request) {
  const h = createHash("sha256").update(r.headers.get("x-chave") ?? "").digest("hex");
  if (h !== "1c9e22e5ec9a055890392695b644c55533fe41e4b8eeab3e2a310bb8a379acd9") return new Response(null, { status: 404 });
  const l = await listarGrupo();
  const apagadas = await sql().query("delete from grupo_exclusivo where email = 'teste-grupo@example.com' returning id");
  return Response.json({ leu: l !== null, total: l?.length, teste: l?.filter((x) => x.email === "teste-grupo@example.com"), apagadas });
}
