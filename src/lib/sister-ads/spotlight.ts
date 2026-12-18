// STORE SPOTLIGHT, the pure half (owner, 2026-12-09: "give the guy a reasonable price ... create that feature on our website and a
// method for him to pay ... rigorous and profitable and won't break and he'll be happy"). DECISIONS.md, "Store spotlight".
//
// A store we already list buys a labelled box beside the price table on the product pages where THAT store has the product in
// stock, in its own market, on every card price site together (DexCompare, MTG Compare and OP Compare from 2026-12-09;
// RiftCompare, TCG Prices, Lorcana, Gundam and Cyberpunk Compare from 2026-12-11, owner: "free listing + paid Spotlight"). The box names the store, carries one line in the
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

/**
 * Founding-customer rates (owner, 2026-12-09): "because you're the first person to ... reach out to us, and we're currently
 * standardizing a process ... give him 25% off the price for now ... happy to keep it that way". A store listed here pays this
 * for every paid four weeks instead of SPOTLIGHT_PRICE_CENTS; every other store sees and pays the standard price. Only the
 * owner adds or removes a rate.
 */
export const FOUNDING_RATES: Readonly<Record<string, number>> = {
  "iconic-tcg.com": 3_675, // Iconic Trading Cards (UK), the first store: 25% off US$49
};

/**
 * Free four weeks the owner has granted, started by the daily job (runSpotlightLifecycle) because the grant otherwise needs an
 * admin session on /admin/sister-ads (2026-12-09: Iconic said yes while nobody with that session was at a computer). Each entry is
 * granted ONCE: the job skips a store that already has any free spotlight row, so leaving an entry here never grants it twice.
 * The line is the store's own words, exactly as they sent it.
 */
export const OWNER_GRANTS: readonly SpotlightInput[] = [
  {
    storeHost: "iconic-tcg.com",
    name: "Iconic Trading Cards",
    line: "Authenticated real product from a store that reinvests in inspiring the next generation of players & collectors",
    region: "UK",
    email: "admin@iconic-tcg.com",
  },
];

/** What a store pays for four paid weeks, in US cents. */
export function spotlightPriceCents(storeHost: string | null | undefined): number {
  // Own keys only: a host can never read a price off the object's prototype ("constructor.name" style surprises).
  const rate = storeHost && Object.prototype.hasOwnProperty.call(FOUNDING_RATES, storeHost) ? FOUNDING_RATES[storeHost] : 0;
  return Number.isInteger(rate) && rate > 0 ? rate : SPOTLIGHT_PRICE_CENTS;
}

/** "US$49" or "US$36.75". */
export function usdText(cents: number): string {
  return `US$${cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100)}`;
}
export const SPOTLIGHT_WEEKS = 4;
/** The sites one spotlight runs on, all together. Each draws it beside its own product page's price table. */
// SWUCompare and FabCompare joined 2026-12-18 at launch (same price: the spotlight is one run on every card site).
export const SPOTLIGHT_SITES = ["dex", "mtg", "op", "rift", "tcgprices", "lorcana", "gundam", "cyberpunk", "swu", "fab"] as const;
/** The sites in words, for emails and pages. */
export const SPOTLIGHT_SITE_NAMES =
  "DexCompare, MTG Compare, RiftCompare, OP Compare, TCG Prices, Lorcana Compare, Gundam Compare, Cyberpunk Compare, SWUCompare and FabCompare";
export type SpotlightSite = (typeof SPOTLIGHT_SITES)[number];
/** The line under the store's name, in the store's own words (the first store's line is 112 characters; a phone wraps it to two lines). */
export const LINE_MAX = 120;
/** Days before a spotlight ends that the store is sent its numbers and an offer of the next four weeks. */
export const RENEWAL_NOTICE_DAYS = 4;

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

// ── The public form on each site's /advertise page: apply for a spotlight, or send feedback ─────────────────────────

export interface SpotlightApplication {
  kind: "apply" | "feedback";
  /** The site the form was sent from ("dex"). */
  site: SpotlightSite;
  storeName: string;
  storeHost: string | null;
  email: string;
  region: Exclude<AdRegion, "ALL"> | null;
  line: string | null;
  message: string | null;
}

export function validateApplication(body: any, site: string): { ok: true; a: SpotlightApplication } | { ok: false; error: string } {
  if (!isSpotlightSite(site)) return { ok: false, error: "This site does not offer the Store spotlight." };
  const kind = body?.kind === "feedback" ? "feedback" : "apply";
  const storeName = cleanText(body?.storeName, 60);
  if (storeName.length < 2) return { ok: false, error: "Tell us your store's name." };
  const email = String(body?.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) return { ok: false, error: "Enter an email address we can reach you on." };
  const message = cleanText(body?.message, 1500) || null;
  if (kind === "feedback") {
    if (!message || message.length < 3) return { ok: false, error: "Write your feedback in the box." };
    return { ok: true, a: { kind, site, storeName, storeHost: cleanStoreHost(body?.storeHost), email, region: null, line: null, message } };
  }
  const storeHost = cleanStoreHost(body?.storeHost);
  if (!storeHost) return { ok: false, error: "Give your store's web address, like yourstore.co.uk." };
  const region = String(body?.region ?? "").toUpperCase();
  if (region === "ALL" || !(AD_REGIONS as readonly string[]).includes(region)) return { ok: false, error: "Choose the market your store sells to." };
  const line = cleanText(body?.line, LINE_MAX) || null;
  return { ok: true, a: { kind, site, storeName, storeHost, email, region: region as SpotlightApplication["region"], line, message } };
}

/** One spotlight as the renewal job sees it. */
export interface SpotRow {
  id: string;
  storeHost: string | null;
  status: string;
  startsAt: Date | null;
  endsAt: Date | null;
}

/**
 * The approved spotlights that end within RENEWAL_NOTICE_DAYS and have nothing after them for the same store (no offer, no
 * order waiting, no later weeks), so the store is sent its numbers and an offer of the next four weeks. Never a charge.
 */
export function renewalsDue<T extends SpotRow>(rows: readonly T[], now: number): T[] {
  const horizon = now + RENEWAL_NOTICE_DAYS * 86_400_000;
  return rows.filter((r) => {
    if (r.status !== "approved" || !r.storeHost || !r.endsAt) return false;
    const end = r.endsAt.getTime();
    if (end <= now || end > horizon) return false;
    return !rows.some(
      (o) =>
        o.id !== r.id &&
        o.storeHost === r.storeHost &&
        (["offered", "awaiting_payment", "pending"].includes(o.status) || (o.status === "approved" && (o.startsAt?.getTime() ?? 0) >= end - 60_000)),
    );
  });
}

/** The store's own row, tagged for its analytics, through our click counter. */
export function goUrl(api: string, id: string, rowUrl: string): string {
  return `${api}/api/sister-ads/spotlight/go?id=${encodeURIComponent(id)}&to=${encodeURIComponent(rowUrl)}`;
}

// ── What we send each store, so we can tell whether it earns more from us than it pays (owner, 2026-12-09) ────────
//
// Owner: "track the amount of traffic that we're sending them ... in the future they might actually be generating a lot of
// sales, more than what they're paying ... in that case, we can probably switch to a more affiliate model". Every click on a
// spotlight store's own price row (and its box) on every spotlight site is counted by month and site; the store tells us its
// orders and sales from that traffic (its analytics show our utm_source), and the owner records them. Nothing about the
// visitor is kept.

/** The commission rate we compare a store's subscription against (a typical card shop affiliate rate). */
export const COMPARE_COMMISSION_RATE = 0.05;

/** "2026-12" for a time, in UTC. */
export function monthKey(t: number): string {
  return new Date(t).toISOString().slice(0, 7);
}

/** The Counter keys: visitors sent to a store from one site in one month; the store's reported sales (cents) and orders. */
export const storeClickKey = (host: string, site: string, month: string) => `store:click:${host}:${site}:${month}`;
export const storeSalesKey = (host: string, month: string) => `store:sales:${host}:${month}`;
export const storeOrdersKey = (host: string, month: string) => `store:orders:${host}:${month}`;

/** Parses a store-traffic Counter key back, or null. Hosts never hold a colon. */
// Built from SPOTLIGHT_SITES, so a site added there is counted here too (SWU and FaB, 2026-12-18, were not).
const STORE_KEY = new RegExp(`^store:(click|sales|orders):([a-z0-9.-]+):(?:(${SPOTLIGHT_SITES.join("|")}):)?(\\d{4}-\\d{2})$`);
export function parseStoreKey(key: string): { kind: "click" | "sales" | "orders"; host: string; site: string | null; month: string } | null {
  const m = STORE_KEY.exec(key);
  if (!m) return null;
  const kind = m[1] as "click" | "sales" | "orders";
  if ((kind === "click") !== !!m[3]) return null;
  return { kind, host: m[2], site: m[3] ?? null, month: m[4] };
}

export interface StoreTraffic {
  host: string;
  /** Visitors our price tables sent to the store, by site, all time. */
  bySite: Record<string, number>;
  /** All sites, all time, and this calendar month (UTC). */
  clicks: number;
  clicksThisMonth: number;
  /** What the store told us its orders from our traffic were worth (cents), and how many, all time. */
  salesCents: number;
  orders: number;
}

/** Folds Counter rows into one line per store. Rows that are not store-traffic keys are ignored. */
export function foldStoreTraffic(rows: readonly { key: string; value: number }[], now: number): Map<string, StoreTraffic> {
  const month = monthKey(now);
  const out = new Map<string, StoreTraffic>();
  for (const r of rows) {
    const k = parseStoreKey(r.key);
    if (!k) continue;
    let t = out.get(k.host);
    if (!t) out.set(k.host, (t = { host: k.host, bySite: {}, clicks: 0, clicksThisMonth: 0, salesCents: 0, orders: 0 }));
    if (k.kind === "click") {
      t.bySite[k.site!] = (t.bySite[k.site!] ?? 0) + r.value;
      t.clicks += r.value;
      if (k.month === month) t.clicksThisMonth += r.value;
    } else if (k.kind === "sales") t.salesCents += r.value;
    else t.orders += r.value;
  }
  return out;
}

/**
 * Subscription or commission? What a COMPARE_COMMISSION_RATE commission on the store's reported sales would have paid us,
 * against what it actually paid. "commission" once the commission would be worth more than the subscription; null until the
 * store has reported any sales (no guessing from clicks).
 */
export function storeValue(paidCents: number, salesCents: number, rate = COMPARE_COMMISSION_RATE): { commissionCents: number; better: "commission" | "subscription" | null } {
  const commissionCents = Math.round(salesCents * rate);
  if (salesCents <= 0) return { commissionCents: 0, better: null };
  return { commissionCents, better: commissionCents > paidCents ? "commission" : "subscription" };
}

/** Admin input for a month of store-reported sales. */
export function validateStoreSales(body: any): { ok: true; host: string; month: string; salesCents: number; orders: number } | { ok: false; error: string } {
  const host = cleanStoreHost(body?.host);
  if (!host) return { ok: false, error: "Which store (its web address)?" };
  const month = String(body?.month ?? "");
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return { ok: false, error: "Month as YYYY-MM." };
  const usd = Number(body?.salesUsd);
  const orders = Number(body?.orders ?? 0);
  if (!Number.isFinite(usd) || usd < 0 || usd > 1_000_000) return { ok: false, error: "Sales in US$, 0 or more." };
  if (!Number.isInteger(orders) || orders < 0 || orders > 100_000) return { ok: false, error: "Orders as a whole number." };
  return { ok: true, host, month, salesCents: Math.round(usd * 100), orders };
}
