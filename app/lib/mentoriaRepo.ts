// Lista de espera da mentoria de cada estado (ver app/mentoria e app/obrigado).
// Como os outros repositórios: nada lança, falha vira false/null no log.

import { bancoConfigurado, garantirEsquema, sql } from "./db";

export interface InscricaoMentoria {
  uf: string;
  nome: string;
  email: string;
  celular: string | null;
  comprou: boolean;
  origem: string;
  utm: Record<string, string> | null;
}

export async function inscreverNaMentoria(i: InscricaoMentoria): Promise<boolean> {
  if (!bancoConfigurado()) return false;
  try {
    await garantirEsquema();
    await sql().query(
      `insert into mentoria_espera (uf, nome, email, celular, comprou, origem, utm)
       values ($1,$2,$3,$4,$5,$6,$7)
       on conflict (uf, email) do update set nome = excluded.nome,
         celular = coalesce(excluded.celular, mentoria_espera.celular),
         comprou = mentoria_espera.comprou or excluded.comprou,
         atualizado_em = now()`,
      [i.uf, i.nome, i.email, i.celular, i.comprou, i.origem, i.utm ? JSON.stringify(i.utm) : null],
    );
    return true;
  } catch (e) {
    console.error("Falha ao gravar inscrição na mentoria:", e instanceof Error ? e.message : e);
    return false;
  }
}

export interface LinhaMentoria extends InscricaoMentoria {
  criadoEm: string;
}

export async function listarMentoria(limite = 500): Promise<LinhaMentoria[] | null> {
  if (!bancoConfigurado()) return null;
  try {
    await garantirEsquema();
    const l = (await sql().query(
      "select * from mentoria_espera order by criado_em desc limit $1",
      [limite],
    )) as Record<string, unknown>[];
    return l.map((x) => ({
      uf: String(x.uf),
      nome: String(x.nome),
      email: String(x.email),
      celular: (x.celular as string) ?? null,
      comprou: Boolean(x.comprou),
      origem: String(x.origem),
      utm: (x.utm as Record<string, string>) ?? null,
      criadoEm: new Date(String(x.criado_em)).toISOString(),
    }));
  } catch {
    return null;
  }
}
