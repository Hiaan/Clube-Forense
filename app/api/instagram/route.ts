// O robô do Instagram: lê os posts novos do Instagram do Clube e transforma as
// notícias em posts do blog (ver monitor/lib/instagram.ts).
//
// Rota separada da coleta (/api/cron) porque cada post passa pela IA duas
// vezes e pode levar um minuto: junto da coleta, um Instagram lento atrasaria
// o mapa, e uma falha num derrubaria o outro. O agendador do GitHub chama as
// duas, de hora em hora (.github/workflows/atualizar-monitor.yml).

import { revalidatePath } from "next/cache";

import { postarDoInstagram } from "../../monitor/lib/instagram";

export const dynamic = "force-dynamic";
// Até três posts por passada, cada um com escrita e auditoria.
export const maxDuration = 300;

export async function GET(request: Request) {
  const segredo = process.env.CRON_SECRET;
  if (segredo && request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return new Response("Não autorizado", { status: 401 });
  }

  const r = await postarDoInstagram();

  console.log(
    `instagram: lidos=${r.lidos} novos=${r.novos} publicados=${r.publicados.length} ` +
      `revisao=${r.emRevisao.length} naoNoticia=${r.naoNoticia} erro=${r.erro ?? "-"}`,
  );

  if (r.publicados.length || r.emRevisao.length) {
    revalidatePath("/blog");
    revalidatePath("/admin/posts");
    revalidatePath("/");
  }

  return Response.json({ ok: !r.erro, ...r });
}
