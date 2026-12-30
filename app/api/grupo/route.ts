// Entrada no grupo exclusivo (formulário de /grupo-exclusivo).
//
// O convite do WhatsApp só sai daqui, e só para médico ou estudante de medicina:
// ele não aparece no código da página, nem no repositório (variável
// GRUPO_WHATSAPP_URL). Os outros perfis são salvos e vão para o obrigado.

import { PERFIS, vaiParaOGrupo } from "../../grupo-exclusivo/perfis";
import { inscreverNoGrupo } from "../../lib/grupoRepo";

export const dynamic = "force-dynamic";

const curto = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const erro = (mensagem: string, status = 400) => Response.json({ ok: false, mensagem }, { status });

export async function POST(request: Request): Promise<Response> {
  let d: Record<string, unknown>;
  try {
    d = (await request.json()) as Record<string, unknown>;
  } catch {
    return erro("Não consegui ler os dados.");
  }
  const nome = curto(d.nome, 120);
  const email = curto(d.email, 160).toLowerCase();
  const celular = curto(d.celular, 30).replace(/\D/g, "");
  if (nome.split(/\s+/).length < 2) return erro("Informe seu nome completo.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erro("E-mail inválido.");
  if (celular.length < 10 || celular.length > 13) return erro("WhatsApp inválido. Use DDD + número.");

  const perfil = PERFIS.find((p) => p.id === d.perfil)?.id;
  if (!perfil) return erro("Escolha a opção que mais combina com você.");
  const entra = vaiParaOGrupo(perfil);
  const convite = process.env.GRUPO_WHATSAPP_URL?.trim();
  if (entra && !convite) return erro("O grupo está fechado no momento. Fale com a gente no WhatsApp.", 503);

  const utm = Object.fromEntries(
    Object.entries((d.utm ?? {}) as Record<string, unknown>)
      .filter(([k, v]) => /^(utm_(source|medium|campaign|content|term)|entrada|referencia|anuncio)$/.test(k) && typeof v === "string")
      .map(([k, v]) => [k, String(v).slice(0, 200)]),
  );
  const ok = await inscreverNoGrupo({
    perfil, nome, email, celular,
    utm: Object.keys(utm).length ? utm : null,
  });
  if (!ok) return erro("Não consegui salvar agora. Tente de novo.", 503);
  return Response.json(entra ? { ok: true, convite } : { ok: true });
}
