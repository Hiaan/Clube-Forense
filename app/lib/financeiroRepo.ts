// Os custos do ano, mês a mês, para o relatório financeiro do painel.
//
// Os números saem dos comprovantes e mensagens do grupo de pagamentos e são
// somados por categoria fora daqui (sem nomes de pessoas). Ficam no banco, na
// tabela `sistema`, e não no código: o repositório é público.

import { bancoConfigurado, garantirEsquema, sql } from "./db";

export const CHAVE_FINANCEIRO = "financeiro-2026";

/** Categorias de custo somadas em cada mês. */
export type CategoriaCusto = "cartao" | "eagle" | "equipe" | "metaPix" | "googlePix" | "panda" | "ferramentas" | "taxaVendas" | "reembolsos" | "outros";

export interface MesFinanceiro {
  chave: string; // "2026-01"
  custos: Partial<Record<CategoriaCusto, number>>;
  /** Faturamento bruto informado à mão, para mês que não está no relatório da Eduzz. */
  faturamento?: number;
  /** O que a Clarear devolveu ao Clube pela parte dela (só informativo). */
  repasses: number;
  /** Quantas linhas do mês são estimativas (parte de um lado calculada pelo outro). */
  estimados: number;
  /** Quantas vieram de mensagens, sem o comprovante na exportação. */
  semComprovante: number;
}

export interface Financeiro {
  atualizadoEm: string;
  fonte: string;
  meses: MesFinanceiro[];
}

export async function lerFinanceiro(): Promise<Financeiro | null> {
  if (!bancoConfigurado()) return null;
  try {
    await garantirEsquema();
    const linhas = (await sql().query("select valor from sistema where chave = $1", [
      CHAVE_FINANCEIRO,
    ])) as Record<string, unknown>[];
    if (!linhas[0]) return null;
    const v = JSON.parse(String(linhas[0].valor)) as Financeiro;
    return Array.isArray(v.meses) ? v : null;
  } catch (e) {
    console.error("Falha ao ler o financeiro:", e instanceof Error ? e.message : e);
    return null;
  }
}

export async function gravarFinanceiro(f: Financeiro): Promise<void> {
  await garantirEsquema();
  await sql().query(
    `insert into sistema (chave, valor) values ($1, $2)
     on conflict (chave) do update set valor = excluded.valor, atualizado_em = now()`,
    [CHAVE_FINANCEIRO, JSON.stringify(f)],
  );
}
