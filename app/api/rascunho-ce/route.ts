// ROTA TEMPORÁRIA: publica o post da Pefoce (30/12/2026) e atualiza a ficha do
// Ceará. Com corpo vazio só lê, para conferir antes. Removida em seguida.
import { createHash } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";

import { sql } from "../../lib/db";
import { lerEstado, salvarEstado, type EstadoCuradoria } from "../../lib/estadosRepo";
import { gravarPost, type PostParaGravar } from "../../lib/postsRepo";
import { TAG_MONITOR } from "../../monitor/lib/coletor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  const chave = request.headers.get("x-chave") ?? "";
  if (createHash("sha256").update(chave).digest("hex") !== "fe08cbbf05ef813aa9e0f71a3dc596e18d49f4cfc78249ca53eab42d1092b810") return new Response(null, { status: 404 });
  const d = (await request.json()) as { post?: PostParaGravar; estado?: Partial<EstadoCuradoria> };
  const atual = await lerEstado("CE");
  const posts = (await sql().query(
    "select id, slug, titulo, status, origem, fonte_url, publicado_em, criado_em from posts where uf = 'CE' or titulo ilike '%pefoce%' order by criado_em desc limit 15", [])) as Record<string, unknown>[];
  let id: number | null = null;
  if (d.post) {
    const ja = posts.find((p) => p.slug === d.post!.slug);
    id = await gravarPost({ ...d.post, id: ja ? Number(ja.id) : null });
    revalidatePath(`/blog/${d.post.slug}`);
    revalidatePath("/blog");
  }
  if (d.estado && atual) {
    await salvarEstado({ ...atual, ...d.estado, uf: "CE" });
    revalidatePath("/admin/estados");
    revalidatePath("/admin/estados/CE");
    revalidatePath("/preparatorio-ce");
  }
  if (d.post || d.estado) {
    revalidatePath("/");
    revalidateTag(TAG_MONITOR, { expire: 0 });
  }
  return Response.json({ ok: true, id, atual, posts });
}
