import { prisma } from "@/lib/db";
import { getPremiumSubscriptionDetails, isPremium, trialOfferedTo } from "@/lib/premium";
import { freeWeekMayCheckout } from "@/lib/premium-free-week-server";
import { grantEarnedDays, premiumSourceFor } from "@/lib/premium-pass-server";
import { stripe, stripeEnabled } from "@/lib/stripe";
import { checkinDay, checkinRuleOf, giveawayFor, giveawayState, type GiveawaySite } from "@/lib/giveaway";
import { canRedeem, INVITE, invitePoints, LOYALTY_ENABLED, loyaltyState, premiumDayGoal, redemptionSlot, REWARDS, rewardByKey, SLOT_TAKEN, validRef, type InviteFriend, type LoyaltyState, type PremiumDayGoal } from "@/lib/loyalty";

// Server half of member rewards (lib/loyalty.ts is pure). Per member, uncached, select-limited, called only from /api/* routes
// (/api/loyalty) and the giveaway's check-in: never from a page or the root layout.

const GIVEAWAY_SITE_KEYS = new Set<string>(["rift", "dex", "mtg", "ygo", "op"]);

/** Record the day's check-in (idempotent per Sydney day). Never throws: a failure only costs the member a point. */
export async function recordLoyaltyDay(userId: string, site: string, day = checkinDay(new Date())): Promise<boolean> {
  if (!LOYALTY_ENABLED) return false;
  try {
    await prisma.loyaltyDay.create({ data: { userId, day, site }, select: { id: true } });
    return true;
  } catch (e) {
    if ((e as { code?: string })?.code !== "P2002") console.warn("[loyalty] check-in failed:", (e as Error).message);
    return false;
  }
}

/**
 * The member's check-in from a rewards card. It also checks in to the SAME site's open giveaway when the member has entered it
 * (one tap, both streaks) in a streak round, never another site's: each round's rules say the check-in is made on its own site.
 */
export async function loyaltyCheckIn(userId: string, site: string): Promise<void> {
  const day = checkinDay(new Date());
  await recordLoyaltyDay(userId, site, day);
  if (!GIVEAWAY_SITE_KEYS.has(site)) return;
  const g = giveawayFor(site as GiveawaySite, new Date());
  // Only a streak round, whose rules name the rewards card; the December 2026 rounds say "on this page" and keep to it.
  if (!g || giveawayState(g, new Date()) !== "open" || checkinRuleOf(g) !== "streak") return;
  const entered = await prisma.giveawayEntry
    .findUnique({ where: { giveaway_userId: { giveaway: g.key, userId } }, select: { id: true } })
    .catch(() => null);
  if (!entered) return;
  await prisma.giveawayCheckin.create({ data: { giveaway: g.key, userId, day }, select: { id: true } }).catch((e: unknown) => {
    if ((e as { code?: string })?.code !== "P2002") throw e;
  });
}

export interface MyLoyalty extends LoyaltyState {
  /** The Premium day's progress bar, or null for a member whose plan already includes it. */
  goal: PremiumDayGoal | null;
  /** While Premium that will simply end (an earned day, a pass) is on: when it ends, ISO. */
  premiumUntil: string | null;
  /** What checkout would give them while a free day is on, or after one this week: the free days, a plain plan, or nothing. */
  offer: "trial" | "plan" | null;
  rewards: { key: string; title: string; points: number; available: boolean; reason: string | null }[];
  redeemed: { reward: string; points: number; at: string }[];
  invite: {
    /** This member's code for their invite link (/?ref=<code>). */
    code: string;
    joined: number;
    counted: number;
    points: number;
    /** Whether this account joined with someone's invite. */
    invited: boolean;
    perFriend: number;
    qualifyDays: number;
    monthlyCap: number;
    friendPremiumDays: number;
  };
}

/** The friends who joined with this member's invite, with what decides whether they count. */
async function inviteFriends(userId: string): Promise<InviteFriend[]> {
  // Bounded: at most a few hundred friends; only the first 500 are read.
  const refs = await prisma.loyaltyReferral.findMany({ where: { referrerId: userId }, select: { referredId: true, createdAt: true }, orderBy: { createdAt: "asc" }, take: 500 });
  if (!refs.length) return [];
  const ids = refs.map((r) => r.referredId);
  const [confirmed, days] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: ids }, emailVerified: { not: null } }, select: { id: true } }),
    prisma.loyaltyDay.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _count: { _all: true } }),
  ]);
  const ok = new Set(confirmed.map((u) => u.id));
  const n = new Map(days.map((d) => [d.userId, d._count._all]));
  return refs.map((r) => ({ at: r.createdAt.toISOString(), confirmed: ok.has(r.referredId), checkinDays: n.get(r.referredId) ?? 0 }));
}

export async function myLoyalty(userId: string, now = new Date()): Promise<MyLoyalty> {
  const today = checkinDay(now);
  const [days, contrib, spent, recent, user, friends, invitedBy] = await Promise.all([
    // Bounded: about five years of daily check-ins.
    prisma.loyaltyDay.findMany({ where: { userId }, select: { day: true }, orderBy: { day: "desc" }, take: 2000 }),
    prisma.contribution.aggregate({ where: { userId }, _sum: { points: true } }),
    prisma.loyaltyRedemption.aggregate({ where: { userId }, _sum: { points: true } }),
    prisma.loyaltyRedemption.findMany({ where: { userId }, select: { reward: true, points: true, slot: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 12 }),
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, emailVerified: true, stripeCustomerId: true, isAdmin: true, premiumUntil: true, premiumTier: true, premiumTierFloor: true, trialStartedAt: true } }),
    inviteFriends(userId),
    prisma.loyaltyReferral.findUnique({ where: { referredId: userId }, select: { id: true } }),
  ]);
  const inv = invitePoints(friends);
  const state = loyaltyState({ days: days.map((d) => d.day), contributionPoints: contrib._sum.points ?? 0, spent: spent._sum.points ?? 0, invitePoints: inv.points }, today);
  const slots = new Set(recent.map((r) => r.slot));
  // Who the bar is for, without asking Stripe on every view: active Premium on a Stripe customer that is not a pass's time, or a
  // lifetime, is a plan. Pressing Claim asks Stripe itself (redeemReward).
  const active = !!user?.premiumUntil && user.premiumUntil > now;
  const source = user && active ? await premiumSourceFor(user, now.getTime()) : null;
  const onPlan = !!user && !user.isAdmin && isPremium(user) && (source === "lifetime" || (source === "subscription" && !!user.stripeCustomerId));
  const goal = onPlan ? null : premiumDayGoal(state, today, slots.has(redemptionSlot(REWARDS[0], today)));
  // Asked only around a free day, so an ordinary check-in costs no extra read. Checkout's own rules decide, never a promise of ours.
  const mayBuy = !!user && !!goal && !user.isAdmin && (active ? await freeWeekMayCheckout(user).catch(() => false) : !!goal.opens);
  const offer = !mayBuy ? null : (await trialOfferedTo(user).catch(() => false)) ? "trial" : "plan";
  const rewards = REWARDS.map((r) => {
    const check = !user?.emailVerified
      ? { ok: false as const, error: "Confirm your email address first." }
      : canRedeem(r, { balance: state.balance, paying: onPlan, slotTaken: slots.has(redemptionSlot(r, today)) });
    return { key: r.key, title: r.title, points: r.points, available: check.ok, reason: check.ok ? null : check.error };
  });
  return {
    ...state,
    goal,
    premiumUntil: active && !onPlan ? user!.premiumUntil!.toISOString() : null,
    offer,
    rewards,
    redeemed: recent.map((r) => ({ reward: r.reward, points: r.points, at: r.createdAt.toISOString() })),
    invite: {
      code: userId,
      ...inv,
      invited: !!invitedBy,
      perFriend: INVITE.points,
      qualifyDays: INVITE.qualifyDays,
      monthlyCap: INVITE.monthlyCap,
      friendPremiumDays: INVITE.friendPremiumDays,
    },
  };
}

/** Whether Stripe could not be asked about this customer (an outage), as opposed to "no live subscription". */
async function stripeUnreadable(customer: string): Promise<boolean> {
  if (!stripeEnabled()) return true;
  try {
    await stripe().customers.retrieve(customer);
    return false;
  } catch {
    return true;
  }
}

export type RedeemResult = { ok: true; premiumUntil: string | null } | { ok: false; status: number; error: string };

export async function redeemReward(userId: string, rewardKey: unknown, site: string): Promise<RedeemResult> {
  if (!LOYALTY_ENABLED) return { ok: false, status: 404, error: "Rewards are off." };
  const reward = rewardByKey(rewardKey);
  if (!reward) return { ok: false, status: 400, error: "Unknown reward." };
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { emailVerified: true, stripeCustomerId: true } });
  if (!u) return { ok: false, status: 401, error: "Sign in again." };
  if (!u.emailVerified) return { ok: false, status: 403, error: "Confirm your email address first." };
  const today = checkinDay(new Date());
  const slot = redemptionSlot(reward, today);
  const mine = await myLoyalty(userId);
  // Fail closed: a Stripe customer whose subscription can't be read right now is treated as unknown, and nothing is granted.
  // Any live subscription (active, trialing, past due, even one set to cancel) counts as paying.
  let paying = false;
  if (reward.premiumDays > 0 && u.stripeCustomerId) {
    const sub = await getPremiumSubscriptionDetails(u.stripeCustomerId);
    if (sub) paying = true;
    else if (await stripeUnreadable(u.stripeCustomerId)) return { ok: false, status: 503, error: "Couldn't check your subscription. Try again in a minute." };
  }
  const taken = await prisma.loyaltyRedemption.findUnique({ where: { userId_slot: { userId, slot } }, select: { id: true } });
  const check = canRedeem(reward, { balance: mine.balance, paying, slotTaken: !!taken });
  if (!check.ok) return { ok: false, status: 409, error: check.error };
  let redemptionId: string;
  try {
    // The unique (userId, slot) makes two presses at once take one reward, never two.
    redemptionId = (await prisma.loyaltyRedemption.create({ data: { userId, reward: reward.key, points: reward.points, slot, site }, select: { id: true } })).id;
  } catch (e) {
    if ((e as { code?: string })?.code === "P2002") return { ok: false, status: 409, error: SLOT_TAKEN };
    throw e;
  }
  try {
    const until = reward.premiumDays > 0 ? await grantEarnedDays(userId, reward.premiumDays) : null;
    return { ok: true, premiumUntil: until ? until.toISOString() : null };
  } catch (e) {
    // The grant failed: give the points and the week's slot back, so a retry works.
    await prisma.loyaltyRedemption.delete({ where: { id: redemptionId } }).catch(() => {});
    throw e;
  }
}

export type InviteResult = { ok: true; premiumUntil: string | null } | { ok: false; status: number; error: string };

/**
 * A new account taking a friend's invite (the code its browser kept from a /?ref= link). Once per account, only while the account
 * is INVITE.newAccountDays old or younger and its email is confirmed, never its own code. Gives the new member the welcome week
 * of Premium (extend-only); the inviter's points come later, from myLoyalty, once the friend has checked in on enough days.
 */
export async function claimInvite(userId: string, ref: unknown, site: string, now = new Date()): Promise<InviteResult> {
  if (!LOYALTY_ENABLED) return { ok: false, status: 503, error: "Rewards are off right now." };
  if (!validRef(ref)) return { ok: false, status: 400, error: "That invite link isn't right." };
  if (ref === userId) return { ok: false, status: 409, error: "That's your own invite link." };
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true, emailVerified: true } });
  if (!u) return { ok: false, status: 401, error: "Sign in again." };
  // The account's own checks first, so only a new, confirmed account ever learns whether a code is a real account.
  if (now.getTime() - u.createdAt.getTime() > INVITE.newAccountDays * 86_400_000) return { ok: false, status: 409, error: "Invites are for new accounts." };
  if (!u.emailVerified) return { ok: false, status: 403, error: "Confirm your email address first." };
  const referrer = await prisma.user.findUnique({ where: { id: ref }, select: { id: true } });
  if (!referrer) return { ok: false, status: 404, error: "That invite link isn't right." };
  try {
    // One transaction: the invite row and the welcome week land together or not at all (extend-only, as grantPremiumDays).
    const until = await prisma.$transaction(async (tx) => {
      await tx.loyaltyReferral.create({ data: { referrerId: referrer.id, referredId: userId, site }, select: { id: true } });
      if (INVITE.friendPremiumDays <= 0) return null;
      const cur = await tx.user.findUnique({ where: { id: userId }, select: { premiumUntil: true } });
      const active = !!cur?.premiumUntil && cur.premiumUntil > now;
      const next = new Date((active ? cur!.premiumUntil! : now).getTime() + INVITE.friendPremiumDays * 86_400_000);
      await tx.user.update({ where: { id: userId }, data: { premiumUntil: next, ...(active ? {} : { premiumTier: "premium" }) }, select: { id: true } });
      return next;
    });
    return { ok: true, premiumUntil: until ? until.toISOString() : null };
  } catch (e) {
    if ((e as { code?: string })?.code === "P2002") return { ok: false, status: 409, error: "You've already joined with an invite." };
    throw e;
  }
}
