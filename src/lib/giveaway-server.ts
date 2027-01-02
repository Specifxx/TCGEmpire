import { prisma } from "@/lib/db";
import { contributionPoints } from "@/lib/contributions-server";
import { profileCompleteness } from "@/lib/profile-extras";
import { recordLoyaltyDay } from "@/lib/loyalty-server";
import { authSecret } from "@/lib/auth-secret";
import { verifyDiscordCode } from "@/lib/discord/giveaway-code";
import {
  APP_POINTS_CAP,
  assignTickets,
  checkinDay,
  checkinOutlook,
  checkinPointsFor,
  bonusPointsOf,
  BONUS_190_FROM,
  checkShareUrl,
  judgeSharePage,
  sharePoints,
  followed,
  igHandle,
  weightsOf,
  CROWD_FROM,
  taskPoints,
  crowdBonus,
  type RoundWeights,
  MAX_SHARES,
  checkinRuleOf,
  giveawayByKey,
  GIVEAWAY_SITES,
  sitePath,
  entryPoints,
  GIVEAWAYS,
  giveawayState,
  publicName,
  STAR_FRIEND_CHECKINS,
  type EntryReason,
  type Giveaway,
  type GiveawaySite,
  type Points,
  rankSharers,
  sydneyMonth,
  SHARER_BOARD,
  SHARER_FROM,
} from "@/lib/giveaway";
import { IG_STEPS_KIND, IG_STEPS_POINTS } from "@/lib/giveaway-ig";
import { readSharedPage } from "@/lib/giveaway-share";
import { myEbayBonus, purchasePointsFor, type MyEbayBonus } from "@/lib/ebay-bonus-server";

// Server-side half of the giveaways (lib/giveaway.ts is pure). Per request, uncached, select-limited, called only from
// /api/giveaway, /api/sister-giveaway, /api/giveaway/leaderboard, /api/admin/giveaway, /admin/giveaway and the draw:
// never from a public page.

export interface LiveWeight extends Points {
  /** Points: kept as `weight` so the draw, CSV and leaderboard read one number. */
  weight: number;
  /** Confirmed friends who joined through this account's invite link while the giveaway was open (before the cap). */
  referrals: number;
  /** Price alerts (by account or email) and sealed watches the account holds now. */
  watches: number;
  checkins: number;
  /** Admins run the site, and the rules exclude them from the draw. */
  admin: boolean;
}

type WeightUser = { id: string; email: string; isAdmin: boolean; premiumUntil: Date | null };
type WindowGiveaway = Pick<Giveaway, "key" | "opensAt" | "closesAt" | "checkinRule">;

async function allCheckinDays(giveaway: string, ids: string[], window: { gte: Date; lte: Date }): Promise<{ userId: string; day: string }[]> {
  const out: { userId: string; day: string }[] = [];
  const PAGE = 20_000;
  let cursor: string | undefined;
  for (;;) {
    const rows = await prisma.giveawayCheckin.findMany({
      where: { giveaway, userId: { in: ids }, createdAt: window },
      select: { id: true, userId: true, day: true },
      orderBy: { id: "asc" },
      take: PAGE,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    for (const r of rows) out.push({ userId: r.userId, day: r.day });
    if (rows.length < PAGE) return out;
    cursor = rows[rows.length - 1].id;
  }
}

/** Each account's points right now (lib/giveaway.ts entryPoints). */
export async function liveWeights(
  g: WindowGiveaway,
  users: WeightUser[],
  isAdminEmail: (e: string) => boolean,
): Promise<Map<string, LiveWeight>> {
  const out = new Map<string, LiveWeight>();
  if (users.length === 0) return out;
  const ids = users.map((u) => u.id);
  const emails = users.map((u) => u.email.toLowerCase());
  const window = { gte: new Date(g.opensAt), lte: new Date(g.closesAt) };
  const [byUser, byEmail, sealed, refs, checkins, claims, contrib, apps, discords, shares] = await Promise.all([
    prisma.priceAlert.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _count: { _all: true } }).catch(() => []),
    prisma.priceAlert.groupBy({ by: ["email"], where: { email: { in: emails } }, _count: { _all: true } }).catch(() => []),
    prisma.sealedWatch.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _count: { _all: true } }).catch(() => []),
    prisma.giveawayReferral
      .findMany({ where: { giveaway: g.key, referrerId: { in: ids } }, select: { referrerId: true, referredId: true }, take: 20_000 })
      .catch(() => []),
    // Every check-in day, not a count: a streak round (lib/giveaway.ts checkinRuleOf) scores the days in order. Read in full,
    // page by page, and a failure throws: a partial list would silently change the draw's weights.
    allCheckinDays(g.key, ids, window),
    prisma.giveawayEntry
      .findMany({ where: { giveaway: g.key, userId: { in: ids }, bonusClaimedAt: { not: null } }, select: { userId: true } })
      .catch(() => []),
    contributionPoints(ids, window).catch(() => new Map<string, number>()),
    prisma.giveawayEntry
      .findMany({ where: { giveaway: g.key, userId: { in: ids }, appClaimedAt: window }, select: { userId: true } })
      .catch(() => []),
    prisma.giveawayEntry
      .findMany({ where: { giveaway: g.key, userId: { in: ids }, discordClaimedAt: window }, select: { userId: true } })
      .catch(() => []),
    prisma.giveawayShare
      .findMany({ where: { giveaway: g.key, userId: { in: ids }, createdAt: window, status: { in: ["ok", "trust"] } }, select: { userId: true, kind: true, host: true, status: true } })
      .catch(() => []),
  ]);
  // A referral counts once the friend's account has a confirmed email, and never for the inviter's own account. A star friend
  // (lib/giveaway.ts STAR_REFERRAL_POINTS) also has Premium now, or STAR_FRIEND_CHECKINS check-ins in this giveaway.
  const friendIds = [...new Set(refs.map((r) => r.referredId))];
  const [friends, friendCheckins] = await Promise.all([
    prisma.user
      .findMany({ where: { id: { in: friendIds }, emailVerified: { not: null } }, select: { id: true, premiumUntil: true } })
      .catch(() => []),
    friendIds.length
      ? prisma.giveawayCheckin
          .groupBy({ by: ["userId"], where: { giveaway: g.key, userId: { in: friendIds }, createdAt: window }, _count: { _all: true } })
          .catch(() => [])
      : Promise.resolve([]),
  ]);
  const confirmed = new Set(friends.map((u) => u.id));
  const friendActive = new Map(friendCheckins.map((r) => [r.userId, r._count._all] as const));
  const nowMs = Date.now();
  const star = new Set(
    friends
      .filter((u) => (u.premiumUntil && u.premiumUntil.getTime() > nowMs) || (friendActive.get(u.id) ?? 0) >= STAR_FRIEND_CHECKINS)
      .map((u) => u.id),
  );
  const refCount = new Map<string, number>();
  const starCount = new Map<string, number>();
  for (const r of refs) {
    if (r.referrerId === r.referredId || !confirmed.has(r.referredId)) continue;
    refCount.set(r.referrerId, (refCount.get(r.referrerId) ?? 0) + 1);
    if (star.has(r.referredId)) starCount.set(r.referrerId, (starCount.get(r.referrerId) ?? 0) + 1);
  }
  const watches = new Map<string, number>();
  const add = (k: string | null, n: number) => k && watches.set(k, (watches.get(k) ?? 0) + n);
  for (const r of byUser) add(r.userId, r._count._all);
  for (const r of sealed) add(r.userId, r._count._all);
  const emailCount = new Map(byEmail.map((r) => [r.email, r._count._all] as const));
  // A price alert set on a sister site (SisterAlert: Dex, MTG, TCG Prices...) is a watch too: the sister giveaway pages promise the
  // free bonus for watching a price, and before 16 Dec 2026 only RiftCompare's own alerts counted, so 2 of 113 Dex and 1 of 73 MTG
  // entrants "had a watch". Rounds opening from BONUS_190_FROM only: a closed December round's weights never change.
  if (Date.parse(g.opensAt) >= Date.parse(BONUS_190_FROM)) {
    const sister = await prisma.sisterAlert
      .groupBy({ by: ["email"], where: { email: { in: emails } }, _count: { _all: true } })
      .catch(() => [] as { email: string; _count: { _all: number } }[]);
    for (const r of sister) {
      const k = r.email.toLowerCase();
      emailCount.set(k, (emailCount.get(k) ?? 0) + r._count._all);
    }
  }
  // One-time tasks (lib/giveaway.ts taskPoints), rounds opening from BONUS_190_FROM only: a finished profile and a 5-card collection.
  const taskOf = new Map<string, number>();
  if (Date.parse(g.opensAt) >= Date.parse(BONUS_190_FROM)) {
    const [profiles, cards] = await Promise.all([
      prisma.user
        .findMany({ where: { id: { in: ids } }, select: { id: true, handle: true, avatarPick: true, avatarImage: true, profileCover: true, favGame: true, collectorStyle: true } })
        .catch(() => []),
      prisma.collectionCard.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _count: { _all: true } }).catch(() => []),
    ]);
    const cardCount = new Map(cards.map((r) => [r.userId, r._count._all] as const));
    for (const u of profiles) {
      const hasPicture = !!u.avatarPick || !!u.avatarImage;
      const profileDone = profileCompleteness({ handle: u.handle, hasPicture, profileCover: u.profileCover, favGame: u.favGame, collectorStyle: u.collectorStyle }).pct === 100;
      taskOf.set(u.id, taskPoints({ profileDone, collectionCards: cardCount.get(u.id) ?? 0 }));
    }
  }
  const ebay = await purchasePointsFor(giveawayByKey(g.key), users);
  const checkinDays = new Map<string, string[]>();
  for (const r of checkins) checkinDays.set(r.userId, [...(checkinDays.get(r.userId) ?? []), r.day]);
  // The registry is the source of truth for a round's rule; an object passed in without one falls back to it.
  const rule = checkinRuleOf(giveawayByKey(g.key) ?? g);
  const weights = weightsOf(giveawayByKey(g.key) ?? g);
  const claimed = new Set(claims.map((c) => c.userId));
  const appOpened = new Set(apps.map((a) => a.userId));
  const inDiscord = new Set(discords.map((a) => a.userId));
  const sharesOf = new Map<string, { kind: string; host: string; status: string }[]>();
  for (const r of shares) sharesOf.set(r.userId, [...(sharesOf.get(r.userId) ?? []), r]);
  const now = Date.now();
  // Crowd unlock: every entrant gets the same extra tickets once the round has enough entrants (rounds opening from CROWD_FROM).
  const crowd = Date.parse(g.closesAt) > Date.parse(CROWD_FROM) ? crowdBonus(users.length) : 0;
  for (const u of users) {
    const premium = !!u.premiumUntil && u.premiumUntil.getTime() > now;
    const referrals = refCount.get(u.id) ?? 0;
    const held = (watches.get(u.id) ?? 0) + (emailCount.get(u.email.toLowerCase()) ?? 0);
    const days = checkinDays.get(u.id) ?? [];
    const c = new Set(days).size;
    const p = entryPoints({ premium, watches: held, bonusClaimed: claimed.has(u.id), checkins: c, checkinPoints: checkinPointsFor(rule, days), referrals, starReferrals: starCount.get(u.id) ?? 0, contributions: (contrib.get(u.id) ?? 0) + (taskOf.get(u.id) ?? 0), app: appOpened.has(u.id), discord: inDiscord.has(u.id), shares: sharePoints(sharesOf.get(u.id) ?? [], weights), igFollow: followed(sharesOf.get(u.id) ?? []), igSteps: (sharesOf.get(u.id) ?? []).some((r) => r.kind === IG_STEPS_KIND) ? IG_STEPS_POINTS : 0, weights, crowd, ebay: ebay.get(u.id) ?? 0, bonusPoints: bonusPointsOf(giveawayByKey(g.key) ?? {}) });
    out.set(u.id, { ...p, weight: p.points, referrals, watches: held, checkins: c, admin: u.isAdmin || isAdminEmail(u.email) });
  }
  return out;
}

export interface Entrant {
  userId: string;
  name: string;
  email: string;
  country: string | null;
  enteredAt: Date;
  /** Points (tickets). */
  weight: number;
  reason: EntryReason;
  referrals: number;
  checkins: number;
  showName: boolean;
  admin: boolean;
  site: string | null;
  // Conversion (lib/giveaway.ts giveawayFunnel).
  newAccount: boolean;
  fromGiveawayPage: boolean;
  watches: number;
  lastActiveAt: Date | null;
}

/** Every entry of one giveaway made inside its window, with its account and its points. */
export async function giveawayEntrants(g: WindowGiveaway, isAdminEmail: (e: string) => boolean): Promise<Entrant[]> {
  const entries = await prisma.giveawayEntry.findMany({
    where: { giveaway: g.key, createdAt: { gte: new Date(g.opensAt), lte: new Date(g.closesAt) } },
    select: { userId: true, createdAt: true, showName: true, site: true },
    orderBy: { createdAt: "asc" },
    take: 50_000,
  });
  const users = await prisma.user.findMany({
    where: { id: { in: entries.map((e) => e.userId) } },
    select: {
      id: true,
      email: true,
      displayName: true,
      preferredCountry: true,
      isAdmin: true,
      premiumUntil: true,
      createdAt: true,
      signupSource: true,
      lastActiveAt: true,
    },
  });
  const byId = new Map(users.map((u) => [u.id, u]));
  const live = await liveWeights(g, users, isAdminEmail);
  const out: Entrant[] = [];
  for (const e of entries) {
    const u = byId.get(e.userId);
    if (!u?.email) continue;
    const l = live.get(u.id);
    out.push({
      userId: u.id,
      name: u.displayName,
      email: u.email,
      country: u.preferredCountry,
      enteredAt: e.createdAt,
      weight: l?.weight ?? 10,
      reason: l?.reason ?? "base",
      referrals: l?.referrals ?? 0,
      checkins: l?.checkins ?? 0,
      showName: e.showName,
      admin: l?.admin ?? false,
      site: e.site,
      newAccount: u.createdAt >= new Date(g.opensAt),
      fromGiveawayPage: u.signupSource === "giveaway",
      watches: l?.watches ?? 0,
      lastActiveAt: u.lastActiveAt,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// One account's view and actions, the same for RiftCompare's session and a sister's token.

export interface MyGiveaway {
  state: "upcoming" | "open" | "closed";
  signedIn: true;
  emailVerified: boolean;
  entered: boolean;
  points: number;
  breakdown: { entry: number; bonus: number; bonusVia: string | null; checkin: number; referral: number; contribution: number; app: number; discord: number; share: number; igFollow: number; igSteps: number; ebay: number; referralsCounted: number; starCounted: number };
  /** The eBay purchase bonus (lib/ebay-bonus.ts), or null where it isn't on for this account. */
  ebay: MyEbayBonus | null;
  /** The entrant's own shared posts this round (never anyone else's; the Instagram follow is igFollow). */
  shares: { host: string; kind: string; status: string; reason: string | null }[];
  /** What each way of earning is worth this round (lib/giveaway.ts weightsOf): the panel's "how to earn" ladder reads it. */
  weights: RoundWeights;
  /** The Instagram handle the entrant said follows us this round, or null. */
  igFollow: { handle: string } | null;
  /** The round's Instagram post and where this entrant's bonus for it stands, or null when the round has no post. */
  igSteps: { post: string; points: number; name: string; status: string | null; reason: string | null } | null;
  /** TCG Prices' launch draw: whether this entrant has the home-screen points, and how many of the APP_POINTS_CAP are left. */
  app: { claimed: boolean; left: number } | null;
  checkins: number;
  checkedInToday: boolean;
  /** Consecutive Sydney days checked in, ending today or yesterday. */
  streak: number;
  /** How this round scores check-ins (lib/giveaway.ts checkinRuleOf). */
  checkinRule: "flat" | "streak";
  /** What today's check-in is (or was) worth, and tomorrow's if the streak holds. */
  checkinToday: number;
  checkinTomorrow: number;
  premium: boolean;
  showName: boolean;
  tickets: { from: number; to: number; total: number } | null;
  inviteUrl: string;
  referralPoints: number;
  starReferralPoints: number;
  starFriendCheckins: number;
}

export type Account = { id: string; email: string; isAdmin: boolean; premiumUntil: Date | null; emailVerified: Date | boolean | null };

export async function accountByEmail(email: string): Promise<Account | null> {
  return prisma.user
    .findUnique({ where: { email }, select: { id: true, email: true, isAdmin: true, premiumUntil: true, emailVerified: true } })
    .catch(() => null);
}

export async function myGiveaway(g: Giveaway, user: Account, isAdminEmail: (e: string) => boolean, inviteBase: string): Promise<MyGiveaway> {
  const now = new Date();
  const [entry, w, days, myShares, me] = await Promise.all([
    prisma.giveawayEntry.findUnique({ where: { giveaway_userId: { giveaway: g.key, userId: user.id } }, select: { showName: true } }),
    liveWeights(g, [user], isAdminEmail).then((m) => m.get(user.id)),
    prisma.giveawayCheckin.findMany({ where: { giveaway: g.key, userId: user.id }, select: { day: true }, orderBy: { day: "desc" }, take: 120 }),
    prisma.giveawayShare
      .findMany({ where: { giveaway: g.key, userId: user.id }, select: { host: true, kind: true, status: true, reason: true, url: true }, orderBy: { createdAt: "asc" }, take: 20 })
      .catch(() => []),
    g.igPost ? prisma.user.findUnique({ where: { id: user.id }, select: { handle: true, displayName: true } }).catch(() => null) : Promise.resolve(null),
  ]);
  const today = checkinDay(now);
  const dayList = days.map((d) => d.day);
  let tickets: MyGiveaway["tickets"] = null;
  if (entry && giveawayState(g, now) === "closed") {
    const all = (await giveawayEntrants(g, isAdminEmail)).filter((e) => !e.admin);
    const { runs, total } = assignTickets(all);
    const mine = runs.find((r) => r.userId === user.id);
    if (mine) tickets = { from: mine.from, to: mine.to, total };
  }
  const weights = weightsOf(g);
  const p = w ?? entryPoints({ premium: false, watches: 0, bonusClaimed: false, checkins: 0, referrals: 0, weights });
  const follow = myShares.find((r) => r.kind === "follow" && r.status !== "refused");
  const steps = myShares.find((r) => r.kind === IG_STEPS_KIND);
  const rule = checkinRuleOf(g);
  const outlook = checkinOutlook(rule, dayList, today);
  return {
    state: giveawayState(g, now),
    signedIn: true,
    emailVerified: !!user.emailVerified,
    entered: !!entry,
    points: entry ? p.points : 0,
    breakdown: { entry: p.entry, bonus: p.bonus, bonusVia: p.bonusVia, checkin: p.checkin, referral: p.referral, contribution: p.contribution, app: p.app, discord: p.discord, share: p.share, igFollow: p.igFollow, igSteps: p.igSteps, ebay: p.ebay, referralsCounted: p.referralsCounted, starCounted: p.starCounted },
    shares: myShares.filter((r) => r.kind !== "follow" && r.kind !== IG_STEPS_KIND).map(({ host, kind, status, reason }) => ({ host, kind, status, reason })),
    weights,
    igFollow: follow ? { handle: follow.url.replace(/^https:\/\/www\.instagram\.com\/|\/$/g, "") } : null,
    // The name to type in the comment: never an email, should an account have one as its display name.
    igSteps: g.igPost
      ? { post: g.igPost, points: IG_STEPS_POINTS, name: me?.handle ?? (me?.displayName.includes("@") ? "" : (me?.displayName ?? "")), status: steps?.status ?? null, reason: steps?.reason ?? null }
      : null,
    app: g.site === "tcgprices" ? { claimed: p.app > 0, left: await appPointsLeft(g) } : null,
    ebay: await myEbayBonus(g, user, !!entry),
    checkins: w?.checkins ?? 0,
    checkedInToday: dayList.includes(today),
    streak: outlook.streak,
    checkinRule: rule,
    checkinToday: outlook.today,
    checkinTomorrow: outlook.tomorrow,
    premium: !!user.premiumUntil && user.premiumUntil.getTime() > now.getTime(),
    showName: entry?.showName ?? true,
    tickets,
    inviteUrl: `${inviteBase}/giveaway?ref=${encodeURIComponent(user.id)}`,
    referralPoints: weights.referral,
    starReferralPoints: weights.starReferral,
    starFriendCheckins: STAR_FRIEND_CHECKINS,
  };
}

export type ActionResult = { ok: true } | { ok: false; status: number; error: string };

/** enter | checkin | claim-bonus | app | discord | share | show-name. Entering also checks in for today. */
export async function giveawayAction(
  g: Giveaway,
  user: Account,
  action: unknown,
  opts: { showName?: unknown; site?: string | null; ref?: unknown; discordCode?: unknown; shareUrl?: unknown; igHandle?: unknown } = {},
): Promise<ActionResult & { first?: boolean }> {
  const state = giveawayState(g, new Date());
  if (state !== "open") return { ok: false, status: 409, error: state === "upcoming" ? "Entries aren't open yet." : "Entries have closed." };
  if (!user.emailVerified) return { ok: false, status: 403, error: "Confirm your email address first, so we can reach you if you win." };
  const key = { giveaway_userId: { giveaway: g.key, userId: user.id } };
  const existing = await prisma.giveawayEntry.findUnique({ where: key, select: { id: true } });
  if (action === "enter") {
    let first = false;
    if (!existing) {
      try {
        await prisma.giveawayEntry.create({
          data: { giveaway: g.key, userId: user.id, weight: 10, showName: typeof opts.showName === "boolean" ? opts.showName : true, site: opts.site ?? null },
          select: { id: true },
        });
        first = true;
      } catch (e) {
        if ((e as { code?: string })?.code !== "P2002") throw e;
      }
      if (first && typeof opts.ref === "string") await creditReferral(g, opts.ref, user.id);
    }
    await checkIn(g, user.id);
    return { ok: true, first };
  }
  if (!existing) return { ok: false, status: 409, error: "Enter the giveaway first." };
  if (action === "checkin") {
    await checkIn(g, user.id);
    return { ok: true };
  }
  if (action === "claim-bonus") {
    await prisma.giveawayEntry.update({ where: key, data: { bonusClaimedAt: new Date() }, select: { id: true } });
    return { ok: true };
  }
  // TCG Prices' launch: opened from the home screen. Once per entrant, for the first APP_POINTS_CAP of the draw.
  if (action === "app" && g.site === "tcgprices") {
    const had = await prisma.giveawayEntry.findUnique({ where: key, select: { appClaimedAt: true } });
    if (had?.appClaimedAt) return { ok: true };
    if ((await appPointsLeft(g)) <= 0) return { ok: false, status: 409, error: "The home-screen points have all gone." };
    await prisma.giveawayEntry.update({ where: key, data: { appClaimedAt: new Date() }, select: { id: true } });
    return { ok: true };
  }
  // Joined the Discord hub: a code the bot gave the member for running /giveaway inside it (lib/discord/giveaway-code.ts).
  if (action === "discord") {
    const discordId = verifyDiscordCode(authSecret(), opts.discordCode);
    if (!discordId) return { ok: false, status: 400, error: "That Discord code didn't work or has expired. Run /giveaway in our Discord again for a new one." };
    const had = await prisma.giveawayEntry.findUnique({ where: key, select: { discordId: true } });
    if (had?.discordId) return { ok: true };
    try {
      await prisma.giveawayEntry.update({ where: key, data: { discordId, discordClaimedAt: new Date() }, select: { id: true } });
    } catch (e) {
      if ((e as { code?: string })?.code === "P2002") return { ok: false, status: 409, error: "That Discord account has already given its points to another entry in this giveaway." };
      throw e;
    }
    return { ok: true };
  }
  // A post the entrant shared (lib/giveaway.ts SHARE_POINTS / LINK_POINTS): read once now, and its verdict kept.
  if (action === "share") {
    // A new way to earn points never starts mid-round: sharing begins with the rounds that open from 15 Dec 2026 (Sydney).
    if (Date.parse(g.opensAt) < Date.parse(BONUS_190_FROM)) return { ok: false, status: 409, error: "Sharing points start with the next giveaway." };
    const c = checkShareUrl(opts.shareUrl);
    if (!c.ok) return { ok: false, status: 400, error: c.error };
    const mine = await prisma.giveawayShare.findMany({ where: { giveaway: g.key, userId: user.id }, select: { kind: true, status: true } });
    const live = mine.filter((r) => r.status !== "refused");
    if (c.kind === "social" && live.filter((r) => r.kind === "social").length >= MAX_SHARES + 2)
      return { ok: false, status: 409, error: `Social posts count on up to ${MAX_SHARES} platforms; you've added plenty.` };
    if (c.kind === "site" && live.some((r) => r.kind === "site")) return { ok: false, status: 409, error: "Your site post already counts. One per giveaway." };
    if (mine.length >= 20) return { ok: false, status: 429, error: "That's a lot of links for one giveaway. Try again next round." };
    const v = judgeSharePage(c.kind, await readSharedPage(c.url));
    try {
      await prisma.giveawayShare.create({
        data: { giveaway: g.key, userId: user.id, url: c.url, host: c.host, kind: c.kind, status: v.status, reason: v.status === "refused" ? v.reason : (v.note ?? null) },
        select: { id: true },
      });
    } catch (e) {
      if ((e as { code?: string })?.code === "P2002") return { ok: false, status: 409, error: "That post has already been added to this giveaway." };
      throw e;
    }
    return v.status === "refused" ? { ok: false, status: 422, error: v.reason } : { ok: true };
  }
  // Follows @riftcompare on Instagram (lib/giveaway.ts IG_FOLLOW_POINTS): the entrant's own word, one handle to one entry a round, and
  // the winner's handle checked by hand in the follower list before the prize is posted (Instagram gives no way to read followers).
  if (action === "ig-follow") {
    if (weightsOf(g).igFollow <= 0) return { ok: false, status: 409, error: "Instagram points start with the next giveaway." };
    const handle = igHandle(opts.igHandle);
    if (!handle) return { ok: false, status: 400, error: "Type your Instagram username, like @yourname." };
    const had = await prisma.giveawayShare.findFirst({ where: { giveaway: g.key, userId: user.id, kind: "follow" }, select: { id: true } });
    if (had) return { ok: true };
    try {
      await prisma.giveawayShare.create({
        data: { giveaway: g.key, userId: user.id, url: `https://www.instagram.com/${handle}/`, host: "instagram.com", kind: "follow", status: "trust", reason: "checked by hand if you win" },
        select: { id: true },
      });
    } catch (e) {
      if ((e as { code?: string })?.code === "P2002") return { ok: false, status: 409, error: "That Instagram account has already been added to another entry in this giveaway." };
      throw e;
    }
    return { ok: true };
  }
  if (action === "show-name" && typeof opts.showName === "boolean") {
    await prisma.giveawayEntry.update({ where: key, data: { showName: opts.showName }, select: { id: true } });
    return { ok: true };
  }
  return { ok: false, status: 400, error: "Unknown action." };
}

/** How many of APP_POINTS_CAP are left in this draw. */
export async function appPointsLeft(g: Giveaway): Promise<number> {
  const n = await prisma.giveawayEntry.count({ where: { giveaway: g.key, appClaimedAt: { not: null } } }).catch(() => APP_POINTS_CAP);
  return Math.max(0, APP_POINTS_CAP - n);
}

async function checkIn(g: Giveaway, userId: string): Promise<void> {
  const day = checkinDay(new Date());
  await prisma.giveawayCheckin
    .create({ data: { giveaway: g.key, userId, day }, select: { id: true } })
    .catch((e: unknown) => {
      if ((e as { code?: string })?.code !== "P2002") throw e;
    });
  // A giveaway check-in is also the day's member-rewards check-in (lib/loyalty.ts): one tap, both streaks.
  await recordLoyaltyDay(userId, g.site, day);
}

/**
 * A sister-site invite (`?ref=<RiftCompare account id>` on its /giveaway): credited when the friend's account is new (created in
 * the last day) and entering this giveaway for the first time, never to themselves. RiftCompare's own invites go through
 * lib/referral.ts at sign-up.
 */
async function creditReferral(g: Giveaway, ref: string, newUserId: string): Promise<void> {
  if (ref === newUserId || ref.length > 40) return;
  const [referrer, friend] = await Promise.all([
    prisma.user.findUnique({ where: { id: ref }, select: { id: true } }).catch(() => null),
    prisma.user.findUnique({ where: { id: newUserId }, select: { createdAt: true } }).catch(() => null),
  ]);
  if (!referrer || !friend || Date.now() - friend.createdAt.getTime() > 86_400_000) return;
  await prisma.giveawayReferral.create({ data: { giveaway: g.key, referrerId: referrer.id, referredId: newUserId }, select: { id: true } }).catch(() => {});
}

// ---------------------------------------------------------------------------------------------------------------
// The public view: counts, the top 100, and the winner once drawn. No email, no id.

export interface PublicWinner {
  name: string;
  country: string | null;
  ticket: number;
  totalTickets: number;
  entrants: number;
  drandRound: number;
  randomness: string;
  attempt: number;
  status: string;
  drawnAt: string;
}

type DrawLike = { giveaway: string; publicName: string };

/**
 * How a winner shows in public, only by their own choice (owner, 2026-12-15: winners shown only if they agree): once they claim, the
 * nickname they chose or their first name and initial, or "Anonymous winner" if they did not opt in. Before they claim: no name at
 * all, so a winner who never answers is never named.
 */
export const UNNAMED_WINNER = "Winner drawn";
async function spotlightNames(draws: (DrawLike & { winnerId: string })[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (draws.length === 0) return out;
  const claims = await prisma.giveawayClaim
    .findMany({
      where: { OR: draws.map((d) => ({ giveaway: d.giveaway, userId: d.winnerId })) },
      select: { giveaway: true, userId: true, spotlightName: true, spotlightHidden: true },
    })
    .catch(() => []);
  for (const d of draws) {
    const c = claims.find((x) => x.giveaway === d.giveaway && x.userId === d.winnerId);
    out.set(d.giveaway, !c ? UNNAMED_WINNER : c.spotlightHidden ? "Anonymous winner" : c.spotlightName?.trim() || d.publicName);
  }
  return out;
}

export async function latestWinner(giveaway: string): Promise<PublicWinner | null> {
  const draws = await prisma.giveawayDraw
    .findMany({ where: { giveaway }, orderBy: { attempt: "desc" }, take: 1 })
    .catch(() => []);
  const d = draws[0];
  if (!d) return null;
  const names = await spotlightNames([d]);
  return {
    name: names.get(d.giveaway) ?? UNNAMED_WINNER,
    country: names.get(d.giveaway) === UNNAMED_WINNER || names.get(d.giveaway) === "Anonymous winner" ? null : d.country,
    ticket: d.ticket,
    totalTickets: d.totalTickets,
    entrants: d.entrants,
    drandRound: d.drandRound,
    randomness: d.randomness,
    attempt: d.attempt,
    status: d.status,
    drawnAt: d.drawnAt.toISOString(),
  };
}

export interface WinnerCard extends PublicWinner {
  giveaway: string;
  site: GiveawaySite;
  /** The site's name and its giveaway page, for the network winners hub (owner, 2026-12-15). */
  siteName: string;
  giveawayUrl: string;
  title: string;
  prizeShort: string;
  imageUrl: string;
  closesAt: string;
  /** The deadline the current winner has to claim, while the prize is unclaimed (so the page can say what happens next). */
  claimBy: string | null;
}
export interface PendingDraw {
  giveaway: string;
  site: GiveawaySite;
  siteName: string;
  giveawayUrl: string;
  title: string;
  prizeShort: string;
  imageUrl: string;
  closesAt: string;
  drawOn: string;
}

/**
 * The Winners spotlight (owner, 2026-12-03): every closed round's winner, newest first, with the rounds still waiting for their
 * draw. Public name, country, ticket and the drand round only: no email, id or address. There is one winner per round: no redraws.
 */
export async function publicWinners(site: GiveawaySite | null, now: Date = new Date()): Promise<{ winners: WinnerCard[]; pending: PendingDraw[] }> {
  const closed = GIVEAWAYS.filter((g) => (!site || g.site === site) && giveawayState(g, now) === "closed");
  if (closed.length === 0) return { winners: [], pending: [] };
  const rows = await prisma.giveawayDraw
    .findMany({ where: { giveaway: { in: closed.map((g) => g.key) } }, orderBy: [{ giveaway: "asc" }, { attempt: "desc" }] })
    .catch(() => []);
  const latest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!latest.has(r.giveaway)) latest.set(r.giveaway, r);
  const names = await spotlightNames([...latest.values()]);
  const winners: WinnerCard[] = [];
  const pending: PendingDraw[] = [];
  for (const g of closed.sort((a, b) => Date.parse(b.closesAt) - Date.parse(a.closesAt))) {
    const d = latest.get(g.key);
    if (!d) {
      pending.push({ giveaway: g.key, site: g.site, siteName: GIVEAWAY_SITES[g.site].name, giveawayUrl: sitePath(g), title: g.title, prizeShort: g.prizeShort, imageUrl: g.imageUrl, closesAt: g.closesAt, drawOn: g.drawOn });
      continue;
    }
    // An expired final draw has no winner to show: the page says the prize was not awarded.
    if (d.status === "expired") continue;
    winners.push({
      giveaway: g.key,
      site: g.site,
      siteName: GIVEAWAY_SITES[g.site].name,
      giveawayUrl: sitePath(g),
      title: g.title,
      prizeShort: g.prizeShort,
      imageUrl: g.imageUrl,
      closesAt: g.closesAt,
      name: names.get(g.key) ?? UNNAMED_WINNER,
      // A country only beside a name the winner chose to show.
      country: (names.get(g.key) ?? UNNAMED_WINNER) === UNNAMED_WINNER || names.get(g.key) === "Anonymous winner" ? null : d.country,
      ticket: d.ticket,
      totalTickets: d.totalTickets,
      entrants: d.entrants,
      drandRound: d.drandRound,
      randomness: d.randomness,
      attempt: d.attempt,
      status: d.status,
      drawnAt: d.drawnAt.toISOString(),
      claimBy: d.status === "pending" ? d.claimBy.toISOString() : null,
    });
  }
  return { winners, pending };
}

export interface OpenRound {
  giveaway: string;
  site: GiveawaySite;
  siteName: string;
  game: string;
  giveawayUrl: string;
  title: string;
  prizeShort: string;
  imageUrl: string;
  closesAt: string;
}
/** Every round open now, on every site: the winners hub links each one (owner, 2026-12-15: "links to all the other websites"). */
export function openRounds(now: Date = new Date()): OpenRound[] {
  return GIVEAWAYS.filter((g) => giveawayState(g, now) === "open").map((g) => ({
    giveaway: g.key,
    site: g.site,
    siteName: GIVEAWAY_SITES[g.site].name,
    game: GIVEAWAY_SITES[g.site].game,
    giveawayUrl: sitePath(g),
    title: g.title,
    prizeShort: g.prizeShort,
    imageUrl: g.imageUrl,
    closesAt: g.closesAt,
  }));
}

export async function publicBoard(g: Giveaway, isAdminEmail: (e: string) => boolean) {
  const all = (await giveawayEntrants(g, isAdminEmail)).filter((e) => !e.admin);
  const points = all.reduce((s, e) => s + e.weight, 0);
  const top = [...all]
    .sort((a, b) => b.weight - a.weight || a.enteredAt.getTime() - b.enteredAt.getTime())
    .slice(0, 100)
    .map((e) => ({ name: publicName(e.name, e.showName), points: e.weight }));
  return { entrants: all.length, points, top };
}

// ---------------------------------------------------------------------------------------------------------------
// Top sharer of the month (lib/giveaway.ts SHARER_PRIZE): the month's referral rows, the friends with a confirmed email, the team
// left out, then the public short name (hidden when the sharer hid their name on any entry). No email, no id leaves this function
// except through the admin view (`withIds`).
export interface PublicSharer {
  name: string;
  friends: number;
}
export async function topSharers(
  isAdminEmail: (e: string) => boolean,
  now: Date = new Date(),
  opts: { limit?: number; withIds?: boolean } = {},
): Promise<{ month: string; from: string; to: string; started: boolean; top: (PublicSharer & { userId?: string })[] }> {
  const m = sydneyMonth(now);
  const started = now.getTime() >= Date.parse(SHARER_FROM);
  const out = { month: m.key, from: m.start.toISOString(), to: m.end.toISOString(), started, top: [] as (PublicSharer & { userId?: string })[] };
  if (!started) return out;
  const rows = await prisma.giveawayReferral.findMany({
    where: { createdAt: { gte: m.start, lt: m.end } },
    select: { referrerId: true, referredId: true, createdAt: true },
    take: 20_000,
  });
  if (!rows.length) return out;
  const ids = [...new Set(rows.flatMap((r) => [r.referrerId, r.referredId]))];
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, email: true, isAdmin: true, emailVerified: true, displayName: true } });
  const confirmed = new Set(users.filter((u) => u.emailVerified).map((u) => u.id));
  const excluded = new Set(users.filter((u) => u.isAdmin || isAdminEmail(u.email)).map((u) => u.id));
  const ranked = rankSharers(rows, confirmed, excluded).slice(0, opts.limit ?? SHARER_BOARD);
  if (!ranked.length) return out;
  const hidden = new Set(
    (await prisma.giveawayEntry.findMany({ where: { userId: { in: ranked.map((r) => r.referrerId) }, showName: false }, select: { userId: true } })).map((e) => e.userId),
  );
  const nameOf = new Map(users.map((u) => [u.id, u.displayName]));
  out.top = ranked.map((r) => ({
    name: publicName(nameOf.get(r.referrerId), !hidden.has(r.referrerId)),
    friends: r.friends,
    ...(opts.withIds ? { userId: r.referrerId } : {}),
  }));
  return out;
}
