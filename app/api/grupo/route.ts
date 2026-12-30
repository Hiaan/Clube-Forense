// Entrada no grupo exclusivo (formulário de /grupo-exclusivo).
//
// O convite do WhatsApp só sai daqui, depois da verificação: ele não aparece no
// código da página, nem no repositório (variável GRUPO_WHATSAPP_URL).
//
// A verificação é DECLARATÓRIA: confere se o CRM tem formato possível, não se
// ele existe nem se é da pessoa. Os dados ficam no painel (Leads) para conferir.

import { inscreverNoGrupo } from "../../lib/grupoRepo";
import { ESTADO_POR_UF } from "../../monitor/lib/estados";

export const dynamic = "force-dynamic";

const curto = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const erro = (mensagem: string, status = 400) => Response.json({ ok: false, mensagem }, { status });

const PERIODOS = /^(1[0-2]|[1-9])$/;

export async function POST(request: Request): Promise<Response> {
  let d: Record<string, unknown>;
  try {
    d = (await request.json()) as Record<string, unknown>;
  } catch {
    return erro("Não consegui ler os dados.");
  }
  const convite = process.env.GRUPO_WHATSAPP_URL?.trim();
  if (!convite) return erro("O grupo está fechado no momento. Fale com a gente no WhatsApp.", 503);

  const perfil = d.perfil;
  if (perfil !== "medico" && perfil !== "estudante") {
    return erro("O grupo é só para médicos e estudantes de medicina.", 403);
  }
  const nome = curto(d.nome, 120);
  const email = curto(d.email, 160).toLowerCase();
  const celular = curto(d.celular, 30).replace(/\D/g, "");
  if (nome.split(/\s+/).length < 2) return erro("Informe seu nome completo.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erro("E-mail inválido.");
  if (celular.length < 10 || celular.length > 13) return erro("WhatsApp inválido. Use DDD + número.");

  let crm: string | null = null;
  let crmUf: string | null = null;
  let faculdade: string | null = null;
  let periodo: string | null = null;
  if (perfil === "medico") {
    crm = curto(d.crm, 20).replace(/\D/g, "").replace(/^0+/, "");
    crmUf = curto(d.crmUf, 2).toUpperCase();
    if (!/^\d{2,7}$/.test(crm) || /^(\d)\1{3,}$/.test(crm) || crm === "123456" || crm === "12345") {
      return erro("Confira o número do CRM.");
    }
    if (!ESTADO_POR_UF[crmUf]) return erro("Escolha o estado do CRM.");
  } else {
    faculdade = curto(d.faculdade, 120);
    periodo = curto(d.periodo, 4);
    if (faculdade.length < 3) return erro("Informe a faculdade onde você estuda.");
    if (!PERIODOS.test(periodo)) return erro("Escolha o período em que você está.");
  }
  if (d.declaro !== true) return erro("Marque a declaração para continuar.");

  const utm = Object.fromEntries(
    Object.entries((d.utm ?? {}) as Record<string, unknown>)
      .filter(([k, v]) => /^utm_(source|medium|campaign|content|term)$/.test(k) && typeof v === "string")
      .map(([k, v]) => [k, String(v).slice(0, 120)]),
  );
  const ok = await inscreverNoGrupo({
    perfil, nome, email, celular, crm, crmUf, faculdade, periodo,
    utm: Object.keys(utm).length ? utm : null,
  });
  if (!ok) return erro("Não consegui salvar agora. Tente de novo.", 503);
  return Response.json({ ok: true, convite });
}
