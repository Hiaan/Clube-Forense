"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { empresaPermitidaPorId, ehEquipe, usuarioAtual } from "@/lib/painel/auth";
import { consulta, registrar, umaLinha } from "@/lib/painel/db";
import { enderecoBase } from "@/lib/painel/links";
import { ativarTempoReal } from "@/lib/painel/meta";
import { desconectarPonte, enviarLead, enviarTeste, numeroLegivel, numerosDe, reconectarPonte } from "@/lib/painel/whatsapp";
import { importarLeadsCsv } from "@/lib/painel/leadsCsv";
import type { Estado } from "./admin/acoes";

// WhatsApp: números de cada cliente que recebem os leads, teste de envio e a conexão do número da T9.

const falha = (mensagem: string): Estado => ({ ok: false, mensagem, vez: Date.now() });
const sucesso = (mensagem: string): Estado => ({ ok: true, mensagem, vez: Date.now() });
const erroDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function empresaDaEquipe(f: FormData) {
  const u = await usuarioAtual();
  if (!u || !ehEquipe(u)) redirect("/painel");
  const empresa = await empresaPermitidaPorId(u, Number(f.get("empresa")));
  return empresa ? { u, empresa } : null;
}

async function admin() {
  const u = await usuarioAtual();
  if (!u || u.perfil !== "admin") redirect("/painel");
  return u;
}

export async function salvarWhatsapp(_: Estado, f: FormData): Promise<Estado> {
  const r = await empresaDaEquipe(f);
  if (!r) return falha("Cliente não encontrado.");
  const bruto = String(f.get("numeros") ?? "").slice(0, 500);
  const numeros = numerosDe(bruto);
  if (bruto.trim() && !numeros.length) return falha("Não reconheci nenhum número. Use DDD + número, por exemplo (83) 99999-9999.");

  // Ligando agora: os leads que já estão no painel não viram aviso; só os que chegarem daqui em diante.
  if (numeros.length && !numerosDe(r.empresa.whatsapp_leads).length) {
    await consulta("update leads set whatsapp_avisado_em = now() where empresa_id = $1 and whatsapp_avisado_em is null", [r.empresa.id]);
  }
  // Guardados com "+": na leitura, o número volta como internacional, com o código do país (sem o "+", 1 407… viraria brasileiro).
  await consulta("update empresas set whatsapp_leads = $2 where id = $1", [r.empresa.id, numeros.map((n) => `+${n}`).join(",") || null]);
  await registrar(r.u.id, r.empresa.id, numeros.length ? "whatsapp.leads" : "whatsapp.leads-desligar");
  revalidatePath("/painel", "layout");
  return sucesso(numeros.length ? `Pronto: cada lead novo vai para ${numeros.map(numeroLegivel).join(", ")}.` : "Avisos de lead no WhatsApp desligados.");
}

export async function testarWhatsapp(_: Estado, f: FormData): Promise<Estado> {
  const r = await empresaDaEquipe(f);
  if (!r) return falha("Cliente não encontrado.");
  const { numeros, erros } = await enviarTeste(r.empresa);
  if (!numeros.length) return falha("Salve pelo menos um número antes de testar.");
  revalidatePath("/painel/admin/whatsapp");
  return erros.length ? falha(`Não enviei para ${erros.join("; ")}`) : sucesso("Mensagem de teste enviada.");
}

export async function reconectarWhatsapp() {
  await admin();
  await reconectarPonte().catch(() => undefined);
  revalidatePath("/painel/admin/whatsapp");
}

export async function desconectarWhatsapp() {
  const u = await admin();
  await desconectarPonte().catch(() => undefined);
  await registrar(u.id, null, "whatsapp.desconectar");
  revalidatePath("/painel/admin/whatsapp");
}

export async function ativarLeadsTempoReal(_: Estado): Promise<Estado> {
  await admin();
  try {
    const paginas = await ativarTempoReal(`${await enderecoBase()}/api/painel/meta-webhook`);
    revalidatePath("/painel/admin/whatsapp");
    const falhas = paginas.filter((p) => !p.ok);
    if (!paginas.length) return falha("Webhook ligado, mas o usuário do sistema não enxerga nenhuma Página. Atribua as Páginas dos clientes ao Painel T9.");
    if (falhas.length) {
      const permissao = falhas.some((p) => /pages_manage_metadata|permission|\(#(10|200)\)/i.test(p.erro ?? ""));
      return falha(
        `Não consegui ligar em: ${falhas.map((p) => `${p.nome} (${p.erro})`).join("; ")}.` +
          (permissao ? " Gere um token novo do Painel T9 incluindo a permissão pages_manage_metadata e atualize a META_ACCESS_TOKEN." : ""),
      );
    }
    return sucesso(`Leads em tempo real ligados em ${paginas.map((p) => p.nome).join(", ")}.`);
  } catch (e) {
    return falha(erroDe(e));
  }
}

/** Botão "Enviar manualmente" na aba Leads: manda aquele lead para o WhatsApp do cliente. */
export async function enviarLeadManual(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuarioAtual();
  if (!u || !ehEquipe(u)) return falha("Só a equipe da T9 pode enviar.");
  const leadId = Number(f.get("lead"));
  if (!Number.isInteger(leadId) || leadId <= 0) return falha("Lead inválido.");
  const dono = await umaLinha<{ empresa_id: number }>("select empresa_id from leads where id = $1", [leadId]);
  const empresa = dono ? await empresaPermitidaPorId(u, dono.empresa_id) : null;
  if (!empresa) return falha("Lead não encontrado.");
  if (!numerosDe(empresa.whatsapp_leads).length) return falha("Cadastre o WhatsApp do cliente na gestão dele.");
  try {
    const r = await enviarLead(empresa, leadId);
    await registrar(u.id, empresa.id, "whatsapp.lead-manual", String(leadId));
    revalidatePath(`/painel/${empresa.slug}/leads`);
    if (r.erros.length === r.numeros.length) return falha(r.erros.join("; "));
    return sucesso(r.erros.length ? `Enviado, com falha em: ${r.erros.join("; ")}` : `Enviado para ${r.numeros.map(numeroLegivel).join(", ")}.`);
  } catch (e) {
    return falha(erroDe(e));
  }
}

/** Aba Leads: importa o CSV exportado da Meta e, se marcado, manda cada lead novo para o WhatsApp do cliente. */
export async function importarCsvLeads(_: Estado, f: FormData): Promise<Estado> {
  const r = await empresaDaEquipe(f);
  if (!r) return falha("Cliente não encontrado.");
  const arquivo = f.get("arquivo");
  if (!(arquivo instanceof File) || !arquivo.size) return falha("Escolha o arquivo CSV exportado da Meta.");
  if (arquivo.size > 4_000_000) return falha("Arquivo grande demais (máximo 4 MB).");
  try {
    const { inseridos, repetidos } = await importarLeadsCsv(r.empresa.id, await arquivo.text());
    let enviados = 0;
    const erros: string[] = [];
    if (f.get("enviar") === "on" && numerosDe(r.empresa.whatsapp_leads).length) {
      for (const l of inseridos) {
        const e = await enviarLead(r.empresa, l.id);
        if (e.erros.length < e.numeros.length) enviados++;
        erros.push(...e.erros);
      }
    }
    await registrar(r.u.id, r.empresa.id, "leads.importar-csv", `${inseridos.length} novos`);
    revalidatePath(`/painel/${r.empresa.slug}/leads`);
    const partes = [`${inseridos.length} lead(s) importado(s)`];
    if (repetidos) partes.push(`${repetidos} já estavam no painel`);
    if (enviados) partes.push(`${enviados} enviado(s) no WhatsApp`);
    if (erros.length) partes.push(`falhas: ${erros.join("; ")}`);
    return erros.length && !enviados && inseridos.length ? falha(partes.join(" · ")) : sucesso(`${partes.join(" · ")}.`);
  } catch (e) {
    return falha(erroDe(e));
  }
}

// ---------- Leads por campanha ----------

/** Liga ou desliga o rodízio: cada lead vai para um número só, alternando entre todos os números do cliente. */
export async function salvarDivisao(_: Estado, f: FormData): Promise<Estado> {
  const r = await empresaDaEquipe(f);
  if (!r) return falha("Cliente não encontrado.");
  const ligar = f.get("dividir") === "on";
  await consulta("update empresas set whatsapp_dividir = $2 where id = $1", [r.empresa.id, ligar]);
  await registrar(r.u.id, r.empresa.id, ligar ? "whatsapp.dividir" : "whatsapp.dividir-desligar");
  revalidatePath("/painel", "layout");
  return sucesso(
    ligar
      ? "Pronto: cada lead novo vai para um número só, alternando entre eles. No empate, o principal recebe."
      : "Rodízio desligado: os leads voltam a seguir o número padrão e as regras por campanha.",
  );
}

export async function adicionarRota(_: Estado, f: FormData): Promise<Estado> {
  const r = await empresaDaEquipe(f);
  if (!r) return falha("Cliente não encontrado.");
  const campanha = String(f.get("campanha") ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  const numeros = numerosDe(String(f.get("numeros") ?? "").slice(0, 500));
  if (campanha.length < 3) return falha("Digite o nome da campanha (ou um trecho dele, com pelo menos 3 letras).");
  if (!numeros.length) return falha("Não reconheci o número. Use DDD + número, por exemplo (83) 99999-9999.");
  const total = await umaLinha<{ n: number }>("select count(*)::int as n from whatsapp_rotas where empresa_id = $1", [r.empresa.id]);
  if ((total?.n ?? 0) >= 30) return falha("O limite é de 30 regras por cliente.");
  // Primeira regra num cliente sem números: os leads antigos não viram aviso agora.
  if (!numerosDe(r.empresa.whatsapp_leads).length && !(total?.n ?? 0)) {
    await consulta("update leads set whatsapp_avisado_em = now() where empresa_id = $1 and whatsapp_avisado_em is null", [r.empresa.id]);
  }
  await consulta("insert into whatsapp_rotas (empresa_id, campanha, numeros) values ($1, $2, $3)", [r.empresa.id, campanha, numeros.map((n) => `+${n}`).join(",")]);
  await registrar(r.u.id, r.empresa.id, "whatsapp.rota", campanha);
  revalidatePath("/painel", "layout");
  return sucesso(`Pronto: leads das campanhas com "${campanha}" no nome vão para ${numeros.map(numeroLegivel).join(", ")}.`);
}

export async function excluirRota(f: FormData) {
  const r = await empresaDaEquipe(f);
  if (!r) return;
  await consulta("delete from whatsapp_rotas where id = $1 and empresa_id = $2", [Number(f.get("rota")), r.empresa.id]);
  await registrar(r.u.id, r.empresa.id, "whatsapp.rota-excluir", String(f.get("rota")));
  revalidatePath("/painel", "layout");
}
