// Origem das vendas: de onde veio cada venda da Appmax, até o anúncio.
//
// Adaptada da aba Vendas do Mapas Med. O recorte vive na URL
// (?de=&ate=&origem=&campanha=&anuncio=), como na tela de Vendas: um relatório
// que se quer mandar para alguém precisa ser um link.

import Link from "next/link";
import { after } from "next/server";

import { Cartao, Numero } from "../../graficos/Cartao";
import {
  atualizarAnuncios,
  contarCliques,
  PARAMETROS_GOOGLE,
  PARAMETROS_META,
  vendasComOrigem,
  type VendaComOrigem,
} from "../../../lib/origemVendas";
import CopiarTexto from "./CopiarTexto";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const REAIS = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dataOk = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const hojeBr = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const diasAtras = (n: number) =>
  new Date(Date.now() - n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const quando = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo",
      })
    : "—";

const rotOrigem = (v: VendaComOrigem) =>
  v.origem.fonte || v.origem.meio
    ? `${v.origem.fonte ?? "sem fonte"} / ${v.origem.meio ?? "sem meio"}`
    : "sem origem";
const rotPlataforma = (v: VendaComOrigem) =>
  v.origem.plataforma === "google"
    ? "Google Ads"
    : v.origem.plataforma === "meta"
      ? "Meta (Facebook/Instagram)"
      : v.origem.tem
        ? "Outras origens"
        : "sem origem";
const rotCampanha = (v: VendaComOrigem) =>
  v.origem.anuncio?.campanha ?? v.origem.campanha ?? "sem campanha";
const rotAnuncio = (v: VendaComOrigem) =>
  v.origem.anuncio ? (v.origem.anuncio.nome ?? `anúncio ${v.origem.anuncio.id}`) : (v.origem.conteudo ?? "sem anúncio");

function agrupar(vendas: VendaComOrigem[], f: (v: VendaComOrigem) => string) {
  const m = new Map<string, { n: number; total: number }>();
  for (const v of vendas) {
    const k = f(v);
    const x = m.get(k) ?? { n: 0, total: 0 };
    x.n++;
    x.total += v.valor ?? 0;
    m.set(k, x);
  }
  return [...m.entries()].sort((a, b) => b[1].total - a[1].total);
}

export default async function OrigemPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const p = await searchParams;
  const de = dataOk(p.de) ?? diasAtras(29);
  const ate = dataOk(p.ate) ?? hojeBr();
  const filtro = {
    plataforma: p.plataforma ?? "",
    origem: p.origem ?? "",
    campanha: p.campanha ?? "",
    anuncio: p.anuncio ?? "",
  };

  // Nomes e miniaturas dos anúncios: busca na Meta depois de responder; aparece
  // ao recarregar.
  after(() => atualizarAnuncios().catch(() => undefined));

  const [vendas, cliques] = await Promise.all([vendasComOrigem(de, ate), contarCliques(de, ate)]);
  const todas = vendas ?? [];
  const filtra = (l: VendaComOrigem[]) =>
    l.filter(
      (v) =>
        (!filtro.plataforma || rotPlataforma(v) === filtro.plataforma) &&
        (!filtro.origem || rotOrigem(v) === filtro.origem) &&
        (!filtro.campanha || rotCampanha(v) === filtro.campanha) &&
        (!filtro.anuncio || rotAnuncio(v) === filtro.anuncio),
    );
  const pagas = filtra(todas.filter((v) => v.paga));
  const lista = filtra(todas);
  const comOrigem = pagas.filter((v) => v.origem.tem).length;
  const exatas = pagas.filter((v) => v.origem.ligacao === "exata").length;
  const total = pagas.reduce((s, v) => s + (v.valor ?? 0), 0);
  const tokenMeta = Boolean(process.env.META_ACCESS_TOKEN);

  const opcoes = (f: (v: VendaComOrigem) => string) => [...new Set(todas.map(f))].sort();
  const link = (extra: Record<string, string>) => {
    const q = new URLSearchParams({ de, ate, ...filtro, ...extra });
    for (const [k, v] of [...q.entries()]) if (!v) q.delete(k);
    return `/admin/origem?${q}`;
  };

  const tabela = (titulo: string, f: (v: VendaComOrigem) => string, chave: keyof typeof filtro) => (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wider text-gray-500">
          <tr>
            <th className="py-2 pr-3">{titulo}</th>
            <th className="py-2 pr-3 text-right">Vendas</th>
            <th className="py-2 text-right">Valor</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {agrupar(pagas, f).map(([k, x]) => (
            <tr key={k}>
              <td className="py-2 pr-3">
                <Link href={link({ [chave]: k })} className="text-gray-900 hover:underline">
                  {k}
                </Link>
              </td>
              <td className="py-2 pr-3 text-right">{x.n}</td>
              <td className="py-2 text-right">{REAIS.format(x.total)}</td>
            </tr>
          ))}
          {!pagas.length && (
            <tr>
              <td colSpan={3} className="py-4 text-center text-gray-400">
                nenhuma venda paga neste filtro
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-gray-900">Origem das vendas</h1>
        <p className="mt-1 text-sm text-gray-500">
          Vendas da Appmax ligadas ao clique no site e ao anúncio que trouxe a pessoa. Sem dado,
          aparece &quot;sem origem&quot;: nada é deduzido.
        </p>
      </div>

      <form className="flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-white p-4 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">De</span>
          <input type="date" name="de" defaultValue={de} className="rounded-lg border border-gray-300 px-3 py-2" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Até</span>
          <input type="date" name="ate" defaultValue={ate} className="rounded-lg border border-gray-300 px-3 py-2" />
        </label>
        {(
          [
            ["plataforma", "Plataforma", rotPlataforma],
            ["origem", "Origem (fonte / meio)", rotOrigem],
            ["campanha", "Campanha", rotCampanha],
            ["anuncio", "Anúncio", rotAnuncio],
          ] as const
        ).map(([nome, rotulo, f]) => (
          <label key={nome} className="flex min-w-[180px] flex-col gap-1">
            <span className="text-xs text-gray-500">{rotulo}</span>
            <select name={nome} defaultValue={filtro[nome]} className="rounded-lg border border-gray-300 px-3 py-2">
              <option value="">Todas</option>
              {opcoes(f).map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
        ))}
        <button className="rounded-lg bg-gray-900 px-4 py-2 font-bold text-white">Filtrar</button>
        <Link href="/admin/origem" className="px-2 py-2 text-gray-500 hover:text-gray-900">
          Limpar
        </Link>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Numero rotulo="Vendas pagas" valor={pagas.length} rodape={REAIS.format(total)} icone="dinheiro" destaque />
        <Numero
          rotulo="Com origem"
          valor={comOrigem}
          rodape={`${exatas} ligadas pelo código do clique`}
          icone="estrela"
        />
        <Numero rotulo="Cliques em comprar" valor={cliques} rodape="no site, no período" icone="pessoas" />
        <Numero
          rotulo="Conversão do clique"
          valor={cliques ? `${Math.round((pagas.length / cliques) * 1000) / 10}%` : "—"}
          rodape="vendas pagas ÷ cliques"
          icone="painel"
        />
      </div>

      {vendas === null && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Não consegui ler o banco agora. Tente recarregar.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Cartao titulo="Por plataforma">{tabela("Plataforma", rotPlataforma, "plataforma")}</Cartao>
        <Cartao titulo="Por origem">{tabela("Origem", rotOrigem, "origem")}</Cartao>
        <Cartao titulo="Por campanha">{tabela("Campanha", rotCampanha, "campanha")}</Cartao>
        <Cartao titulo="Por anúncio">{tabela("Anúncio", rotAnuncio, "anuncio")}</Cartao>
      </div>

      <Cartao titulo="Vendas" descricao="As últimas 500 do período. Nome e e-mail do comprador só aparecem aqui, com login.">
        {lista.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-400">
            {todas.length ? "Nenhuma venda neste filtro." : "Nenhuma venda avisada pela Appmax ainda neste período."}
          </p>
        ) : (
          <ul className="space-y-3">
            {lista.map((v) => {
              const o = v.origem;
              const a = o.anuncio;
              return (
                <li key={v.id} className="rounded-xl border border-gray-100 bg-gray-50 p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide text-gray-500">
                    <span>{quando(v.pagaEm ?? v.criadaEm)}</span>
                    <span
                      className={`rounded px-2 py-0.5 ${
                        v.paga ? "bg-green-100 text-green-800" : v.desfeita ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-800"
                      }`}
                    >
                      {v.paga ? "paga" : v.desfeita ? "desfeita" : (v.status ?? "pendente")}
                    </span>
                    <span>pedido {v.id}</span>
                    {o.plataforma === "google" && (
                      <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-800">Google Ads</span>
                    )}
                    {o.plataforma === "meta" && (
                      <span className="rounded bg-indigo-100 px-2 py-0.5 text-indigo-800">Meta</span>
                    )}
                  </div>
                  <p className="mt-1">
                    <Link href={`/admin/origem/${encodeURIComponent(v.id)}`} className="hover:underline">
                      <b>{v.clienteNome ?? "sem nome"}</b>{" "}
                      <span className="text-gray-500">{v.clienteEmail ?? ""}</span>
                    </Link>
                    <Link
                      href={`/admin/origem/${encodeURIComponent(v.id)}`}
                      className="ml-2 whitespace-nowrap text-xs font-bold text-[#8a6500] hover:underline"
                    >
                      Ver o anúncio que converteu →
                    </Link>
                  </p>
                  <p className="text-gray-700">
                    {v.produto ?? (v.kit ? `kit ${v.kit}` : "produto não informado")} ·{" "}
                    {v.valor != null ? REAIS.format(v.valor) : "sem valor"}
                    {v.metodo ? ` · ${v.metodo}${v.parcelas && v.parcelas > 1 ? ` em ${v.parcelas}x` : ""}` : ""}
                  </p>
                  <p className="mt-2 text-[13px] leading-relaxed text-gray-600">
                    <b className="text-gray-900">Origem:</b>{" "}
                    {o.tem ? (
                      <>
                        {[
                          ["fonte", o.fonte],
                          ["meio", o.meio],
                          ["campanha", o.campanha],
                          ["anúncio", o.conteudo],
                          ["conjunto", o.termo],
                        ]
                          .filter((x) => x[1])
                          .map((x) => `${x[0]} ${x[1]}`)
                          .join(" · ") || "sem UTM"}
                        {o.ligacao && (
                          <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[11px] text-gray-500">
                            {o.ligacao === "exata" ? "clique ligado pelo código" : "clique provável: mesmo kit, até 3 h antes"}
                          </span>
                        )}
                        <br />
                        {o.ligacao
                          ? [
                              o.entrada ? `entrou por ${o.entrada}` : "entrada não registrada",
                              o.pagina ? `botão em ${o.pagina}` : "",
                              o.referencia ? `veio de ${o.referencia}` : "sem referência (link direto ou app)",
                              o.primeira?.utm_source
                                ? `primeira visita: ${[o.primeira.utm_source, o.primeira.utm_medium].filter(Boolean).join(" / ")}${o.primeira.utm_campaign ? ` · ${o.primeira.utm_campaign}` : ""}`
                                : "",
                              o.fbclid ? "veio de clique no Facebook/Instagram" : "",
                              o.gclid ? "veio de clique no Google Ads (marcação automática)" : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")
                          : "sem clique do site ligado a esta venda"}
                      </>
                    ) : (
                      "sem origem"
                    )}
                  </p>
                  {o.plataforma === "google" && (o.campanha || o.conteudo || o.termo) && (
                    <div className="mt-2 rounded-lg border border-blue-100 bg-white p-2 text-[13px]">
                      <b>Google Ads</b>
                      <p className="text-gray-500">
                        Campanha: {o.campanha ?? "não informada"} · Anúncio: {o.conteudo ?? "não informado"}
                        {o.termo ? ` · Palavra-chave: ${o.termo}` : ""}
                      </p>
                      <a
                        href="https://ads.google.com/aw/campaigns"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-blue-700 hover:underline"
                      >
                        Abrir o Google Ads
                      </a>
                      <span className="text-gray-400"> · os números são os IDs do próprio Google Ads</span>
                    </div>
                  )}
                  {a && (
                    <div className="mt-2 flex gap-3 rounded-lg border border-gray-200 bg-white p-2">
                      {a.miniatura ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.miniatura} alt="Miniatura do anúncio" className="h-16 w-16 shrink-0 rounded-md object-cover" loading="lazy" />
                      ) : (
                        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-md bg-gray-100 text-center text-[10px] text-gray-400">
                          sem miniatura
                        </span>
                      )}
                      <div className="min-w-0 text-[13px]">
                        <b>{a.nome ?? `Anúncio ${a.id}`}</b>
                        <p className="text-gray-500">
                          Campanha: {a.campanha ?? a.campanhaId ?? "não informada"} · Conjunto:{" "}
                          {a.conjunto ?? a.conjuntoId ?? "não informado"}
                        </p>
                        <a href={a.link} target="_blank" rel="noopener noreferrer" className="font-bold text-[#8a6500] hover:underline">
                          Abrir no Gerenciador de Anúncios
                        </a>
                        {a.previa && (
                          <>
                            {" · "}
                            <a href={a.previa} target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:underline">
                              Ver a prévia
                            </a>
                          </>
                        )}
                        {a.situacao === "erro" && <p className="text-red-600">Não consegui ler na Meta: {a.erro}</p>}
                        {!a.nome && a.situacao !== "erro" && (
                          <p className="text-gray-400">
                            {tokenMeta ? "Nome e miniatura chegam ao recarregar a página." : "Falta o token da Meta para ler o nome."}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Cartao>

      <Cartao
        titulo="Google Ads: sufixo do URL final"
        descricao="Cole uma vez, no nível da conta: Configurações da conta > Opções de URL de rastreamento > Sufixo do URL final. Vale para todas as campanhas. Deixe a marcação automática ligada."
      >
        <CopiarTexto texto={PARAMETROS_GOOGLE} />
        <p className="mt-3 text-xs text-gray-500">
          As vendas do Google aparecem com a plataforma &quot;Google Ads&quot;; campanha e anúncio
          aparecem como os IDs do Google Ads. Mesmo sem o sufixo, o clique com marcação automática
          (gclid) já é reconhecido como Google Ads.
        </p>
      </Cartao>

      <Cartao
        titulo="Meta: parâmetros de URL dos anúncios"
        descricao="Cole em cada anúncio da Meta, no campo Parâmetros de URL. É isso que faz o anúncio aparecer aqui com nome e miniatura."
      >
        <CopiarTexto texto={PARAMETROS_META} />
        <p className="mt-3 text-xs text-gray-500">
          Para outros canais (Google, e-mail, bio do Instagram), use utm_source, utm_medium e
          utm_campaign com nomes legíveis: aparecem do jeito que vierem. Para testar sem sujar os
          números, abra o site com ?cf_teste=1.
        </p>
      </Cartao>
    </div>
  );
}
