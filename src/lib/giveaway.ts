// Prize draws on five sites (owner, 2026-11-18 for RiftCompare; 2026-11-22 for the network: "can we also do a Pokemon giveaway
// ... make all of that ... for Dex Compare as well ... MTG Compare ... Yu-Gi-Oh Compare and One Piece Compare ... these giveaways
// [every] 2 months ... a point system"). DECISIONS.md, 2026-11-22 "Giveaways on five sites, by points".
//
// ONE SERVICE, HERE. RiftCompare holds every entry (the sister sites have no database): its own page enters with the session, a
// sister's page with the premium-session token RiftCompare signed for that site (lib/sister-premium.ts, /api/sister-giveaway).
//
// RULES THE CODE HOLDS:
// - Free entry: an account with a confirmed email. One entry per account per giveaway (the unique (giveaway, userId) key).
// - Points are tickets. ENTRY_POINTS for entering, CHECKIN_POINTS for each Sydney day the entrant checks in, REFERRAL_POINTS for
//   each friend who joins through their invite link and confirms their email (up to MAX_REFERRALS), and BONUS_POINTS once.
// - NO PURCHASE NECESSARY: Premium members get BONUS_POINTS automatically, and every free account gets exactly the same
//   BONUS_POINTS, free, by watching any price or by pressing "Claim the free bonus" (bonusClaimedAt). So paying never buys a better
//   chance than a free account can have, which keeps it a free prize draw (sweepstakes) and not a lottery.
// - Points count only between `opensAt` and `closesAt`. The draw (lib/giveaway-draw.ts, scripts/giveaway-draw.ts) numbers every
//   point as a ticket, in entry order, and picks one with a public random number (the drand beacon round at the close), so
//   anyone can check it. The team is left out. The prize is the owner's own purchase or card.
// - Entries are private (never in PUBLIC_MODELS or data/public); only a short public name and points are shown.
//
// This file is pure (no database, no node built-ins) so the pages, the client islands, the API and the tests share it.

import { streakOutlook, streakPoints } from "./streak";

export type GiveawaySite = "rift" | "dex" | "mtg" | "ygo" | "op" | "tcgprices";

export interface GiveawaySiteInfo {
  name: string;
  /** Canonical origin, no trailing slash. */
  url: string;
  game: string;
  /** Whose trademarks the game and its cards are, for the rules' "Not sponsored" line. */
  owner: string;
}

export const GIVEAWAY_SITES: Record<GiveawaySite, GiveawaySiteInfo> = {
  rift: { name: "RiftCompare", url: "https://riftcompare.com", game: "Riftbound", owner: "Riot Games" },
  dex: { name: "DexCompare", url: "https://dexcompare.io", game: "Pokémon TCG", owner: "Nintendo, Creatures, GAME FREAK and The Pokémon Company" },
  mtg: { name: "MTG Compare", url: "https://mtgcompare.app", game: "Magic: The Gathering", owner: "Wizards of the Coast" },
  ygo: { name: "YGO Compare", url: "https://ygocompare.com", game: "Yu-Gi-Oh! TCG", owner: "Konami" },
  op: { name: "OP Compare", url: "https://opcompare.app", game: "One Piece Card Game", owner: "Bandai and Eiichiro Oda / Shueisha" },
  tcgprices: { name: "TCG Prices", url: "https://tcgprices.app", game: "Pokémon TCG", owner: "Nintendo, Creatures, GAME FREAK and The Pokémon Company" },
};

export interface Giveaway {
  key: string;
  site: GiveawaySite;
  title: string;
  /** Short name of the prize, for banners ("2 Delta Reign booster packs"). */
  prizeShort: string;
  prize: string;
  prizeDetail: string;
  /** The prize's page on its own site (a path), when it has one. */
  prizeHref?: string;
  /** RiftCompare's card slug, for the Rift prize's price link. */
  cardSlug?: string;
  imageUrl: string;
  /** A JPEG or PNG of the prize for the share image when there is no copy in assets/og (satori cannot draw WebP). */
  ogImageUrl?: string;
  /** Approximate value shown in the rules, from a store price on the day it was set. */
  approxValue: string;
  opensAt: string; // ISO
  closesAt: string; // ISO
  drawOn: string; // human date
  /**
   * How check-ins score (lib/streak.ts). "flat": CHECKIN_POINTS a day, the rule the December 2026 rounds opened with and keep
   * to their close (a published rule is never changed mid-round). "streak" (the default for every later round, owner
   * 2026-11-26): 1 on the first day of a streak, 2 on the second ... up to STREAK_CAP a day; a missed day starts again at 1.
   */
  checkinRule?: CheckinRule;
  /** The free / Premium bonus this round scores (BONUS_POINTS when absent; the December 2026 rounds keep DEC_BONUS_POINTS). */
  bonusPoints?: number;
  /** The round's Instagram post (its permalink): follow, like and tag a friend there for IG_STEPS_POINTS (lib/giveaway-ig.ts). */
  igPost?: string;
}

export type CheckinRule = "flat" | "streak";

/** A round's bonus: its own published number, else BONUS_POINTS. */
export function bonusPointsOf(g: Pick<Giveaway, "bonusPoints">): number {
  return g.bonusPoints ?? BONUS_POINTS;
}

/** A round's check-in rule: "streak" unless the round says "flat". */
export function checkinRuleOf(g: Pick<Giveaway, "checkinRule">): CheckinRule {
  return g.checkinRule === "flat" ? "flat" : "streak";
}

/** Points for an entrant's check-in days (Sydney YYYY-MM-DD, inside the window) under a round's rule. */
export function checkinPointsFor(rule: CheckinRule, days: string[]): number {
  return rule === "flat" ? new Set(days).size * CHECKIN_POINTS : streakPoints(days);
}

/** What today's check-in is (or was) worth under a rule, and tomorrow's if the streak holds. */
export function checkinOutlook(rule: CheckinRule, days: string[], today: string): { streak: number; today: number; tomorrow: number } {
  const o = streakOutlook(days, today);
  return rule === "flat" ? { streak: o.streak, today: CHECKIN_POINTS, tomorrow: CHECKIN_POINTS } : { streak: o.streak, today: o.today, tomorrow: o.tomorrow };
}

// Every giveaway closes on the 14th at 23:59 Sydney time and is drawn on the 15th; a new round opens on the 15th, every two
// months (owner, 2026-11-22: "every 2 months, because I think 1 month is too frequent"). The December round is the first on
// the four sister sites. Prizes for the sisters (owner: "less than $20 most recent booster pack ... from Good Games or like
// another TCG store in Australia"): the newest English booster pack of each game, as many as fit under A$20 at the Australian
// stores' in-stock prices on 22 Nov 2026 (tcgcompare's data/public).
const DEC_CLOSE = "2026-12-14T12:59:59Z"; // 14 Dec 2026, 23:59 AEDT (UTC+11)
const DEC_OPEN_SISTERS = "2026-11-22T00:00:00Z";
const POSTED = "shipped to anywhere we can legally post it, at our cost";
const POSTED_SINGLE = "in a sleeve and top loader, posted to anywhere we can legally post it, at our cost";
/** The next round opens as the December one closes: 15 Dec 2026 00:00 AEDT, and runs two months (14 Feb 2027 23:59 AEDT). */
const NEXT_OPEN = "2026-12-14T13:00:00Z";
const NEXT_CLOSE = "2027-02-14T12:59:59Z";

export const GIVEAWAYS: Giveaway[] = [
  {
    key: "mf-captain-2026-12",
    site: "rift",
    title: "Win a Miss Fortune, Captain alternate art",
    prizeShort: "a Miss Fortune, Captain alt art",
    prize: "Miss Fortune, Captain (Origins 162a/298, Showcase alternate art)",
    prizeDetail: "One English Riftbound single, ungraded, shipped in a sleeve and top loader to anywhere we can legally post it.",
    cardSlug: "miss-fortune-captain-ogn-162a-298",
    prizeHref: "/card/miss-fortune-captain-ogn-162a-298",
    imageUrl: "https://cdn.riftscribe.gg/cards/thumbnails/large/ogn-162a-298-482e5cf579f16711.webp",
    approxValue: "about US$36 (TCGplayer market price, 18 Nov 2026)",
    opensAt: "2026-11-18T00:00:00Z",
    closesAt: DEC_CLOSE,
    drawOn: "15 December 2026",
    checkinRule: "flat",
    bonusPoints: 40,
  },
  {
    key: "dex-delta-reign-2026-12",
    site: "dex",
    title: "Win 2 Delta Reign booster packs",
    prizeShort: "2 Delta Reign booster packs",
    prize: "Two Pokémon TCG Mega Evolution: Delta Reign (ME06) booster packs",
    prizeDetail: `Two sealed English booster packs, ${POSTED}.`,
    imageUrl: "https://tcgplayer-cdn.tcgplayer.com/product/712099_200w.jpg",
    approxValue: "about A$18 (two packs at A$8.95 to A$9.99 each at Australian stores, 22 Nov 2026)",
    opensAt: DEC_OPEN_SISTERS,
    closesAt: DEC_CLOSE,
    drawOn: "15 December 2026",
    checkinRule: "flat",
    bonusPoints: 40,
  },
  {
    key: "mtg-star-trek-2026-12",
    site: "mtg",
    title: "Win 2 Star Trek Play Boosters",
    prizeShort: "2 Star Trek Play Boosters",
    prize: "Two Magic: The Gathering Star Trek (TRK) Play Booster packs",
    prizeDetail: `Two sealed English Play Booster packs, ${POSTED}.`,
    imageUrl: "https://tcgplayer-cdn.tcgplayer.com/product/706136_200w.jpg",
    approxValue: "about A$17 (two packs at A$8 to A$10 each at Australian stores, 22 Nov 2026)",
    opensAt: DEC_OPEN_SISTERS,
    closesAt: DEC_CLOSE,
    drawOn: "15 December 2026",
    checkinRule: "flat",
    bonusPoints: 40,
  },
  {
    key: "ygo-beyond-the-brave-2026-12",
    site: "ygo",
    title: "Win 3 Beyond the Brave booster packs",
    prizeShort: "3 Beyond the Brave booster packs",
    prize: "Three Yu-Gi-Oh! TCG Beyond the Brave (BETB) 1st Edition booster packs",
    prizeDetail: `Three sealed English 1st Edition booster packs, ${POSTED}.`,
    imageUrl: "https://tcgplayer-cdn.tcgplayer.com/product/711264_200w.jpg",
    approxValue: "about A$18 (three packs at about A$6 each, 22 Nov 2026)",
    opensAt: DEC_OPEN_SISTERS,
    closesAt: DEC_CLOSE,
    drawOn: "15 December 2026",
    checkinRule: "flat",
    bonusPoints: 40,
  },
  {
    key: "op-op18-2026-12",
    site: "op",
    title: "Win an OP-18 The Dominance of God booster pack",
    prizeShort: "an OP-18 booster pack",
    prize: "One One Piece Card Game The Dominance of God (OP-18) booster pack",
    prizeDetail: `One sealed English booster pack, ${POSTED}.`,
    imageUrl: "https://tcgplayer-cdn.tcgplayer.com/product/712904_200w.jpg",
    approxValue: "about A$20 (in stock at Australian stores, 22 Nov 2026)",
    opensAt: DEC_OPEN_SISTERS,
    closesAt: DEC_CLOSE,
    drawOn: "15 December 2026",
    checkinRule: "flat",
    bonusPoints: 40,
  },
  // TCG Prices' launch draw for its collection app (owner's tap, 2026-11-26: "Yes, one pack, closes 14 Dec"). Same rules and
  // points as the others, plus APP_POINTS for the first APP_POINTS_CAP entrants who open the collection from their home screen.
  {
    key: "tcgprices-app-launch-2026-12",
    site: "tcgprices",
    title: "Win a Delta Reign booster pack",
    prizeShort: "a Delta Reign booster pack",
    prize: "One Pokémon TCG Mega Evolution: Delta Reign (ME06) booster pack",
    prizeDetail: `One sealed English booster pack, ${POSTED}.`,
    prizeHref: "/collection",
    imageUrl: "https://tcgplayer-cdn.tcgplayer.com/product/712099_200w.jpg",
    approxValue: "about A$9 (A$8.95 to A$9.99 at Australian stores, 22 Nov 2026)",
    opensAt: "2026-11-26T00:00:00Z",
    closesAt: DEC_CLOSE,
    drawOn: "15 December 2026",
    checkinRule: "flat",
    bonusPoints: 40,
  },
  // ---- The next rounds (owner, 2026-12-03: "the next giveaway should start as soon as possible"). Each opens the moment the
  // December round closes (15 Dec 2026, 00:00 Sydney) and runs two months, so a site always has a giveaway open and the
  // two-month cadence (owner, 2026-11-22) is kept. The prizes are about US$30 singles the owner buys on eBay and posts; the values
  // are TCGplayer market prices from the TCG Singles DB import of 2 Dec 2026. These rounds score check-ins as streaks (the default).
  {
    key: "lee-sin-centered-2027-02",
    site: "rift",
    title: "Win a Lee Sin, Centered promo (Origins 151b/298)",
    prizeShort: "a Lee Sin, Centered promo",
    prize: "Lee Sin, Centered (Origins 151b/298, Showcase promo)",
    prizeDetail: `One English Riftbound single, ungraded, ${POSTED_SINGLE}.`,
    cardSlug: "lee-sin-centered-ogn-151b-298-promo",
    prizeHref: "/card/lee-sin-centered-ogn-151b-298-promo",
    imageUrl: "https://static.dotgg.gg/riftbound/cards/OGN-151b.webp",
    ogImageUrl: "https://tcgplayer-cdn.tcgplayer.com/product/693156_in_400x400.jpg",
    approxValue: "about US$34 (lowest US store price on RiftCompare, 3 Dec 2026)",
    opensAt: NEXT_OPEN,
    closesAt: NEXT_CLOSE,
    drawOn: "15 February 2027",
    igPost: "https://www.instagram.com/p/DhsArool10k/",
  },
  {
    key: "dex-charizard-ex-2027-02",
    site: "dex",
    title: "Win a Charizard ex (Obsidian Flames, 215/197)",
    prizeShort: "a Charizard ex 215/197",
    prize: "Charizard ex (Obsidian Flames 215/197, Ultra Rare)",
    prizeDetail: `One English Pokémon TCG single, ungraded, ${POSTED_SINGLE}.`,
    imageUrl: "https://tcgplayer-cdn.tcgplayer.com/product/509963_200w.jpg",
    approxValue: "about US$16 (TCGplayer market price, 2 Dec 2026)",
    opensAt: NEXT_OPEN,
    closesAt: NEXT_CLOSE,
    drawOn: "15 February 2027",
  },
  {
    key: "mtg-birds-of-paradise-2027-02",
    site: "mtg",
    title: "Win a Birds of Paradise (Ravnica Remastered)",
    prizeShort: "a Birds of Paradise",
    prize: "Birds of Paradise (Ravnica Remastered, rare)",
    prizeDetail: `One English Magic: The Gathering single, ungraded, ${POSTED_SINGLE}.`,
    imageUrl: "https://tcgplayer-cdn.tcgplayer.com/product/517666_200w.jpg",
    approxValue: "about US$14 (TCGplayer market price, 2 Dec 2026)",
    opensAt: NEXT_OPEN,
    closesAt: NEXT_CLOSE,
    drawOn: "15 February 2027",
  },
  // Next rounds only for Dex Compare and MTG Compare (owner, 2026-12-03). TCG Prices, YGO Compare and OP Compare run no next round; their current round still draws and shows its winner.
];

/**
 * The prize a site has chosen for its next round but not yet named in full (no entry above), shown as "Next giveaway" only.
 * RiftCompare: the owner's Elysian-themed card (2026-12-03). Delete the teaser the day the round is added to GIVEAWAYS.
 */
export const NEXT_TEASERS: Partial<Record<GiveawaySite, { prizeShort: string; opensAt: string; closesAt: string; drawOn: string }>> = {
};

/** The round a site is running now: its open one, else the one that closed last (RiftCompare's own pages, emails and links). */
export function currentGiveaway(now: Date = new Date()): Giveaway {
  return giveawayFor("rift", now) ?? GIVEAWAYS[0];
}

/** The round that opens next on a site, while another is open or just closed. */
export function nextGiveawayFor(site: GiveawaySite, now: Date, list: Giveaway[] = GIVEAWAYS): Giveaway | null {
  return list.filter((g) => g.site === site && giveawayState(g, now) === "upcoming").sort((a, b) => Date.parse(a.opensAt) - Date.parse(b.opensAt))[0] ?? null;
}

/** The round that closed most recently on a site (its winner is the one in the spotlight), or null. */
export function lastClosedGiveawayFor(site: GiveawaySite, now: Date, list: Giveaway[] = GIVEAWAYS): Giveaway | null {
  return list.filter((g) => g.site === site && giveawayState(g, now) === "closed").sort((a, b) => Date.parse(b.closesAt) - Date.parse(a.closesAt))[0] ?? null;
}

/** "14 December 2026, 11:59 pm" in Sydney time (en-AU), for rules and timelines that name real moments. */
export function sydneyDateTime(iso: string | number | Date): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "long", year: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(/[\u202f\u00a0]/g, " ").toLowerCase();
  return `${day}, ${time}`;
}

/** Sydney's zone name on a date: "AEDT" in summer, "AEST" in winter. */
export function sydneyZone(iso: string | number | Date): string {
  return new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", timeZoneName: "short" }).formatToParts(new Date(iso)).find((p) => p.type === "timeZoneName")?.value ?? "Sydney time";
}

/** "14 December 2026" in Sydney time. */
export function sydneyDate(iso: string | number | Date): string {
  return new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
}

/** Days before the claim deadline when the winner gets a reminder email (the second is the last call). */
export const CLAIM_REMINDER_DAYS = [7, 2] as const;
/**
 * The claim window is two months from the draw (owner, 2026-12-16). A winner who has not claimed by then loses the window and the
 * prize expires. We never draw a new winner: a new winner could look like a scam to visitors, and a prize nobody collects saves
 * postage. After the window we may still send the prize, at our discretion and with no guarantee (the rules say so).
 */
export const CLAIM_MONTHS = 2;

/** When a claim window closes for a draw made at `drawnAt`: two calendar months later (UTC). */
export function claimDeadline(drawnAt: Date | number | string): Date {
  const d = new Date(drawnAt);
  d.setUTCMonth(d.getUTCMonth() + CLAIM_MONTHS);
  return d;
}

/**
 * The winner timeline the rules page and the terms show, in order, built from the round's own dates so it never goes stale.
 * Draw day is the day after the close (the draw runs every six hours and waits for drand's round at the close); the claim
 * window is two months from the draw, so the dates are "about": the winner's email carries the exact deadline.
 */
export function winnerTimeline(g: Pick<Giveaway, "closesAt" | "drawOn">): { when: string; what: string }[] {
  const drawDay = new Date(Date.parse(g.closesAt) + 86_400_000); // the 15th, the day after the 14th at 23:59 Sydney
  return [
    { when: sydneyDateTime(g.closesAt), what: "Entries close. Points stop counting." },
    { when: `${g.drawOn}`, what: "The draw runs from drand's public random number and the winner is announced in the Winners spotlight (public name and ticket only)." },
    { when: "Within hours of the draw", what: "We email the winner a private claim link. They confirm their email, choose how their name shows, and send a postal address." },
    {
      when: `About ${sydneyDate(claimDeadline(drawDay))}`,
      what: `Claim deadline, two months after the draw. We remind the winner ${CLAIM_REMINDER_DAYS.map((d) => `${d} days`).join(" and ")} before. No claim by then and the prize expires. We do not draw another winner.`,
    },
  ];
}

/** How often a new round opens (owner, 2026-11-22). */
export const GIVEAWAY_EVERY_MONTHS = 2;

export function giveawayByKey(key: string): Giveaway | null {
  return GIVEAWAYS.find((g) => g.key === key) ?? null;
}

export type GiveawayState = "upcoming" | "open" | "closed";

export function giveawayState(g: Pick<Giveaway, "opensAt" | "closesAt">, now: Date): GiveawayState {
  const t = now.getTime();
  if (t < Date.parse(g.opensAt)) return "upcoming";
  if (t > Date.parse(g.closesAt)) return "closed";
  return "open";
}

/** A site's giveaway to show now: the open one, else the next to open, else the one that closed last. */
export function giveawayFor(site: GiveawaySite, now: Date, list: Giveaway[] = GIVEAWAYS): Giveaway | null {
  const mine = list.filter((g) => g.site === site);
  return (
    mine.find((g) => giveawayState(g, now) === "open") ??
    mine.filter((g) => giveawayState(g, now) === "upcoming").sort((a, b) => Date.parse(a.opensAt) - Date.parse(b.opensAt))[0] ??
    mine.filter((g) => giveawayState(g, now) === "closed").sort((a, b) => Date.parse(b.closesAt) - Date.parse(a.closesAt))[0] ??
    null
  );
}

/** An entry counts only if it was made while the giveaway was open. */
export function entryCounts(g: Giveaway, createdAt: Date): boolean {
  return giveawayState(g, createdAt) === "open";
}

/** The owner hears about the first entry and every 50th, not each one (the inbox mail cap is shared). */
export function notifyOnCount(count: number): boolean {
  return count === 1 || (count > 0 && count % 50 === 0);
}

// ---------------------------------------------------------------------------------------------------------------
// POINTS (owner, 2026-11-22: "if you're just a user, you get 10 points. And if you check in every day, you get 5 points. And if
// you're a premium user, you get 50 points ... If you refer people, you get like 25 points each"). Every point is one ticket.
export const ENTRY_POINTS = 10;
/**
 * Premium's extra, which a free account gets too by watching a price or claiming it (no purchase necessary). Owner, 2026-12-10:
 * "premium members get 200 entries", from the rounds that open 15 Dec 2026 (Sydney): 190 + the 10 for entering = 200, and every
 * free account can still reach the same 200 free. The December 2026 rounds keep their published 40 to their close.
 */
export const BONUS_POINTS = 190;
/** The bonus the December 2026 rounds opened with (a published rule is never changed mid-round). */
export const DEC_BONUS_POINTS = 40;
/** When the 190 bonus starts: the moment the December rounds close and the next ones open (15 Dec 2026, 00:00 Sydney). */
export const BONUS_190_FROM = "2026-12-14T13:00:00Z";
/** The bonus to show in copy today: 40 while the December rounds run, 190 after. */
export function bonusShown(now: Date = new Date()): number {
  return now.getTime() < Date.parse(BONUS_190_FROM) ? DEC_BONUS_POINTS : BONUS_POINTS;
}
/** Entering plus the bonus, as shown today: 50 in December, 200 after (what Premium starts on, and every free account can reach). */
export function startShown(now: Date = new Date()): number {
  return ENTRY_POINTS + bonusShown(now);
}
/** What a Premium member starts on: 50. */
export const PREMIUM_START_POINTS = ENTRY_POINTS + BONUS_POINTS;
export const CHECKIN_POINTS = 5;
/**
 * A friend who joins with the entrant's link and confirms their email. Owner, 2026-12-15: "referring a friend gives you 5 times the
 * value" of being a member (ENTRY_POINTS = 10, the base): 50, from the rounds that opened 15 Dec 2026. The December 2026 rounds keep
 * their published 25 (DEC_WEIGHTS), so their draws can always be re-checked.
 */
export const REFERRAL_POINTS = 100;
/**
 * A "star" friend (owner, 2026-11-22: "if you refer someone and they sign up to premium, then you will get 100 points"): a referred
 * friend who takes Premium, OR who checks in on STAR_FRIEND_CHECKINS days of the same giveaway. The free route is what keeps the
 * draw "no purchase necessary": a friend's purchase never earns more than a friend's free activity can.
 */
export const STAR_REFERRAL_POINTS = 200;
export const STAR_FRIEND_CHECKINS = 3;
/**
 * TCG Prices' launch (2026-11-26): points for opening the collection app from the home screen, once per entrant, for the first
 * APP_POINTS_CAP entrants of that draw. Free for anyone (no purchase), so the draw stays a free prize draw.
 */
export const APP_POINTS = 25;
export const APP_POINTS_CAP = 500;
export const MAX_REFERRALS = 20;
/** The 15 Dec 2026 rounds were published with a cap of ten friends; the 18 Dec boost (owner: "reward people even more for sharing") lifts it to MAX_REFERRALS for open rounds only. */
export const DEC_MAX_REFERRALS = 10;
/**
 * Joined the Discord hub (owner, 2026-12-07: "joining the discord server gives you more entries into the giveaway"). Once per entrant
 * per round, proved by Discord itself: the member runs /giveaway INSIDE the hub, Discord signs that interaction, and the bot answers
 * with a short-lived signed code (lib/discord/giveaway-code.ts) that the giveaway box redeems. One Discord account gives its points to
 * one entry per round. Free for anyone (joining costs nothing), so the draw stays a free prize draw. Every open round, the December
 * ones included: it only adds a free way to score, it changes no published rule.
 */
export const DISCORD_POINTS = 30;
export const DISCORD_HUB_INVITE = "https://discord.gg/cdJEpmuTW2";

// ---------------------------------------------------------------------------------------------------------------
// SHARING (owner, 2026-12-10: "make the giveaway a channel for backlinks and getting people to post on social media … that gives
// them more entries"). An entrant pastes the link of their own public post; the server reads it once (giveaway-share.ts) and the
// points count while the round is open. Every route is free, so the draw stays "no purchase necessary".
// - A social post (SOCIAL_SHARE_HOSTS): SHARE_POINTS each, up to MAX_SHARES posts on different platforms. It must link our giveaway
//   or name our site, and say #giveaway (a rewarded post has to say so: FTC / ACCC). Platforms that hide posts from a plain read
//   are taken on trust and checked by hand on the winner's entry before the prize is sent; a fake one voids the win.
// - A post on the entrant's own blog, site or forum: LINK_POINTS once. The link to us must be rel="nofollow", "sponsored" or "ugc"
//   (owner's tap, 2026-12-10): a rewarded link is a paid link to Google, and a followed one breaks its spam policy.
// - Never Reddit (subreddit rules; we are banned in some), never a purchase, never tagging friends, never a copied post.
export const SHARE_POINTS = 30;
export const MAX_SHARES = 3;
export const LINK_POINTS = 100;
/**
 * A post or reel on the entrant's own Instagram about the giveaway (owner, 2026-12-15: "sharing our page on your Instagram ... 6 times
 * the value"): 60 instead of SHARE_POINTS. Instagram hides posts from a plain read, so it is taken on trust and the winner's post is
 * checked by hand before the prize is posted (as every unreadable social post already was). Only a post or reel link counts: a story
 * is gone in a day, so nobody could ever check it.
 */
export const IG_SHARE_POINTS = 100;
/**
 * Following @riftcompare on Instagram (owner, 2026-12-15: "following us on Instagram gives you 2 times the value"): 20, once a round.
 * Instagram gives no way to read who follows an account, so this is honest self-attestation: the entrant types their handle, one handle
 * gives its points to one entry a round, and the winner's handle is checked by hand in the account's follower list before the prize is
 * posted (not following = the win is not awarded). Stored as a GiveawayShare row of kind "follow" (no new table).
 */
export const IG_FOLLOW_POINTS = 20;
export const OUR_INSTAGRAM = "riftcompare";
export const OUR_INSTAGRAM_URL = `https://www.instagram.com/${OUR_INSTAGRAM}/`;

/**
 * What each way of earning is worth in a round (owner, 2026-12-15, as multiples of the base ENTRY_POINTS = 10): member 1x, daily check-in
 * up to 1x a day, Instagram follow 2x, Discord 3x, friend 5x, Instagram share 6x, Premium 20x (200 in all; every free account can still
 * reach the same 200 by watching a price or claiming the free bonus, so the draw stays "no purchase necessary"). Rounds that opened
 * before 15 Dec 2026 keep the numbers they were published with (DEC_WEIGHTS): a draw must always re-check from its own rules.
 */
export interface RoundWeights {
  entry: number;
  /** The most one day's check-in is worth (5 flat in December; up to STREAK_CAP on a streak). */
  checkinMax: number;
  igFollow: number;
  discord: number;
  referral: number;
  starReferral: number;
  igShare: number;
  social: number;
  maxShares: number;
  siteLink: number;
  bonus: number;
  /** Most friends that score. */
  maxReferrals: number;
}
export const DEC_WEIGHTS: RoundWeights = { entry: 10, checkinMax: 5, igFollow: 0, discord: 25, referral: 25, starReferral: 100, igShare: 20, social: 20, maxShares: 3, siteLink: 50, bonus: 40, maxReferrals: DEC_MAX_REFERRALS };
export const ROUND_WEIGHTS: RoundWeights = {
  entry: ENTRY_POINTS,
  checkinMax: 10,
  igFollow: IG_FOLLOW_POINTS,
  discord: DISCORD_POINTS,
  referral: REFERRAL_POINTS,
  starReferral: STAR_REFERRAL_POINTS,
  igShare: IG_SHARE_POINTS,
  social: SHARE_POINTS,
  maxShares: MAX_SHARES,
  siteLink: LINK_POINTS,
  bonus: BONUS_POINTS,
  maxReferrals: MAX_REFERRALS,
};
/** A round's weights: December 2026's for the rounds that opened before 15 Dec 2026 (Sydney), the current ones after. */
export function weightsOf(g: Pick<Giveaway, "opensAt" | "bonusPoints">): RoundWeights {
  const w = Date.parse(g.opensAt) < Date.parse(BONUS_190_FROM) ? DEC_WEIGHTS : ROUND_WEIGHTS;
  return { ...w, bonus: g.bonusPoints ?? w.bonus };
}
/**
 * CROWD UNLOCKS (owner, 2026-12-18: "reward people even more for sharing it, and have more rewards"): once a round has this many
 * entrants, EVERY entrant gets the listed tickets on top, so each friend an entrant brings makes the whole room richer. Tickets
 * are free (no prize is added, so no spend). Cumulative; rounds still open at CROWD_FROM (the Feb 2027 ones), a drawn round never changes.
 */
export const CROWD_FROM = "2026-12-18T00:00:00Z";
export const CROWD_STEPS: { entrants: number; tickets: number }[] = [
  { entrants: 100, tickets: 20 },
  { entrants: 250, tickets: 30 },
  { entrants: 500, tickets: 50 },
  { entrants: 1000, tickets: 100 },
];
export function crowdBonus(entrants: number): number {
  return CROWD_STEPS.filter((s) => entrants >= s.entrants).reduce((a, s) => a + s.tickets, 0);
}
/** The next unlock above `entrants`, or null. */
export function nextCrowdStep(entrants: number): { entrants: number; tickets: number } | null {
  return CROWD_STEPS.find((s) => entrants < s.entrants) ?? null;
}

/**
 * ONE-TIME TASKS (owner, 2026-12-19: "more channels to give people giveaway points", only things that need nobody's help): a finished
 * profile (all five profile-extras parts) and a collection of at least TASK_COLLECTION_MIN different cards are each worth TASK_POINTS,
 * once per round, read from the account as it stands at the draw (like a price watch). Rounds opening from BONUS_190_FROM only. They are
 * counted in the "community" points. A price alert already gives the free bonus, so it is not a task.
 */
export const TASK_POINTS = 20;
export const TASK_COLLECTION_MIN = 5;
export function taskPoints(t: { profileDone: boolean; collectionCards: number }): number {
  return (t.profileDone ? TASK_POINTS : 0) + (t.collectionCards >= TASK_COLLECTION_MIN ? TASK_POINTS : 0);
}

/** The multiple of the base a weight is ("×5"), for the "how to earn" ladder. */
export function multiple(points: number, w: Pick<RoundWeights, "entry"> = ROUND_WEIGHTS): number {
  return Math.round((points / w.entry) * 10) / 10;
}

/** An Instagram handle as typed ("@Some.Name", a profile link): the bare handle, or null if it can't be one. */
export function igHandle(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let h = raw.trim();
  const m = /instagram\.com\/([A-Za-z0-9._]+)/i.exec(h);
  if (m) h = m[1];
  h = h.replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(h) || h === OUR_INSTAGRAM || /^\.|\.$|\.\./.test(h)) return null;
  return h;
}

/** Instagram links that can be checked later: a post or a reel (never a story or a profile). */
export function isInstagramPostPath(pathname: string): boolean {
  return /^\/(?:[a-z0-9._]+\/)?(?:p|reel|reels|tv)\/[A-Za-z0-9_-]+/i.test(pathname);
}

/** Platforms whose posts count as social shares. */
export const SOCIAL_SHARE_HOSTS = ["x.com", "twitter.com", "instagram.com", "tiktok.com", "threads.net", "threads.com", "bsky.app", "youtube.com", "youtu.be", "facebook.com", "fb.com"] as const;
/** Hosts we never award (their rules forbid rewarded posts, or a link there is never the entrant's own post). */
export const REFUSED_SHARE_HOSTS = ["reddit.com", "redd.it", "amazon.com", "ebay.com", "tcgplayer.com", "discord.com", "discord.gg", "bit.ly", "t.co", "tinyurl.com", "linktr.ee"] as const;

const hostIs = (host: string, list: readonly string[]) => list.some((h) => host === h || host.endsWith(`.${h}`));

/** Our own hosts (a post on our own site is never a share). */
export function ourHosts(): string[] {
  return Object.values(GIVEAWAY_SITES).map((s) => new URL(s.url).hostname);
}

export type ShareKind = "social" | "site";
export type ShareCheck = { ok: true; url: string; host: string; kind: ShareKind } | { ok: false; error: string };

/** Is this pasted link one we can take? Pure: no fetch. */
export function checkShareUrl(raw: unknown): ShareCheck {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 500) return { ok: false, error: "Paste the full link to your post." };
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { ok: false, error: "That doesn't look like a link. Paste the full address, starting https://" };
  }
  if (u.protocol !== "https:") return { ok: false, error: "The link has to start with https://" };
  if (u.username || u.password || (u.port && u.port !== "443")) return { ok: false, error: "That link can't be checked." };
  const host = u.hostname.toLowerCase().replace(/^www\.|^m\.|^mobile\./, "");
  // Never a bare address or an internal name: the server reads the page, so it must be a public site.
  if (!host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":") || /(^|\.)(local|localhost|internal|lan|home|arpa)$/.test(host))
    return { ok: false, error: "That link can't be checked." };
  if (hostIs(host, ourHosts())) return { ok: false, error: "That's our own site. Paste the link to your post about the giveaway." };
  if (hostIs(host, REFUSED_SHARE_HOSTS)) return { ok: false, error: "Posts there don't earn points (that site's rules don't allow rewarded posts)." };
  if (host === "instagram.com" && !isInstagramPostPath(u.pathname))
    return { ok: false, error: "Paste the link to your Instagram post or reel (Share, then Copy link). Stories disappear after a day, so they can't be checked." };
  u.hash = "";
  return { ok: true, url: u.toString(), host, kind: hostIs(host, SOCIAL_SHARE_HOSTS) ? "social" : "site" };
}

export type ShareVerdict = { status: "ok" | "trust"; note?: string } | { status: "refused"; reason: string };

/**
 * What a read of the post says. `html` is null when the page couldn't be read (blocked, sign-in wall, timeout): a social post is
 * then taken on trust (checked by hand on a winner's entry), a site post is refused (a site must be readable to prove its link).
 */
export function judgeSharePage(kind: ShareKind, html: string | null): ShareVerdict {
  const hosts = ourHosts();
  if (html === null) return kind === "social" ? { status: "trust", note: "This platform hides posts from a quick read: it's checked by hand if you win." } : { status: "refused", reason: "We couldn't read that page. It has to be public." };
  const text = html.slice(0, 2_000_000);
  if (kind === "social") {
    const mentions = hosts.some((h) => text.toLowerCase().includes(h)) || /riftcompare|dexcompare|mtg ?compare|ygo ?compare|op ?compare|tcg ?prices/i.test(text);
    // Many platforms serve a bare shell to a plain read; only a page that clearly has the post and lacks us is refused.
    if (mentions) return /#giveaway/i.test(text) ? { status: "ok" } : { status: "refused", reason: "Add #giveaway to the post (a rewarded post has to say so), then paste it again." };
    return { status: "trust", note: "We couldn't see the post's text: it's checked by hand if you win." };
  }
  const links = [...text.matchAll(/<a\b[^>]*>/gi)].map((m) => m[0]).filter((tag) => {
    const href = /\bhref\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1] ?? "";
    try {
      const h = new URL(href).hostname.toLowerCase().replace(/^www\./, "");
      return hostIs(h, hosts);
    } catch {
      return false;
    }
  });
  if (links.length === 0) return { status: "refused", reason: "We couldn't find a link to our site on that page." };
  const followed = links.filter((tag) => !/\brel\s*=\s*["']?[^"'>]*\b(nofollow|sponsored|ugc)\b/i.test(tag));
  if (followed.length) return { status: "refused", reason: 'Add rel="nofollow" (or "sponsored") to the link to us, then paste it again. A link someone is rewarded for has to say so.' };
  return { status: "ok" };
}

/** Points from shares that count: SHARE_POINTS a social post (different platforms, up to MAX_SHARES) and LINK_POINTS for a site. */
export function sharePoints(rows: { kind: string; host: string; status: string }[], w: Pick<RoundWeights, "social" | "igShare" | "maxShares" | "siteLink"> = DEC_WEIGHTS): number {
  const counted = rows.filter((r) => r.status === "ok" || r.status === "trust");
  const platforms = [...new Set(counted.filter((r) => r.kind === "social").map((r) => (r.host === "twitter.com" ? "x.com" : r.host === "youtu.be" ? "youtube.com" : r.host === "fb.com" ? "facebook.com" : r.host === "threads.com" ? "threads.net" : r.host)))];
  // Instagram first, so the cap keeps the post worth the most.
  platforms.sort((a, b) => (b === "instagram.com" ? 1 : 0) - (a === "instagram.com" ? 1 : 0));
  const social = platforms.slice(0, w.maxShares).reduce((sum, h) => sum + (h === "instagram.com" ? w.igShare : w.social), 0);
  const site = counted.some((r) => r.kind === "site");
  return social + (site ? w.siteLink : 0);
}

/** Has this entrant told us their Instagram handle (a "follow" row that still counts)? */
export function followed(rows: { kind: string; status: string }[]): boolean {
  return rows.some((r) => r.kind === "follow" && (r.status === "ok" || r.status === "trust"));
}

export type BonusVia = "premium" | "watch" | "claim";
/** Kept for the admin page's "why" column: the bonus's source, or "base". */
export type EntryReason = BonusVia | "base";

export interface PointsInput {
  premium: boolean;
  /** Price alerts and sealed watches the account holds now (any of our sites). */
  watches: number;
  /** The entrant pressed "Claim the free bonus". */
  bonusClaimed: boolean;
  /** Sydney days checked in while the giveaway was open. */
  checkins: number;
  /** Check-in points already scored by the round's rule (checkinPointsFor); when absent, checkins × CHECKIN_POINTS. */
  checkinPoints?: number;
  /** Confirmed friends who joined through the invite link while it was open. */
  referrals?: number;
  /** Of those, friends with Premium or STAR_FRIEND_CHECKINS check-ins (worth STAR_REFERRAL_POINTS each). */
  starReferrals?: number;
  /** Community contribution points made while it was open (lib/contributions.ts: votes, flags, pulse answers, pull logs; capped a day). */
  contributions?: number;
  /** Opened the collection app from the home screen (APP_POINTS, TCG Prices' launch draw only). */
  app?: boolean;
  /** Redeemed a /giveaway code from the Discord hub this round (DISCORD_POINTS). */
  discord?: boolean;
  /** The round's bonus (bonusPointsOf); BONUS_POINTS when absent. */
  bonusPoints?: number;
  /** Points from the entrant's shared posts (sharePoints). */
  shares?: number;
  /** Said they follow us on Instagram this round (IG_FOLLOW_POINTS). */
  igFollow?: boolean;
  /** Points for all the steps on the round's Instagram post (lib/giveaway-ig.ts IG_STEPS_POINTS). */
  igSteps?: number;
  /** The round's weights (weightsOf); the current ones when absent. */
  weights?: RoundWeights;
  /** Points from confirmed eBay purchases (lib/ebay-bonus.ts purchasePoints). */
  ebay?: number;
  /** The round's crowd bonus (crowdBonus): tickets every entrant gets once enough people have entered. */
  crowd?: number;
}

export interface Points {
  points: number;
  entry: number;
  bonus: number;
  bonusVia: BonusVia | null;
  checkin: number;
  referral: number;
  /** Community contribution points (lib/contributions.ts). */
  contribution: number;
  /** APP_POINTS, or 0. */
  app: number;
  /** DISCORD_POINTS, or 0. */
  discord: number;
  /** Shared posts (sharePoints), or 0. */
  share: number;
  /** Instagram follow (IG_FOLLOW_POINTS), or 0. */
  igFollow: number;
  /** All the steps on the Instagram post (IG_STEPS_POINTS), or 0. */
  igSteps: number;
  /** Confirmed eBay purchases (lib/ebay-bonus.ts), or 0. */
  ebay: number;
  /** Crowd bonus tickets (crowdBonus), or 0. */
  crowd: number;
  /** Friends counted (after the cap). */
  referralsCounted: number;
  /** Of those, star friends (Premium or active). */
  starCounted: number;
  reason: EntryReason;
}

export function entryPoints(p: PointsInput): Points {
  const bonusVia: BonusVia | null = p.premium ? "premium" : p.watches > 0 ? "watch" : p.bonusClaimed ? "claim" : null;
  const referralsCounted = Math.max(0, Math.min((p.weights ?? ROUND_WEIGHTS).maxReferrals, Math.floor(p.referrals ?? 0)));
  const checkins = Math.max(0, Math.floor(p.checkins));
  const w = p.weights ?? ROUND_WEIGHTS;
  const entry = w.entry;
  const bonus = bonusVia ? (p.bonusPoints ?? w.bonus) : 0;
  const checkin = p.checkinPoints !== undefined ? Math.max(0, Math.floor(p.checkinPoints)) : checkins * CHECKIN_POINTS;
  // Star friends count first, so the cap of ten keeps the best ones.
  const starCounted = Math.max(0, Math.min(referralsCounted, Math.floor(p.starReferrals ?? 0)));
  const referral = starCounted * w.starReferral + (referralsCounted - starCounted) * w.referral;
  const contribution = Math.max(0, Math.floor(p.contributions ?? 0));
  const app = p.app ? APP_POINTS : 0;
  const discord = p.discord ? w.discord : 0;
  const share = Math.max(0, Math.floor(p.shares ?? 0));
  const igFollow = p.igFollow ? w.igFollow : 0;
  const crowd = Math.max(0, Math.floor(p.crowd ?? 0));
  const ebay = Math.max(0, Math.floor(p.ebay ?? 0));
  const igSteps = Math.max(0, Math.floor(p.igSteps ?? 0));
  return { points: entry + bonus + checkin + referral + contribution + app + discord + share + igFollow + igSteps + crowd + ebay, igSteps, crowd, ebay, entry, bonus, bonusVia, checkin, referral, contribution, app, discord, share, igFollow, referralsCounted, starCounted, reason: bonusVia ?? "base" };
}

// ---------------------------------------------------------------------------------------------------------------
// TICKETS. Every point is a numbered ticket. Entrants are numbered in the order they entered (then by account id, so a tie can
// never reorder), each holding a run of consecutive numbers: the first entrant with 50 points holds #1 to #50, the next starts
// at #51. The draw picks one number (lib/giveaway-draw.ts) and whoever holds it wins.
export interface TicketRun {
  userId: string;
  from: number;
  to: number;
}

export function assignTickets<T extends { userId: string; enteredAt: Date; weight: number }>(rows: T[]): { runs: (TicketRun & { row: T })[]; total: number } {
  const sorted = [...rows]
    .filter((r) => Number.isInteger(r.weight) && r.weight > 0)
    .sort((a, b) => a.enteredAt.getTime() - b.enteredAt.getTime() || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0));
  let next = 1;
  const runs = sorted.map((row) => {
    const run = { userId: row.userId, from: next, to: next + row.weight - 1, row };
    next += row.weight;
    return run;
  });
  return { runs, total: next - 1 };
}

/** Who holds ticket `n`. */
export function ticketHolder<R extends TicketRun>(runs: R[], n: number): R | null {
  let lo = 0;
  let hi = runs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = runs[mid];
    if (n < r.from) hi = mid - 1;
    else if (n > r.to) lo = mid + 1;
    else return r;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// THE DRAW'S PUBLIC RANDOM NUMBER: the League of Entropy's drand beacon (the "default" mainnet chain, a new verifiable random
// value every 30 seconds since 2020, https://drand.love). The draw uses the first round published at or after the close, so
// nobody (us included) can know it while entries are open, and anyone can look it up afterwards.
export const DRAND_GENESIS = 1595431050;
export const DRAND_PERIOD = 30;
export const DRAND_API = "https://api.drand.sh/public";

/** The first drand round published at or after `iso`. Round r is published at GENESIS + (r - 1) × PERIOD. */
export function drandRoundAt(iso: string): number {
  const t = Math.floor(Date.parse(iso) / 1000);
  return Math.max(1, Math.ceil((t - DRAND_GENESIS) / DRAND_PERIOD) + 1);
}

/** The public page where anyone can read a round. */
export function drandRoundUrl(round: number): string {
  return `${DRAND_API}/${round}`;
}

/** The days, in Sydney time, a check-in is counted on ("2026-11-22"). */
export function checkinDay(now: Date): string {
  return sydneyDay(now);
}

// The sister pages show the same giveaway from this API; their own copy lives in their repos.
export function sitePath(g: Giveaway): string {
  return `${GIVEAWAY_SITES[g.site].url}/giveaway`;
}

/** The leaderboard's public name: first name and last initial ("Bill Y."), never an email or a full surname. */
export function publicName(displayName: string | null | undefined, show: boolean): string {
  if (!show) return "Anonymous entrant";
  const clean = (displayName ?? "").replace(/\S+@\S+/g, "").replace(/[^\p{L}\p{N} .'_-]/gu, "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Anonymous entrant";
  const first = parts[0].slice(0, 20);
  if (parts.length > 1) return `${first} ${parts[parts.length - 1][0].toUpperCase()}.`;
  // One word with digits, dots or underscores is usually an email's local part or a handle: keep three characters.
  return /[\d._]/.test(first) ? `${first.slice(0, 3)}***` : first;
}

/** A weighted draw: each item's chance is its weight over the total. `rand(n)` returns an integer in [0, n). */
export function weightedPick<T extends { weight: number }>(items: T[], rand: (n: number) => number): T | null {
  const pool = items.filter((i) => Number.isInteger(i.weight) && i.weight > 0);
  const total = pool.reduce((s, i) => s + i.weight, 0);
  if (total === 0) return null;
  let ticket = rand(total);
  for (const i of pool) {
    if (ticket < i.weight) return i;
    ticket -= i.weight;
  }
  return null;
}

/** "2026-11-19" in Sydney time, for the admin page's entries per day. */
export function sydneyDay(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

// ---------------------------------------------------------------------------------------------------------------
// Conversion (owner, 20 Nov 2026, Reddit feedback report: "measure this giveaway as a customer acquisition campaign,
// not just a social media competition"). Pure, so the admin page's numbers are pinned by tests/giveaway.test.ts.
// The team is left out before this is called. "Came back" means the account was active on a later Sydney day than
// the one it entered on (User.lastActiveAt, written at most once a day); "still active after the close" means
// active after closesAt, so it reads 0 until the giveaway ends.

export interface FunnelRow {
  enteredAt: Date;
  /** The account was created inside the giveaway window. */
  newAccount: boolean;
  /** User.signupSource is "giveaway": the account was made from /giveaway's own sign-in. */
  fromGiveawayPage: boolean;
  /** Price alerts and sealed watches the account holds now. */
  watches: number;
  /** Confirmed friends who joined through the account's invite link. */
  referrals: number;
  lastActiveAt: Date | null;
}

export interface Funnel {
  entrants: number;
  newAccounts: number;
  fromGiveawayPage: number;
  watching: number;
  cameBack: number;
  referrers: number;
  confirmedReferrals: number;
  activeAfterClose: number;
}

export function giveawayFunnel(rows: FunnelRow[], g: Pick<Giveaway, "closesAt">): Funnel {
  const close = Date.parse(g.closesAt);
  const f: Funnel = { entrants: rows.length, newAccounts: 0, fromGiveawayPage: 0, watching: 0, cameBack: 0, referrers: 0, confirmedReferrals: 0, activeAfterClose: 0 };
  for (const r of rows) {
    if (r.newAccount) f.newAccounts++;
    if (r.fromGiveawayPage) f.fromGiveawayPage++;
    if (r.watches > 0) f.watching++;
    if (r.lastActiveAt && sydneyDay(r.lastActiveAt) > sydneyDay(r.enteredAt)) f.cameBack++;
    if (r.referrals > 0) f.referrers++;
    f.confirmedReferrals += r.referrals;
    if (r.lastActiveAt && r.lastActiveAt.getTime() > close) f.activeAfterClose++;
  }
  return f;
}

// ---------------------------------------------------------------------------------------------------------------
// TOP SHARER OF THE MONTH (owner, 2026-12-18: "the giveaways should be our biggest leverage for spreading the site"; his card the
// same day: "One A$20 pack a month"). The entrant who brings the most NEW members in a Sydney calendar month wins SHARER_PRIZE.
// A member counts only when they joined through the entrant's own invite link (a GiveawayReferral row, which needs a brand-new
// account) AND confirmed their email: clicks and visits never count, so a self-click or a bot earns nothing. A friend counts once
// however many giveaways they joined. Ties go to whoever reached the tied number first. Months from January 2027 (Sydney).
// Free (inviting costs nothing), so it stays no purchase necessary. The Discord giveaways board shows the month's top five.
export const SHARER_PRIZE = "a sealed booster pack from one of our games, worth about A$20";
export const SHARER_FROM = "2026-12-31T13:00:00Z"; // 1 Jan 2027, 00:00 Sydney
export const SHARER_BOARD = 5;

/** The Sydney calendar month `now` falls in, as [start, end) instants. */
export function sydneyMonth(now: Date): { key: string; start: Date; end: Date } {
  const key = sydneyDay(now).slice(0, 7);
  const first = (ym: string) => {
    for (const off of ["+11:00", "+10:00"]) {
      const t = new Date(`${ym}-01T00:00:00${off}`);
      if (sydneyDay(t) === `${ym}-01` && sydneyDay(new Date(t.getTime() - 1)) !== `${ym}-01`) return t;
    }
    return new Date(`${ym}-01T00:00:00+10:00`);
  };
  const [y, m] = key.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { key, start: first(key), end: first(next) };
}

export interface SharerRow {
  referrerId: string;
  referredId: string;
  createdAt: Date;
}
export interface Sharer {
  referrerId: string;
  friends: number;
  /** When the sharer reached `friends` (the tie-break: earlier wins). */
  reachedAt: number;
}

/** The month's ranking: confirmed new members per sharer, each friend once, the sharer's own account and the team left out. */
export function rankSharers(rows: SharerRow[], confirmed: Set<string>, excluded: Set<string> = new Set()): Sharer[] {
  const firstSeen = new Map<string, SharerRow>(); // one sharer per friend: the earliest referral row wins
  for (const r of [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    if (r.referrerId === r.referredId || !confirmed.has(r.referredId) || excluded.has(r.referrerId) || excluded.has(r.referredId)) continue;
    if (!firstSeen.has(r.referredId)) firstSeen.set(r.referredId, r);
  }
  const by = new Map<string, Sharer>();
  for (const r of [...firstSeen.values()].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const s = by.get(r.referrerId) ?? { referrerId: r.referrerId, friends: 0, reachedAt: 0 };
    s.friends++;
    s.reachedAt = r.createdAt.getTime();
    by.set(r.referrerId, s);
  }
  return [...by.values()].sort((a, b) => b.friends - a.friends || a.reachedAt - b.reachedAt);
}
