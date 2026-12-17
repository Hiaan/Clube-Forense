import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { Pool, types, type QueryResultRow } from "pg";

// Banco do painel: Postgres (Neon na Vercel). A conexão vem de DATABASE_URL,
// criada pela integração da Neon ao conectar o banco ao projeto.

// Datas (date) chegam como texto "2026-10-01", sem passar por fuso horário.
// Números (numeric, bigint) chegam como number: valores de anúncios cabem com folga.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1700, (v) => Number(v));
types.setTypeParser(20, (v) => Number(v));

const globalParaPool = globalThis as unknown as { poolPainel?: Pool; esquemaPronto?: Promise<void> };

export const bancoConfigurado = () => Boolean(process.env.DATABASE_URL);

function pool() {
  if (!globalParaPool.poolPainel) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL não configurada");
    const local = /localhost|127\.0\.0\.1/.test(url);
    globalParaPool.poolPainel = new Pool({
      connectionString: url,
      max: 5,
      ssl: local ? undefined : { rejectUnauthorized: false },
    });
    // Na Vercel, fecha conexões ociosas antes de a função ser suspensa.
    attachDatabasePool(globalParaPool.poolPainel);
  }
  return globalParaPool.poolPainel;
}

const ESQUEMA = [
  `create table if not exists empresas (
    id serial primary key,
    slug text unique not null,
    nome text not null,
    tipo text not null default 'leads' check (tipo in ('leads', 'ecommerce')),
    pais text not null default 'BR',
    moeda text not null default 'BRL',
    idioma text not null default 'pt',
    meta_investimento numeric,
    meta_leads integer,
    meta_cpl numeric,
    meta_receita numeric,
    comentario text,
    comentario_em timestamptz,
    criado_em timestamptz not null default now()
  )`,
  `create table if not exists usuarios (
    id serial primary key,
    email text unique not null,
    nome text,
    perfil text not null check (perfil in ('admin', 'gestor', 'cliente')),
    idioma text not null default 'pt',
    criado_em timestamptz not null default now(),
    ultimo_acesso timestamptz
  )`,
  `create table if not exists acessos (
    usuario_id integer not null references usuarios on delete cascade,
    empresa_id integer not null references empresas on delete cascade,
    primary key (usuario_id, empresa_id)
  )`,
  `create table if not exists tokens_login (
    hash text primary key,
    email text not null,
    criado_em timestamptz not null default now(),
    expira_em timestamptz not null,
    usado_em timestamptz
  )`,
  `create table if not exists sessoes (
    hash text primary key,
    usuario_id integer not null references usuarios on delete cascade,
    criado_em timestamptz not null default now(),
    expira_em timestamptz not null
  )`,
  `create table if not exists metricas (
    id serial primary key,
    empresa_id integer not null references empresas on delete cascade,
    data date not null,
    plataforma text not null,
    campanha text not null default '',
    gasto numeric not null default 0,
    impressoes bigint not null default 0,
    cliques bigint not null default 0,
    leads integer not null default 0,
    conversoes integer not null default 0,
    receita numeric not null default 0,
    origem text not null default 'manual',
    unique (empresa_id, data, plataforma, campanha)
  )`,
  `create table if not exists leads (
    id serial primary key,
    empresa_id integer not null references empresas on delete cascade,
    nome text,
    email text,
    whatsapp text,
    origem text,
    campanha text,
    etapa text not null default 'novo',
    valor numeric,
    recebido_em timestamptz not null default now(),
    atualizado_em timestamptz not null default now(),
    dados jsonb
  )`,
  `create table if not exists plano (
    id serial primary key,
    empresa_id integer not null references empresas on delete cascade,
    semana integer not null check (semana between 1 and 4),
    ordem integer not null default 0,
    titulo text not null,
    status text not null default 'pendente' check (status in ('pendente', 'andamento', 'feito'))
  )`,
  `create table if not exists registro (
    id bigserial primary key,
    usuario_id integer,
    empresa_id integer,
    acao text not null,
    detalhe text,
    em timestamptz not null default now()
  )`,
  `create table if not exists criativos (
    id serial primary key,
    empresa_id integer not null references empresas on delete cascade,
    titulo text not null,
    status text not null default 'teste' check (status in ('validado', 'teste', 'reprovado')),
    formato text not null default 'imagem',
    plataforma text,
    link text,
    imagem text,
    gasto numeric,
    resultados integer,
    ctr numeric,
    nota text,
    inicio date,
    criado_em timestamptz not null default now(),
    atualizado_em timestamptz not null default now()
  )`,
  `create table if not exists arquivos (
    id serial primary key,
    empresa_id integer not null references empresas on delete cascade,
    usuario_id integer references usuarios on delete set null,
    titulo text not null,
    url text not null,
    nota text,
    criado_em timestamptz not null default now()
  )`,
  `create table if not exists reunioes (
    id serial primary key,
    empresa_id integer not null references empresas on delete cascade,
    quando timestamptz not null,
    titulo text not null,
    link text,
    gravacao text,
    resumo text,
    proximos_passos text,
    criado_em timestamptz not null default now()
  )`,
  `create table if not exists relatorios (
    empresa_id integer not null references empresas on delete cascade,
    mes text not null,
    resumo text,
    destaques text,
    proximos_passos text,
    publicado boolean not null default false,
    atualizado_em timestamptz not null default now(),
    primary key (empresa_id, mes)
  )`,
  `create table if not exists cobrancas (
    id serial primary key,
    empresa_id integer not null references empresas on delete cascade,
    descricao text not null,
    valor numeric not null,
    moeda text not null default 'BRL',
    vencimento date not null,
    link text,
    pago_em date,
    baixa_por integer references usuarios on delete set null,
    criado_em timestamptz not null default now()
  )`,
  `create index if not exists cobrancas_empresa_vencimento on cobrancas (empresa_id, vencimento)`,
  `alter table empresas add column if not exists pagamento_instrucoes text`,
  `alter table empresas add column if not exists meta_conta text`,
  `alter table empresas add column if not exists meta_sincronizado_em timestamptz`,
  `alter table empresas add column if not exists meta_erro text`,
  `alter table criativos add column if not exists meta_ad_id text`,
  `create unique index if not exists criativos_meta_ad on criativos (empresa_id, meta_ad_id) where meta_ad_id is not null`,
  `alter table criativos add column if not exists meta_chave text`,
  `alter table criativos add column if not exists meta_campanhas jsonb`,
  `alter table criativos add column if not exists meta_anuncios integer`,
  `alter table criativos add column if not exists meta_duracao numeric`,
  `create unique index if not exists criativos_meta_chave on criativos (empresa_id, meta_chave) where meta_chave is not null`,
  `alter table leads add column if not exists meta_lead_id text`,
  `create unique index if not exists leads_meta on leads (empresa_id, meta_lead_id) where meta_lead_id is not null`,
  `alter table empresas add column if not exists meta_leads_aviso text`,
  `alter table empresas add column if not exists vendas_fonte text`,
  `alter table empresas add column if not exists eduzz_token text`,
  `alter table empresas add column if not exists eduzz_segredo text`,
  `alter table empresas add column if not exists eduzz_ultimo_evento timestamptz`,
  `create unique index if not exists empresas_eduzz_token on empresas (eduzz_token) where eduzz_token is not null`,
  `create table if not exists vendas (
    id serial primary key,
    empresa_id integer not null references empresas on delete cascade,
    origem text not null,
    externo_id text not null,
    status text not null,
    valor numeric not null default 0,
    moeda text not null default 'BRL',
    produto text,
    pago_em timestamptz,
    data date,
    utm_source text,
    utm_campaign text,
    utm_content text,
    evento_em timestamptz,
    atualizado_em timestamptz not null default now(),
    unique (empresa_id, origem, externo_id)
  )`,
  `create index if not exists vendas_empresa_data on vendas (empresa_id, data)`,
  `create index if not exists metricas_empresa_data on metricas (empresa_id, data)`,
  `create index if not exists leads_empresa_recebido on leads (empresa_id, recebido_em desc)`,
  `alter table empresas add column if not exists whatsapp_leads text`,
  `alter table leads add column if not exists whatsapp_avisado_em timestamptz`,
  // Números guardados antes sem "+" (todos já com o código do país): passam a ter o "+".
  `update empresas set whatsapp_leads = (select string_agg('+' || n, ',') from unnest(string_to_array(whatsapp_leads, ',')) as n)
    where whatsapp_leads is not null and whatsapp_leads not like '%+%'`,
  `create table if not exists whatsapp_envios (
    id serial primary key,
    empresa_id integer references empresas on delete cascade,
    lead_id integer references leads on delete set null,
    numero text not null,
    ok boolean not null,
    erro text,
    criado_em timestamptz not null default now()
  )`,
  `create index if not exists whatsapp_envios_criado on whatsapp_envios (criado_em desc)`,
  `create index if not exists whatsapp_envios_lead on whatsapp_envios (lead_id)`,
  `create table if not exists meta_paginas (
    pagina_id text primary key,
    nome text,
    token text not null,
    conectada_por text,
    atualizado_em timestamptz not null default now()
  )`,
  `create table if not exists ajustes (
    chave text primary key,
    valor text,
    atualizado_em timestamptz not null default now()
  )`,
  // Quanto o cliente paga à T9 por mês (contrato), na moeda em que paga.
  `alter table empresas add column if not exists mensalidade numeric`,
  `alter table empresas add column if not exists mensalidade_moeda text`,
  // Cobrança automática da mensalidade: desligada até o admin ligar, cliente por cliente.
  `alter table empresas add column if not exists cobranca_automatica boolean not null default false`,
  `alter table empresas add column if not exists vencimento_dia integer`,
  // Mês ("2026-11") da mensalidade gerada automaticamente: no máximo uma por cliente e mês.
  `alter table cobrancas add column if not exists referencia text`,
  `create unique index if not exists cobrancas_referencia on cobrancas (empresa_id, referencia) where referencia is not null`,
  // Login com e-mail e senha (hash scrypt; nunca a senha em si).
  `alter table usuarios add column if not exists senha_hash text`,
  `alter table usuarios add column if not exists senha_em timestamptz`,
  `create table if not exists tentativas_senha (
    id bigserial primary key,
    email text not null,
    em timestamptz not null default now()
  )`,
  `create index if not exists tentativas_senha_email on tentativas_senha (email, em)`,
  // Gestor que vê todos os clientes (sem precisar atribuir um por um). Nunca vê o financeiro.
  `alter table usuarios add column if not exists todos_clientes boolean not null default false`,
  // Diagnóstico gratuito do site: um registro por envio (limite por aparelho e teto diário da IA).
  `create table if not exists diagnosticos (
    id serial primary key,
    criado_em timestamptz not null default now(),
    ip_hash text not null,
    lead_id integer references leads on delete set null,
    respostas jsonb not null,
    resultado jsonb not null,
    ia boolean not null default false
  )`,
  `create index if not exists diagnosticos_ip on diagnosticos (ip_hash, criado_em)`,
  // O contato vem antes das perguntas: o envio "inicio" cria o lead e devolve uma referência
  // que o envio final usa para completar o mesmo lead.
  `alter table diagnosticos add column if not exists etapa text not null default 'completo'`,
  `alter table diagnosticos add column if not exists ref text`,
  `create unique index if not exists diagnosticos_ref on diagnosticos (ref) where ref is not null`,
  // CRM: etapas que cada cliente monta (colunas do quadro). Lead sem etapa_id fica na primeira coluna.
  `create table if not exists crm_etapas (
    id serial primary key,
    empresa_id integer not null references empresas on delete cascade,
    nome text not null,
    ordem integer not null default 0,
    tipo text not null default 'aberta' check (tipo in ('aberta', 'ganho', 'perdido')),
    evento_meta text,
    chave text,
    criado_em timestamptz not null default now()
  )`,
  `create index if not exists crm_etapas_empresa on crm_etapas (empresa_id, ordem)`,
  `alter table leads add column if not exists etapa_id integer references crm_etapas on delete set null`,
  `alter table leads add column if not exists etapa_em timestamptz`,
  // Conjunto de dados (pixel) que recebe as etapas do CRM pela API de Conversões. Token opcional, próprio do cliente.
  `alter table empresas add column if not exists meta_dataset text`,
  `alter table empresas add column if not exists meta_dataset_token text`,
  `alter table empresas add column if not exists meta_dataset_erro text`,
  `create table if not exists crm_eventos (
    id bigserial primary key,
    empresa_id integer not null references empresas on delete cascade,
    lead_id integer not null references leads on delete cascade,
    etapa_id integer references crm_etapas on delete set null,
    evento text not null,
    evento_id text not null,
    valor numeric,
    criado_em timestamptz not null default now(),
    enviado_em timestamptz,
    tentado_em timestamptz,
    tentativas integer not null default 0,
    erro text,
    unique (empresa_id, evento_id)
  )`,
  // WhatsApp do próprio cliente (QR Code no painel): a primeira mensagem para cada lead novo sai
  // do celular dele. Desligado até o cliente ligar; ao ligar, só leads que chegarem dali em diante.
  `alter table empresas add column if not exists wa_cliente_ativo boolean not null default false`,
  `alter table empresas add column if not exists wa_cliente_ativado_em timestamptz`,
  `alter table empresas add column if not exists wa_cliente_mensagem text`,
  `alter table empresas add column if not exists wa_cliente_numero text`,
  `alter table leads add column if not exists contato_auto_em timestamptz`,
  `alter table leads add column if not exists contato_auto_erro text`,
  // Ofertas em divulgação (imóvel, produto ou serviço), cada uma com a própria saudação. O criativo
  // marcado com a oferta faz os leads da campanha dele receberem essa saudação.
  `create table if not exists ofertas (
    id serial primary key,
    empresa_id integer not null references empresas on delete cascade,
    nome text not null,
    mensagem text not null,
    criado_em timestamptz not null default now()
  )`,
  `create index if not exists ofertas_empresa on ofertas (empresa_id)`,
  `alter table criativos add column if not exists oferta_id integer references ofertas on delete set null`,
  `alter table criativos add column if not exists meta_anuncio_ids jsonb`,
  `alter table leads add column if not exists contato_auto_oferta text`,
  // Área comercial: propostas e contratos (só o admin) e o mural de pesquisa de mercado (equipe).
  `create table if not exists contratos (
    id serial primary key,
    token text unique not null,
    cliente_nome text not null,
    cliente_documento text,
    cliente_responsavel text,
    cliente_email text,
    cliente_telefone text,
    cliente_endereco text,
    servicos text[] not null default '{}',
    valor_mensal numeric not null,
    moeda text not null default 'BRL',
    implantacao numeric,
    prazo_minimo integer not null default 6,
    multa_percentual numeric not null default 30,
    vencimento_dia integer not null default 10,
    inicio date,
    observacoes text,
    texto text not null,
    status text not null default 'rascunho' check (status in ('rascunho', 'enviado', 'assinado', 'cancelado')),
    proposta_id integer,
    aceite_nome text,
    aceite_documento text,
    aceite_em timestamptz,
    aceite_ip text,
    criado_em timestamptz not null default now()
  )`,
  `create table if not exists propostas (
    id serial primary key,
    token text unique not null,
    cliente_nome text not null,
    cliente_documento text,
    cliente_responsavel text,
    cliente_email text,
    cliente_telefone text,
    cliente_endereco text,
    servicos text[] not null default '{}',
    valor_mensal numeric not null,
    moeda text not null default 'BRL',
    implantacao numeric,
    prazo_minimo integer not null default 6,
    multa_percentual numeric not null default 30,
    vencimento_dia integer not null default 10,
    inicio date,
    observacoes text,
    titulo text,
    objetivo text,
    validade_dias integer not null default 15,
    status text not null default 'rascunho' check (status in ('rascunho', 'enviada', 'aceita', 'recusada')),
    aceite_nome text,
    aceite_em timestamptz,
    aceite_ip text,
    contrato_id integer references contratos on delete set null,
    criado_em timestamptz not null default now()
  )`,
  `create table if not exists referencias (
    id serial primary key,
    titulo text not null,
    link text,
    imagem text,
    nicho text,
    anunciante text,
    observacao text,
    usuario_id integer references usuarios on delete set null,
    criado_em timestamptz not null default now()
  )`,
  // Relatório agendado no WhatsApp do cliente (enviado pelo número da T9) e alertas da conta de anúncios.
  `alter table empresas add column if not exists rel_ativo boolean not null default false`,
  `alter table empresas add column if not exists rel_frequencia text not null default 'semanal'`,
  `alter table empresas add column if not exists rel_dia_semana integer not null default 1`,
  `alter table empresas add column if not exists rel_dia_mes integer not null default 1`,
  `alter table empresas add column if not exists rel_hora integer not null default 9`,
  `alter table empresas add column if not exists rel_fuso text not null default 'America/Sao_Paulo'`,
  `alter table empresas add column if not exists rel_numeros text`,
  `alter table empresas add column if not exists rel_ia boolean not null default true`,
  `alter table empresas add column if not exists rel_ultimo_em timestamptz`,
  `alter table empresas add column if not exists alertas_cliente boolean not null default false`,
  `alter table empresas add column if not exists rel_metricas text[]`,
  `alter table empresas add column if not exists rel_abertura text`,
  `alter table empresas add column if not exists rel_fechamento text`,
  `alter table empresas add column if not exists rel_instrucao text`,
  `alter table empresas add column if not exists rel_destaque boolean not null default true`,
  `alter table empresas add column if not exists rel_link boolean not null default true`,
  `alter table empresas add column if not exists meta_conta_checada_em timestamptz`,
  `alter table empresas add column if not exists meta_conta_alerta text`,
  `create table if not exists envios_automaticos (
    id serial primary key,
    empresa_id integer not null references empresas on delete cascade,
    tipo text not null,
    chave text not null,
    destino text not null default 'cliente',
    texto text not null,
    ok boolean,
    erro text,
    criado_em timestamptz not null default now(),
    unique (empresa_id, chave)
  )`,
  // Direcionamento de leads por campanha: o lead da campanha que contém o trecho vai para estes números.
  `create table if not exists whatsapp_rotas (
    id serial primary key,
    empresa_id integer not null references empresas on delete cascade,
    campanha text not null,
    numeros text not null,
    criado_em timestamptz not null default now()
  )`,
  // Rodízio: cada lead vai para um número só, o que recebeu menos leads hoje (empate fica com o principal).
  `alter table empresas add column if not exists whatsapp_dividir boolean not null default false`,
  `create index if not exists leads_contato_auto on leads (empresa_id, recebido_em) where contato_auto_em is null`,
  `create index if not exists crm_eventos_pendentes on crm_eventos (empresa_id, criado_em) where enviado_em is null`,
];

/** Cria as tabelas na primeira consulta de cada instância (comandos idempotentes). */
async function garantirEsquema() {
  if (!globalParaPool.esquemaPronto) {
    globalParaPool.esquemaPronto = (async () => {
      const cliente = await pool().connect();
      try {
        for (const comando of ESQUEMA) await cliente.query(comando);
      } finally {
        cliente.release();
      }
    })().catch((erro) => {
      globalParaPool.esquemaPronto = undefined;
      throw erro;
    });
  }
  return globalParaPool.esquemaPronto;
}

/** Consulta com parâmetros ($1, $2…). Nunca monte SQL concatenando valores. */
export async function consulta<T extends QueryResultRow = QueryResultRow>(texto: string, valores: unknown[] = []) {
  await garantirEsquema();
  const resultado = await pool().query<T>(texto, valores);
  return resultado.rows;
}

/** Executa várias consultas numa transação: ou tudo é gravado, ou nada. */
export async function transacao<T>(trabalho: (q: <L extends QueryResultRow = QueryResultRow>(texto: string, valores?: unknown[]) => Promise<L[]>) => Promise<T>) {
  await garantirEsquema();
  const cliente = await pool().connect();
  try {
    await cliente.query("begin");
    const resultado = await trabalho(async (texto, valores = []) => (await cliente.query(texto, valores)).rows);
    await cliente.query("commit");
    return resultado;
  } catch (erro) {
    await cliente.query("rollback").catch(() => undefined);
    throw erro;
  } finally {
    cliente.release();
  }
}

export async function umaLinha<T extends QueryResultRow = QueryResultRow>(texto: string, valores: unknown[] = []) {
  const linhas = await consulta<T>(texto, valores);
  return linhas[0] ?? null;
}

/** Registro de auditoria: quem fez o quê (LGPD). Falha aqui nunca derruba a ação. */
export async function registrar(usuarioId: number | null, empresaId: number | null, acao: string, detalhe?: string) {
  try {
    await consulta("insert into registro (usuario_id, empresa_id, acao, detalhe) values ($1, $2, $3, $4)", [
      usuarioId,
      empresaId,
      acao,
      detalhe ?? null,
    ]);
  } catch (erro) {
    console.error("[painel] falha ao registrar", acao, erro);
  }
}
