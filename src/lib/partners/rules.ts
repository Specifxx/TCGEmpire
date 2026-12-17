// THE PARTNER PROGRAMME'S RULES (2026-12-17, owner: guide writers, bloggers and creators who rank
// for Riftbound, Pokémon, Magic and One Piece link to our sites with a tracked link, and we pay them
// "a little bit based on the amount of revenue that they're giving us"). DECISIONS.md "Partner programme".
//
// WHAT WE PAY FOR, AND WHY NOT A CUT OF EACH SALE. A partner is paid per verified SHOPPER: a visitor
// who arrived on the partner's ?via= link (within 30 days, same browser) and then opened at least one
// store, eBay, TCGplayer or Amazon link on one of our sites that day. One shopper per browser per
// partner per day. The rate per site is set at about 30% of what one shopper earns that site
// (SHOPPER_RATE_CENTS, measured from the 30 days to 8 Dec 2026: revenue per buy click by site × ~1.5
// clicks per shopper). Paying a percentage of each eBay, Amazon or TCGplayer commission was ruled out
// on 17 Dec: Amazon's Participation Requirements (§6(g), consideration for using Special Links) and
// Operating Agreement §12 come close to forbidding it, and eBay's Network Agreement calls a paid
// referrer an "Agent" that needs EPN's written approval. Paying from general revenue per engaged
// visitor is not computed from, or conditional on, any network's sale, so it is our own traffic cost,
// like an ad. It still tracks revenue: the rate is set from revenue per shopper and reviewed monthly.
//
// MONEY RULES. Pay only from money already earned: shoppers count after a 30-day hold (returns and
// reversals settle in that time), a payout is asked for by the partner once the cleared balance
// reaches MIN_PAYOUT_CENTS, and the owner pays by PayPal or Wise by hand. A new partner earns at most
// NEW_PARTNER_MONTHLY_CAP_CENTS a month for their first NEW_PARTNER_DAYS; later PARTNER_MONTHLY_CAP_CENTS.
// A month that looks automated (QUALITY rules) is held for review, never paid automatically.
//
// Pure: no database, no request. lib/partners/server.ts reads and writes the tables.

export const PARTNER_PARAM = "via";
export const CURRENCY = "AUD";
export const COOKIE_DAYS = 30;
export const HOLD_DAYS = 30;
export const MIN_PAYOUT_CENTS = 2_500;
export const NEW_PARTNER_DAYS = 60;
export const NEW_PARTNER_MONTHLY_CAP_CENTS = 10_000;
export const PARTNER_MONTHLY_CAP_CENTS = 50_000;

export type PartnerSiteKey = "rift" | "dex" | "mtg" | "op" | "tcgprices";

export interface PartnerSite {
  key: PartnerSiteKey;
  name: string;
  url: string;
  game: string;
  /** Older hosts still allowed as origins for the event beacon. */
  oldHosts?: string[];
}

export const PARTNER_SITES: readonly PartnerSite[] = [
  { key: "rift", name: "RiftCompare", url: "https://riftcompare.com", game: "Riftbound" },
  { key: "dex", name: "DexCompare", url: "https://dexcompare.io", game: "Pokémon", oldHosts: ["dexcompare.app"] },
  { key: "mtg", name: "MTG Compare", url: "https://mtgcompare.app", game: "Magic: The Gathering" },
  { key: "op", name: "OP Compare", url: "https://opcompare.app", game: "One Piece" },
  { key: "tcgprices", name: "TCG Prices", url: "https://tcgprices.app", game: "every TCG (sealed)" },
];

/**
 * A$ cents paid per verified shopper, by site. About 30% of what a shopper earned each site in the
 * 30 days to 8 Dec 2026 (per buy click: Rift ~A$0.19, Dex ~0.17, MTG ~0.10, OP ~0.03, TCG Prices ~0.03;
 * ~1.5 buy clicks per shopper). Change only with a fresh read of revenue per shopper, and say so in DECISIONS.
 */
export const SHOPPER_RATE_CENTS: Record<PartnerSiteKey, number> = { rift: 8, dex: 7, mtg: 4, op: 2, tcgprices: 2 };

export function partnerSite(key: string): PartnerSite | null {
  return PARTNER_SITES.find((s) => s.key === key) ?? null;
}

const hostOf = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

/** The partner site an Origin header belongs to (exact host, www allowed), or null. Localhost allowed outside production. */
export function siteForOrigin(origin: string | null | undefined, prod = process.env.NODE_ENV === "production"): PartnerSite | null {
  if (!origin) return null;
  const host = hostOf(origin);
  if (!host) return null;
  if (!prod && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return PARTNER_SITES[0];
  return PARTNER_SITES.find((s) => hostOf(s.url) === host || (s.oldHosts ?? []).includes(host)) ?? null;
}

const RESERVED = new Set(["admin", "rift", "riftcompare", "dex", "dexcompare", "mtg", "mtgcompare", "op", "opcompare", "tcgprices", "compare", "compareempire", "ebay", "amazon", "tcgplayer", "fetch", "paidad", "test", "null", "undefined", "partner", "partners", "official", "support"]);

/** Lower-case code, 3-20 letters/digits/hyphens, starting with a letter; null when it is not one. */
export function normalisePartnerCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const c = raw.trim().toLowerCase();
  if (!/^[a-z][a-z0-9-]{2,19}$/.test(c) || /--|-$/.test(c)) return null;
  return c;
}

export const isReservedCode = (code: string) => RESERVED.has(code) || RESERVED.has(code.replace(/-/g, ""));

/** "pt" + the first six letters/digits: the segment added to their visitors' affiliate sub-ids. */
export function partnerMarker(code: string): string {
  return `pt${code.replace(/[^a-z0-9]/g, "").slice(0, 6)}`;
}

/** A code made from a name: "Nerd Snack!" -> "nerdsnack". Null when nothing usable is left. */
export function suggestCode(name: string): string | null {
  const c = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "").slice(0, 16);
  const withLetter = /^[a-z]/.test(c) ? c : `p${c}`;
  return normalisePartnerCode(withLetter);
}

/** A link on one of our sites with the partner's code added (any path; other query kept). Null for a foreign URL. */
export function partnerLink(url: string, code: string): string | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  if (!siteForOrigin(u.origin, true)) return null;
  u.protocol = "https:";
  u.searchParams.set(PARTNER_PARAM, code);
  return u.toString();
}

export const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|discord|telegram|headless|lighthouse|python|curl|wget|httpclient|okhttp|go-http|java\//i;
export const looksLikeBot = (ua: string | null | undefined) => !ua || ua.length < 20 || BOT_UA.test(ua);

export interface DayStat {
  day: string;
  site: string;
  visits: number;
  fromSite: number;
  shoppers: number;
}

export const monthOf = (day: string) => day.slice(0, 7);

export function addDaysIso(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Cents a day's row earned before caps. */
export const rowCents = (r: Pick<DayStat, "site" | "shoppers">) => (SHOPPER_RATE_CENTS[r.site as PartnerSiteKey] ?? 0) * Math.max(0, r.shoppers);

export interface MonthLine {
  month: string;
  visits: number;
  shoppers: number;
  fromSite: number;
  /** Earned before the cap. */
  grossCents: number;
  /** After the month's cap. */
  earnedCents: number;
  /** Earned on days past the hold (clearable), after the cap. */
  clearedCents: number;
  capCents: number;
  quality: QualityVerdict;
}

export interface QualityVerdict {
  ok: boolean;
  reason: string | null;
}

/**
 * Pure: does a month of a partner's traffic look like real readers? Automated or bought clicks show
 * up as many visits with almost no shoppers, or nearly every visit "shopping". Small months pass.
 */
export function qualityFor(visits: number, shoppers: number): QualityVerdict {
  if (visits < 100) return { ok: true, reason: null };
  const r = shoppers / visits;
  if (r > 0.7) return { ok: false, reason: `${Math.round(r * 100)}% of visits opened a store link; real readers are usually 10-40%. Held for a manual check.` };
  if (visits >= 1_000 && r < 0.01) return { ok: false, reason: "Over 1,000 visits but almost no shoppers. Held for a manual check." };
  return { ok: true, reason: null };
}

/** The month's cap for a partner who joined on `joined` (YYYY-MM-DD). */
export function capFor(month: string, joined: string): number {
  const newUntil = addDaysIso(joined, NEW_PARTNER_DAYS);
  return `${month}-01` < newUntil ? NEW_PARTNER_MONTHLY_CAP_CENTS : PARTNER_MONTHLY_CAP_CENTS;
}

/** Pure: monthly lines, newest first. `today` is YYYY-MM-DD (UTC). Days after `today - HOLD_DAYS` are not cleared yet. */
export function monthLines(rows: readonly DayStat[], joined: string, today: string): MonthLine[] {
  const clearBy = addDaysIso(today, -HOLD_DAYS);
  const by = new Map<string, { visits: number; shoppers: number; fromSite: number; gross: number; clearedGross: number }>();
  for (const r of rows) {
    const m = monthOf(r.day);
    const cur = by.get(m) ?? { visits: 0, shoppers: 0, fromSite: 0, gross: 0, clearedGross: 0 };
    const c = rowCents(r);
    cur.visits += r.visits;
    cur.shoppers += r.shoppers;
    cur.fromSite += r.fromSite;
    cur.gross += c;
    if (r.day <= clearBy) cur.clearedGross += c;
    by.set(m, cur);
  }
  return [...by.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, v]) => {
      const capCents = capFor(month, joined);
      const quality = qualityFor(v.visits, v.shoppers);
      const earnedCents = Math.min(v.gross, capCents);
      const clearedCents = quality.ok ? Math.min(v.clearedGross, capCents) : 0;
      return { month, visits: v.visits, shoppers: v.shoppers, fromSite: v.fromSite, grossCents: v.gross, earnedCents, clearedCents, capCents, quality };
    });
}

export interface PayoutLike {
  amountCents: number;
  status: string;
}

export interface Balance {
  earnedCents: number;
  clearedCents: number;
  /** Already paid out. */
  paidCents: number;
  /** Asked for, not paid yet. */
  requestedCents: number;
  /** Cleared and not yet paid or asked for: what they can ask for now. */
  availableCents: number;
  canRequest: boolean;
}

/** Pure: the partner's balance from their month lines and payouts. */
export function balanceFor(lines: readonly MonthLine[], payouts: readonly PayoutLike[], active = true): Balance {
  const earnedCents = lines.reduce((s, l) => s + l.earnedCents, 0);
  const clearedCents = lines.reduce((s, l) => s + l.clearedCents, 0);
  const paidCents = payouts.filter((p) => p.status === "paid").reduce((s, p) => s + p.amountCents, 0);
  const requestedCents = payouts.filter((p) => p.status === "requested").reduce((s, p) => s + p.amountCents, 0);
  const availableCents = Math.max(0, clearedCents - paidCents - requestedCents);
  return { earnedCents, clearedCents, paidCents, requestedCents, availableCents, canRequest: active && requestedCents === 0 && availableCents >= MIN_PAYOUT_CENTS };
}

export function formatAud(cents: number): string {
  return `A$${(cents / 100).toFixed(2)}`;
}

/**
 * One home or phone on IPv6 holds a whole /64 and changes the rest of its address at will, so each new address would count as a new
 * visitor and a new paid shopper (Fable audit, 2026-12-17). An IPv6 address is cut to its first four groups; IPv4 is kept whole.
 */
export function visitorNet(ip: string): string {
  const v = ip.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  if (!v.includes(":")) return v;
  const mapped = /^(?:0*:)*:?ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
  if (mapped) return mapped[1];
  const [head, tail] = v.split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const groups = v.includes("::") ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}
