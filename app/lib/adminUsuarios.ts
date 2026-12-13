// Mais de uma pessoa no painel, cada uma com o próprio e-mail e senha.
//
// A senha única de ADMIN_EMAIL/ADMIN_SENHA continua valendo (ver admin.ts): é
// a chave mestra, e é com ela que se convida. Quem é convidado recebe um link,
// escolhe a própria senha e passa a entrar com o próprio e-mail — sem ninguém
// precisar repassar a senha mestra por WhatsApp.
//
// O CONVITE É UM LINK ASSINADO, e não uma linha no banco. Ele carrega o
// e-mail, a validade e um número aleatório, assinados com
// ADMIN_CONVITE_SEGREDO. Só quem tem o segredo fabrica um convite válido, e
// mexer em qualquer letra do link invalida a assinatura. O número aleatório
// vai para `admin_convites_usados` quando o convite é aceito: o mesmo link não
// serve duas vezes.
//
// A SENHA NUNCA É GUARDADA. Fica o scrypt dela, com sal próprio — quem ler a
// tabela não descobre senha nenhuma.

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

import { bancoConfigurado, garantirEsquema, sql } from "./db";

/** Quantos dias um convite vale. */
export const VALIDADE_CONVITE_DIAS = 7;

function segredo(): string | null {
  return process.env.ADMIN_CONVITE_SEGREDO?.trim() || null;
}

export function convitesConfigurados(): boolean {
  return Boolean(segredo()) && bancoConfigurado();
}

function assinar(dados: string, chave: string): string {
  return createHmac("sha256", chave).update(`convite:${dados}`).digest("base64url");
}

export interface Convite {
  email: string;
  expiraEm: number;
  nonce: string;
}

/** Fabrica o link de convite para um e-mail. `null` sem o segredo. */
export function criarConvite(email: string): string | null {
  const chave = segredo();
  if (!chave) return null;
  const c: Convite = {
    email: email.trim().toLowerCase(),
    expiraEm: Date.now() + VALIDADE_CONVITE_DIAS * 86_400_000,
    nonce: randomBytes(12).toString("base64url"),
  };
  const corpo = Buffer.from(JSON.stringify(c)).toString("base64url");
  return `${corpo}.${assinar(corpo, chave)}`;
}

/** Confere assinatura e validade. Não olha se já foi usado (ver aceitarConvite). */
export function lerConvite(token: string): Convite | null {
  const chave = segredo();
  if (!chave || !token) return null;
  const corte = token.lastIndexOf(".");
  if (corte <= 0) return null;
  const corpo = token.slice(0, corte);
  const esperada = Buffer.from(assinar(corpo, chave));
  const recebida = Buffer.from(token.slice(corte + 1));
  if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida)) return null;
  try {
    const c = JSON.parse(Buffer.from(corpo, "base64url").toString()) as Convite;
    if (!c.email || !c.nonce || !(c.expiraEm > Date.now())) return null;
    return c;
  } catch {
    return null;
  }
}

function hashSenha(senha: string): string {
  const sal = randomBytes(16).toString("base64url");
  const h = scryptSync(senha, sal, 64).toString("base64url");
  return `scrypt$${sal}$${h}`;
}

function confereSenha(senha: string, guardado: string): boolean {
  const [tipo, sal, h] = guardado.split("$");
  if (tipo !== "scrypt" || !sal || !h) return false;
  const calculado = scryptSync(senha, sal, 64);
  const esperado = Buffer.from(h, "base64url");
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}

/** Convite já usado? */
export async function conviteUsado(nonce: string): Promise<boolean> {
  await garantirEsquema();
  const l = (await sql().query("select 1 from admin_convites_usados where nonce = $1", [
    nonce,
  ])) as unknown[];
  return l.length > 0;
}

/**
 * Aceita o convite: grava (ou troca) a senha da pessoa e queima o convite.
 * Devolve o e-mail em caso de sucesso, ou a mensagem do problema.
 */
export async function aceitarConvite(
  token: string,
  senha: string,
): Promise<{ email: string } | { erro: string }> {
  const c = lerConvite(token);
  if (!c) return { erro: "Este convite é inválido ou já venceu. Peça um novo." };
  if (senha.length < 10) return { erro: "A senha precisa ter ao menos 10 caracteres." };
  if (!bancoConfigurado()) return { erro: "Banco indisponível. Tente mais tarde." };

  await garantirEsquema();
  // Queima primeiro: se dois envios chegarem juntos, só um passa.
  const queimou = (await sql().query(
    "insert into admin_convites_usados (nonce, email) values ($1, $2) on conflict do nothing returning nonce",
    [c.nonce, c.email],
  )) as unknown[];
  if (!queimou.length) return { erro: "Este convite já foi usado. Peça um novo." };

  await sql().query(
    `insert into admin_usuarios (email, senha_hash) values ($1, $2)
     on conflict (email) do update set senha_hash = excluded.senha_hash, atualizado_em = now()`,
    [c.email, hashSenha(senha)],
  );
  return { email: c.email };
}

/** E-mail e senha de um usuário convidado. False em qualquer falha. */
export async function usuarioValido(email: string, senha: string): Promise<boolean> {
  if (!bancoConfigurado() || !email || !senha) return false;
  try {
    await garantirEsquema();
    const l = (await sql().query(
      "select senha_hash from admin_usuarios where email = $1 and ativo",
      [email.trim().toLowerCase()],
    )) as Record<string, unknown>[];
    if (!l[0]) return false;
    return confereSenha(senha, String(l[0].senha_hash));
  } catch (e) {
    console.error("Falha ao conferir usuário do painel:", e instanceof Error ? e.message : e);
    return false;
  }
}

export interface UsuarioPainel {
  email: string;
  ativo: boolean;
  criadoEm: string | null;
}

export async function listarUsuarios(): Promise<UsuarioPainel[]> {
  if (!bancoConfigurado()) return [];
  try {
    await garantirEsquema();
    const l = (await sql().query(
      "select email, ativo, criado_em from admin_usuarios order by criado_em",
    )) as Record<string, unknown>[];
    return l.map((x) => ({
      email: String(x.email),
      ativo: Boolean(x.ativo),
      criadoEm: x.criado_em ? new Date(String(x.criado_em)).toISOString() : null,
    }));
  } catch {
    return [];
  }
}

export async function definirAtivo(email: string, ativo: boolean): Promise<void> {
  await garantirEsquema();
  await sql().query("update admin_usuarios set ativo = $2, atualizado_em = now() where email = $1", [
    email.trim().toLowerCase(),
    ativo,
  ]);
}
