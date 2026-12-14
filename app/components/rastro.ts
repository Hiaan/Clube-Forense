// De onde a pessoa veio, guardado no navegador (ver lib/origemVendas.ts).
//
// - Sessão (sessionStorage `cf_origem`): as UTM da visita atual e a página de
//   entrada + o site de onde veio.
// - Primeira e última visita com UTM (localStorage `cf_origem_1`/`cf_origem_u`),
//   valendo 30 dias.
// Nada de dado pessoal: só os parâmetros de campanha e páginas sem parâmetros.
// Toda leitura e escrita é protegida: navegador sem storage segue sem rastro.

const CHAVES = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
const TRINTA_DIAS = 30 * 86_400_000;

type Utm = Partial<Record<(typeof CHAVES)[number], string>>;

function ler<T>(s: Storage | undefined, k: string): T | null {
  try {
    const v = s?.getItem(k);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

function gravar(s: Storage | undefined, k: string, v: unknown): void {
  try {
    s?.setItem(k, JSON.stringify(v));
  } catch {
    /* sem storage */
  }
}

const semParametros = (u: string) => u.split(/[?#]/)[0].slice(0, 200);

/** Chamado em toda página: registra a entrada e as UTM da URL, se houver. */
export function guardarOrigem(): void {
  if (typeof window === "undefined") return;
  const sessao = window.sessionStorage;
  const local = window.localStorage;
  const p = new URLSearchParams(window.location.search);

  const utm: Utm = {};
  for (const k of CHAVES) {
    const v = p.get(k);
    if (v) utm[k] = v.slice(0, 120);
  }
  const fbclid = p.has("fbclid");
  // Marcação automática do Google Ads: gclid (web) ou gbraid/wbraid (iOS).
  const gclid = p.has("gclid") || p.has("gbraid") || p.has("wbraid");

  const atual = ler<{ utm: Utm; entrada: string; referencia: string; fbclid: boolean; gclid?: boolean }>(
    sessao,
    "cf_origem",
  );
  if (!atual) {
    gravar(sessao, "cf_origem", {
      utm,
      entrada: semParametros(window.location.href),
      referencia: document.referrer ? semParametros(document.referrer) : "",
      fbclid,
      gclid,
    });
  } else if (utm.utm_source || fbclid || gclid) {
    gravar(sessao, "cf_origem", {
      ...atual,
      utm: utm.utm_source ? utm : atual.utm,
      fbclid: atual.fbclid || fbclid,
      gclid: Boolean(atual.gclid) || gclid,
    });
  }

  if (utm.utm_source) {
    const agora = Date.now();
    const primeira = ler<{ em: number }>(local, "cf_origem_1");
    if (!primeira || agora - primeira.em > TRINTA_DIAS) gravar(local, "cf_origem_1", { ...utm, em: agora });
    gravar(local, "cf_origem_u", { ...utm, em: agora });
  }
}

/** Código aleatório do clique: "c" + 18 caracteres. */
function novoCid(): string {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return "c" + Array.from(a, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 18);
}

/**
 * No clique em "comprar": acrescenta trk e as UTM ao link do checkout e manda
 * o clique para o servidor. Se algo falhar, o link segue como estava.
 */
export function marcarCliqueDeCompra(link: HTMLAnchorElement, valor: number | null): void {
  try {
    const sessao = ler<{ utm: Utm; entrada: string; referencia: string; fbclid: boolean; gclid?: boolean }>(
      window.sessionStorage,
      "cf_origem",
    );
    const ultima = ler<Utm & { em: number }>(window.localStorage, "cf_origem_u");
    const primeira = ler<Utm & { em: number }>(window.localStorage, "cf_origem_1");
    // A UTM da visita; sem ela, a última dos 30 dias.
    const utm: Utm =
      sessao?.utm?.utm_source
        ? sessao.utm
        : ultima && Date.now() - ultima.em < TRINTA_DIAS
          ? Object.fromEntries(CHAVES.filter((k) => ultima[k]).map((k) => [k, ultima[k]]))
          : {};

    const cid = novoCid();
    const url = new URL(link.href);
    url.searchParams.set("trk", cid);
    for (const k of CHAVES) if (utm[k] && !url.searchParams.has(k)) url.searchParams.set(k, utm[k]!);
    link.href = url.toString();

    const corpo = JSON.stringify({
      cid,
      destino: url.origin + url.pathname,
      pagina: semParametros(window.location.href),
      valor,
      utm,
      entrada: sessao?.entrada ?? "",
      referencia: sessao?.referencia ?? "",
      primeira: primeira
        ? { ...Object.fromEntries(CHAVES.filter((k) => primeira[k]).map((k) => [k, primeira[k]])), em: new Date(primeira.em).toISOString() }
        : null,
      fbclid: Boolean(sessao?.fbclid),
      gclid: Boolean(sessao?.gclid),
      teste: new URLSearchParams(window.location.search).get("cf_teste") === "1",
    });
    const blob = new Blob([corpo], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/clique", blob)) {
      void fetch("/api/clique", { method: "POST", body: corpo, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
    }
  } catch {
    /* o checkout abre de qualquer jeito */
  }
}
