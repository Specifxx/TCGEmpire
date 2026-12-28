// Verified set facts for Riftbound: Legacy (Set 6), the single source for
// /sets/legacy's hub (components/sets/LegacyHub.tsx) AND its FAQPage JSON-LD,
// so the visible page and the structured data can never say different things.
// The same shape as lib/sets/radiance.ts, built 2026-11-01 (owner: "everything
// we did right for Radiance, we got to get Legacy set up").
//
// SOURCED 2026-11-01 against Riot's own "Products and Sets into 2027"
// (playriftbound.com, 4 Aug 2026, re-read today) and riftbound.gg/legacy/.
// Product contents and the US MSRPs are the US distributor sheet (PHD Games,
// 11 Aug 2026), as on /legacy-preorders. Nothing here is guessed: the
// unnamed Legends stay unnamed, and no price outside the US is given because
// none has been announced.
//
// ONE DATE THE SOURCES DISAGREE ON: Riot's Legacy announcement puts the first
// preview at "Convergence Fest, December 13-15"; Riot's roadmap and the
// Convergence Fest site date the festival 11–13 December. The spoilers post
// (/blog/riftbound-legacy-spoilers-set-6) reads it as the preview beat starting
// on the 13th, and so does this file: LEGACY_PREVIEW_START is 13 December.
import { setByCode, streetDateStartMs } from "../constants";

export interface LegacyLegend {
  name: string;
  /** URL-safe id for the chip's anchor. */
  slug: string;
  /** True for a Legend with no earlier Riftbound card (Vladimir, Singed). */
  newToGame?: boolean;
}

// Riot's eight, in Riot's order, then the first of the "four more friends":
// Singed (Legend "Mad Chemist", Fury/Mind), shown on the Convergence Fest stage
// on 13 Dec 2026. Twelve in all.
export const LEGACY_LEGENDS_CONFIRMED: LegacyLegend[] = [
  { name: "Ashe", slug: "ashe" },
  { name: "Garen", slug: "garen" },
  { name: "Heimerdinger", slug: "heimerdinger" },
  { name: "Illaoi", slug: "illaoi" },
  { name: "Karma", slug: "karma" },
  { name: "Lux", slug: "lux" },
  { name: "Tryndamere", slug: "tryndamere" },
  { name: "Vladimir", slug: "vladimir", newToGame: true },
  { name: "Singed", slug: "singed", newToGame: true },
];
export const LEGACY_LEGENDS_TOTAL = 12;
export const LEGACY_LEGENDS_UNREVEALED = LEGACY_LEGENDS_TOTAL - LEGACY_LEGENDS_CONFIRMED.length;

export const LEGACY_SET_CODE = "LGC";
export const LEGACY_RELEASE_DATE = setByCode(LEGACY_SET_CODE)?.releasedOn ?? "2027-01-29";
export const LEGACY_PREVIEW_START = "2026-12-13";
export const LEGACY_PRERIFT_START = "2027-01-22";
export const LEGACY_PRERIFT_END = "2027-01-28";

// Riot's Merch Store DRAWING for the Legacy box (playriftbound.com, "January Merch Store Update", 14 Dec 2026, read
// 28 Dec): an email sign-up, North America and Europe only, one Booster Display per selected player. Riot's page gives
// no price. Riot's days are Pacific; sign-ups run 9:00 AM to 9:00 AM Pacific (17:00 UTC in January).
export const LEGACY_MERCH_DRAW = {
  regions: "North America and Europe",
  signupOpens: "2027-01-06T17:00:00Z",
  signupCloses: "2027-01-08T17:00:00Z",
  sourceUrl: "https://playriftbound.com/en-us/news/announcements/january-merch-store-update",
} as const;

/** "before" sign-ups, "open", or "closed", so no page invites an entry after the window. */
export function legacyDrawState(now: number = Date.now()): "before" | "open" | "closed" {
  if (now < Date.parse(LEGACY_MERCH_DRAW.signupOpens)) return "before";
  return now < Date.parse(LEGACY_MERCH_DRAW.signupCloses) ? "open" : "closed";
}

/** The one answer to "can I buy Legacy from Riot?", on /legacy-preorders, /sets/legacy and the where-to-buy guide.
 *  Absolute dates, so it stays true after the window closes. */
export const LEGACY_FROM_RIOT_FAQ = {
  q: "Can I buy Riftbound Legacy from Riot directly?",
  a: "Only through a drawing. Riot's Merch Store takes email sign-ups from 6 to 8 January 2027 (9:00 AM Pacific, 17:00 UTC), in North America and Europe only. Riot starts picking names on 11 January, and each person picked can buy one Legacy Booster Display, with orders going out from launch week. Riot has not given a price. Signing up is not an order, so a store pre-order is the surer way to get a box.",
};

/** Proving Grounds 2nd Edition (PG2): a boxed starter, not a set. */
export const PROVING_GROUNDS_2_DATE = "2027-02-19";

// Riot's "239 (93 Showcase)" counts the NUMBERED cards; the 93 Showcase printings sit on top of them (2026-12-22,
// corrected: this file read them as part of the 239). Two proofs. Riot's page now gives Radiance as "167 (61 Showcase)",
// and Radiance has exactly 167 numbered cards in our catalogue, with its Showcase printings numbered above and beside
// them. And Legacy's own cards are printed x/239: Wanderer's Seal is 239/239, the overnumbered Singed 252/239.
export const LEGACY_TOTAL_CARDS = setByCode(LEGACY_SET_CODE)?.announcedCards ?? 239;
export const LEGACY_SHOWCASE_COUNT = 93;
/** Every printing Riot has announced: the numbered cards and the Showcase ones. */
export const LEGACY_PRINTINGS = LEGACY_TOTAL_CARDS + LEGACY_SHOWCASE_COUNT;

// Riot's preview calendar (Legacy Preview Season announcement, 18 Dec 2026): an overview article and a dev drop on
// 4 January, then named creators and outlets every day from 5 to 16 January.
export const LEGACY_PREVIEW_OVERVIEW = "2027-01-04";
export const LEGACY_DAILY_PREVIEWS_END = "2027-01-16";

/** What a reader of the spoilers waits for next, by date. */
export function nextLegacyDate(now: Date = new Date()): string {
  const day = now.toISOString().slice(0, 10);
  if (day < LEGACY_PREVIEW_OVERVIEW) return "Riot's daily previews run from 5 to 16 January.";
  if (day <= LEGACY_DAILY_PREVIEWS_END) return "New cards every day until 16 January.";
  if (day < LEGACY_PRERIFT_START) return "Pre-Rift events run 22 to 28 January; the set is out on 29 January.";
  return "Pre-Rift is on now; the set is out on 29 January.";
}

/** Two headings of the spoilers post that its opening gallery jumps to (LegacyRevealLead; pinned to the post's body). */
export const LEGACY_CARD_TEXT_HEADING = "Every revealed card's text";
export const LEGACY_SCHEDULE_HEADING = "Preview schedule";

/** Two headings of the Signature page that its opening jumps to (LegacyChase); the post writes them from here. */
export const LEGACY_CHASE_TABLE_HEADING = "Which Legends have a Signature so far";
export const LEGACY_CHASE_PRICES_HEADING = "What a Signature costs, set by set";

/** Before Legacy's street date (from midnight AEDT, like every release check). */
export function isBeforeLegacyRelease(now: Date = new Date()): boolean {
  return now.getTime() < streetDateStartMs(LEGACY_RELEASE_DATE);
}

export interface LegacyProduct {
  name: string;
  detail: string;
  msrp?: string;
}

// The same list /legacy-preorders shows (that page keeps its own copy of the
// wording for its longer layout; the facts are identical). The Champion Deck
// MSRP is left out on purpose: the distributor sheet and ICv2 disagree.
export const LEGACY_PRODUCTS: LegacyProduct[] = [
  {
    name: "Booster Display (booster box)",
    msrp: "US$120",
    // 14 cards: the standing layout with one Common slot turned into a Legend or a Battlefield, the one change Riot announced.
    // The US distributor's sheet (and the stores that copy it) lists "2 Runes or Tokens" and an insert too, which is 16.
    detail: "24 packs of 14 cards: 6 Commons, 3 Uncommons, 1 Legend or Battlefield, 1 foil, 2 Rares or better and 1 Rune or Token",
  },
  {
    name: "Vault Bundle",
    msrp: "US$34.99",
    detail: "6 Legacy booster packs, 36 basic runes, 4 full-art foil promo tokens and a reusable storage box",
  },
  {
    name: "Champion Decks: Tryndamere, Ashe, Lux, Garen",
    detail: "Four decks sold separately, each with a paper playmat, one Legacy booster pack and a folded deck box",
  },
  {
    name: "Pre-Rift kits",
    detail: "For the Pre-Rift events of 22–28 January 2027. Each player kit holds 1 region-themed Pre-Rift pack (six versions), 2 Legends, 5 Legacy booster packs and 2 prerelease-stamped promo cards; a store's event kit is 18 player kits plus a Booster Display for prizes",
  },
  {
    name: "Proving Grounds 2nd Edition",
    msrp: "US$40",
    detail: "Due 19 February 2027: four Champion Decks (Heimerdinger, Karma, Vladimir, Illaoi), four oversized Battlefields, four playmats, four score trackers. Every card in it is also in Legacy boosters",
  },
];

export interface LegacyFaq {
  q: string;
  a: string;
}

// Rendered visibly by LegacyHub AND fed to faqPage() verbatim.
export const LEGACY_FAQ: LegacyFaq[] = [
  {
    q: "When does Riftbound Legacy release?",
    a: "29 January 2027 worldwide. The first cards were shown at Convergence Fest in Las Vegas on 13 December 2026, Riot's daily previews run from 5 to 16 January, and Pre-Rift events run at stores from 22 to 28 January 2027.",
  },
  {
    q: "When is the first Riftbound Legacy reveal?",
    a: "It was on Sunday 13 December 2026, on the main stage at Convergence Fest in Las Vegas: Lux, Singed, Tryndamere and more, all in the gallery on this page. Riot's daily previews run from 5 to 16 January 2027, after an overview article on 4 January.",
  },
  {
    q: "What is in a Legacy Pre-Rift kit?",
    a: "Per the distributor's product sheet, each player kit holds one region-themed Pre-Rift pack (six versions: Noxus, Ionia, Freljord, Bilgewater, Piltover & Zaun and Demacia), two Legends, five Legacy booster packs and two prerelease-stamped promo cards. Stores run Pre-Rift from 22 to 28 January 2027 and set their own entry fees.",
  },
  {
    q: "How many cards are in Riftbound Legacy?",
    a: "239 numbered cards, per Riot, plus 93 Showcase printings on top: 332 in all. That makes it the largest numbered set since Origins (298). Legacy's set code is LGC, and its cards are printed x/239.",
  },
  {
    q: "Which Legends are in Riftbound Legacy?",
    a: "Riot has named nine of twelve: Ashe, Garen, Heimerdinger, Illaoi, Karma, Lux, Tryndamere, Vladimir and, since the Convergence Fest stage reveal on 13 December 2026, Singed (Legend: Mad Chemist). Three more are still to be revealed. Vladimir and Singed are the two with no earlier Riftbound card.",
  },
  {
    q: "What is different about Legacy booster packs?",
    a: "One Common slot becomes a Legend-or-Battlefield slot at roughly 50/50, so a Legacy pack holds six Commons instead of seven. Legacy is also the first Riftbound set Riot built for draft.",
  },
  {
    q: "How much is a Legacy booster box?",
    a: "The US distributor list price is US$120 for the 24-pack Booster Display. The UK distributor's RRP is £4.99 a pack (£119.76 for 24), and no other market has a list price. Stores set their own pre-order prices, so RiftCompare compares every tracked store's live pre-order price in your market, cheapest first.",
  },
  LEGACY_FROM_RIOT_FAQ,
  {
    q: "Is Proving Grounds 2nd Edition part of Legacy?",
    a: "No, it is a separate US$40 boxed starter due 19 February 2027, with Heimerdinger, Karma, Vladimir and Illaoi Champion Decks. Riot says every card in it can also be pulled from booster packs.",
  },
];

// Which articles carry the Legacy pre-order banner (components/
// LegacyPreorderCta.tsx) near the top and again after their first section:
// every post tagged "legacy". A rule, not a list, for the reason
// carriesRadiancePreorderCta() gives: a list goes stale the first week of
// reveals. Unlike Radiance's rule it takes guides too: Legacy has no guide
// with its own release-day capture to protect.
export function carriesLegacyPreorderCta(article: { tags: readonly string[] }): boolean {
  return article.tags.includes("legacy") && isBeforeLegacyRelease();
}
