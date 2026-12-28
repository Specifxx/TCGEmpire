// ADVERTISING PACKAGES FOR COMPANIES, the pure half (owner, 2026-12-07: "an advertise
// with us page and tiers for companies ... priced appropriately for pretty much all of
// our websites ... connected with Stripe"). DECISIONS.md, "Advertise with us: Bronze,
// Silver and Gold packages on the card sites".
//
// A package is the 2026-11-09 featured listing (core.ts, server.ts) sold by the four
// weeks instead of the week, for one site or a group of sites, in one of three tiers
// that decide WHERE the ad may be drawn. It rides the same order row, the same Stripe
// Checkout (card held, charged only on the owner's approval) and the same admin page.
//
// PRICES ARE THE OWNER'S (approved 2026-12-07, cut 2026-12-18 to the rate rule below): change one only
// on his word. `packagesOn()` is the one off switch (ADVERTISE_PACKAGES=off): the pages
// then show the tiers without a price and take an enquiry instead.
//
// PURE: no prisma, no stripe, no next imports (tests/advertise-packages.test.ts).

import { AD_REGIONS, cleanText, cleanUrl, type AdRegion } from "./core";

export const TIERS = ["bronze", "silver", "gold"] as const;
export type Tier = (typeof TIERS)[number];

/** A package runs four weeks and does not renew by itself. */
export const PACKAGE_WEEKS = 4;

export interface TierInfo {
  key: Tier;
  name: string;
  /** One line a buyer reads first. */
  line: string;
  /** Where the ad may be drawn. A site draws only the placements it has. */
  placements: string[];
  /** How the slot is shared. */
  share: string;
}

export const TIER_INFO: Record<Tier, TierInfo> = {
  bronze: {
    key: "bronze",
    name: "Bronze",
    line: "A labelled featured box on the pages where shoppers browse sets, product types and lists.",
    placements: ["Featured box on browse pages: sets, categories and lists"],
    share: "One of up to three advertisers shown together",
  },
  silver: {
    key: "silver",
    name: "Silver",
    line: "Bronze, plus the home page, the most visited page of every site.",
    placements: ["Featured box on browse pages: sets, categories and lists", "Featured box on the home page"],
    share: "One of up to three advertisers shown together",
  },
  gold: {
    key: "gold",
    name: "Gold",
    line: "Every page, product pages included, always shown first, with a monthly report.",
    placements: ["Featured box on browse pages: sets, categories and lists", "Featured box on the home page", "Featured box on product pages, where people decide where to buy", "Shown first wherever it appears", "Monthly report of views and clicks"],
    share: "Shown first, ahead of Silver and Bronze",
  },
};

/** The sites an ad can be bought for. Keys match lib/sister-alerts/sites.ts where the site is a sister. */
export type AdSiteKey = "dex" | "mtg" | "rift" | "op" | "tcgprices" | "ygo" | "lorcana" | "gundam" | "cyberpunk" | "swu" | "fab";

export interface AdSite {
  key: AdSiteKey;
  name: string;
  url: string;
  game: string;
  /** The site's colour for the page's buttons (white text reads on it). */
  accent: string;
  /** 30 days to AUDIENCE_AS_OF, Vercel Web Analytics. Visits are daily visitors added up. */
  visits: number;
  pageViews: number;
  buyClicks: number;
}

export const AUDIENCE_AS_OF = "2026-12-07";

export const AD_SITES: AdSite[] = [
  { key: "dex", name: "DexCompare", url: "https://dexcompare.io", game: "Pokémon TCG sealed", accent: "#e3350d", visits: 32_558, pageViews: 98_274, buyClicks: 14_772 },
  // MTG's raw visits (50,158) include a scraper spike on 26 Nov; the visits shown are held to Dex's visits-per-page-view rate.
  { key: "mtg", name: "MTG Compare", url: "https://mtgcompare.app", game: "Magic: The Gathering sealed", accent: "#7c3aed", visits: 31_800, pageViews: 96_153, buyClicks: 6_469 },
  { key: "rift", name: "RiftCompare", url: "https://riftcompare.com", game: "Riftbound singles and sealed", accent: "#16a34a", visits: 12_299, pageViews: 38_608, buyClicks: 4_881 },
  { key: "op", name: "OP Compare", url: "https://opcompare.app", game: "One Piece Card Game", accent: "#dc2626", visits: 9_769, pageViews: 22_800, buyClicks: 2_722 },
  { key: "tcgprices", name: "TCG Prices", url: "https://tcgprices.app", game: "Sealed product for 31 card games", accent: "#2457e0", visits: 6_485, pageViews: 10_388, buyClicks: 745 },
  { key: "ygo", name: "YGO Compare", url: "https://ygocompare.com", game: "Yu-Gi-Oh! sealed", accent: "#b45309", visits: 4_132, pageViews: 5_410, buyClicks: 401 },
  { key: "lorcana", name: "Lorcana Compare", url: "https://lorcanacompare.com", game: "Disney Lorcana", accent: "#6d28d9", visits: 3_975, pageViews: 8_900, buyClicks: 651 },
  { key: "gundam", name: "Gundam Compare", url: "https://gundamcompare.com", game: "Gundam Card Game and Gunpla", accent: "#1d4ed8", visits: 2_776, pageViews: 4_717, buyClicks: 209 },
  { key: "cyberpunk", name: "Cyberpunk Compare", url: "https://cyberpunkcompare.com", game: "Cyberpunk TCG", accent: "#0891b2", visits: 2_649, pageViews: 9_082, buyClicks: 510 },
  // Launched 2026-12-18 with no audience yet: 0 until a month of Vercel Web Analytics exists, so no page or price ever claims
  // visitors they have not had. They sit in the smaller-games group, whose price the rule sets on the group's visits.
  { key: "swu", name: "SWUCompare", url: "https://swucompare.com", game: "Star Wars: Unlimited sealed", accent: "#c8372d", visits: 0, pageViews: 0, buyClicks: 0 },
  { key: "fab", name: "FabCompare", url: "https://www.fabcompare.app", game: "Flesh and Blood sealed", accent: "#9e2235", visits: 0, pageViews: 0, buyClicks: 0 },
];

export function adSite(key: string): AdSite | null {
  return AD_SITES.find((s) => s.key === key) ?? null;
}

/** The ad site a browser Origin belongs to (exact https host, www or not), or null. */
export function adSiteForOrigin(origin: string | null): AdSite | null {
  if (!origin) return null;
  try {
    const u = new URL(origin);
    if (u.protocol !== "https:" || u.port) return null;
    const bare = u.hostname.toLowerCase().replace(/^www\./, "");
    return AD_SITES.find((s) => new URL(s.url).hostname.replace(/^www\./, "") === bare) ?? null;
  } catch {
    return null;
  }
}

/** CORS for the advertise forms: the exact origin of one of the ad sites, never a wildcard. */
export function adCorsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !adSiteForOrigin(origin)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/** What a company buys: one site, the smaller games together, or every card site. The keys "small5" and "all9" are kept from
 * when there were five and nine (stored orders carry them); the groups grew to seven and eleven on 2026-12-18 (SWU, FaB). */
export type ScopeKey = "dex" | "mtg" | "rift" | "op" | "small5" | "all9";

export interface Scope {
  key: ScopeKey;
  name: string;
  sites: AdSiteKey[];
  /** US cents for four weeks, per tier. */
  price: Record<Tier, number>;
}

// THE RATE RULE (owner, 2026-12-18: "we're charging way too expensive right now for stores ... around $50 ... per month
// ... we can make things dynamic"). Bronze is US$1.50 per 1,000 monthly visits to the site (AD_SITES), rounded to the
// nearest price ending in 9, never under US$19; Silver is 2 x Bronze + 1 and Gold 3 x Bronze + 2. A group of sites is the
// rule on its combined visits; all nine take 40% off. So the table follows the audience: refresh AD_SITES when a site's
// visits move by a quarter and re-derive (rulePrice, tests/advertise-packages.test.ts). Stores also have a pay-on-results
// route (their own affiliate programme instead of a fee), arranged by hand.
export const RATE_PER_1000_VISITS_CENTS = 150;
export const MIN_BRONZE_CENTS = 1_900;
export const ALL9_DISCOUNT = 0.4;
/** Nearest whole price ending in 9 dollars (48.8 -> 49, 18.4 -> 19), floored at US$19. */
export function endIn9(cents: number): number {
  const d = Math.max(MIN_BRONZE_CENTS / 100, 10 * Math.round((cents / 100 + 1) / 10) - 1);
  return d * 100;
}
/** The three tier prices the rule gives a monthly audience. */
export function rulePrice(visits: number, discount = 0): Record<Tier, number> {
  const bronze = endIn9((visits / 1000) * RATE_PER_1000_VISITS_CENTS * (1 - discount));
  return { bronze, silver: 2 * bronze + 100, gold: 3 * bronze + 200 };
}

const SMALL5: AdSiteKey[] = ["tcgprices", "ygo", "lorcana", "gundam", "cyberpunk", "swu", "fab"];

export const SCOPES: Scope[] = [
  { key: "dex", name: "DexCompare", sites: ["dex"], price: { bronze: 4_900, silver: 9_900, gold: 14_900 } },
  { key: "mtg", name: "MTG Compare", sites: ["mtg"], price: { bronze: 4_900, silver: 9_900, gold: 14_900 } },
  { key: "rift", name: "RiftCompare", sites: ["rift"], price: { bronze: 1_900, silver: 3_900, gold: 5_900 } },
  { key: "op", name: "OP Compare", sites: ["op"], price: { bronze: 1_900, silver: 3_900, gold: 5_900 } },
  { key: "small5", name: "Seven smaller games (TCG Prices, YGO, Lorcana, Gundam, Cyberpunk, Star Wars: Unlimited, Flesh and Blood)", sites: SMALL5, price: { bronze: 2_900, silver: 5_900, gold: 8_900 } },
  { key: "all9", name: "All eleven card sites", sites: AD_SITES.map((s) => s.key), price: { bronze: 9_900, silver: 19_900, gold: 29_900 } },
];

export function scope(key: string): Scope | null {
  return SCOPES.find((s) => s.key === key) ?? null;
}

/** The scopes a company on `site` can buy: that site's own (or the smaller-games group it belongs to), then every card site. */
export function scopesFor(site: AdSiteKey): Scope[] {
  return SCOPES.filter((s) => s.key !== "all9" && s.sites.includes(site)).concat(SCOPES.filter((s) => s.key === "all9"));
}

/** Every scope key whose ads `site` must draw. */
export function scopesCovering(site: string): ScopeKey[] {
  return SCOPES.filter((s) => (s.sites as string[]).includes(site)).map((s) => s.key);
}

export function audience(s: Scope): { visits: number; pageViews: number; buyClicks: number } {
  const sites = AD_SITES.filter((a) => s.sites.includes(a.key));
  return {
    visits: sites.reduce((n, a) => n + a.visits, 0),
    pageViews: sites.reduce((n, a) => n + a.pageViews, 0),
    buyClicks: sites.reduce((n, a) => n + a.buyClicks, 0),
  };
}

/** "US$499" for 49_900. Whole dollars only: every price here is one. */
export function usd(cents: number): string {
  return `US$${Math.round(cents / 100).toLocaleString("en-US")}`;
}

/** Round an audience figure DOWN to two significant figures, so a page never overstates: 98,274 → "98,000". */
export function roundDown(n: number): string {
  if (n < 100) return String(n);
  const p = 10 ** (String(Math.floor(n)).length - 2);
  return (Math.floor(n / p) * p).toLocaleString("en-US");
}

/** Sold and priced in public (owner's yes, 2026-12-07) unless ADVERTISE_PACKAGES is "off". */
export function packagesOn(env: Record<string, string | undefined> = process.env): boolean {
  return (env.ADVERTISE_PACKAGES ?? "").trim().toLowerCase() !== "off";
}

export function packagePrice(scopeKey: string, tier: string): number | null {
  const s = scope(scopeKey);
  if (!s || !(TIERS as readonly string[]).includes(tier)) return null;
  return s.price[tier as Tier];
}

/** The kind of page a path is, which decides the tier an ad needs to show there. The same rule on every site. */
export type PageKind = "home" | "product" | "browse" | "none";
const NO_ADS = /^\/(advertise|admin|login|account|profile|premium|cart|watching|dashboard|portfolio|unsubscribe|verify|alerts|api|embed|out|go)(\/|$)/;
const PRODUCT = /^\/(?:[a-z]{2}\/)?(?:card|p|product)\/[^/]+/;
/** `sealedIsProduct`: on RiftCompare and OP Compare /sealed/<slug> is a product page; elsewhere it is a hub. */
export function pageKind(path: string, sealedIsProduct = false): PageKind {
  const p = path.replace(/\/+$/, "") || "/";
  if (p === "/" || /^\/[a-z]{2}$/.test(p)) return "home";
  if (NO_ADS.test(p) || NO_ADS.test(p.replace(/^\/[a-z]{2}(?=\/)/, ""))) return "none";
  if (PRODUCT.test(p) || (sealedIsProduct && /^\/sealed\/[^/]+/.test(p))) return "product";
  return "browse";
}
/** The lowest tier that shows on a kind of page: Bronze on browse pages, Silver on the home page, Gold on product pages. */
export function tierNeeded(kind: PageKind): Tier | null {
  return kind === "browse" ? "bronze" : kind === "home" ? "silver" : kind === "product" ? "gold" : null;
}

/** Does an ad of `tier` show in a placement that needs at least `min`? */
export function tierAtLeast(tier: string | null | undefined, min: Tier): boolean {
  const i = TIERS.indexOf((tier ?? "bronze") as Tier);
  return (i < 0 ? 0 : i) >= TIERS.indexOf(min);
}

// ── The enquiry form ─────────────────────────────────────────────────────────

export interface Enquiry {
  company: string;
  email: string;
  website: string | null;
  scope: ScopeKey;
  tier: Tier;
  message: string | null;
}

export function validateEnquiry(body: any): { ok: true; enquiry: Enquiry } | { ok: false; error: string } {
  const company = cleanText(body?.company, 80);
  if (company.length < 2) return { ok: false, error: "Tell us your company or shop name." };
  const email = String(body?.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) return { ok: false, error: "Enter an email address we can reach you on." };
  const rawSite = String(body?.website ?? "").trim();
  const website = rawSite ? cleanUrl(/^https?:\/\//i.test(rawSite) ? rawSite.replace(/^http:/i, "https:") : `https://${rawSite}`, 300) : null;
  if (rawSite && !website) return { ok: false, error: "That website address doesn't look right. Leave it empty if you have none." };
  const s = scope(String(body?.scope ?? ""));
  if (!s) return { ok: false, error: "Choose where you want to advertise." };
  const tier = String(body?.tier ?? "");
  if (!(TIERS as readonly string[]).includes(tier)) return { ok: false, error: "Choose Bronze, Silver or Gold." };
  const message = cleanText(body?.message, 1000) || null;
  return { ok: true, enquiry: { company, email, website, scope: s.key, tier: tier as Tier, message } };
}

// ── "Use our prices" (owner, 2026-12-28) ─────────────────────────────────────
// The box on the /advertise pages for people who want our shop prices: a free sample for a credit link, or a price they name.
// Nothing is agreed here: the owner approves any price before we answer.

export interface DataRequest {
  company: string;
  email: string;
  website: string | null;
  message: string;
  /** What they offer, in US cents; null for the free sample. */
  offer: { cents: number; per: "month" | "once" } | null;
}

export function validateDataRequest(body: any): { ok: true; request: DataRequest } | { ok: false; error: string } {
  const company = cleanText(body?.company, 80);
  if (company.length < 2) return { ok: false, error: "Tell us your name or company." };
  const email = String(body?.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) return { ok: false, error: "Enter an email address we can reach you on." };
  const rawSite = String(body?.website ?? "").trim();
  const website = rawSite ? cleanUrl(/^https?:\/\//i.test(rawSite) ? rawSite.replace(/^http:/i, "https:") : `https://${rawSite}`, 300) : null;
  if (rawSite && !website) return { ok: false, error: "That website address doesn't look right. Leave it empty if you have none." };
  const message = cleanText(body?.message, 1000);
  if (message.length < 10) return { ok: false, error: "Tell us which prices you want and what for." };
  if (body?.plan !== "free" && body?.plan !== "offer") return { ok: false, error: "Choose the free sample or name your price." };
  if (body.plan === "free") return { ok: true, request: { company, email, website, message, offer: null } };
  const usdAmount = Number(body?.offerUsd);
  if (!Number.isFinite(usdAmount) || usdAmount < 1 || usdAmount > 100_000) return { ok: false, error: "Enter your price in US dollars, from 1 up." };
  const per = body?.offerPer === "once" ? "once" : "month";
  return { ok: true, request: { company, email, website, message, offer: { cents: Math.round(usdAmount * 100), per } } };
}

// ── An owner's grant (2026-12-16, Pullstar) ────────────────────────────────────
// A package placed by hand from /admin/sister-ads: four free weeks for a new partner, or four weeks paid outside Stripe
// Checkout (a manual invoice or PayPal, when the advertiser can't use a card checkout). No card hold, no Stripe call; the
// row is approved and live at once, like an approved paid package. `amountCents` is what was invoiced (0 for free weeks),
// so the earnings panel and the row agree; a paid grant is recorded only after the money has arrived.

export interface PackageGrant {
  scope: ScopeKey;
  tier: Tier;
  title: string;
  blurb: string | null;
  destUrl: string;
  imageUrl: string;
  region: AdRegion;
  email: string;
  amountCents: number;
}

export function validatePackageGrant(body: any): { ok: true; g: PackageGrant } | { ok: false; error: string } {
  const s = scope(String(body?.scope ?? ""));
  if (!s) return { ok: false, error: "Choose a scope (dex, mtg, rift, op, small5, all9)." };
  const tier = String(body?.tier ?? "");
  if (!(TIERS as readonly string[]).includes(tier)) return { ok: false, error: "Choose Bronze, Silver or Gold." };
  const title = cleanText(body?.title, 80);
  if (title.length < 6) return { ok: false, error: "Give the ad a title of at least a few words." };
  const destUrl = cleanUrl(body?.destUrl);
  if (!destUrl) return { ok: false, error: "The link must be a full https:// address." };
  const imageUrl = cleanUrl(body?.imageUrl);
  if (!imageUrl) return { ok: false, error: "The image link must be a full https:// address." };
  const region = String(body?.region ?? "");
  if (!(AD_REGIONS as readonly string[]).includes(region)) return { ok: false, error: "Choose where it should show." };
  const email = String(body?.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) return { ok: false, error: "Enter the advertiser's email." };
  const amountCents = Number(body?.amountCents ?? 0);
  if (!Number.isInteger(amountCents) || amountCents < 0 || amountCents > 500_000) return { ok: false, error: "Amount must be whole US cents, 0 for free weeks." };
  const blurb = cleanText(body?.blurb, 140) || null;
  return { ok: true, g: { scope: s.key, tier: tier as Tier, title, blurb, destUrl, imageUrl, region: region as AdRegion, email, amountCents } };
}

// ── The questions the page answers (also its FAQPage structured data) ───────

export function faq(siteName: string, priced: boolean): { q: string; a: string }[] {
  return [
    {
      q: `Who sees an ad on ${siteName}?`,
      a: "People who are about to buy trading cards: they come to compare one product's price across stores, and across our nine card sites about one visit in four ends in a click through to a store. They are collectors and players in the United States, the United Kingdom, Canada, Australia, New Zealand and Europe.",
    },
    {
      q: "What ad formats are there?",
      a: "One format, drawn in several places: your picture, a title of up to 80 characters, an optional line of text and price, and a link to any page you choose. Bronze shows it in a featured box on browse pages (sets, categories and lists), Silver adds the home page, and Gold adds product pages and is always shown first.",
    },
    {
      q: "How much does it cost?",
      a: priced
        ? "Each package is a fixed price for four weeks, shown in the table on this page, set by how many people use each site (US$1.50 per 1,000 monthly visits for Bronze), so a small site costs less and the price follows the audience. There is no auction, no minimum spend beyond the package and no automatic renewal. A single featured listing is US$19 a week."
        : "Each package is a fixed price for four weeks, set by how many people use each site, with no auction and no automatic renewal. Send the form and we reply with the rate card within two working days. A single featured listing is US$19 a week.",
    },
    {
      q: "Can a card shop pay on results instead?",
      a: "Yes. A shop we list can run its Store spotlight on commission through its own affiliate programme instead of a fee: you only pay when our visitors buy. Mention it in the form or reply to any of our emails and we set it up by hand. Shops can also take a flat Store spotlight at US$49 for four weeks, the first four weeks free.",
    },
    {
      q: "Can an ad change the price comparison?",
      a: "No. An ad never appears among the price rows, is never the best price or a deal, and never changes the order of stores, which is by price for everyone. Every ad carries an Ad label.",
    },
    {
      q: "How do I pay, and when am I charged?",
      a: "By card through Stripe. Your card is only held when you order. We review every ad, usually within two days; you are charged when it is approved, and the hold is released if we cannot run it.",
    },
    {
      q: "What can I advertise?",
      a: "Card shops, online stores, marketplaces, grading and accessory brands, events and tournaments, apps and tools for collectors. We decline counterfeits, scams, adult material, gambling, anything illegal and anything that could harm a visitor.",
    },
    {
      q: "How do I know it worked?",
      a: "Add your own tracking tag to the link and you see every visit in your own analytics. Gold advertisers also get a report of views and clicks each month.",
    },
  ];
}
