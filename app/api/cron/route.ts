// Endpoint acionado pelo agendador (GitHub Action, de hora em hora; config em
// .github/workflows/atualizar-monitor.yml).
//
// A passada faz quatro coisas, nesta ordem: lê as fontes sem cache, grava
// quando o sistema checou, transforma em post o que é notícia nova (publicando
// na hora o que nasce completo — ver pautas.ts) e avisa por e-mail o que
// apareceu. Depois revalida as páginas que mostram tudo isso.

import { rodarPassada } from "../../lib/passada";

// Sempre executa no servidor, sem cache estático.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Proteção opcional: se CRON_SECRET estiver definido, exige o header.
  const segredo = process.env.CRON_SECRET;
  if (segredo) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${segredo}`) {
      return new Response("Não autorizado", { status: 401 });
    }
  }

  return Response.json(await rodarPassada());
}
