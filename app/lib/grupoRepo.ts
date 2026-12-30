// Quem entrou no grupo exclusivo do WhatsApp (/grupo-exclusivo), com o que
// declarou na verificação: CRM (médico) ou faculdade e período (estudante).
// Como os outros repositórios: nada lança, falha vira false/null no log.

import { bancoConfigurado, garantirEsquema, sql } from "./db";

export type PerfilGrupo = "medico" | "estudante";

export interface InscricaoGrupo {
  perfil: PerfilGrupo;
  nome: string;
  email: string;
  celular: string;
  crm: string | null;
  crmUf: string | null;
  faculdade: string | null;
  periodo: string | null;
  utm: Record<string, string> | null;
}

export async function inscreverNoGrupo(i: InscricaoGrupo): Promise<boolean> {
  if (!bancoConfigurado()) return false;
  try {
    await garantirEsquema();
    await sql().query(
      `insert into grupo_exclusivo (perfil, nome, email, celular, crm, crm_uf, faculdade, periodo, utm)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (email) do update set perfil = excluded.perfil, nome = excluded.nome,
         celular = excluded.celular, crm = excluded.crm, crm_uf = excluded.crm_uf,
         faculdade = excluded.faculdade, periodo = excluded.periodo,
         utm = coalesce(grupo_exclusivo.utm, excluded.utm), atualizado_em = now()`,
      [i.perfil, i.nome, i.email, i.celular, i.crm, i.crmUf, i.faculdade, i.periodo, i.utm ? JSON.stringify(i.utm) : null],
    );
    return true;
  } catch (e) {
    console.error("Falha ao gravar inscrição no grupo:", e instanceof Error ? e.message : e);
    return false;
  }
}

export interface LinhaGrupo extends InscricaoGrupo {
  criadoEm: string;
}

export async function listarGrupo(limite = 1000): Promise<LinhaGrupo[] | null> {
  if (!bancoConfigurado()) return null;
  try {
    await garantirEsquema();
    const l = (await sql().query("select * from grupo_exclusivo order by criado_em desc limit $1", [
      limite,
    ])) as Record<string, unknown>[];
    return l.map((x) => ({
      perfil: x.perfil === "estudante" ? "estudante" : "medico",
      nome: String(x.nome),
      email: String(x.email),
      celular: String(x.celular),
      crm: (x.crm as string) ?? null,
      crmUf: (x.crm_uf as string) ?? null,
      faculdade: (x.faculdade as string) ?? null,
      periodo: (x.periodo as string) ?? null,
      utm: (x.utm as Record<string, string>) ?? null,
      criadoEm: new Date(String(x.criado_em)).toISOString(),
    }));
  } catch {
    return null;
  }
}
