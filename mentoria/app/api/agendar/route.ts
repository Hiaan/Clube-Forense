// Recebe as respostas do formulário da mentoria (o último passo, antes de a
// pessoa ir para o WhatsApp do Miguel) e as registra na planilha.
//
// A rota mantém o nome antigo para não quebrar quem estiver com a página
// aberta numa versão anterior.

import { lerContato } from "../../../lib/contato";
import { notificarMiguel } from "../../../lib/notificar";

export const dynamic = "force-dynamic";

const SITUACOES: Record<string, string> = {
  medico: "Já é médico(a)",
  formando: "Ainda está se formando",
};

const ESTUDA: Record<string, string> = {
  sim: "Sim",
  nao: "Ainda não",
};

interface Corpo {
  id?: string;
  nome?: string;
  email?: string;
  telefone?: string;
  situacao?: string;
  /** Se já estuda para se tornar legista: "sim" ou "nao". */
  estuda?: string;
  concurso?: string;
  /** Armadilha para robô: campo invisível que gente não preenche. */
  site?: string;
}

function erro(mensagem: string, status = 400) {
  return Response.json({ ok: false, mensagem }, { status });
}

export async function POST(request: Request) {
  let corpo: Corpo;
  try {
    corpo = await request.json();
  } catch {
    return erro("Não consegui ler os dados enviados.");
  }

  // Robô recebe "ok" e segue a vida; avisar que foi pego só ensina a desviar.
  if (corpo.site) return Response.json({ ok: true });

  const contato = lerContato(corpo);
  const situacao = SITUACOES[corpo.situacao ?? ""];
  const estuda = ESTUDA[corpo.estuda ?? ""];
  const concurso = (corpo.concurso ?? "").trim().slice(0, 400);

  if (typeof contato === "string") return erro(contato);
  if (!situacao) return erro("Conte se você já é médico(a) ou se está se formando.");
  if (!estuda) return erro("Conte se você já estuda para se tornar legista.");
  if (corpo.estuda === "sim" && !concurso) return erro("Escolha o concurso que te interessa.");

  // A pessoa segue para o WhatsApp de qualquer jeito, com as respostas na
  // mensagem; este registro é um extra, então não trava o caminho dela.
  await notificarMiguel({ ...contato, situacao, estuda, concurso });

  return Response.json({ ok: true });
}
