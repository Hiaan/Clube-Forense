// Aviso de venda da Appmax (pedido criado, pago, estornado…).
//
// A URL desta rota, COM a chave, é cadastrada no painel da Appmax
// (Configurações → Webhooks). A chave vai na própria URL (?chave=) porque a
// Appmax não documenta assinatura de aviso; sem ela batendo com
// APPMAX_WEBHOOK_CHAVE, nada é gravado — senão qualquer um inventaria venda.
//
// Responde 200 mesmo quando não consegue ler o pedido: um erro faria a Appmax
// reenviar o mesmo aviso sem parar. O motivo fica no log.

import { timingSafeEqual } from "node:crypto";

import { gravarVendaAppmax, lerAvisoAppmax } from "../../../lib/origemVendas";

export const dynamic = "force-dynamic";

function chaveConfere(recebida: string | null): boolean {
  const certa = process.env.APPMAX_WEBHOOK_CHAVE?.trim();
  if (!certa || !recebida) return false;
  const a = Buffer.from(recebida);
  const b = Buffer.from(certa);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function lerCorpo(req: Request): Promise<Record<string, unknown>> {
  const tipo = req.headers.get("content-type") ?? "";
  if (tipo.includes("json")) return (await req.json()) as Record<string, unknown>;
  const texto = await req.text();
  try {
    return JSON.parse(texto) as Record<string, unknown>;
  } catch {
    return Object.fromEntries(new URLSearchParams(texto));
  }
}

export async function POST(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (!chaveConfere(url.searchParams.get("chave"))) {
    // Registrado para dar para ver no log se a Appmax chegou com a URL errada
    // (sem a chave, ou com outra). A chave em si nunca vai para o log.
    console.warn(
      `appmax: aviso recusado — chave ${url.searchParams.has("chave") ? "diferente" : "ausente"} ` +
        `(content-type: ${request.headers.get("content-type") ?? "-"})`,
    );
    return Response.json({ ok: false }, { status: 401 });
  }
  let corpo: Record<string, unknown>;
  try {
    corpo = await lerCorpo(request);
  } catch {
    return Response.json({ ok: false, erro: "corpo ilegível" }, { status: 400 });
  }
  console.log(`appmax: aviso recebido (chaves: ${Object.keys(corpo).join(",").slice(0, 200)})`);
  const venda = lerAvisoAppmax(corpo);
  if (!venda) {
    console.log(
      `appmax: aviso ignorado, não é de pedido (evento: ${String(corpo.event ?? corpo.evento ?? "-").slice(0, 60)})`,
    );
    return Response.json({ ok: true, ignorado: true });
  }
  const gravou = await gravarVendaAppmax(venda, corpo);
  console.log(
    `appmax: pedido ${venda.id} evento=${venda.evento ?? "-"} status=${venda.status ?? "-"} ` +
      `paga=${venda.paga} utm=${Object.keys(venda.utm).length} trk=${venda.trk ? "sim" : "não"} gravou=${gravou}`,
  );
  return Response.json({ ok: true });
}

// A Appmax às vezes testa a URL com GET antes de salvar.
export function GET(request: Request): Response {
  const temChave = chaveConfere(new URL(request.url).searchParams.get("chave"));
  console.log(`appmax: teste por GET (chave ${temChave ? "certa" : "errada ou ausente"})`);
  return Response.json({ ok: true });
}
