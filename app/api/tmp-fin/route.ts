// ROTA TEMPORÁRIA: lê o financeiro e troca um mês, só se ele ainda estiver como
// foi lido. Protegida por chave aleatória (aqui só o hash); sai depois do uso.
import { createHash } from "node:crypto";
import { gravarFinanceiro, lerFinanceiro, type MesFinanceiro } from "../../lib/financeiroRepo";
export const dynamic = "force-dynamic";
export async function POST(r: Request) {
  const h = createHash("sha256").update(r.headers.get("x-chave") ?? "").digest("hex");
  if (h !== "37ab961683345aaa594df059aa617eb87407d153fa463b701abfb9c54901236e") return new Response(null, { status: 404 });
  const d = (await r.json()) as { antes?: MesFinanceiro; depois?: MesFinanceiro; atualizadoEm?: string; fonte?: string };
  const f = await lerFinanceiro();
  if (!f) return Response.json({ ok: false }, { status: 503 });
  if (d.antes && d.depois && d.atualizadoEm) {
    const i = f.meses.findIndex((m) => m.chave === d.antes!.chave);
    if (i < 0 || JSON.stringify(f.meses[i]) !== JSON.stringify(d.antes)) return Response.json({ ok: false, atual: f.meses[i] }, { status: 409 });
    f.meses[i] = d.depois;
    f.atualizadoEm = d.atualizadoEm;
    if (d.fonte) f.fonte = d.fonte;
    await gravarFinanceiro(f);
  }
  return Response.json(await lerFinanceiro());
}
