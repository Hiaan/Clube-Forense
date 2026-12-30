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
  atualizadoEm: string;
  /** Estado que a pessoa acompanha, se também se cadastrou no mapa. */
  ufMapa: string | null;
  /** O que já comprou (Eduzz ou Appmax), pelo mesmo e-mail. */
  comprou: string | null;
}

export async function listarGrupo(limite = 1000): Promise<LinhaGrupo[] | null> {
  if (!bancoConfigurado()) return null;
  try {
    await garantirEsquema();
    const l = (await sql().query(
      `select g.*,
              (select l.uf_interesse from leads l where lower(l.email) = g.email limit 1) as uf_mapa,
              (select string_agg(distinct c.produto, ', ') from (
                 select coalesce(produto, 'Compra') as produto from vendas
                  where paga and lower(cliente_email) = g.email
                 union all
                 select coalesce(produto, 'Compra') from vendas_appmax
                  where paga and lower(cliente_email) = g.email
               ) c) as comprou
         from grupo_exclusivo g order by g.criado_em desc limit $1`,
      [limite],
    )) as Record<string, unknown>[];
    return l.map((x) => ({
      perfil: String(x.perfil),
      nome: String(x.nome),
      email: String(x.email),
      celular: String(x.celular),
      utm: (x.utm as Record<string, string>) ?? null,
      criadoEm: new Date(String(x.criado_em)).toISOString(),
      atualizadoEm: new Date(String(x.atualizado_em)).toISOString(),
      ufMapa: (x.uf_mapa as string) ?? null,
      comprou: (x.comprou as string) ?? null,
    }));
  } catch (e) {
    console.error("Falha ao listar o grupo:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** De onde veio, em palavras: UTM, senão anúncio, senão o site anterior. */
export function origemDoLead(utm: Record<string, string> | null): string {
  if (utm?.utm_source) return [utm.utm_source, utm.utm_campaign].filter(Boolean).join(" · ");
  if (utm?.anuncio) return `Anúncio ${utm.anuncio}`;
  if (utm?.referencia) return utm.referencia.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  return "Direto";
}
