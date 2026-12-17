// Inscrição na lista de espera da mentoria (formulário de /mentoria-xx,
// /obrigado-xx e do blog).

import { inscreverNaMentoria } from "../../lib/mentoriaRepo";
import { estadoPreparatorio } from "../../preparatorio/estados";

export const dynamic = "force-dynamic";

const curto = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export async function POST(request: Request): Promise<Response> {
  let d: Record<string, unknown>;
  try {
    d = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false, mensagem: "Não consegui ler os dados." }, { status: 400 });
  }
  const ufBruta = curto(d.uf, 5).toUpperCase();
  const uf = ufBruta === "BR" || estadoPreparatorio(ufBruta) ? ufBruta : "";
  const nome = curto(d.nome, 120);
  const email = curto(d.email, 160).toLowerCase();
  const celular = curto(d.celular, 30).replace(/\D/g, "");
  if (!uf) return Response.json({ ok: false, mensagem: "Estado inválido." }, { status: 400 });
  if (nome.length < 2) return Response.json({ ok: false, mensagem: "Informe seu nome." }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ ok: false, mensagem: "E-mail inválido." }, { status: 400 });
  }
  if (celular.length < 10 || celular.length > 13) {
    return Response.json({ ok: false, mensagem: "WhatsApp inválido. Use DDD + número." }, { status: 400 });
  }
  const origem = ["obrigado", "blog", "pagina"].includes(String(d.origem)) ? String(d.origem) : "pagina";
  const utmBruta = (d.utm ?? {}) as Record<string, unknown>;
  const utm = Object.fromEntries(
    Object.entries(utmBruta)
      .filter(([k, v]) => /^utm_(source|medium|campaign|content|term)$/.test(k) && typeof v === "string")
      .map(([k, v]) => [k, String(v).slice(0, 120)]),
  );
  const ok = await inscreverNaMentoria({
    uf,
    nome,
    email,
    celular,
    comprou: origem === "obrigado" || d.comprou === true,
    origem,
    utm: Object.keys(utm).length ? utm : null,
  });
  if (!ok) {
    return Response.json({ ok: false, mensagem: "Não consegui salvar agora. Tente de novo." }, { status: 503 });
  }
  return Response.json({ ok: true });
}
