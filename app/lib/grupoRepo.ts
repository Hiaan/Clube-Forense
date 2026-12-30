// Quem se inscreveu em /grupo-exclusivo e o perfil que marcou. Médicos e
// estudantes de medicina receberam o convite; os outros ficam para contato.
// Como os outros repositórios: nada lança, falha vira false/null no log.

import { bancoConfigurado, garantirEsquema, sql } from "./db";

export interface InscricaoGrupo {
  perfil: string;
  nome: string;
  email: string;
  celular: string;
  utm: Record<string, string> | null;
}

export async function inscreverNoGrupo(i: InscricaoGrupo): Promise<boolean> {
  if (!bancoConfigurado()) return false;
  try {
    await garantirEsquema();
    await sql().query(
      `insert into grupo_exclusivo (perfil, nome, email, celular, utm)
       values ($1,$2,$3,$4,$5)
       on conflict (email) do update set perfil = excluded.perfil, nome = excluded.nome,
         celular = excluded.celular,
         utm = coalesce(grupo_exclusivo.utm, excluded.utm), atualizado_em = now()`,
      [i.perfil, i.nome, i.email, i.celular, i.utm ? JSON.stringify(i.utm) : null],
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
      perfil: String(x.perfil),
      nome: String(x.nome),
      email: String(x.email),
      celular: String(x.celular),
      utm: (x.utm as Record<string, string>) ?? null,
      criadoEm: new Date(String(x.criado_em)).toISOString(),
    }));
  } catch {
    return null;
  }
}
