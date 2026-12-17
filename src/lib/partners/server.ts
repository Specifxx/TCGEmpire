// The partner programme's server half: reads and writes the Partner* tables (prisma/schema.prisma).
// Rules and money maths are in ./rules.ts. Called only from /api/partners/* routes, the partner
// dashboard page (its own row, by its private token) and /admin/partners. Every table is private.
import { createHash, createHmac, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { authSecret } from "@/lib/auth-secret";
import {
  COOKIE_DAYS,
  addDaysIso,
  balanceFor,
  isReservedCode,
  monthLines,
  normalisePartnerCode,
  partnerMarker,
  suggestCode,
  type DayStat,
  type PartnerSiteKey,
  visitorNet,
} from "./rules";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(24).toString("base64url");
export const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);

/** HMAC of the visitor's network with the server secret and the partner's code: the IP itself is never stored. */
export function visitorHash(ip: string, code: string): string {
  return createHmac("sha256", Buffer.from(authSecret())).update(`partner:${code}:${visitorNet(ip)}`).digest("hex").slice(0, 24);
}

export interface SignupInput {
  name: string;
  email: string;
  siteUrl: string;
  platform: string;
  games?: string;
  payoutMethod: "paypal" | "wise";
  payoutEmail: string;
  code?: string;
}

export type SignupResult = { ok: true; code: string; token: string; id: string } | { ok: false; error: string };

async function codeFree(code: string): Promise<boolean> {
  if (isReservedCode(code)) return false;
  const hit = await prisma.partner.findFirst({ where: { OR: [{ code }, { marker: partnerMarker(code) }] }, select: { id: true } });
  return !hit;
}

/** Make a partner. Their own code if it is free, else one made from their name with a number. */
export async function createPartner(input: SignupInput): Promise<SignupResult> {
  const wanted = input.code ? normalisePartnerCode(input.code) : null;
  if (input.code && !wanted) return { ok: false, error: "Codes are 3-20 letters, digits or hyphens, starting with a letter." };
  const existing = await prisma.partner.count({ where: { email: input.email } });
  if (existing >= 3) return { ok: false, error: "This email already has partner links. Use the link in your welcome email, or ask us for a new one." };
  let code: string | null = null;
  if (wanted) {
    if (!(await codeFree(wanted))) return { ok: false, error: `The code "${wanted}" is taken (its first six letters must be unique). Try another.` };
    code = wanted;
  } else {
    const base = suggestCode(input.name) ?? "partner";
    for (let i = 0; i < 30 && !code; i++) {
      // Vary the first six characters so the marker is unique too.
      const cand = normalisePartnerCode(i === 0 ? base : `${base.slice(0, 4)}${String(10 + Math.floor(Math.random() * 89))}${base.slice(4, 10)}`);
      if (cand && (await codeFree(cand))) code = cand;
    }
    if (!code) return { ok: false, error: "Please choose a code." };
  }
  const token = newToken();
  const row = await prisma.partner.create({
    data: {
      code,
      marker: partnerMarker(code),
      name: input.name,
      email: input.email,
      siteUrl: input.siteUrl,
      platform: input.platform,
      games: input.games || null,
      payoutMethod: input.payoutMethod,
      payoutEmail: input.payoutEmail,
      tokenHash: hashToken(token),
    },
    select: { id: true, code: true },
  });
  return { ok: true, code: row.code, token, id: row.id };
}

export async function partnerByToken(token: string | null | undefined) {
  if (!token || token.length < 20 || token.length > 80) return null;
  return prisma.partner.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, code: true, marker: true, name: true, email: true, siteUrl: true, platform: true, games: true, payoutMethod: true, payoutEmail: true, status: true, createdAt: true },
  });
}

/** A new private link for a partner (lost email). The old link stops working. */
export async function rotateToken(partnerId: string): Promise<string> {
  const token = newToken();
  await prisma.partner.update({ where: { id: partnerId }, data: { tokenHash: hashToken(token) } });
  return token;
}

export type EventKind = "visit" | "shopper";
export type EventResult = "counted" | "duplicate" | "unknown" | "no-visit";

const hostOf = (u: string | null | undefined) => {
  try {
    return u ? new URL(/^https?:/.test(u) ? u : `https://${u}`).host.replace(/^www\./, "").toLowerCase() : "";
  } catch {
    return "";
  }
};

/**
 * Count one event. A visit counts once per visitor per partner per day; a shopper once a day and only
 * when the same visitor has a counted visit from this partner in the last COOKIE_DAYS days (so a
 * shopper always arrived through the partner's link). Inactive partners count nothing.
 */
export async function recordEvent(e: { code: string; site: PartnerSiteKey; kind: EventKind; ip: string; referrer?: string | null }): Promise<EventResult> {
  const partner = await prisma.partner.findUnique({ where: { code: e.code }, select: { status: true, siteUrl: true } });
  if (!partner || partner.status === "suspended") return "unknown";
  const day = utcDay();
  const hash = visitorHash(e.ip, e.code);
  if (e.kind === "shopper") {
    const visit = await prisma.partnerSeen.findFirst({ where: { code: e.code, hash, kind: "visit", day: { gte: addDaysIso(day, -COOKIE_DAYS) } }, select: { day: true } });
    if (!visit) return "no-visit";
  }
  try {
    await prisma.partnerSeen.create({ data: { code: e.code, day, kind: e.kind, hash } });
  } catch {
    return "duplicate";
  }
  const fromSite = e.kind === "visit" && !!e.referrer && hostOf(e.referrer) !== "" && hostOf(e.referrer) === hostOf(partner.siteUrl) ? 1 : 0;
  await prisma.partnerDailyStat.upsert({
    where: { code_day_site: { code: e.code, day, site: e.site } },
    create: { code: e.code, day, site: e.site, visits: e.kind === "visit" ? 1 : 0, shoppers: e.kind === "shopper" ? 1 : 0, fromSite },
    update: e.kind === "visit" ? { visits: { increment: 1 }, fromSite: { increment: fromSite } } : { shoppers: { increment: 1 } },
  });
  // Housekeeping, now and then: the dedupe rows are only needed for COOKIE_DAYS.
  if (Math.random() < 0.01) {
    await prisma.partnerSeen.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - (COOKIE_DAYS + 5) * 86_400_000) } } }).catch(() => null);
  }
  return "counted";
}

export async function statsFor(code: string): Promise<DayStat[]> {
  return prisma.partnerDailyStat.findMany({ where: { code }, select: { day: true, site: true, visits: true, fromSite: true, shoppers: true }, orderBy: { day: "desc" }, take: 5_000 });
}

export async function summaryFor(p: { id: string; code: string; status: string; createdAt: Date }, today = utcDay()) {
  const [rows, payouts] = await Promise.all([
    statsFor(p.code),
    prisma.partnerPayout.findMany({ where: { partnerId: p.id }, select: { id: true, amountCents: true, currency: true, status: true, requestedAt: true, paidAt: true, reference: true }, orderBy: { requestedAt: "desc" }, take: 100 }),
  ]);
  const lines = monthLines(rows, utcDay(p.createdAt), today);
  const balance = balanceFor(lines, payouts, p.status === "active");
  return { rows, lines, payouts, balance };
}

/** The partner asks for their cleared balance. One open request at a time. */
export async function requestPayout(p: { id: string; code: string; status: string; createdAt: Date }): Promise<{ ok: true; amountCents: number } | { ok: false; error: string }> {
  const { balance } = await summaryFor(p);
  if (!balance.canRequest) return { ok: false, error: balance.requestedCents > 0 ? "A payout is already on its way." : "Your cleared balance is under the minimum." };
  const mine = await prisma.partnerPayout.create({ data: { partnerId: p.id, amountCents: balance.availableCents }, select: { id: true } });
  // Two presses at once both pass the balance check: only the oldest open request stands.
  const open = await prisma.partnerPayout.findMany({ where: { partnerId: p.id, status: "requested" }, orderBy: [{ requestedAt: "asc" }, { id: "asc" }], select: { id: true } });
  if (open.length > 1 && open[0].id !== mine.id) {
    await prisma.partnerPayout.delete({ where: { id: mine.id } });
    return { ok: false, error: "A payout is already on its way." };
  }
  return { ok: true, amountCents: balance.availableCents };
}

/** Admin: every partner with this month's and all-time figures. */
export async function adminPartners() {
  const partners = await prisma.partner.findMany({
    select: { id: true, code: true, marker: true, name: true, email: true, siteUrl: true, platform: true, games: true, payoutMethod: true, payoutEmail: true, status: true, note: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return Promise.all(partners.map(async (p) => ({ ...p, ...(await summaryFor(p)) })));
}
