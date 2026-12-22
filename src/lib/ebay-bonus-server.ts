import { randomInt } from "node:crypto";
import { prisma } from "@/lib/db";
import { EBAY_REVIEW_EMAIL } from "@/lib/admin-emails";
import { basic, getJson } from "@/lib/earnings/sources";
import { reportRecords } from "@/lib/earnings/core";
import {
  bonusMarkIn,
  countsFrom,
  EBAY_HOLD_DAYS,
  EBAY_MAX_PURCHASES,
  EBAY_PURCHASE_POINTS,
  ebayBonusLive,
  judgeSale,
  latestSales,
  purchasePoints,
  siteOfTag,
  type PurchaseStatus,
  type SaleRecord,
} from "@/lib/ebay-bonus";
import { saleRecord } from "@/lib/ebay-bonus-report";
import { giveawayState, type Giveaway } from "@/lib/giveaway";

// Server half of the eBay purchase bonus (rules: lib/ebay-bonus.ts). Read per request by lib/giveaway-server.ts for a signed-in
// entrant, and written by syncEbayBonus from /api/cron/giveaway-draw every six hours. Never from a public page.

export const isEbayReviewer = (email: string | null | undefined): boolean => (email ?? "").toLowerCase() === EBAY_REVIEW_EMAIL;

/** Who the bonus is on for: everyone once eBay has approved it, only the reviewer's test account before. */
export const ebayBonusOn = (email: string | null | undefined, now: Date = new Date()): boolean => ebayBonusLive(now) || isEbayReviewer(email);

export interface MyEbayBonus {
  points: number;
  max: number;
  holdDays: number;
  /** The account's mark for its eBay links, until the round closes; null until it has entered an open round. */
  mark: string | null;
  until: string;
  /** Shown only to the eBay reviewer: the bonus is not public yet. */
  preview: boolean;
  purchases: { day: string; status: PurchaseStatus; countsFrom: string }[];
}

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
/** The account's mark, made on first use. */
export async function ebayMarkFor(userId: string): Promise<string> {
  for (let i = 0; i < 4; i++) {
    const had = await prisma.ebayBonusMember.findUnique({ where: { userId }, select: { mark: true } });
    if (had) return had.mark;
    const mark = `gw${Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;
    try {
      return (await prisma.ebayBonusMember.create({ data: { userId, mark }, select: { mark: true } })).mark;
    } catch (e) {
      if ((e as { code?: string })?.code !== "P2002") throw e;
    }
  }
  throw new Error("no free eBay bonus mark");
}

export async function myEbayBonus(g: Giveaway, user: { id: string; email: string }, entered: boolean): Promise<MyEbayBonus | null> {
  if (!ebayBonusOn(user.email)) return null;
  const rows = await prisma.ebayBonusPurchase.findMany({
    where: { userId: user.id, site: g.site },
    select: { day: true, status: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return {
    points: EBAY_PURCHASE_POINTS,
    max: EBAY_MAX_PURCHASES,
    holdDays: EBAY_HOLD_DAYS,
    mark: entered && giveawayState(g, new Date()) === "open" ? await ebayMarkFor(user.id) : null,
    until: g.closesAt,
    preview: !ebayBonusLive(),
    purchases: rows.map((r) => ({ day: r.day, status: r.status as PurchaseStatus, countsFrom: countsFrom(r.day) })),
  };
}

/**
 * Each account's purchase points in a round. While the bonus is off nothing is read unless the reviewer is among them. A failed read
 * throws: a partial list would silently change a draw.
 */
export async function purchasePointsFor(g: Giveaway | null, users: { id: string; email: string }[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const ids = users.filter((u) => ebayBonusOn(u.email)).map((u) => u.id);
  if (!g || ids.length === 0) return out;
  const rows = await prisma.ebayBonusPurchase.findMany({
    where: { userId: { in: ids }, site: g.site, confirmedAt: { gte: new Date(g.opensAt), lte: new Date(g.closesAt) } },
    select: { userId: true, site: true, confirmedAt: true, returnedAt: true },
  });
  const by = new Map<string, typeof rows>();
  for (const r of rows) by.set(r.userId, [...(by.get(r.userId) ?? []), r]);
  for (const [id, mine] of by) out.set(id, purchasePoints(mine, g));
  return out;
}

export interface EbaySync {
  /** Sales in the report that carry a member's mark. */
  sales: number;
  added: number;
  confirmed: number;
  returned: number;
}

/** Writes what eBay's records say. Safe to run any number of times: one row per eBay transaction, confirmed and returned once each. */
export async function applySales(records: readonly SaleRecord[], { now = new Date(), dryRun = false }: { now?: Date; dryRun?: boolean } = {}): Promise<EbaySync> {
  const out: EbaySync = { sales: 0, added: 0, confirmed: 0, returned: 0 };
  const sales = latestSales(records);
  if (sales.length === 0) return out;
  const [members, had] = await Promise.all([
    prisma.ebayBonusMember.findMany({ where: { mark: { in: sales.map((s) => bonusMarkIn(s.tag)!) } }, select: { userId: true, mark: true } }),
    prisma.ebayBonusPurchase.findMany({ where: { txnId: { in: sales.map((s) => s.id) } } }),
  ]);
  const emails = new Map((await prisma.user.findMany({ where: { id: { in: members.map((m) => m.userId) } }, select: { id: true, email: true } })).map((u) => [u.id, u.email]));
  const owner = new Map(members.map((m) => [m.mark, m.userId]));
  const rows = new Map(had.map((r) => [r.txnId, r]));
  for (const s of sales) {
    const userId = owner.get(bonusMarkIn(s.tag)!);
    const site = siteOfTag(s.tag);
    // An account deleted since, a mark nobody holds, or a site with no giveaways: nothing to give.
    if (!userId || !site || !ebayBonusOn(emails.get(userId), now)) continue;
    out.sales++;
    const row = rows.get(s.id);
    // Returned is final, and a confirmed purchase only ever changes by being returned.
    if (row?.returnedAt) continue;
    const status = judgeSale(s, now);
    if (row && (row.status === status || (row.confirmedAt && status === "pending"))) continue;
    if (!row) out.added++;
    if (status === "confirmed") out.confirmed++;
    if (status === "returned") out.returned++;
    if (dryRun) continue;
    const change = { status, day: s.day, ...(status === "confirmed" ? { confirmedAt: now } : {}), ...(status === "returned" ? { returnedAt: now } : {}) };
    await prisma.ebayBonusPurchase.upsert({ where: { txnId: s.id }, create: { txnId: s.id, userId, site, ...change }, update: change });
  }
  return out;
}

/** How far back each run reads: the return window, a month for eBay to approve the sale, and slack for a stopped job. */
const LOOKBACK_DAYS = 100;
const REPORTS = ["ebay_partner_transaction_detail", "ebay_partner_transaction_detail_v2"];
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Reads eBay's Transaction Detail report and updates every member's purchases. Throws when the report can't be read in full. */
export async function syncEbayBonus({ dryRun = false, now = new Date() }: { dryRun?: boolean; now?: Date } = {}): Promise<EbaySync | { skipped: string }> {
  const oldest = await prisma.ebayBonusMember.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } });
  if (!oldest) return { skipped: "nobody has a marked link yet" };
  const sid = process.env.EPN_ACCOUNT_SID;
  const token = process.env.EPN_AUTH_TOKEN;
  if (!sid || !token) throw new Error("EPN_ACCOUNT_SID and EPN_AUTH_TOKEN are not set");
  const headers = { Authorization: basic(sid, token), Accept: "application/json" };
  const DAY = 86_400_000;
  // No marked sale can be older than the first mark (a day's slack for eBay's time zone).
  const start = Math.max(now.getTime() - LOOKBACK_DAYS * DAY, oldest.createdAt.getTime() - DAY);
  const read = async (report: string): Promise<SaleRecord[]> => {
    const out: SaleRecord[] = [];
    for (let from = start; from <= now.getTime(); from += 31 * DAY) {
      const to = Math.min(from + 30 * DAY, now.getTime());
      let url: string | null = `https://api.partner.ebay.com/Mediapartners/${encodeURIComponent(sid)}/Reports/${report}.json?STATUS=APPROVED&STATUS=PENDING&STATUS=REVERSED&CHECKOUT_SITE=0&CAMPAIGN_ID=0&START_DATE=${isoDay(from)}&END_DATE=${isoDay(to)}`;
      for (let page = 0; url; page++) {
        if (page >= 40) throw new Error("eBay's report has more pages than expected");
        const json = (await getJson(url, { headers })) as { "@nextpageuri"?: string } | null;
        for (const r of reportRecords(json)) {
          const s = saleRecord(r);
          if (s) out.push(s);
        }
        const next: string | undefined = json?.["@nextpageuri"];
        url = next ? `https://api.partner.ebay.com${next}` : null;
      }
    }
    return out;
  };
  let last: unknown;
  for (const report of REPORTS) {
    let records: SaleRecord[];
    try {
      records = await read(report);
    } catch (e) {
      last = e;
      continue;
    }
    return applySales(records, { now, dryRun });
  }
  throw last;
}
