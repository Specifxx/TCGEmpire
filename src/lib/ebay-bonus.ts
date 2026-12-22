// THE EBAY PURCHASE BONUS (owner, 2026-12-22: "Build it"; DECISIONS.md, "The eBay purchase bonus"). An entrant who buys on eBay
// through our link while signed in gets EBAY_PURCHASE_POINTS tickets, once eBay's own Transaction Detail report shows the sale as
// approved and the return window has passed. Returned and cancelled orders get nothing; no money ever goes to a member.
//
// EBAY MUST APPROVE IT FIRST (EPN case 00460170): eBay Partner Network allows an incentive only with its written approval. Until then
// EBAY_BONUS_LIVE_FROM is null and the bonus exists for the reviewer's test account alone (lib/ebay-bonus-review.ts). Going live is
// one line: set the date EPN approved from, never earlier than the merge.
//
// PURE: no database, no fetch. Reading eBay's report: lib/ebay-bonus-report.ts. Server half: lib/ebay-bonus-server.ts. The browser half (ebay-bonus-tag.ts) is the same file on every site.
import type { GiveawaySite } from "./giveaway";

export const EBAY_BONUS_LIVE_FROM: string | null = null;

/** Tickets for one confirmed purchase, whatever it cost. */
export const EBAY_PURCHASE_POINTS = 50;
/** Most purchases that score in one giveaway, so buying can never outscore what free activity can (rule 2 of every giveaway). */
export const EBAY_MAX_PURCHASES = 10;
/** Days from the sale until it can count: eBay adjusts a sale for up to 30 days (its Transaction Detail Report guide). */
export const EBAY_HOLD_DAYS = 30;

export const ebayBonusLive = (now: Date = new Date()): boolean => !!EBAY_BONUS_LIVE_FROM && now.getTime() >= Date.parse(EBAY_BONUS_LIVE_FROM);

// ── The mark: "gw" + eight random letters and digits, one per account. It says nothing about the person: only our own private table
// (EbayBonusMember) can turn it back into an account.
const MARK = /(^|[-_])(gw[a-z0-9]{8})(?=[-_]|$)/;
export const isBonusMark = (s: unknown): s is string => typeof s === "string" && /^gw[a-z0-9]{8}$/.test(s);
export const bonusMarkIn = (tag: string): string | null => MARK.exec(tag.toLowerCase())?.[2] ?? null;
/** The tag without the mark: what the earnings dashboard groups by, so no report of ours lists sales by member. */
export const stripBonusMark = (tag: string): string => tag.replace(new RegExp(MARK.source, "gi"), "").replace(/^[-_]+/, "");

const SITE_OF_PREFIX: Record<string, GiveawaySite> = { rc: "rift", dex: "dex", mtg: "mtg", ygo: "ygo", oc: "op", op: "op", tcgprices: "tcgprices" };
/** The site whose link was clicked, from the tag's first segment. */
export const siteOfTag = (tag: string): GiveawaySite | null => SITE_OF_PREFIX[tag.trim().toLowerCase().split(/[-_]/)[0]] ?? null;

// ── What eBay says about one sale.
export type SaleStatus = "pending" | "approved" | "reversed";
export interface SaleRecord {
  id: string;
  tag: string;
  /** The day of the sale, YYYY-MM-DD. */
  day: string;
  updated: string;
  status: SaleStatus;
  /** The final quantity: 0 once the whole sale is returned or cancelled. */
  quantity: number;
}

/** The latest record of each sale: eBay adds a new record when a sale changes. At the same moment, a reversal wins. */
export function latestSales(rows: readonly SaleRecord[]): SaleRecord[] {
  const by = new Map<string, SaleRecord>();
  for (const r of rows) {
    const p = by.get(r.id);
    const d = p ? (Date.parse(r.updated) || 0) - (Date.parse(p.updated) || 0) : 1;
    if (d > 0 || (d === 0 && isGone(r))) by.set(r.id, r);
  }
  return [...by.values()];
}

const isGone = (r: Pick<SaleRecord, "status" | "quantity">) => r.status === "reversed" || r.quantity <= 0;

/** The first day a sale can count. */
export function countsFrom(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + EBAY_HOLD_DAYS * 86_400_000).toISOString().slice(0, 10);
}

export type PurchaseStatus = "pending" | "confirmed" | "returned";
/** What a sale is worth now: confirmed only when eBay approved it, it is not returned, and the return window has passed. */
export function judgeSale(r: Pick<SaleRecord, "status" | "quantity" | "day">, now: Date): PurchaseStatus {
  if (isGone(r)) return "returned";
  return r.status === "approved" && now.toISOString().slice(0, 10) >= countsFrom(r.day) ? "confirmed" : "pending";
}

export interface PurchaseRow {
  site: string;
  confirmedAt: Date | null;
  returnedAt: Date | null;
}
/**
 * Points in one round: purchases made through that site's links and CONFIRMED while it was open. A return before the close takes the
 * points away; one after the close changes nothing, so a finished draw can always be re-checked.
 */
export function purchasePoints(rows: readonly PurchaseRow[], g: { site: string; opensAt: string; closesAt: string }): number {
  const [from, to] = [Date.parse(g.opensAt), Date.parse(g.closesAt)];
  const n = rows.filter((r) => r.site === g.site && r.confirmedAt && r.confirmedAt.getTime() >= from && r.confirmedAt.getTime() <= to && (!r.returnedAt || r.returnedAt.getTime() > to)).length;
  return Math.min(EBAY_MAX_PURCHASES, n) * EBAY_PURCHASE_POINTS;
}

/** The rule as members read it (the giveaway's official rules once live, and the reviewer's page before). */
export const EBAY_BONUS_RULES: string[] = [
  `An entrant aged 18 or over who is signed in, has entered this giveaway and buys on eBay after following an eBay link on this site gets ${EBAY_PURCHASE_POINTS} points for each purchase, whatever the price, for up to ${EBAY_MAX_PURCHASES} purchases a giveaway.`,
  `The points arrive only once eBay's report to us shows the purchase as approved and at least ${EBAY_HOLD_DAYS} days have passed since it was made. They count in the giveaway that is open on this site on the day they arrive.`,
  "A purchase that is cancelled or returned gets nothing, and points already given for it are taken away while the giveaway is open.",
  "Points are only tickets in the draw. They have no cash value, can't be exchanged for anything, and no money, cashback or discount is ever paid to a member.",
  "No purchase is necessary. Every way of earning points for free stays open, and buying never gives more points than free activity can.",
  "We earn a commission from eBay on these purchases. To match a purchase to an account, the link carries a random code that means nothing to anyone else. We keep the date and status of the purchase, never what was bought or what it cost.",
  "eBay does not sponsor, endorse or run this giveaway.",
];
