// ROTA TEMPORÁRIA: troca o texto do post 2054 (edital da PC-TO) pelo preenchido
// com o edital, sem mudar o status. Removida em seguida.
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";

import { gravarPost, lerPorId } from "../../lib/postsRepo";

export const dynamic = "force-dynamic";

const HASH = "42e34bad671b29437ccb96a56180132f054d1e89408d4f6c3bbc8ec5c4cbde6e";

export async function POST(request: Request): Promise<Response> {
  const chave = request.headers.get("x-chave") ?? "";
  if (createHash("sha256").update(chave).digest("hex") !== HASH) return new Response(null, { status: 404 });
  const novo = (await request.json()) as { titulo: string; resumo: string; corpo: string; fonteNome: string; fonteUrl: string };
  const post = await lerPorId(2054);
  if (!post || !novo?.corpo) return Response.json({ ok: false });
  const id = await gravarPost({ ...post, ...novo });
  revalidatePath(`/blog/${post.slug}`);
  revalidatePath("/blog");
  revalidatePath("/");
  return Response.json({ ok: Boolean(id), id, status: post.status, slug: post.slug });
}
