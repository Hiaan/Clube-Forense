// Um clique no botão de compra (ver lib/origemVendas.ts e EventosDeVenda.tsx).
//
// O site manda por sendBeacon: se falhar, a compra segue normal. Não guarda IP,
// cookie nem dado pessoal. Responde 204 sempre que o corpo é válido.

import { gravarClique, kitDoLink, type Clique } from "../../lib/origemVendas";

export const dynamic = "force-dynamic";

const curto = (v: unknown, n = 160): string | null => {
  if (typeof v !== "string") return null;
  const s = v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
  return s || null;
};

/** Só domínio + caminho: parâmetros de URL podem carregar dado pessoal. */
const semParametros = (v: unknown): string | null => {
  const s = curto(v, 400);
  if (!s) return null;
  try {
    const u = new URL(s);
    return `${u.host}${u.pathname}`.slice(0, 200);
  } catch {
    return s.split("?")[0].slice(0, 200);
  }
};

export async function POST(request: Request): Promise<Response> {
  let d: Record<string, unknown>;
  try {
    const texto = await request.text();
    if (texto.length > 8000) return new Response(null, { status: 413 });
    d = JSON.parse(texto) as Record<string, unknown>;
  } catch {
    return new Response(null, { status: 400 });
  }
  const cid = curto(d.cid, 40);
  if (!cid || !/^c[a-z0-9]{12,30}$/i.test(cid)) return new Response(null, { status: 422 });

  const utm = (d.utm ?? {}) as Record<string, unknown>;
  const primeira = d.primeira && typeof d.primeira === "object" ? (d.primeira as Record<string, unknown>) : null;
  const destino = curto(d.destino, 400) ?? "";
  const valor = Number(d.valor);

  const clique: Clique = {
    cid,
    pagina: semParametros(d.pagina),
    kit: kitDoLink(destino),
    valor: Number.isFinite(valor) && valor > 0 ? valor : null,
    utm: {
      utm_source: curto(utm.utm_source, 120),
      utm_medium: curto(utm.utm_medium, 120),
      utm_campaign: curto(utm.utm_campaign, 120),
      utm_content: curto(utm.utm_content, 120),
      utm_term: curto(utm.utm_term, 120),
    },
    entrada: semParametros(d.entrada),
    referencia: semParametros(d.referencia),
    primeira: primeira
      ? Object.fromEntries(
          Object.entries(primeira)
            .filter(([k]) => /^(utm_(source|medium|campaign|content|term)|em)$/.test(k))
            .map(([k, v]) => [k, curto(v, 120) ?? ""]),
        )
      : null,
    fbclid: d.fbclid === true,
    gclid: d.gclid === true,
    teste: d.teste === true,
  };
  await gravarClique(clique);
  return new Response(null, { status: 204 });
}
