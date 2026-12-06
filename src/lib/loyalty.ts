// MEMBER REWARDS (owner, 2026-11-26: "we actually need loyalty systems ... loyalty that will not make us a loss ... I want that on
// all of our Empire websites"). DECISIONS.md, 2026-11-26 "Compounding daily streaks, and member rewards". Plan:
// /mnt/project-files/loyalty/loyalty-plan-2026-11-26.html.
//
// ONE PROGRAMME, HELD HERE, SHOWN EVERYWHERE. Points belong to the shared account (RiftCompare's database), so a member earns the
// same balance on every site they are signed in to; each site draws the card in its own name (never "RiftCompare").
//
// RULES THE CODE HOLDS:
// - Earn: a daily check-in on any of our sites (lib/streak.ts: 1, 2, 3 ... up to STREAK_CAP a day, a missed Sydney day starts
//   again at 1; a giveaway check-in counts too), plus every community contribution point (lib/contributions.ts, capped a day).
//   Nothing is earned for buying, and nothing for being Premium: points measure showing up and helping.
// - Spend: only rewards that cost us no cash (Premium days, given only to members who are not paying for Premium, and at most one
//   Premium reward a calendar month). A reward that costs money (booster packs, a store voucher we pay for) is added only with
//   the owner's yes on its budget; until then it is not shown, not promised, not teased.
// - Points have no cash value, can't be bought, sold or moved, and spending them never touches giveaway tickets (those are
//   counted separately from the same activity), so the giveaways stay free prize draws.
// - Levels come from lifetime points (spending never lowers a level). They are a badge and a thank-you, never a price gate:
//   the cheapest price is never behind a level.
//
// Pure: no database, no node built-ins. The server half is lib/loyalty-server.ts.

import { streakOutlook, streakPoints } from "./streak";
import { REFERRED_PREMIUM_DAYS } from "./premium-days";

export const LOYALTY_ENABLED = true;

export interface Level {
  key: "member" | "regular" | "insider" | "legend";
  name: string;
  /** Lifetime points needed. */
  min: number;
}

// A perfect month of check-ins is 255 (1+2+...+10, then 10 a day); a member who also helps a little makes ~350.
export const LEVELS: Level[] = [
  { key: "member", name: "Member", min: 0 },
  { key: "regular", name: "Regular", min: 100 },
  { key: "insider", name: "Insider", min: 500 },
  { key: "legend", name: "Legend", min: 2000 },
];

export function levelFor(lifetime: number): { level: Level; next: Level | null; toNext: number } {
  let i = 0;
  for (let k = 0; k < LEVELS.length; k++) if (lifetime >= LEVELS[k].min) i = k;
  const next = LEVELS[i + 1] ?? null;
  return { level: LEVELS[i], next, toNext: next ? Math.max(0, next.min - lifetime) : 0 };
}

export interface Reward {
  key: string;
  title: string;
  points: number;
  /** Premium days granted (extend-only, lib/premium.ts grantPremiumDays). */
  premiumDays: number;
  /** The cash this reward costs us. Only 0 rewards exist until the owner approves a budget. */
  cashCost: 0;
}

// Priced so the week of Premium needs about five weeks of daily visits: a member who comes back every day for a month has already
// earned us more than the week costs (nothing in cash; see the plan's model). At most 7 Premium days a month, the cap the Premium
// pricing plan set for loyalty milestones (2026-11-26), and extend-only on User.premiumUntil, as the referral week is.
// Points no longer buy Premium (owner, 2026-12-06: the only way to get Premium is to purchase it). The 7-day reward is removed;
// points still count toward levels and invites. Add a reward here only if it is not Premium.
export const REWARDS: Reward[] = [];

export function rewardByKey(key: unknown): Reward | null {
  return REWARDS.find((r) => r.key === key) ?? null;
}

/** "premium:2026-11": the one Premium reward a member can take per Sydney calendar month (unique per account, race-proof). */
export function redemptionSlot(reward: Reward, sydneyDay: string): string {
  return `${reward.premiumDays > 0 ? "premium" : reward.key}:${sydneyDay.slice(0, 7)}`;
}

export interface LoyaltyInput {
  /** Every Sydney day checked in (any site), YYYY-MM-DD. */
  days: string[];
  /** All-time community contribution points. */
  contributionPoints: number;
  /** Points already spent. */
  spent: number;
  /** Points from friends who joined with this member's invite (invitePoints). */
  invitePoints?: number;
}

export interface LoyaltyState {
  lifetime: number;
  balance: number;
  checkinPoints: number;
  contributionPoints: number;
  invitePoints: number;
  streak: number;
  checkedInToday: boolean;
  /** What today's check-in is (or was) worth, and tomorrow's if the streak holds. */
  today: number;
  tomorrow: number;
  level: Level;
  next: Level | null;
  toNext: number;
}

export function loyaltyState(input: LoyaltyInput, today: string): LoyaltyState {
  const checkinPoints = streakPoints(input.days);
  const contributionPoints = Math.max(0, Math.floor(input.contributionPoints));
  const invitePoints = Math.max(0, Math.floor(input.invitePoints ?? 0));
  const lifetime = checkinPoints + contributionPoints + invitePoints;
  const o = streakOutlook(input.days, today);
  return {
    lifetime,
    balance: Math.max(0, lifetime - Math.max(0, Math.floor(input.spent))),
    checkinPoints,
    contributionPoints,
    invitePoints,
    streak: o.streak,
    checkedInToday: o.checkedInToday,
    today: o.today,
    tomorrow: o.tomorrow,
    ...levelFor(lifetime),
  };
}

export type RedeemCheck = { ok: true } | { ok: false; error: string };

/** Whether a member may take a reward now. The slot itself is enforced by a unique key on the server. */
export function canRedeem(reward: Reward, s: { balance: number; paying: boolean; slotTaken: boolean }): RedeemCheck {
  if (s.balance < reward.points) return { ok: false, error: `You need ${reward.points - s.balance} more points.` };
  if (reward.premiumDays > 0 && s.paying) return { ok: false, error: "You already have a Premium subscription, so save your points for the next reward." };
  if (s.slotTaken) return { ok: false, error: "One Premium reward a month. Your next one opens on the 1st." };
  return { ok: true };
}

// INVITES (owner, 2026-11-29: "lets add some loyalty and referral system on dexcompare"). A member's link (/?ref=<account>) gives a
// NEW friend a week of Premium when they make an account with it (the owner's 2026-11-18 offer, REFERRED_PREMIUM_DAYS), and the
// member INVITE.points once that friend has confirmed their email and checked in on INVITE.qualifyDays days: a friend made of a
// second email address earns nothing until it has come back on three separate days. At most INVITE.monthlyCap friends count a
// calendar month. Points only: no cash is paid for an invite, and an invite never changes giveaway entries (those count invites
// on their own rules).
export const INVITE = {
  points: 100,
  qualifyDays: 3,
  monthlyCap: 10,
  /** An invite is taken only by an account at most this many days old. */
  newAccountDays: 7,
  friendPremiumDays: REFERRED_PREMIUM_DAYS,
} as const;

export interface InviteFriend {
  /** When the friend joined, ISO. */
  at: string;
  confirmed: boolean;
  checkinDays: number;
}

/**
 * Friends who joined, friends who count (confirmed, enough check-ins, inside the monthly cap), and the points they earn. The cap
 * is per month of JOINING (INVITE.monthlyCap friends who joined in one calendar month, UTC), oldest first.
 */
export function invitePoints(friends: InviteFriend[]): { joined: number; counted: number; points: number } {
  const perMonth = new Map<string, number>();
  let counted = 0;
  for (const f of [...friends].sort((a, b) => a.at.localeCompare(b.at))) {
    if (!f.confirmed || f.checkinDays < INVITE.qualifyDays) continue;
    const m = f.at.slice(0, 7);
    const n = perMonth.get(m) ?? 0;
    if (n >= INVITE.monthlyCap) continue;
    perMonth.set(m, n + 1);
    counted++;
  }
  return { joined: friends.length, counted, points: counted * INVITE.points };
}

/** A ref code as the sites send it (an account id). */
export function validRef(ref: unknown): ref is string {
  return typeof ref === "string" && /^[A-Za-z0-9_-]{6,40}$/.test(ref);
}
