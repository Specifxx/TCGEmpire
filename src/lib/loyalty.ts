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
// - Spend: only rewards that cost us no cash (a day of Premium, given only to members who are not paying for Premium, and at most
//   one a Sydney week). A reward that costs money (booster packs, a store voucher we pay for) is added only with
//   the owner's yes on its budget; until then it is not shown, not promised, not teased.
// - Points have no cash value, can't be bought, sold or moved, and spending them never touches giveaway tickets (those are
//   counted separately from the same activity), so the giveaways stay free prize draws.
// - Levels come from lifetime points (spending never lowers a level). They are a badge and a thank-you, never a price gate:
//   the cheapest price is never behind a level.
//
// Pure: no database, no node built-ins. The server half is lib/loyalty-server.ts.

import { streakDayPoints, streakOutlook, streakPoints } from "./streak";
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

// THE PREMIUM DAY (owner, 2026-12-30: "there should be like a progress bar towards like 1 day of premium, and they can claim it").
// This replaces the 6 December rule that Premium is only ever bought, for this reward alone: no invite, form or campaign grants
// Premium. PREMIUM_DAY_POINTS is seven check-ins in a row from nothing (1+2+...+7), at most one a Sydney week, so a member can earn
// about five days a month and never the month itself. Nothing is ever earned for pressing an eBay, Amazon or TCGplayer link.
export const PREMIUM_DAY_POINTS = 28;

export const REWARDS: Reward[] = [{ key: "premium-1", title: "1 day of Premium", points: PREMIUM_DAY_POINTS, premiumDays: 1, cashCost: 0 }];

export function rewardByKey(key: unknown): Reward | null {
  return REWARDS.find((r) => r.key === key) ?? null;
}

const DAY_MS = 86_400_000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** The Monday of a Sydney day's week, YYYY-MM-DD. */
export function weekStart(sydneyDay: string): string {
  const t = at(sydneyDay);
  return iso(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY_MS);
}

/** "premium-day:2026-12-28": the one Premium day a member can take per Sydney week (unique per account, race-proof). */
export function redemptionSlot(reward: Reward, sydneyDay: string): string {
  return reward.premiumDays > 0 ? `premium-day:${weekStart(sydneyDay)}` : `${reward.key}:${sydneyDay.slice(0, 7)}`;
}

export const SLOT_TAKEN = "One free day a week. Your next one opens on Monday.";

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
  if (reward.premiumDays > 0 && s.paying) return { ok: false, error: "Your plan already includes this." };
  if (s.slotTaken) return { ok: false, error: SLOT_TAKEN };
  return { ok: true };
}

/** The progress bar: how far a member is from the Premium day. */
export interface PremiumDayGoal {
  reward: string;
  points: number;
  /** Points toward it, never more than it costs. */
  have: number;
  left: number;
  /** Check-ins still needed if the streak holds, the next one (today's, or tomorrow's) included. */
  visits: number;
  /** Enough points and this week's day not taken yet. */
  ready: boolean;
  /** This week's day is taken: the Monday the next one opens, YYYY-MM-DD. */
  opens: string | null;
}

export function premiumDayGoal(s: Pick<LoyaltyState, "balance" | "streak" | "checkedInToday">, today: string, slotTaken: boolean): PremiumDayGoal {
  const reward = REWARDS[0];
  const left = Math.max(0, reward.points - s.balance);
  let visits = 0;
  for (let got = 0, n = s.streak + 1; got < left; n++, visits++) got += streakDayPoints(n);
  return {
    reward: reward.key,
    points: reward.points,
    have: reward.points - left,
    left,
    visits,
    ready: left === 0 && !slotTaken,
    opens: slotTaken ? iso(at(weekStart(today)) + 7 * DAY_MS) : null,
  };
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
