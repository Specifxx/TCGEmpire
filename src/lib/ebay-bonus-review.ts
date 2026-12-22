import { scryptSync, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { EBAY_REVIEW_EMAIL } from "@/lib/admin-emails";
import { applySales, ebayMarkFor } from "@/lib/ebay-bonus-server";
import { EBAY_HOLD_DAYS, type SaleStatus } from "@/lib/ebay-bonus";
import { giveawayFor, giveawayState, type GiveawaySite } from "@/lib/giveaway";

// THE EBAY REVIEWER'S TEST ACCOUNT (2026-12-22, EPN case 00460170: "develop the proposed functionality and make it available for
// testing ... share the test credentials"). One ordinary account, no admin rights, left out of every draw, leaderboard and count
// (lib/admin-emails.ts isGiveawayTeamEmail). It signs in with a user name and password at /giveaway/review, the only password sign-in
// we have. The password is 22 random characters and lives in the owner's mail to EPN; only its salted hash is here.
// To close it: let REVIEW_UNTIL pass or set it to a past date.
//
// A real purchase takes over 30 days to count, so the reviewer can also report SIMULATED purchases. They run through the very code
// eBay's report does (applySales), from made-up report rows; only the rows are invented, and only for this account.
export const REVIEW_USER = "epn-reviewer";
export const REVIEW_UNTIL = "2027-04-01T00:00:00Z";
const REVIEW_HASH = "3f7e95fa228548381d7c7eba5cf7a888:4dba021725fbf0b7108bcbdfa6a70e723a9fd0c0427eb6204634289710ceb8a8";

export const reviewOpen = (now: Date = new Date()): boolean => now.getTime() < Date.parse(REVIEW_UNTIL);

export function reviewPasswordOk(user: unknown, password: unknown): boolean {
  if (typeof user !== "string" || typeof password !== "string" || password.length > 100) return false;
  const [salt, hash] = REVIEW_HASH.split(":");
  const same = timingSafeEqual(scryptSync(password, salt, 32), Buffer.from(hash, "hex"));
  return same && user.trim().toLowerCase() === REVIEW_USER && reviewOpen();
}

/** The reviewer's account, made on the first sign-in. */
export async function reviewAccount(): Promise<{ id: string; email: string }> {
  return prisma.user.upsert({
    where: { email: EBAY_REVIEW_EMAIL },
    create: { email: EBAY_REVIEW_EMAIL, displayName: "eBay Reviewer", emailVerified: new Date(), signupSource: "ebay-review" },
    update: {},
    select: { id: true, email: true },
  });
}

/** The sites whose giveaway is open now, for the reviewer to try. */
export function reviewSites(now: Date = new Date()): GiveawaySite[] {
  return (["rift", "dex", "mtg"] as GiveawaySite[]).filter((s) => {
    const g = giveawayFor(s, now);
    return !!g && giveawayState(g, now) === "open";
  });
}

const PREFIX: Partial<Record<GiveawaySite, string>> = { rift: "rc", dex: "dex", mtg: "mtg" };
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
export type ReviewStep = "purchase" | "approve" | "return";

/** Feeds one made-up report row for the reviewer's newest simulated purchase on a site (or a new one) through applySales. */
export async function simulateSale(userId: string, site: GiveawaySite, step: ReviewStep): Promise<string | null> {
  const now = new Date();
  const mark = await ebayMarkFor(userId);
  const last = await prisma.ebayBonusPurchase.findFirst({
    where: { userId, site, txnId: { startsWith: "test-" }, returnedAt: null, ...(step === "approve" ? { confirmedAt: null } : {}) },
    orderBy: { createdAt: "desc" },
  });
  if (step !== "purchase" && !last) return "Simulate a purchase first.";
  const status: SaleStatus = step === "purchase" ? "pending" : step === "approve" ? "approved" : "reversed";
  // "31 days later": the sale is moved back instead of the clock forward, so the points land in the giveaway that is open now.
  const day = step === "approve" ? isoDay(now.getTime() - (EBAY_HOLD_DAYS + 1) * 86_400_000) : (last && step === "return" ? last.day : isoDay(now.getTime()));
  await applySales([{ id: step === "purchase" ? `test-${now.getTime()}` : last!.txnId, tag: `${PREFIX[site]}-us-giveaway_bonus-${mark}`, day, updated: now.toISOString(), status, quantity: step === "return" ? 0 : 1 }], { now });
  return null;
}

export async function clearSimulated(userId: string): Promise<void> {
  await prisma.ebayBonusPurchase.deleteMany({ where: { userId, txnId: { startsWith: "test-" } } });
}
