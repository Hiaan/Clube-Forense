// Os números de novidade ao lado de cada item do menu do painel.
//
// Blog conta o que está esperando revisão (é pendência, some quando alguém
// revisa). Os outros contam o que chegou DESDE A ÚLTIMA VEZ que esta pessoa
// abriu aquela aba — a data fica num cookie do navegador (`cf_admin_visto`),
// gravado pela própria barra lateral ao entrar na aba. Sem cookie, conta os
// últimos 7 dias.
//
// Nada aqui lança: banco fora do ar é menu sem número, nunca painel quebrado.

import { bancoConfigurado, garantirEsquema, sql } from "./db";

export const COOKIE_VISTO = "cf_admin_visto";

export type Secao = "blog" | "estados" | "leads" | "grupo" | "vendas" | "origem";

export type Novidades = Partial<Record<Secao, number>>;

function desde(vistos: Record<string, number>, s: Secao): string {
  const ts = Number(vistos[s]);
  const base = Number.isFinite(ts) && ts > 0 ? ts : Date.now() - 7 * 86_400_000;
  return new Date(base).toISOString();
}

async function contar(consulta: string, params: unknown[]): Promise<number> {
  try {
    const l = (await sql().query(consulta, params)) as Record<string, unknown>[];
    return Number(l[0]?.n ?? 0);
  } catch {
    return 0;
  }
}

export function lerVistos(valor: string | undefined): Record<string, number> {
  if (!valor) return {};
  try {
    const v = JSON.parse(decodeURIComponent(valor)) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Number(x)]));
  } catch {
    return {};
  }
}

export async function lerNovidades(vistos: Record<string, number>): Promise<Novidades> {
  if (!bancoConfigurado()) return {};
  try {
    await garantirEsquema();
  } catch {
    return {};
  }
  const [blog, estados, leads, grupo, vendas, origem] = await Promise.all([
    contar("select count(*)::int as n from posts where status = 'revisao'", []),
    // Publicações novas que o vigia (diários oficiais, Google Notícias) achou.
    contar("select count(*)::int as n from vigia_publicacoes where visto_em > $1", [desde(vistos, "estados")]),
    contar("select count(*)::int as n from leads where criado_em > $1", [desde(vistos, "leads")]),
    contar("select count(*)::int as n from grupo_exclusivo where criado_em > $1", [desde(vistos, "grupo")]),
    contar("select count(*)::int as n from vendas where paga and coalesce(paga_em, atualizado_em) > $1", [
      desde(vistos, "vendas"),
    ]),
    contar("select count(*)::int as n from vendas_appmax where paga and coalesce(paga_em, criada_em) > $1", [
      desde(vistos, "origem"),
    ]),
  ]);
  return { blog, estados, leads, grupo, vendas, origem };
}
