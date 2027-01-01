// Dados do site que mudam sem mexer no layout.

export const SITE = {
  nome: "Miguel Souza · Medicina Forensis",
  // O domínio definitivo ainda não existe: até lá vale o endereço que a
  // Vercel dá ao projeto.
  url:
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000"),
};

/**
 * Convite do grupo de discussão de casos (link do WhatsApp).
 *
 * Sem a variável, o botão dá lugar a um aviso de que o convite chega depois
 * da conversa: melhor que um botão que não leva a lugar nenhum.
 */
export const LINK_GRUPO_CASOS = process.env.NEXT_PUBLIC_LINK_GRUPO_CASOS ?? "";

/**
 * WhatsApp do Miguel (55 + DDD + número). Quem termina o formulário da
 * mentoria é levado a este número com uma mensagem pronta, com as respostas:
 * assim a conversa já começa com tudo o que ele precisa.
 */
export const WHATSAPP_MIGUEL = process.env.NEXT_PUBLIC_WHATSAPP_MIGUEL ?? "";
