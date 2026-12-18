// O que se sabe do concurso da PC-TO para médico legista, num lugar só.
//
// EDITAL PUBLICADO em 18/12/2026 (Cebraspe, Edital nº 1 – Abertura,
// PC_TO_26_PERITO). Remuneração, etapas, cidades, inscrições, taxa e data da
// prova saem dele.
//
// Número de vagas fica fora, como no Acre, a pedido do Clube.

export const DADOS_TO = {
  orgao: "Polícia Civil do Tocantins",
  sigla: "PC-TO",
  banca: "Cebraspe",
  bancaDefinidaEm: "16/11/2026",
  editalEm: "18/12/2026",
  /** Remuneração inicial do perito oficial (carreira do médico legista no TO), pelo edital. */
  subsidio: 17694.68,
  inscricoes: "11/1 a 1º/2/2027",
  taxa: "R$ 300",
  provaEm: "18/4/2027",
  ultimoConcurso: "2014 (Fundação Aroeira)",
  cidadesPrimeiraEtapa: "Palmas, Araguaína e Gurupi",
  etapas: [
    "Provas objetivas e discursiva",
    "Exames médicos",
    "Teste de aptidão física",
    "Avaliação psicológica",
    "Investigação social",
    "Curso de formação profissional",
  ],
  /** Checkout do preparatório do Tocantins na Appmax, com o cupom BLACK. */
  checkout:
    "https://clubeforense.carrinho.app/one-checkout/ocmsb/39358224?coupon=BLACK",
} as const;
