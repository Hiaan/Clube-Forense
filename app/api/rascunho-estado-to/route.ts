// ROTA TEMPORÁRIA: atualiza a ficha do Tocantins no painel com o edital da
// PC-TO (18/12/2026) e guarda o PDF do edital no Blob. Removida em seguida.
import { createHash } from "node:crypto";
import { put } from "@vercel/blob";
import { revalidatePath, revalidateTag } from "next/cache";

import { lerEstado, salvarEstado, type EstadoCuradoria } from "../../lib/estadosRepo";
import { TAG_MONITOR } from "../../monitor/lib/coletor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const HASH = "43569a6e5ab427cd0ff317fca893a793d09497fcc82474658a6188dd9d5933d5";
const PDF = "https://cdn.cebraspe.org.br/concursos/PC_TO_26_PERITO/arquivos/6BD799F3624F0A60B59873FC1C2865080DB1E698A6038F25831F5775C44EFD89.pdf";

export async function POST(request: Request): Promise<Response> {
  const chave = request.headers.get("x-chave") ?? "";
  if (createHash("sha256").update(chave).digest("hex") !== HASH) return new Response(null, { status: 404 });
  const atual = await lerEstado("TO");
  if (!atual) return Response.json({ ok: false, motivo: "TO não encontrado" });
  const novo = (await request.json()) as Partial<EstadoCuradoria>;
  let editalPdfUrl = atual.editalPdfUrl;
  try {
    const r = await fetch(PDF);
    if (r.ok) {
      const { url } = await put("editais/pc-to-2026-perito-edital-1.pdf", await r.arrayBuffer(), {
        access: "public",
        addRandomSuffix: true,
        contentType: "application/pdf",
      });
      editalPdfUrl = url;
    }
  } catch {
    /* fica só o link do Cebraspe */
  }
  await salvarEstado({ ...atual, ...novo, editalPdfUrl, uf: "TO" });
  revalidatePath("/");
  revalidateTag(TAG_MONITOR, { expire: 0 });
  revalidatePath("/admin");
  revalidatePath("/admin/estados");
  revalidatePath("/admin/estados/TO");
  return Response.json({ ok: true, pdf: Boolean(editalPdfUrl), antes: { etapa: atual.etapa, salario: atual.salarioInicial, vagas: atual.vagasImediatas, travado: atual.travado } });
}
