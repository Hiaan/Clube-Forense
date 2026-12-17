// O link de cada anúncio do Relatório de anúncios 2026, para o clique no card
// abrir o vídeo.
//
// POR QUE PRECISA BUSCAR. O relatório é uma foto tirada do Gerenciador
// (lib/relatorioAnuncios2026.json) e guardou só o NOME, o mês e os números de
// cada anúncio — sem o id. Para chegar ao vídeo é preciso saber qual anúncio é:
// aqui se pergunta à Meta, SÓ LEITURA, quais anúncios rodaram em cada mês
// (insights por anúncio) e se escolhe o de mesmo nome com o investimento mais
// próximo do card (nomes como "Aprovados" se repetem em várias campanhas).
// Depois, do anúncio, o post onde o vídeo está publicado.
//
// Guardado por um dia: os números do relatório não mudam, e a busca são umas
// vinte chamadas à Meta.

import { unstable_cache } from "next/cache";

export interface LinkAnuncio {
  /** Onde o vídeo abre: post no Instagram/Facebook, ou a prévia do anúncio. */
  ver: string;
  /** O anúncio no Gerenciador de Anúncios. */
  gerenciador: string;
  /** Biblioteca de Anúncios da página que publicou. */
  biblioteca: string | null;
}

export interface CardRelatorio {
  mes: string; // "2026-01"
  nome: string;
  gasto: number;
}

const normal = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

function fimDoMes(chave: string): string {
  const [a, m] = chave.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}

async function buscar(cards: CardRelatorio[]): Promise<Record<string, LinkAnuncio>> {
  const tok = process.env.META_ACCESS_TOKEN?.trim();
  const contaBruta = (process.env.META_AD_ACCOUNT_ID ?? "").trim();
  if (!tok || !contaBruta) return {};
  const conta = contaBruta.startsWith("act_") ? contaBruta : `act_${contaBruta}`;
  const versao = process.env.META_API_VERSAO || "v26.0";
  const base = `https://graph.facebook.com/${versao}`;
  const pedir = async (url: string) => {
    const r = await fetch(url, {
      headers: { Authorization: `Bearer ${tok}` },
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    const d = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok || d.error) {
      const e = (d.error ?? {}) as { message?: string };
      throw new Error(`Meta respondeu ${r.status}: ${String(e.message ?? "").split(tok).join("***")}`);
    }
    return d;
  };

  // 1. Por mês, os anúncios que rodaram (nome, id, investimento).
  const porMes = new Map<string, { id: string; nome: string; gasto: number }[]>();
  for (const mes of [...new Set(cards.map((c) => c.mes))]) {
    const lista: { id: string; nome: string; gasto: number }[] = [];
    const u = new URL(`${base}/${conta}/insights`);
    u.searchParams.set("level", "ad");
    u.searchParams.set("fields", "ad_id,ad_name,spend");
    u.searchParams.set("time_range", JSON.stringify({ since: `${mes}-01`, until: fimDoMes(mes) }));
    u.searchParams.set("limit", "500");
    let prox: string | null = u.toString();
    let paginas = 0;
    while (prox && paginas++ < 10) {
      const d = await pedir(prox);
      for (const x of (d.data as { ad_id?: string; ad_name?: string; spend?: string }[]) ?? []) {
        if (x.ad_id && x.ad_name) lista.push({ id: x.ad_id, nome: x.ad_name, gasto: Number(x.spend ?? 0) });
      }
      prox = ((d.paging as { next?: string } | undefined)?.next as string | undefined) ?? null;
    }
    porMes.set(mes, lista);
  }

  // 2. Cada card → o anúncio de mesmo nome com o investimento mais próximo.
  const idDoCard = new Map<string, string>();
  for (const c of cards) {
    const candidatos = (porMes.get(c.mes) ?? []).filter((x) => normal(x.nome) === normal(c.nome));
    if (!candidatos.length) continue;
    candidatos.sort((a, b) => Math.abs(a.gasto - c.gasto) - Math.abs(b.gasto - c.gasto));
    idDoCard.set(`${c.mes}|${c.nome}|${c.gasto}`, candidatos[0].id);
  }

  // 3. Do anúncio, o post do vídeo (em lotes de 50).
  const ids = [...new Set(idDoCard.values())];
  const detalhes = new Map<
    string,
    { preview?: string; story?: string; insta?: string; conta?: string }
  >();
  for (let i = 0; i < ids.length; i += 50) {
    const lote = ids.slice(i, i + 50);
    const u = new URL(`${base}/`);
    u.searchParams.set("ids", lote.join(","));
    u.searchParams.set(
      "fields",
      "account_id,preview_shareable_link,creative{effective_object_story_id,instagram_permalink_url}",
    );
    const d = await pedir(u.toString());
    for (const id of lote) {
      const x = d[id] as
        | {
            account_id?: string;
            preview_shareable_link?: string;
            creative?: { effective_object_story_id?: string; instagram_permalink_url?: string };
          }
        | undefined;
      if (!x) continue;
      detalhes.set(id, {
        preview: x.preview_shareable_link,
        story: x.creative?.effective_object_story_id,
        insta: x.creative?.instagram_permalink_url,
        conta: x.account_id,
      });
    }
  }

  const contaSemAct = conta.replace(/^act_/, "");
  const saida: Record<string, LinkAnuncio> = {};
  for (const [chave, id] of idDoCard) {
    const x = detalhes.get(id) ?? {};
    const gerenciador =
      `https://adsmanager.facebook.com/adsmanager/manage/ads?act=${encodeURIComponent(x.conta ?? contaSemAct)}` +
      `&selected_ad_ids=${encodeURIComponent(id)}`;
    const https = (s?: string) => (s && /^https:\/\//.test(s) ? s : undefined);
    const pagina = x.story?.split("_")[0];
    saida[chave] = {
      ver:
        https(x.insta) ??
        (x.story ? `https://www.facebook.com/${encodeURIComponent(x.story)}` : undefined) ??
        https(x.preview) ??
        gerenciador,
      gerenciador,
      biblioteca: pagina
        ? `https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=BR&view_all_page_id=${encodeURIComponent(pagina)}`
        : null,
    };
  }
  return saida;
}

/** Links dos cards, guardados por um dia. Vazio quando a Meta não responde. */
export async function linksDoRelatorio(cards: CardRelatorio[]): Promise<Record<string, LinkAnuncio>> {
  try {
    return await unstable_cache(() => buscar(cards), ["links-relatorio-anuncios-2026", String(cards.length)], {
      revalidate: 86_400,
    })();
  } catch (e) {
    console.error("relatório: não consegui buscar os links dos anúncios:", e instanceof Error ? e.message : e);
    return {};
  }
}
