// As respostas de "Qual opção combina mais com você?". Só médico e estudante de
// medicina recebem o convite do grupo; quem decide é o servidor (/api/grupo).
// O formulário não avisa isso, para ninguém marcar "médico" só para entrar.

export const PERFIS = [
  { id: "medico", rotulo: "Sou médico(a)" },
  { id: "estudante", rotulo: "Sou estudante de medicina" },
  { id: "saude", rotulo: "Sou de outra área da saúde" },
  { id: "pericia", rotulo: "Gosto de perícia" },
  { id: "crime", rotulo: "Gosto de casos criminais" },
  { id: "outro", rotulo: "Só estou curioso(a)" },
] as const;

export type PerfilGrupo = (typeof PERFIS)[number]["id"];

export const vaiParaOGrupo = (p: string) => p === "medico" || p === "estudante";
export const rotuloPerfil = (p: string) => PERFIS.find((x) => x.id === p)?.rotulo ?? p;
