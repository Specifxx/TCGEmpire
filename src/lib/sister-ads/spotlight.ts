// STORE SPOTLIGHT, the pure half (owner, 2026-12-09: "give the guy a reasonable price ... create that feature on our website and a
// method for him to pay ... rigorous and profitable and won't break and he'll be happy"). DECISIONS.md, "Store spotlight".
//
// A store we already list buys a labelled box beside the price table on the product pages where THAT store has the product in
// stock, in its own market, on DexCompare, MTG Compare and OP Compare together. The box names the store, carries one line in the
// store's own words and links to the store's own row for that product. It is an ad: it is never a price row, never the best
// price, never changes the order of stores (which is by price for everyone), and says "Ad".
//
// Price (owner's "reasonable price", quoted to the first store 2026-12-09): US$49 for four weeks, all three sites, the same as
// OP Compare Bronze, our cheapest package. The first four weeks are free for the first stores (the 2026-11-30 promise), granted
// by the owner on /admin/sister-ads with no card. A paid month is an "offer": the owner makes it on the admin page, the store gets
// a stable pay link, the card is HELD at Stripe Checkout and charged only on the owner's approval, exactly like every other order.
// Nothing renews by itself.
//
// Rows live in SisterAd with tier = scope = "spotlight" and storeHost set. Because scope "spotlight" is in no package's
// scopesCovering(), the old feed (/api/sister-ads/<site>) never carries a spotlight, so the featured box and the advertisers' box
// on every site already deployed can never draw one by mistake. Spotlights have their own feed, /api/sister-ads/<site>/spotlights.
//
// PURE: no prisma, no stripe, no next imports (tests/store-spotlight.test.ts).

import { AD_REGIONS, cleanText, type AdRegion } from "./core";

export const SPOTLIGHT = "spotlight" as const;
export const SPOTLIGHT_PRICE_CENTS = 4_900;
export const SPOTLIGHT_WEEKS = 4;
/** The sites one spotlight runs on, all together. Each draws it beside its own product page's price table. */
export const SPOTLIGHT_SITES = ["dex", "mtg", "op"] as const;
export type SpotlightSite = (typeof SPOTLIGHT_SITES)[number];
/** The line under the store's name: short enough for a phone, long enough for "Fast UK dispatch, pre-orders taken". */
export const LINE_MAX = 90;

export function isSpotlightSite(key: string): key is SpotlightSite {
  return (SPOTLIGHT_SITES as readonly string[]).includes(key);
}

/** "www.Iconic-TCG.com" or "https://iconic-tcg.com/collections" → "iconic-tcg.com"; null if it is not a plain public host. */
export function cleanStoreHost(input: unknown): string | null {
  let raw = String(input ?? "").trim().toLowerCase();
  if (!raw || raw.length > 200) return null;
  if (!/^https?:\/\//.test(raw)) raw = `https://${raw}`;
  let host: string;
  try {
    const u = new URL(raw);
    if (u.username || u.password || u.port) return null;
    host = u.hostname;
  } catch {
    return null;
  }
  host = host.replace(/^www\./, "");
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || /^\d+(\.\d+)+$/.test(host)) return null;
  return host;
}

/** Does a price row's link belong to the store? Same host, or a subdomain of it (shop.example.com for example.com). */
export function urlIsStore(url: string, storeHost: string): boolean {
  let h: string;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    h = u.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return false;
  }
  return h === storeHost || h.endsWith(`.${storeHost}`);
}

export interface SpotlightInput {
  storeHost: string;
  /** The store's name as shoppers know it. */
  name: string;
  /** One line in the store's own words; may be empty. */
  line: string | null;
  /** The market whose pages show it (the store's own market). */
  region: Exclude<AdRegion, "ALL">;
  email: string;
}

/** The owner's admin form → a clean spotlight, or the message to show. */
export function validateSpotlight(body: any): { ok: true; s: SpotlightInput } | { ok: false; error: string } {
  const storeHost = cleanStoreHost(body?.storeHost);
  if (!storeHost) return { ok: false, error: "Give the store's web address, like iconic-tcg.com." };
  const name = cleanText(body?.name, 60);
  if (name.length < 2) return { ok: false, error: "Give the store's name." };
  const line = cleanText(body?.line, LINE_MAX) || null;
  const region = String(body?.region ?? "").toUpperCase();
  if (region === "ALL" || !(AD_REGIONS as readonly string[]).includes(region)) return { ok: false, error: "Choose the store's one market (UK, US, ...)." };
  const email = String(body?.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) return { ok: false, error: "Give the store's email address." };
  return { ok: true, s: { storeHost, name, line, region: region as SpotlightInput["region"], email } };
}

/** What the spotlight feed publishes: no email, no money. */
export interface PublicSpotlight {
  id: string;
  store: string;
  name: string;
  line: string | null;
  region: string;
  startsAt: string;
  endsAt: string;
}

/**
 * When a newly approved spotlight starts: now, or the moment the same store's current spotlight ends, so a paid month bought
 * during the free month follows it instead of overlapping (the store never pays for days it already had).
 */
export function spotlightStart(now: number, sameStoreEnds: number[]): number {
  return Math.max(now, ...sameStoreEnds.filter((t) => Number.isFinite(t)));
}

/** The spotlights a product page draws: inside their dates, for the visitor's market, whose store has an in-stock row here. */
export function spotlightsFor(
  feed: unknown,
  market: string,
  rows: { url: string; inStock: boolean }[],
  now: number,
): (PublicSpotlight & { url: string })[] {
  if (!Array.isArray(feed)) return [];
  const out: (PublicSpotlight & { url: string })[] = [];
  const seen = new Set<string>();
  for (const s of feed as Partial<PublicSpotlight>[]) {
    if (!s || typeof s.id !== "string" || typeof s.store !== "string" || typeof s.name !== "string") continue;
    if (String(s.region).toUpperCase() !== market.toUpperCase()) continue;
    if (!(Date.parse(String(s.startsAt)) <= now && now < Date.parse(String(s.endsAt)))) continue;
    if (seen.has(s.store)) continue;
    const row = rows.find((r) => r.inStock && urlIsStore(r.url, s.store!));
    if (!row) continue;
    seen.add(s.store);
    out.push({ ...(s as PublicSpotlight), line: typeof s.line === "string" ? s.line : null, url: row.url });
    if (out.length >= 2) break;
  }
  return out;
}
