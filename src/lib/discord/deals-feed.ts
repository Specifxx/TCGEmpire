// The Deal Planet feed (growth plan, 2026-12-03: "get the bot posting checked deals into the Deal Planet forums daily so
// it is never empty on arrival"). Pure, so it is tested without Discord; scripts/discord-deals-feed.ts reads TCG Prices'
// public data from GitHub and posts.
//
// Source: TCG Prices' Sealed Sniper log (tcgcompare data/public/sniper-drops.json). Every entry there was checked live at
// the store, in stock at that price, right before the hub posted it. We repost only:
//   - price drops (the cheapest store price in that market fell), and
//   - restocks in the US priced at or under TCGplayer's market price (a restock alone is not a deal),
// from the last FEED_WINDOW_H hours, at most PER_REGION a run per region forum, biggest drop first.
// Links: the store's own product page (plain, unpaid) and the product's compare page on tcgprices.app (our own site).
// No affiliate link, so no #ad; the post still says the bot and the compare site are ours.

export const DEALS_GUILD = "1577865438866444288";
export const FEED_WINDOW_H = 30;
export const PER_REGION = 3;
export const SITE = "https://tcgprices.app";

export type Drop = { id: string; at: string; kind: "restock" | "drop" | "preorder"; p: number; s: string; c: number; was?: number; pct?: number };
export type Store = { key: string; name: string; base: string; market: string };
export type Product = { id: number; slug: string; name: string; image?: string | null; sealedType?: string | null };
/** summary.json row: t = TCGplayer prices by printing (USD cents), b = offers [store, cents, inStock, ref, …]. */
export type Summary = { t?: Record<string, { market?: number | null }>; b?: unknown[][] };

const CUR: Record<string, string> = { US: "USD", CA: "CAD", AU: "AUD", UK: "GBP", EU: "EUR", SG: "SGD", NZ: "NZD" };
const SYM: Record<string, string> = { USD: "US$", CAD: "C$", AUD: "A$", GBP: "£", EUR: "€", SGD: "S$", NZD: "NZ$" };
export const money = (cents: number, market: string): string => `${SYM[CUR[market]] ?? ""}${(cents / 100).toFixed(2)}`;

/** The region forum's key in DEALS_LAYOUT for a TCG Prices market. */
export const regionKey = (market: string): string | null => (CUR[market] ? `deals-${market.toLowerCase()}` : null);

export const marketCents = (s: Summary | undefined): number | null => {
  const t = s?.t ?? {};
  const v = Object.values(t)
    .map((x) => x?.market ?? null)
    .filter((x): x is number => typeof x === "number" && x > 0);
  return v.length ? Math.min(...v) : null;
};

/** The store's own product page for this product, from the summary's offer row, or null. */
export function storeUrl(store: Store, s: Summary | undefined): string | null {
  const row = (s?.b ?? []).find((r) => r[0] === store.key);
  const ref = row?.[3];
  if (typeof ref !== "string" || !ref) return null;
  try {
    const u = /^https?:\/\//.test(ref) ? new URL(ref) : new URL(`${store.base.replace(/\/$/, "")}/products/${ref}`);
    if (u.host.replace(/^www\./, "") !== new URL(store.base).host.replace(/^www\./, "")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Where the posts go: Deal Planet's forums (the default) or the hub's region rooms (lib/discord/hub-regions.ts). */
export type FeedOptions = { postedIds?: Set<string>; campaign?: string; footer?: string };

export type FeedPost = { region: string; dropId: string; name: string; content: string; embed: Record<string, unknown>; score: number };

export function threadName(product: Product, cents: number, store: Store): string {
  return `${product.name} - ${money(cents, store.market)} at ${store.name}`.slice(0, 100);
}

/** Which drops to post, newest window only, best first, PER_REGION per region, skipping names already posted. */
export function pickFeed(
  drops: Drop[],
  stores: Map<string, Store>,
  products: Map<number, Product>,
  summary: Record<string, Summary>,
  posted: Set<string>,
  now = Date.now(),
  opts: FeedOptions = {},
): FeedPost[] {
  const since = now - FEED_WINDOW_H * 3600_000;
  const cands: FeedPost[] = [];
  const seen = new Set<string>();
  for (const d of drops) {
    const t = Date.parse(d.at);
    if (!(t >= since) || t > now + 60_000) continue;
    const store = stores.get(d.s);
    const product = products.get(d.p);
    if (!store || !product || !(d.c > 0)) continue;
    if (opts.postedIds?.has(d.id)) continue;
    const region = regionKey(store.market);
    if (!region) continue;
    const sum = summary[String(d.p)];
    const mkt = marketCents(sum);
    let why: string;
    let score: number;
    if (d.kind === "drop" && typeof d.was === "number" && d.was > d.c) {
      const pct = Math.round((1 - d.c / d.was) * 100);
      if (pct < 5) continue;
      why = `Cheapest ${store.market} store price was ${money(d.was, store.market)} at our previous check, **${pct}% lower now**.`;
      score = 100 + pct;
    } else if (d.kind === "restock" && store.market === "US" && mkt && d.c <= mkt) {
      why = `Back in stock at or under TCGplayer's market price (${money(mkt, "US")}).`;
      score = 50 + Math.round((1 - d.c / mkt) * 100);
    } else continue;
    const name = threadName(product, d.c, store);
    const key = name.toLowerCase();
    if (posted.has(key) || seen.has(key)) continue;
    seen.add(key);
    const url = storeUrl(store, sum);
    const compare = `${SITE}/card/${product.slug}?utm_source=discord&utm_medium=social&utm_campaign=${opts.campaign ?? "deal-planet"}`;
    const ts = Math.floor(t / 1000);
    const lines = [
      // The first lines are the forum list's preview, which shows markdown raw: no link there (a "[store page](https://…?variant=…)"
      // filled the preview of every post until 2026-12-08). The links sit together on the last line.
      `**${money(d.c, store.market)}** at **${store.name}**`,
      why,
      mkt ? `TCGplayer market: ${money(mkt, "US")}` : null,
      `In stock at that price when our bot checked the store <t:${ts}:R>. Stock goes fast; the store's page has the final word.`,
      `${url ? `[Store page](${url}) · ` : ""}[Compare every store](${compare}) on TCG Prices, our own price site. No paid links in this post.`,
    ].filter(Boolean);
    cands.push({
      region,
      dropId: d.id,
      name,
      score,
      content: lines.join("\n"),
      embed: {
        title: product.name.slice(0, 250),
        url: url ?? compare,
        color: d.kind === "drop" ? 0x3b82f6 : 0x22c55e,
        ...(product.image ? { thumbnail: { url: product.image } } : {}),
        footer: { text: `${opts.footer ?? "Checked by the Deal Planet bot"}${product.sealedType ? ` · ${product.sealedType}` : ""} · 👍 if it's a deal` },
      },
    });
  }
  cands.sort((a, b) => b.score - a.score);
  const per = new Map<string, number>();
  return cands.filter((c) => {
    const n = per.get(c.region) ?? 0;
    if (n >= PER_REGION) return false;
    per.set(c.region, n + 1);
    return true;
  });
}
