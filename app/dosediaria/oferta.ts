// A oferta do grupo MedLegal Dose Diária (professor Miguel Souza), num lugar só.
//
// CUPOM: `doseforense`, 10%, criado na Appmax em 22/12/2026. Vale no site
// inteiro da Appmax (ela não limita por produto) e não tem data de fim: quando
// a oferta acabar, alguém desativa o cupom lá e escreve o prazo aqui.
//
// OS VALORES foram lidos no checkout em 22/12/2026, com o cupom já aplicado,
// nos 27 estados, no geral e no pacote de Medicina Legal.

export const CUPOM = "doseforense";
export const DESCONTO = "10%";

export interface Preco {
  cheio: number;
  comCupom: number;
  parcelas: number;
  parcela: number;
}

/** O preparatório completo: o mesmo preço em todos os estados e no geral. */
export const PRECO_PREPARATORIO: Preco = {
  cheio: 4997,
  comCupom: 4497.3,
  parcelas: 12,
  parcela: 459.77,
};

/** O pacote só de Medicina Legal. */
export const PRECO_MEDICINA_LEGAL: Preco = {
  cheio: 3447,
  comCupom: 3102.3,
  parcelas: 12,
  parcela: 317.16,
};

/** Kit da Appmax do pacote de Medicina Legal ("PREPARATORIO MEDICINA LEGAL"). */
export const CHECKOUT_MEDICINA_LEGAL =
  "https://clubeforense.carrinho.app/one-checkout/ocmsb/40112037";

/** O mesmo checkout com o cupom do grupo, no lugar do que o link trouxer. */
export function comCupomDoGrupo(checkout: string): string {
  const url = new URL(checkout);
  url.searchParams.set("coupon", CUPOM);
  return url.href;
}

/** Uma escolha possível na página: um estado, o geral ou só Medicina Legal. */
export interface Opcao {
  /** A UF, "geral" ou "medicina-legal". */
  id: string;
  /** Como aparece na lista: "Bahia". */
  nome: string;
  /** Como aparece no card de preço: "Preparatório Bahia". */
  titulo: string;
  checkout: string;
  preco: Preco;
  /** A frase que apresenta o checklist, como na página do estado. */
  subtitulo?: string;
  /** O checklist da capa da página do estado. */
  itensCapa?: string[];
  /** O checklist da oferta: tudo o que vem. */
  itens: string[];
  /** Uma ressalva sobre o que não vem. */
  nota?: string;
}

/** Um estado no mapa, com a etapa do concurso que o monitor acompanha. */
export interface EstadoDose extends Opcao {
  etapa: string;
  cor: string;
  tinta: string;
}

/** Último dia da oferta, por extenso ("31 de janeiro"). `null` = sem prazo na página. */
export const PRAZO: string | null = null;
