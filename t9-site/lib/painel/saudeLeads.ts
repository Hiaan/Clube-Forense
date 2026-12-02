import "server-only";
import { consulta, umaLinha } from "./db";
import { emailComBotao, enviarEmail } from "./email";
import { estadoDaPonte } from "./whatsapp";

// Saúde dos avisos de lead: o envio que falha não para a rotina (o lead fica para a próxima
// tentativa), então sem isto ninguém percebe quando o WhatsApp da T9 cai. A cada rotina fica um
// resumo no log; se o WhatsApp da T9 não estiver conectado ou os leads estiverem parados, os
// administradores recebem um e-mail (no máximo um a cada 6 horas).

export async function saudeDosLeads() {
  const [ponte, numeros] = await Promise.all([
    estadoDaPonte(),
    umaLinha<{ pendentes: number; leads24h: number; falhas1h: number; oks24h: number; ultimo_erro: string | null; ultimo_ok: string | null }>(
      `select
         (select count(*)::int from leads l join empresas e on e.id = l.empresa_id
           where l.meta_lead_id is not null and l.whatsapp_avisado_em is null and l.recebido_em > now() - interval '48 hours'
             and (e.whatsapp_leads is not null or exists (select 1 from whatsapp_rotas r where r.empresa_id = e.id))) as pendentes,
         (select count(*)::int from leads where meta_lead_id is not null and recebido_em > now() - interval '24 hours') as "leads24h",
         (select count(*)::int from whatsapp_envios where not ok and criado_em > now() - interval '1 hour') as "falhas1h",
         (select count(*)::int from whatsapp_envios where ok and criado_em > now() - interval '24 hours') as "oks24h",
         (select erro from whatsapp_envios where not ok order by criado_em desc limit 1) as ultimo_erro,
         (select max(criado_em)::text from whatsapp_envios where ok) as ultimo_ok`,
    ),
  ]);
  const resumo = { whatsappT9: ponte.fase, numeroT9: ponte.numero || null, ...numeros };
  const problema =
    ponte.fase !== "conectado"
      ? `O WhatsApp da T9 está "${ponte.fase}"${ponte.erro ? ` (${ponte.erro})` : ""}. Os avisos de lead não estão saindo.`
      : (numeros?.pendentes ?? 0) > 0 && (numeros?.falhas1h ?? 0) > 0
        ? `${numeros!.pendentes} lead(s) sem aviso e ${numeros!.falhas1h} envio(s) com falha na última hora. Último erro: ${numeros!.ultimo_erro ?? "-"}.`
        : null;
  if (problema) await avisarAdmins(problema).catch(() => undefined);
  return { ...resumo, problema };
}

async function avisarAdmins(problema: string) {
  const ultimo = await umaLinha<{ atualizado_em: string }>("select atualizado_em from ajustes where chave = 'alerta_leads_parados'");
  if (ultimo && Date.now() - new Date(ultimo.atualizado_em).getTime() < 6 * 3_600_000) return;
  await consulta(
    `insert into ajustes (chave, valor, atualizado_em) values ('alerta_leads_parados', $1, now())
     on conflict (chave) do update set valor = excluded.valor, atualizado_em = now()`,
    [problema.slice(0, 500)],
  );
  const link = `${(process.env.PAINEL_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "https://t9company.com.br").replace(/\/$/, "")}/painel/admin/whatsapp`;
  const admins = await consulta<{ email: string }>("select email from usuarios where perfil = 'admin'");
  for (const a of admins)
    await enviarEmail({
      para: a.email,
      assunto: "Atenção: avisos de lead parados",
      texto: `${problema}\n\nConfira em ${link}`,
      html: emailComBotao({ titulo: "Avisos de lead parados", texto: problema, botao: "Abrir o WhatsApp da T9", link, rodape: "Alerta automático do painel T9." }),
    });
}
