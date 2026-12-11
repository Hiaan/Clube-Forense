// Cadastro do visitante na plataforma do Clube Forense.
//
// Encaminha o formulário para o webhook `external-register` da API de alunos e,
// dando certo, abre a sessão que libera o detalhe dos estados no mapa.
//
// O token da API vai na variável CLUBE_FORENSE_TOKEN. Este é segredo de
// verdade — ele autoriza criar contas — então, diferente da URL da planilha,
// não pode ser embutido no código.
//
// O TOKEN DECIDE O ACESSO GRATUITO (desde 12/2026). Na Eagle ele é gerado em
// Ferramentas > Tokens de cadastro, com os grupos de acesso e os dias. Quem se
// cadastra aqui é matriculado nesses grupos. Trocar o grupo ou os dias é gerar
// outro token lá e colar na variável — sem mexer em código.
//
// QUEM JÁ TEM CONTA NA PLATAFORMA (aluno pagante, cadastro antigo) não cria
// outra: a API é consultada antes (check-user) e, nesse caso, o pedido vai sem
// senha — a Eagle só acrescenta o acesso gratuito à conta existente, e a senha
// dela continua a mesma. Antes disto, esse caso recebia "e-mail já
// cadastrado" e a pessoa não conseguia abrir o mapa.
//
// A pessoa NÃO é levada logada para a plataforma: o cadastro libera o mapa e
// a conta fica pronta para ela entrar quando quiser.

import { enviarBoasVindas } from "../../lib/email";
import { registrarLead } from "../../lib/leadsRepo";
import { criarSessao } from "../../lib/sessao";

export const dynamic = "force-dynamic";

const API = "https://api.clubeforense.com.br/api/v1";
const ENDPOINT = `${API}/webhooks/external-register`;

/**
 * A conta já existe na plataforma? `null` quando a consulta falhou — aí segue
 * como conta nova, que é o caso comum, e a própria API recusa se não for.
 */
async function contaExiste(email: string, sinal: AbortSignal): Promise<boolean | null> {
  try {
    const r = await fetch(`${API}/auth/check-user/${encodeURIComponent(email)}`, {
      signal: sinal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!r.ok) return null;
    const d = (await r.json()) as { exists?: boolean; data?: { exists?: boolean } };
    const existe = d.data?.exists ?? d.exists;
    return typeof existe === "boolean" ? existe : null;
  } catch {
    return null;
  }
}
const ORIGEM = "mapa-concursos";

interface Corpo {
  nome?: string;
  email?: string;
  celular?: string;
  senha?: string;
  /** Estado que a pessoa tentou abrir quando o cadastro apareceu. */
  uf?: string;
}

/** Só os dígitos: a API espera o celular sem máscara. */
function apenasDigitos(s: string): string {
  return s.replace(/\D/g, "");
}

function erro(mensagem: string, status: number) {
  return Response.json({ ok: false, mensagem }, { status });
}

export async function POST(request: Request) {
  let corpo: Corpo;
  try {
    corpo = await request.json();
  } catch {
    return erro("Não consegui ler os dados enviados.", 400);
  }

  const nome = (corpo.nome ?? "").trim();
  const email = (corpo.email ?? "").trim().toLowerCase();
  const celular = apenasDigitos(corpo.celular ?? "");
  const senha = corpo.senha ?? "";

  if (nome.length < 2) return erro("Informe seu nome completo.", 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erro("E-mail inválido.", 400);
  if (celular.length < 10 || celular.length > 11) {
    return erro("Celular inválido. Use DDD + número.", 400);
  }
  if (senha.length < 8) return erro("A senha precisa ter ao menos 8 caracteres.", 400);

  // Só depois de validar: assim um dado errado recebe a mensagem que ajuda a
  // corrigi-lo, em vez de um "indisponível" que não diz nada. A mensagem ao
  // visitante é genérica de propósito; o motivo real fica no log.
  const token = process.env.CLUBE_FORENSE_TOKEN;
  if (!token) {
    console.error("CLUBE_FORENSE_TOKEN não configurada — cadastro indisponível.");
    return erro("Cadastro temporariamente indisponível. Tente mais tarde.", 503);
  }

  const controlador = new AbortController();
  const timer = setTimeout(() => controlador.abort(), 15_000);

  try {
    const existe = await contaExiste(email, controlador.signal);

    const resp = await fetch(ENDPOINT, {
      method: "POST",
      signal: controlador.signal,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        name: nome,
        email,
        cell_phone: celular,
        // Conta existente: sem senha, para só receber o acesso gratuito.
        ...(existe ? {} : { password: senha, password_confirmation: senha }),
        source: ORIGEM,
        token,
      }),
    });

    const texto = await resp.text();

    // `suspended`: a conta existe e está bloqueada na plataforma. A Eagle
    // responde 2xx, mas não é cadastro feito — não abre o mapa.
    let situacao = "";
    try {
      situacao = String(JSON.parse(texto)?.data?.status ?? "");
    } catch {
      situacao = "";
    }
    if (resp.ok && situacao === "suspended") {
      console.error(`external-register: conta suspensa (${email})`);
      return erro(
        "Sua conta na plataforma está suspensa. Fale com a equipe pelo WhatsApp.",
        403,
      );
    }

    if (!resp.ok) {
      // A API pode recusar por e-mail já cadastrado ou validação. Repassamos a
      // mensagem dela quando houver — ela conhece o motivo melhor que nós.
      let mensagem = "Não consegui concluir o cadastro. Confira os dados e tente de novo.";
      try {
        const json = JSON.parse(texto);
        if (typeof json?.message === "string" && json.message.trim()) mensagem = json.message;
      } catch {
        // resposta não era JSON — fica a mensagem genérica
      }
      console.error(`external-register respondeu ${resp.status}: ${texto.slice(0, 300)}`);
      // 409 sinaliza ao front que provavelmente é e-mail repetido.
      return erro(mensagem, resp.status === 422 || resp.status === 409 ? 409 : 502);
    }

    // A conta já foi criada na plataforma. Guardar o lead aqui é secundário e
    // não pode atrapalhar: `registrarLead` engole os próprios erros, então uma
    // falha de banco custa o lead, nunca o cadastro.
    const uf = String(corpo.uf ?? "").trim().toUpperCase();
    const gravou = await registrarLead({
      nome,
      email,
      celular,
      ufInteresse: /^[A-Z]{2}$/.test(uf) ? uf : null,
    });
    if (!gravou) {
      console.error(`Lead não registrado (cadastro seguiu normalmente): ${email}`);
    }

    // Boas-vindas. Mesma regra do lead: a conta já existe e a pessoa já tem
    // direito de entrar, então um e-mail que não sai custa um e-mail — nunca o
    // cadastro. `enviarBoasVindas` engole os próprios erros.
    if (!(await enviarBoasVindas(nome, email))) {
      console.error(`Boas-vindas não enviadas (cadastro seguiu normalmente): ${email}`);
    }

    // Com o e-mail: é ele que o ranking usa para saber de quem é cada
    // cartão-resposta e mostrar "sua posição".
    const sessao = criarSessao(email);
    return Response.json(
      { ok: true, mensagem: "Cadastro realizado com sucesso." },
      {
        headers: {
          "Set-Cookie":
            `${sessao.nome}=${sessao.valor}; Path=/; Max-Age=${sessao.maxAge}; ` +
            `HttpOnly; SameSite=Lax; Secure`,
        },
      },
    );
  } catch (e) {
    const detalhe = e instanceof Error ? e.message : String(e);
    console.error(`Falha ao chamar external-register: ${detalhe}`);
    return erro("O cadastro não respondeu a tempo. Tente novamente em instantes.", 504);
  } finally {
    clearTimeout(timer);
  }
}
