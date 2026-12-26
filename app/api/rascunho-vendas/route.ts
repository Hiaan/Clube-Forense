// ROTA TEMPORÁRIA: grava as vendas que a Appmax não avisou (16 a 26/12/2026),
// mandadas no corpo. Protegida por chave; removida em seguida.
import { createHash } from "node:crypto";

import { sql } from "../../lib/db";
import { gravarVendaAppmax, vendasComOrigem } from "../../lib/origemVendas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface Entrada { id: string; produto: string; kit: string; valor: number; pagaEm: string; metodo: string | null; nome: string; email: string }

export async function POST(request: Request): Promise<Response> {
  const chave = request.headers.get("x-chave") ?? "";
  if (createHash("sha256").update(chave).digest("hex") !== "e023a301befb755adaf56758e6daf63ba51366a8b30a349d7d0d716e3bbb8fb3") return new Response(null, { status: 404 });
  const lista = (await request.json()) as Entrada[];
  const antes = await vendasComOrigem("2026-12-10", "2026-12-27");
  if (!antes) return Response.json({ ok: false }, { status: 500 });
  const reais = new Set(antes.filter((v) => !v.id.startsWith("eagle-") && v.paga && (v.pagaEm ?? "") >= "2026-12-16").map((v) => v.clienteEmail));
  let gravadas = 0;
  const puladas: string[] = [];
  for (const e of lista) {
    if (!/^eagle-\d+$/.test(e.id) || reais.has(e.email)) { puladas.push(e.id); continue; }
    const ok = await gravarVendaAppmax(
      { id: e.id, evento: "ImportadaDaPlataforma", status: "aprovado", paga: true, desfeita: false, valor: e.valor, produto: e.produto, kit: e.kit,
        clienteNome: e.nome, clienteEmail: e.email, metodo: e.metodo, parcelas: null, utm: {}, trk: null, criadaEm: e.pagaEm, pagaEm: e.pagaEm },
      { fonte: "plataforma de alunos", venda: e.id, motivo: "aviso da Appmax não chegou" },
    );
    if (ok) gravadas++;
  }
  const depois = (await vendasComOrigem("2026-12-10", "2026-12-27")) ?? [];
  const cliques = await sql().query(
    "select (criado_em at time zone 'America/Sao_Paulo')::date::text as dia, count(*)::int as n from checkout_cliques where not teste and criado_em >= '2026-12-13' group by 1 order by 1", []);
  return Response.json({
    ok: gravadas + puladas.length === lista.length, gravadas, puladas, cliques,
    vendas: depois.map((v) => ({ id: v.id, email: v.clienteEmail, produto: v.produto, kit: v.kit, valor: v.valor, paga: v.paga, em: v.pagaEm ?? v.criadaEm,
      ligacao: v.origem.ligacao, plataforma: v.origem.plataforma, fonte: v.origem.fonte, meio: v.origem.meio, campanha: v.origem.campanha, conteudo: v.origem.conteudo, entrada: v.origem.entrada })),
  });
}
