import { prisma } from "@/lib/db";
import { isGiveawayTeamEmail } from "@/lib/admin-emails";
import { escapeHtml, emailButton, emailShell, sendEmail } from "@/lib/email";
import { notifyOwnerBounded } from "@/lib/ops/notify-owner";
import { SITE_URL } from "@/lib/site";
import {
  GIVEAWAYS,
  GIVEAWAY_SITES,
  assignTickets,
  CLAIM_REMINDER_DAYS,
  claimDeadline,
  drandRoundAt,
  drandRoundUrl,
  giveawayState,
  notifyOnCount,
  publicName,
  sydneyDateTime,
  ticketHolder,
  type Giveaway,
} from "@/lib/giveaway";
import { fetchDrandRound, signClaimToken, winningTicket } from "@/lib/giveaway-draw";
import { giveawayEntrants } from "@/lib/giveaway-server";

// THE DRAW, run every few hours by .github/workflows/giveaway-draw.yml through /api/cron/giveaway-draw (owner, 2026-11-22: "after
// the giveaway finishes, I need to be notified about who won ... display on the website like a trophy banner ... the winning
// number ... grab their details"). DECISIONS.md, 2026-11-22.
//
// For each closed giveaway with no draw: wait for the drand round published at the close, number every point as a ticket in
// entry order (the team left out), take ticket = randomness mod tickets + 1, record it, email the winner a claim link and email
// the owner who won. The claim window is two months from the draw (owner, 2026-12-16). A winner who has not claimed by then
// expires: the prize is not awarded and we NEVER draw another winner (a new winner could look like a scam, and a prize nobody
// collects saves postage). Windows drawn before 16 Dec 2026 (14 days then) are moved to two months from their draw, once, with a
// fresh claim link. Everything is idempotent: one GiveawayDraw row per giveaway, so a second run the same day does nothing.
export interface DrawLine {
  giveaway: string;
  did: "nothing" | "waiting-drand" | "no-entries" | "drawn" | "extended" | "expired" | "reminded";
  ticket?: number;
  total?: number;
  winner?: string;
}

export async function runGiveawayDraws({ dryRun = false, now = new Date(), list = GIVEAWAYS }: { dryRun?: boolean; now?: Date; list?: Giveaway[] } = {}): Promise<DrawLine[]> {
  const out: DrawLine[] = [];
  for (const g of list) {
    if (giveawayState(g, now) !== "closed") continue;
    const last = await prisma.giveawayDraw.findFirst({ where: { giveaway: g.key }, orderBy: { attempt: "desc" } });
    if (last) {
      if (last.status !== "pending") {
        out.push({ giveaway: g.key, did: "nothing" });
        continue;
      }
      if (last.claimBy.getTime() <= now.getTime()) {
        // The two-month window has closed with no claim: the prize expires. No redraw.
        if (!dryRun) {
          await prisma.giveawayDraw.update({ where: { id: last.id }, data: { status: "expired" } });
          await tellExpired(g, last, now);
        }
        out.push({ giveaway: g.key, did: "expired", ticket: last.ticket, winner: last.publicName });
        continue;
      }
      const deadline = claimDeadline(last.drawnAt);
      if (last.claimBy.getTime() < deadline.getTime() - 86_400_000) {
        // A window opened under the old 14-day rule: move it to two months from the draw and send a fresh link (once).
        if (!dryRun) await extendWindow(g, last, deadline);
        out.push({ giveaway: g.key, did: "extended", ticket: last.ticket, winner: last.publicName });
        continue;
      }
      // Still inside the claim window: remind the winner when CLAIM_REMINDER_DAYS days are left (7, then 2).
      const left = last.claimBy.getTime() - now.getTime();
      const due = CLAIM_REMINDER_DAYS.findIndex((d, i) => last.reminders <= i && left <= d * 86_400_000);
      if (due >= 0 && last.reminders === due) {
        if (!dryRun) await sendReminder(g, last, due, now);
        out.push({ giveaway: g.key, did: "reminded", ticket: last.ticket, winner: last.publicName });
      } else out.push({ giveaway: g.key, did: "nothing" });
      continue;
    }
    const round = drandRoundAt(g.closesAt);
    const beacon = await fetchDrandRound(round);
    if (!beacon) {
      out.push({ giveaway: g.key, did: "waiting-drand" });
      continue;
    }
    const pool = (await giveawayEntrants(g, isGiveawayTeamEmail)).filter((e) => !e.admin);
    const { runs, total } = assignTickets(pool);
    if (total === 0) {
      out.push({ giveaway: g.key, did: "no-entries" });
      continue;
    }
    const ticket = winningTicket(beacon.randomness, total, 0);
    const holder = ticketHolder(runs, ticket);
    if (!holder) throw new Error(`${g.key}: ticket ${ticket} has no holder`);
    const w = holder.row;
    // The winner's public name: their community handle when they have one (they chose it), else first name and last initial, or
    // "Anonymous entrant" when they hid their name. The claim form lets them change it or hide it (GiveawayClaim.spotlightName).
    const handle = w.showName ? (await prisma.user.findUnique({ where: { id: w.userId }, select: { handle: true } }).catch(() => null))?.handle : null;
    const name = handle ? `@${handle}` : publicName(w.name, w.showName);
    out.push({ giveaway: g.key, did: "drawn", ticket, total, winner: name });
    if (dryRun) continue;
    const claimBy = claimDeadline(now);
    await prisma.giveawayDraw.create({
      data: {
        giveaway: g.key,
        attempt: 0,
        drandRound: beacon.round,
        randomness: beacon.randomness,
        totalTickets: total,
        entrants: pool.length,
        ticket,
        winnerId: w.userId,
        publicName: name,
        country: w.country,
        claimBy,
      },
    });
    const claimUrl = `${SITE_URL}/giveaway/claim#t=${await signClaimToken(g.key, w.userId, claimBy)}`;
    const sent = await sendEmail(w.email, `You won the ${GIVEAWAY_SITES[g.site].name} giveaway`, winnerEmail(g, ticket, total, claimUrl, claimBy), {
      text: `You won ${g.prize} (ticket #${ticket} of ${total}). Confirm your email and send us your postal address by ${sydneyDateTime(claimBy)} Sydney time: ${claimUrl}. If we haven't heard from you by then, the prize expires.`,
    });
    await notifyOwnerBounded({
      kind: "giveaway-winner",
      headline: `${GIVEAWAY_SITES[g.site].name} giveaway: ${w.name} won`,
      fields: [
        ["Prize", g.prize],
        ["Winner", `${w.name} <${w.email}>`],
        ["Country", w.country ?? "not set"],
        ["Ticket", `#${ticket} of ${total} (${pool.length} entrants)`],
        ["drand round", `${beacon.round} · ${drandRoundUrl(beacon.round)}`],
        ["Claim email", sent ? "sent" : "NOT sent (mail failed): email them yourself"],
        ["Claim by", claimBy.toISOString()],
        ["Next", "Their address arrives in a second email when they claim, and on /admin/giveaway. No redraw: if they never claim, the prize expires."],
      ],
    });
  }
  return out;
}

function winnerEmail(g: Giveaway, ticket: number, total: number, claimUrl: string, claimBy: Date): string {
  const site = GIVEAWAY_SITES[g.site];
  const by = sydneyDateTime(claimBy);
  const inner = `
    <tr><td style="padding:8px 32px 0;font-size:15px;line-height:1.6;color:#e5e9f0">Congratulations! Your ticket <b>#${ticket}</b> (of ${total}) was drawn in the ${escapeHtml(site.name)} giveaway. You've won <b>${escapeHtml(g.prize)}</b>.</td></tr>
    <tr><td style="padding:12px 32px 0;font-size:14px;line-height:1.6;color:#b8c0cc">The private claim form takes about a minute: confirm this email is right, choose how your name shows in our public Winners spotlight (or hide it), and tell us where to post the prize. We post it at our cost, anywhere we legally can.</td></tr>
    <tr><td style="padding:16px 32px 8px">${emailButton(claimUrl, "Claim your prize")}</td></tr>
    <tr><td style="padding:8px 32px 0;font-size:14px;line-height:1.6;color:#e5e9f0"><b>Please claim by ${escapeHtml(by)} Sydney time</b> (two months from this email). We'll send a reminder ${CLAIM_REMINDER_DAYS.join(" and ")} days before. If we haven't heard from you by then, the prize expires. We don't draw another winner, and we may still send it after that at our discretion, with no guarantee.</td></tr>
    <tr><td style="padding:8px 32px 20px;font-size:12px;line-height:1.6;color:#6b7585">${escapeHtml(site.name)}'s giveaways are run by its sister site RiftCompare, where your account lives. We only use your address to post the prize. If the link doesn't open, reply to this email.</td></tr>`;
  return emailShell("You won!", inner, "");
}

async function winnerContact(userId: string): Promise<{ email: string; name: string } | null> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, displayName: true } }).catch(() => null);
  return u ? { email: u.email, name: u.displayName ?? "" } : null;
}

type DrawRow = { id: string; giveaway: string; winnerId: string; claimBy: Date; ticket: number; totalTickets: number; attempt: number; publicName: string };

/** A reminder to a winner who has not claimed: with a fresh claim link and the exact deadline. */
async function sendReminder(g: Giveaway, d: DrawRow, index: number, now: Date): Promise<void> {
  const c = await winnerContact(d.winnerId);
  const daysLeft = Math.max(1, Math.round((d.claimBy.getTime() - now.getTime()) / 86_400_000));
  if (c) {
    const claimUrl = `${SITE_URL}/giveaway/claim#t=${await signClaimToken(g.key, d.winnerId, d.claimBy)}`;
    const by = sydneyDateTime(d.claimBy);
    const last = index === CLAIM_REMINDER_DAYS.length - 1;
    const inner = `
      <tr><td style="padding:8px 32px 0;font-size:15px;line-height:1.6;color:#e5e9f0">${last ? "Last call: " : ""}you won <b>${escapeHtml(g.prize)}</b> in the ${escapeHtml(GIVEAWAY_SITES[g.site].name)} giveaway and we haven't received your postal address yet.</td></tr>
      <tr><td style="padding:12px 32px 0;font-size:14px;line-height:1.6;color:#b8c0cc">Claim by <b>${escapeHtml(by)} Sydney time</b> (about ${daysLeft} ${daysLeft === 1 ? "day" : "days"} from now). After that the prize expires. We don't draw another winner.</td></tr>
      <tr><td style="padding:16px 32px 20px">${emailButton(claimUrl, "Claim your prize")}</td></tr>`;
    await sendEmail(c.email, `${last ? "Last call: " : "Reminder: "}claim your ${GIVEAWAY_SITES[g.site].name} giveaway prize`, emailShell("Claim your prize", inner, ""), {
      text: `${last ? "Last call: " : ""}You won ${g.prize}. Claim by ${by} Sydney time or the prize expires: ${claimUrl}`,
    });
  }
  await prisma.giveawayDraw.update({ where: { id: d.id }, data: { reminders: index + 1, remindedAt: now } });
}

/** A winner who has not claimed by the two-month deadline: the prize expires, and the owner hears once. No redraw. */
async function tellExpired(g: Giveaway, d: DrawRow, now: Date): Promise<void> {
  const c = await winnerContact(d.winnerId);
  if (c) {
    const inner = `
      <tr><td style="padding:8px 32px 20px;font-size:15px;line-height:1.6;color:#e5e9f0">Your claim window for <b>${escapeHtml(g.prize)}</b> in the ${escapeHtml(GIVEAWAY_SITES[g.site].name)} giveaway has closed without an address from you, so the prize has expired. We're sorry to miss you. We don't draw another winner. We may still send it at our discretion if we still have it, but there's no guarantee. Your account and points are untouched, and you're welcome in the next giveaway.</td></tr>`;
    await sendEmail(c.email, `Your ${GIVEAWAY_SITES[g.site].name} giveaway claim window has closed`, emailShell("Claim window closed", inner, ""), {
      text: `Your claim window for ${g.prize} has closed, so the prize has expired. We don't draw another winner; we may still send it at our discretion, with no guarantee.`,
    });
  }
  await prisma.giveawayDraw.update({ where: { id: d.id }, data: { expiredNoticeAt: now } }).catch(() => {});
  await notifyOwnerBounded({
    kind: "giveaway-winner",
    headline: `${GIVEAWAY_SITES[g.site].name} giveaway: claim window closed, prize expired`,
    fields: [
      ["Prize", g.prize],
      ["Giveaway", g.key],
      ["Ticket", `#${d.ticket} of ${d.totalTickets}`],
      ["What now", "No redraw (rules, 16 Dec 2026). The prize is not awarded automatically; you may still send it at your discretion, with no guarantee."],
    ],
  });
}

/** Moves an open window drawn under the old 14-day rule to two months from its draw, and emails a fresh claim link. Idempotent: once
 * moved, the window is more than a day past the old 14-day deadline, so the next run finds nothing to move. */
async function extendWindow(g: Giveaway, d: DrawRow, deadline: Date): Promise<void> {
  await prisma.giveawayDraw.update({ where: { id: d.id }, data: { claimBy: deadline } });
  const c = await winnerContact(d.winnerId);
  if (c) {
    const claimUrl = `${SITE_URL}/giveaway/claim#t=${await signClaimToken(g.key, d.winnerId, deadline)}`;
    const by = sydneyDateTime(deadline);
    const inner = `
      <tr><td style="padding:8px 32px 0;font-size:15px;line-height:1.6;color:#e5e9f0">You won <b>${escapeHtml(g.prize)}</b> in the ${escapeHtml(GIVEAWAY_SITES[g.site].name)} giveaway. Good news: your claim window is now two months from the draw, so you have until <b>${escapeHtml(by)} Sydney time</b> to claim it.</td></tr>
      <tr><td style="padding:16px 32px 20px">${emailButton(claimUrl, "Claim your prize")}</td></tr>`;
    await sendEmail(c.email, `Your ${GIVEAWAY_SITES[g.site].name} giveaway claim window is now two months`, emailShell("Claim your prize", inner, ""), {
      text: `You won ${g.prize}. Your claim window is now two months from the draw: claim by ${by} Sydney time: ${claimUrl}`,
    });
  }
}

/** The claim form's answer: stored, the draw marked claimed, and the owner emailed the ready-to-ship packet. */
export async function recordClaim(
  g: Giveaway,
  userId: string,
  a: { fullName: string; line1: string; line2?: string; city: string; region?: string; postcode: string; country: string; phone?: string; note?: string },
  extra: { spotlightName?: string; spotlightHidden?: boolean; contactEmail?: string } = {},
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const draw = (await prisma.giveawayDraw.findMany({ where: { giveaway: g.key }, orderBy: { attempt: "desc" }, take: 1 }))[0];
  if (!draw || draw.winnerId !== userId) return { ok: false, status: 403, error: "This link is for a different winner." };
  if (draw.status === "expired") return { ok: false, status: 410, error: "The claim window for this prize has closed." };
  if (draw.status === "pending" && draw.claimBy.getTime() < Date.now()) return { ok: false, status: 410, error: "The claim window for this prize has closed." };
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, displayName: true } });
  const confirm = { spotlightName: extra.spotlightName ?? null, spotlightHidden: extra.spotlightHidden === true, contactEmail: extra.contactEmail ?? u?.email ?? null, emailConfirmedAt: new Date() };
  await prisma.giveawayClaim.upsert({
    where: { giveaway_userId: { giveaway: g.key, userId } },
    create: { giveaway: g.key, userId, ...a, ...confirm },
    update: { ...a, ...confirm },
  });
  if (draw.status === "pending") await prisma.giveawayDraw.update({ where: { id: draw.id }, data: { status: "claimed", claimedAt: new Date() } });
  await notifyOwnerBounded({
    kind: "giveaway-winner",
    headline: `Ship it: ${GIVEAWAY_SITES[g.site].name} giveaway prize to ${a.fullName}`,
    fields: [
      ["Prize", g.prize],
      ["Ship to", [a.fullName, a.line1, a.line2, [a.city, a.region, a.postcode].filter(Boolean).join(" "), a.country].filter(Boolean).join("\n")],
      ["Phone", a.phone || "not given"],
      ["Winner's email (confirmed)", confirm.contactEmail ?? "?"],
      ["Public name", confirm.spotlightHidden ? "hidden (Anonymous winner)" : confirm.spotlightName || draw.publicName],
      ["Note", a.note || ""],
      ["Ticket", `#${draw.ticket} of ${draw.totalTickets}`],
      ["When sent", `Mark it shipped on ${SITE_URL}/admin/giveaway`],
    ],
  });
  return { ok: true };
}

/** The owner hears about a giveaway's first entrant and every 50th (lib/giveaway.ts notifyOnCount). */
export async function entryMilestone(g: Giveaway): Promise<void> {
  const count = await prisma.giveawayEntry.count({ where: { giveaway: g.key } }).catch(() => 0);
  if (!notifyOnCount(count)) return;
  await notifyOwnerBounded({
    kind: "giveaway",
    headline: `${GIVEAWAY_SITES[g.site].name} giveaway: ${count} ${count === 1 ? "entrant" : "entrants"}`,
    fields: [
      ["Giveaway", g.title],
      ["Closes", g.closesAt],
      ["Admin", `${SITE_URL}/admin/giveaway`],
    ],
  });
}
