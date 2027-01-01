// ROTA TEMPORÁRIA: gera um convite do painel para um único e-mail (aqui só o
// hash dele). Protegida por chave aleatória; sai depois do uso.
import { createHash } from "node:crypto";
import { criarConvite, listarUsuarios } from "../../lib/adminUsuarios";
export const dynamic = "force-dynamic";
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
export async function POST(r: Request) {
  if (hash(r.headers.get("x-chave") ?? "") !== "16066e669193f3102c8214d4948c3ae89ff1ff0ab6d067b1da0bea9123ae8315") return new Response(null, { status: 404 });
  const { email } = (await r.json()) as { email?: string };
  if (!email || hash(email) !== "ec2a9cf4a72e5736050acc54e952c1680dab6abe27e78a8ad9c0c4bc0fff30b2") return new Response(null, { status: 404 });
  const existe = (await listarUsuarios()).find((u) => u.email === email) ?? null;
  return Response.json({ existe, token: criarConvite(email) });
}
