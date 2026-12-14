// Uma venda por dentro: o anúncio que converteu e o caminho até a compra.
//
// Aberta ao clicar numa venda em Origem das vendas. O anúncio vem primeiro,
// grande, porque é a pergunta da tela; depois o caminho (primeira visita,
// entrada, botão, tempo até pagar) e o que mais se sabe do comprador pelo
// e-mail (cadastro no mapa e outras compras).

import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";

import { Cartao } from "../../../graficos/Cartao";
import { atualizarAnuncios, comprador, vendaComOrigem } from "../../../../lib/origemVendas";

export const dynamic = "force-dynamic";

const REAIS = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const quando = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo",
      })
    : "—";

function intervalo(de: string | null, ate: string | null): string | null {
  if (!de || !ate) return null;
  const min = Math.round((new Date(ate).getTime() - new Date(de).getTime()) / 60_000);
  if (min < 0) return null;
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h < 48 ? `${h} h ${min % 60} min` : `${Math.round(h / 24)} dias`;
}

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-gray-100 py-2 text-sm sm:flex-row sm:gap-4">
      <span className="w-48 shrink-0 text-gray-500">{rotulo}</span>
      <span className="min-w-0 break-words text-gray-900">{valor || "—"}</span>
    </div>
  );
}

export default async function VendaOrigemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await vendaComOrigem(decodeURIComponent(id));
  if (!v) notFound();
  after(() => atualizarAnuncios().catch(() => undefined));
  const extra = await comprador(v.clienteEmail, v.id);
  const o = v.origem;
  const a = o.anuncio;
  const pago = v.pagaEm ?? v.criadaEm;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/admin/origem" className="text-sm text-gray-500 hover:text-gray-900">
        ← Origem das vendas
      </Link>

      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide text-gray-500">
          <span
            className={`rounded px-2 py-0.5 ${
              v.paga ? "bg-green-100 text-green-800" : v.desfeita ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-800"
            }`}
          >
            {v.paga ? "paga" : v.desfeita ? "desfeita" : (v.status ?? "pendente")}
          </span>
          <span>pedido {v.id}</span>
          <span>{quando(pago)}</span>
        </div>
        <h1 className="mt-2 text-2xl font-black tracking-tight text-gray-900">{v.clienteNome ?? "Comprador sem nome"}</h1>
        <p className="text-sm text-gray-500">{v.clienteEmail ?? "sem e-mail"}</p>
        <p className="mt-1 text-sm text-gray-700">
          {v.produto ?? (v.kit ? `kit ${v.kit}` : "produto não informado")} ·{" "}
          {v.valor != null ? REAIS.format(v.valor) : "sem valor"}
          {v.metodo ? ` · ${v.metodo}${v.parcelas && v.parcelas > 1 ? ` em ${v.parcelas}x` : ""}` : ""}
        </p>
      </div>

      {/* O ANÚNCIO QUE CONVERTEU */}
      <Cartao
        titulo="Anúncio que converteu"
        descricao={
          o.ligacao === "exata"
            ? "Ligado pelo código do clique: este é o clique que virou esta compra."
            : o.ligacao === "provavel"
              ? "Ligação provável: clique no mesmo produto até 3 h antes do pagamento."
              : "Sem clique do site ligado a esta venda; o que aparece veio do aviso da Appmax."
        }
      >
        {a ? (
          <div className="flex flex-col gap-4 sm:flex-row">
            {a.miniatura ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.miniatura} alt="Miniatura do anúncio" className="h-40 w-40 shrink-0 rounded-xl object-cover" />
            ) : (
              <span className="grid h-40 w-40 shrink-0 place-items-center rounded-xl bg-gray-100 text-center text-xs text-gray-400">
                sem miniatura
              </span>
            )}
            <div className="min-w-0 space-y-1 text-sm">
              <span className="rounded bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-800">Meta</span>
              <p className="text-lg font-bold text-gray-900">{a.nome ?? `Anúncio ${a.id}`}</p>
              <p className="text-gray-600">Campanha: {a.campanha ?? a.campanhaId ?? "não informada"}</p>
              <p className="text-gray-600">Conjunto: {a.conjunto ?? a.conjuntoId ?? "não informado"}</p>
              <p className="text-gray-400">ID do anúncio: {a.id}</p>
              <p className="pt-1">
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
              </p>
              {a.situacao === "erro" && <p className="text-red-600">Não consegui ler na Meta: {a.erro}</p>}
              {!a.nome && a.situacao !== "erro" && (
                <p className="text-gray-400">Nome e miniatura chegam ao recarregar a página.</p>
              )}
            </div>
          </div>
        ) : o.plataforma === "google" ? (
          <div className="space-y-1 text-sm">
            <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-800">Google Ads</span>
            <p className="text-gray-700">Campanha: {o.campanha ?? "não informada"}</p>
            <p className="text-gray-700">Anúncio: {o.conteudo ?? "não informado"}</p>
            {o.termo && <p className="text-gray-700">Palavra-chave: {o.termo}</p>}
            <p className="text-gray-400">Os números são os IDs do próprio Google Ads.</p>
            <a href="https://ads.google.com/aw/campaigns" target="_blank" rel="noopener noreferrer" className="font-bold text-blue-700 hover:underline">
              Abrir o Google Ads
            </a>
          </div>
        ) : o.tem ? (
          <p className="text-sm text-gray-700">
            Não veio de um anúncio identificado. Origem: {[o.fonte, o.meio, o.campanha].filter(Boolean).join(" · ") || "sem UTM"}.
          </p>
        ) : (
          <p className="text-sm text-gray-500">
            Sem origem: a venda chegou sem campanha e sem clique do site ligado a ela (link direto, WhatsApp ou
            outro canal sem rastreio).
          </p>
        )}
      </Cartao>

      {/* O CAMINHO */}
      <Cartao titulo="O caminho até a compra">
        <Linha
          rotulo="Primeira visita com campanha"
          valor={
            o.primeira?.utm_source
              ? `${[o.primeira.utm_source, o.primeira.utm_medium].filter(Boolean).join(" / ")}${o.primeira.utm_campaign ? ` · campanha ${o.primeira.utm_campaign}` : ""}${o.primeira.utm_content ? ` · anúncio ${o.primeira.utm_content}` : ""}${o.primeira.em ? ` · em ${quando(o.primeira.em)}` : ""}`
              : null
          }
        />
        <Linha rotulo="Entrou no site por" valor={o.entrada} />
        <Linha rotulo="Veio de" valor={o.referencia || (o.ligacao ? "link direto ou app" : null)} />
        <Linha rotulo="Clicou em comprar em" valor={o.pagina} />
        <Linha rotulo="Hora do clique" valor={o.cliqueEm ? quando(o.cliqueEm) : null} />
        <Linha rotulo="Hora do pagamento" valor={quando(pago)} />
        <Linha rotulo="Do clique ao pagamento" valor={intervalo(o.cliqueEm, pago)} />
        <Linha
          rotulo="Última campanha (UTM)"
          valor={[
            ["fonte", o.fonte],
            ["meio", o.meio],
            ["campanha", o.campanha],
            ["anúncio", o.conteudo],
            ["conjunto/termo", o.termo],
          ]
            .filter((x) => x[1])
            .map((x) => `${x[0]} ${x[1]}`)
            .join(" · ")}
        />
        <Linha
          rotulo="Código de clique"
          valor={[o.fbclid ? "Facebook/Instagram (fbclid)" : "", o.gclid ? "Google Ads (gclid)" : ""].filter(Boolean).join(" · ") || "nenhum"}
        />
        <Linha
          rotulo="Como a venda foi ligada"
          valor={o.ligacao === "exata" ? "pelo código do clique (trk)" : o.ligacao === "provavel" ? "provável, pelo produto e horário" : "não foi ligada a um clique"}
        />
      </Cartao>

      {/* O COMPRADOR */}
      <Cartao titulo="O comprador">
        {extra.lead ? (
          <>
            <Linha rotulo="Cadastro no mapa" valor={quando(extra.lead.criadoEm)} />
            <Linha rotulo="Estado de interesse" valor={extra.lead.ufInteresse} />
            <Linha rotulo="Celular" valor={extra.lead.celular} />
            <Linha rotulo="Voltou ao mapa" valor={`${extra.lead.vezes} vez(es)`} />
          </>
        ) : (
          <p className="pb-2 text-sm text-gray-500">Este e-mail não se cadastrou no mapa.</p>
        )}
        <p className="mt-4 text-sm font-semibold text-gray-900">Outras compras deste e-mail</p>
        {extra.outras.length ? (
          <ul className="mt-2 space-y-1 text-sm">
            {extra.outras.map((x) => (
              <li key={x.id}>
                <Link href={`/admin/origem/${encodeURIComponent(x.id)}`} className="hover:underline">
                  {quando(x.pagaEm ?? x.criadaEm)} · {x.produto ?? "produto"} ·{" "}
                  {x.valor != null ? REAIS.format(x.valor) : "sem valor"} · {x.paga ? "paga" : x.desfeita ? "desfeita" : "pendente"}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-gray-500">Nenhuma outra compra avisada pela Appmax.</p>
        )}
      </Cartao>
    </div>
  );
}
