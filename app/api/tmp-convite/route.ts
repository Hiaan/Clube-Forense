// ROTA TEMPORÁRIA: gera um convite do painel para um único e-mail (aqui só o
// hash dele). Protegida por chave aleatória; sai depois do uso.
import { createHash } from "node:crypto";
import { criarConvite, listarUsuarios } from "../../lib/adminUsuarios";
export const dynamic = "force-dynamic";
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
export async function POST(r: Request) {
  if (hash(r.headers.get("x-chave") ?? "") !== "230a3d159be6614332be370c59331d6f02ed27786543aa427e6b25352db24234") return new Response(null, { status: 404 });
  const { email } = (await r.json()) as { email?: string };
  if (!email || hash(email) !== "8b31110235b2bc1f82772141284967c9c8fee8fa0d4207fc94da3adb1be71507") return new Response(null, { status: 404 });
  const existe = (await listarUsuarios()).find((u) => u.email === email) ?? null;
  return Response.json({ existe, token: criarConvite(email) });
}
