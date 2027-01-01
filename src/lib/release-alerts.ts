// "Tell me when this set lands" — the set-level release alert (2026-09-26).
//
// Signed up on every Radiance post, /radiance-preorders and every Radiance card
// page (components/ReleaseAlertSignup); since 2026-10-25 also on
// /legacy-preorders and any coming-soon /sets/<slug> with no cards yet (source
// "set"). Nothing here names a set. Stored in SetReleaseAlert — a new alert
// TYPE, deliberately not a PriceAlert (see the schema comment). At most TWO
// emails per address and set, ever:
//
//  1. SINGLES — once singles of the set have a store price in the subscriber's
//     market. A card-page signup (scope = that card's id) waits for THAT card;
//     a set-wide one for any single of the set. Prices are the importer's
//     per-market cheapest-price columns (the card tiles' figure), read once per
//     run for the whole set.
//  2. RESTOCK — once a pre-order product of the set that every tracked store
//     showed SOLD OUT (lib/sealed-offers soldOutEverywhere, fresh reads only)
//     has an open offer again. Only while the set is still unreleased. The
//     "was sold out" memory is a Counter row per product and market, written
//     only when that state flips.
//
//  3. LAUNCH STOCK (scope "msrp", 2026-12-21, launch fortnight) — a SEPARATE
//     signup ("tell me when it's in stock under MSRP") with exactly ONE email:
//     after the street date, once a real store has one of the set's sealed
//     products in stock at or under its published MSRP in the subscriber's
//     market (lib/msrp.ts, the set's own prices first). In a market with no
//     published MSRP for the set the email says so and fires on the first
//     booster box in stock instead. An "msrp" row never gets the singles or
//     restock emails, and the other rows never get this one. Rows stop being
//     read MSRP_ALERT_WINDOW_DAYS after release, told or not.
//
// Honest by construction: every email states a fact true at send time (a count
// of priced singles, the named card's price, the named product back in stock)
// and never a prediction. Sends are capped per run (RELEASE_ALERT_SEND_CAP) on
// the shared transactional quota; the rest go out on the next run, twice a day.

import { SITE_URL } from "./site";
import { COUNTRIES, type Country } from "./country";
import { formatMoney } from "./format";

export const RELEASE_ALERT_SEND_CAP = 40;

export type ReleaseAlertSource = "article" | "preorders" | "card" | "card_unlisted" | "set" | "launch_board" | "home" | "gallery" | "pack_sim" | "article_top";
export const RELEASE_ALERT_SOURCES: readonly ReleaseAlertSource[] = ["article", "preorders", "card", "card_unlisted", "set", "launch_board", "home", "gallery", "pack_sim", "article_top"];

/** The scope of a "tell me when it's in stock under MSRP" row. */
export const MSRP_SCOPE = "msrp";
/** How long after the street date an MSRP row is still read (and its signup still open). */
export const MSRP_ALERT_WINDOW_DAYS = 45;

export interface ReleaseAlertRow {
  id: string;
  email: string;
  scope: string; // "set" or a Card.id
  market: string;
  unsubToken: string;
  singlesNotifiedAt: Date | null;
  restockNotifiedAt: Date | null;
}

export interface SinglesFacts {
  /** Singles of the set with a store price, per market. */
  pricedCount: Partial<Record<Country, number>>;
  /** Card id → { name, href, price per market } for card-scoped rows. */
  cards: Record<string, { name: string; href: string; price: Partial<Record<Country, number | null>> }>;
}

export interface SinglesNotice {
  kind: "singles";
  market: Country;
  pricedCount: number;
  /** Set when a card-page signup's own card is now priced. */
  card: { name: string; href: string; priceCents: number } | null;
}

export interface RestockNotice {
  kind: "restock";
  market: Country;
  products: string[];
}

/** One sealed product of the set in one market, as the launch-stock check reads it. */
export interface LaunchProduct {
  name: string;
  productType: string;
  /** Cheapest OPEN real-store price, or null when no store has it. */
  priceCents: number | null;
  storeName: string | null;
  /** The set's published MSRP for this product here, or null. */
  msrpCents: number | null;
}

export interface MsrpNotice {
  kind: "msrp";
  market: Country;
  /** "msrp": at or under a published MSRP. "instock": no MSRP is published here; first box in stock. */
  basis: "msrp" | "instock";
  products: { name: string; priceCents: number; msrpCents: number | null; storeName: string | null }[];
}

/**
 * The launch-stock fact for one market, or null when it isn't true yet. Pure.
 * With any published MSRP in this market: the products in stock at or under it
 * (2% tolerance, as lib/msrp.ts isAtMsrp). With none: the booster boxes in stock.
 */
export function launchStockFact(market: Country, products: LaunchProduct[]): MsrpNotice | null {
  const anyMsrp = products.some((p) => p.msrpCents != null);
  const hits = anyMsrp
    ? products.filter((p) => p.priceCents != null && p.msrpCents != null && p.priceCents <= Math.round(p.msrpCents * 1.02))
    : products.filter((p) => p.priceCents != null && p.productType === "Booster Box");
  if (!hits.length) return null;
  return {
    kind: "msrp",
    market,
    basis: anyMsrp ? "msrp" : "instock",
    products: hits
      .sort((a, b) => (a.priceCents ?? 0) - (b.priceCents ?? 0))
      .map((p) => ({ name: p.name, priceCents: p.priceCents!, msrpCents: p.msrpCents, storeName: p.storeName })),
  };
}

/** Is an MSRP signup open for a set released on `releasedOn` (ISO day), at `now`? Pure. */
export function msrpSignupOpen(set: { comingSoon?: boolean; releasedOn?: string }, now: number = Date.now()): boolean {
  if (!set.releasedOn) return !!set.comingSoon;
  const release = Date.parse(`${set.releasedOn}T00:00:00Z`);
  if (!Number.isFinite(release)) return !!set.comingSoon;
  return now < release + MSRP_ALERT_WINDOW_DAYS * 86_400_000;
}

const asCountry = (m: string): Country => (m in COUNTRIES ? (m as Country) : "US");

/** Which untold rows the singles fact now covers, one notice per row. Pure. */
export function singlesNotices(rows: ReleaseAlertRow[], facts: SinglesFacts): Map<string, SinglesNotice> {
  const out = new Map<string, SinglesNotice>();
  for (const r of rows) {
    if (r.singlesNotifiedAt) continue;
    const market = asCountry(r.market);
    const pricedCount = facts.pricedCount[market] ?? 0;
    if (r.scope === "set") {
      if (pricedCount > 0) out.set(r.id, { kind: "singles", market, pricedCount, card: null });
      continue;
    }
    const c = facts.cards[r.scope];
    const price = c?.price[market];
    if (c && price != null) out.set(r.id, { kind: "singles", market, pricedCount, card: { name: c.name, href: c.href, priceCents: price } });
  }
  return out;
}

export type OfferState = "soldout" | "open" | "other";

/**
 * Restock transitions for one market. `prevSoldOut` holds the product keys the
 * last run saw sold out everywhere. Returns the products that restocked (were
 * sold out, now open), and the Counter keys to set and to clear. Pure.
 */
export function restockTransitions(
  products: { key: string; state: OfferState }[],
  prevSoldOut: ReadonlySet<string>,
): { restocked: string[]; markSoldOut: string[]; clear: string[] } {
  const restocked: string[] = [];
  const markSoldOut: string[] = [];
  const clear: string[] = [];
  for (const p of products) {
    if (p.state === "soldout" && !prevSoldOut.has(p.key)) markSoldOut.push(p.key);
    if (p.state === "open" && prevSoldOut.has(p.key)) {
      restocked.push(p.key);
      clear.push(p.key);
    }
  }
  return { restocked, markSoldOut, clear };
}

/** One email per ADDRESS per event, even when an address has several rows (set + cards). */
export function groupByEmail<T extends { email: string }>(rows: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) m.set(r.email, [...(m.get(r.email) ?? []), r]);
  return m;
}

export const releaseCounterKey = (setCode: string, market: Country, groupKey: string) =>
  `release-soldout:${setCode}:${market}:${groupKey}`;

// ── Email ────────────────────────────────────────────────────────────────────

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function releaseStopUrl(token: string): string {
  return `${SITE_URL}/alerts/release?token=${encodeURIComponent(token)}`;
}
export function releaseOneClickUrl(token: string): string {
  return `${SITE_URL}/api/alerts/release/unsubscribe?token=${encodeURIComponent(token)}`;
}

export interface BuiltReleaseEmail {
  subject: string;
  heading: string;
  lines: string[]; // plain sentences, already true
  cta: { label: string; url: string };
}

export function buildReleaseEmail(
  setName: string,
  setPath: string,
  notices: (SinglesNotice | RestockNotice | MsrpNotice)[],
  /** The set's pre-order page (its release-calendar row's preordersHref); the
   *  set page when it has none. Was hard-coded to Radiance's pre-order page,
   *  which would have sent a Legacy restock email there. */
  preordersPath: string = setPath,
): BuiltReleaseEmail {
  const singles = notices.find((n): n is SinglesNotice => n.kind === "singles");
  const restock = notices.find((n): n is RestockNotice => n.kind === "restock");
  const msrp = notices.find((n): n is MsrpNotice => n.kind === "msrp");
  if (msrp) return buildMsrpEmail(setName, setPath, msrp, preordersPath);
  const lines: string[] = [];
  if (singles) {
    const place = COUNTRIES[singles.market].place;
    if (singles.card) {
      lines.push(
        `${singles.card.name} now has a store price in ${place}: ${formatMoney(singles.card.priceCents, COUNTRIES[singles.market].currency)} is the cheapest we track right now.`,
      );
    }
    if (singles.pricedCount > 0) {
      lines.push(
        `${singles.pricedCount} ${setName} single${singles.pricedCount === 1 ? " has" : "s have"} a store price in ${place} so far.`,
      );
    }
  }
  if (restock) {
    const names = restock.products.slice(0, 5);
    lines.push(
      `Back in stock for pre-order in ${COUNTRIES[restock.market].place}: ${names.join(", ")}${restock.products.length > names.length ? ` and ${restock.products.length - names.length} more` : ""}.`,
    );
  }
  const subject = singles?.card
    ? `${singles.card.name} is listed`
    : singles
      ? `${setName} singles have store prices`
      : `${setName} pre-orders are back in stock`;
  const cta = singles?.card
    ? { label: `Compare ${singles.card.name} prices`, url: `${SITE_URL}${singles.card.href}` }
    : restock && !singles
      ? { label: `See ${setName} pre-orders`, url: `${SITE_URL}${preordersPath}` }
      : { label: `See ${setName} prices`, url: `${SITE_URL}${setPath}` };
  return { subject, heading: subject, lines, cta };
}

/** The one launch-stock email (scope "msrp"). Every line is a fact at send time. */
export function buildMsrpEmail(setName: string, setPath: string, n: MsrpNotice, boardPath: string = setPath): BuiltReleaseEmail {
  const { place, currency } = COUNTRIES[n.market];
  const money = (c: number) => formatMoney(c, currency);
  const lines = n.products.slice(0, 5).map((p) =>
    n.basis === "msrp" && p.msrpCents != null
      ? `${p.name}: ${money(p.priceCents)}${p.storeName ? ` at ${p.storeName}` : ""}, in stock now (MSRP ${money(p.msrpCents)}).`
      : `${p.name}: ${money(p.priceCents)}${p.storeName ? ` at ${p.storeName}` : ""}, in stock now.`,
  );
  if (n.basis === "instock") {
    lines.push(`No list price for ${setName} has been published in ${place}, so this is the first box in stock, not an MSRP check.`);
  }
  lines.push("Prices are the stores' own and change fast at launch: check the price at checkout.");
  const subject =
    n.basis === "msrp" ? `${setName} is in stock at MSRP in ${place}` : `${setName} booster boxes are in stock in ${place}`;
  return { subject, heading: subject, lines, cta: { label: `See every ${setName} store`, url: `${SITE_URL}${boardPath}` } };
}

export function renderReleaseEmailHtml(e: BuiltReleaseEmail, token: string, shell: (h: string, inner: string, footer: string, pre?: string) => string): string {
  const inner =
    e.lines.map((l) => `<tr><td style="padding:6px 32px;font-size:15px;line-height:1.55;color:#d6dbe3">${esc(l)}</td></tr>`).join("") +
    `<tr><td style="padding:14px 32px 8px"><a href="${esc(e.cta.url)}" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-size:15px;font-weight:700;text-decoration:none;padding:10px 18px;border-radius:10px">${esc(e.cta.label)}</a></td></tr>`;
  const footer = `<tr><td style="padding:18px 32px 26px;font-size:12px;line-height:1.5;color:#7d8796">You asked us to email you about this release. This alert sends at most two emails. <a href="${esc(releaseStopUrl(token))}" style="color:#9aa4b2">Unsubscribe</a></td></tr>`;
  return shell(esc(e.heading), inner, footer, e.lines[0]);
}

export function renderReleaseEmailText(e: BuiltReleaseEmail, token: string): string {
  return [e.heading, "", ...e.lines, "", `${e.cta.label}: ${e.cta.url}`, "", `Unsubscribe: ${releaseStopUrl(token)}`].join("\n");
}
