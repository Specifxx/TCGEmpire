// Affiliate / partner identifiers. These are PUBLIC by design — they appear in
// outbound URLs and in the page HTML — so they're safe as code defaults (override
// via env if you ever rotate them).

import { amazonTagForHost } from "./amazon";
import { awinProgrammeFor, awinUrl, clickref } from "./awin";
import { SITE_URL } from "./site";
import { normalizeCardmarketUrl } from "@/lib/cardmarket-url";
import { partnerRefUrl } from "@/lib/store-partner-deals";
import { shopifyCartUrl } from "./checkout-link";

// eBay Partner Network campaign id. Passed to the Browse API so listing URLs come
// back already affiliate-tagged (itemAffiliateWebUrl). See lib/ebay.ts.
// One campaign for every Compare site, hard-coded (owner, 2026-10-30: "make all
// of them use this exact campaign"): no variable overrides it, and each site's
// customid prefix (`rc-` here) tells the sites apart in EPN's reports.
export const EBAY_CAMPAIGN_ID = "5339155912";

// Impact (TCGplayer affiliate) site-ownership verification token. Rendered as a
// <meta> in the document <head>.
export const IMPACT_SITE_VERIFICATION = "ebb0400c-dec0-45ae-a56e-e7bb1596e965";

// A second Impact programme's site verification (owner, 2026-11-07). Impact
// reads every impact-site-verification tag on the page, so both stay.
export const IMPACT_SITE_VERIFICATION_2 = "b0a3bf2e-0c8b-4a57-a2cc-02209020d340";

// TCGplayer's affiliate program runs through Impact (APPROVED). Every
// tcgplayer.com outbound link is wrapped through this deep-link base to earn
// commission. `||` (not `??`) so an empty-string env var still falls back to the
// approved link — an empty base would silently un-monetise every TCGplayer click.
export const TCGPLAYER_IMPACT_LINK =
  process.env.TCGPLAYER_IMPACT_LINK || "https://partner.tcgplayer.com/c/7385758/1780961/21018";

/** Our own redirect to TCGplayer through Impact (src/app/out/tcgplayer/route.ts). */
export const OUT_TCGPLAYER_PATH = "/out/tcgplayer";

/** The Impact deep link to a tcgplayer.com URL: what /out/tcgplayer sends a person to. */
export function impactUrl(plainTcgplayerUrl: string, sharedId: string): string {
  return `${TCGPLAYER_IMPACT_LINK}?u=${encodeURIComponent(plainTcgplayerUrl)}&sharedid=${encodeURIComponent(sharedId)}`;
}

// eBay Partner Network link parameters per marketplace we actually have a real,
// commission-eligible rotation for. The Browse API is supposed to return
// pre-tagged URLs (itemAffiliateWebUrl) when we pass the campaign, but in
// practice it often returns the plain itemWebUrl, so we tag links ourselves here
// — this is the standard "ePN smart link" format and is what actually credits
// clicks. mkevt=1 is the critical flag (without it the click is NOT tracked);
// mkrid is the marketplace rotation id.
//
// UK and CA verified directly against the live EPN dashboard on 2026-08-14 (CA's
// was previously an unverified placeholder — see git history — that turned out
// to be correct).
//
// Germany's brief 2026-08-20 add-then-remove (see country.ts's header note) had
// an "ebay.de" entry here too; it's gone along with the rest of the DE market —
// any stray ebay.de URL now falls through to the generic eBay-TLD fallback below
// (US rotation) like every other untracked eBay TLD.
//
// ── ES, AND WHY A WRONG ROTATION ID CANNOT COST US THE AFFILIATE ────────────
// ES (2026-08-23, with the EU market) has never been checked against the live
// EPN dashboard — the same starting state CA was in, and CA turned out correct.
// siteid 186 is eBay's own public, stable platform Site ID for Spain (a Trading
// API constant, not affiliate-specific) and the mkrid is the published EPN
// rotation id for that site, from the same public source the four above came
// from, which is why they match it exactly.
//
// Three separate things now make that uncertainty harmless rather than a risk
// to the commission, which is the whole point of the design below:
//
//   1. `campid` IS THE ATTRIBUTION. It names our EPN campaign and is set on
//      every link unconditionally. mkrid names which marketplace rotation the
//      click belongs to WITHIN that campaign — a reporting dimension, not the
//      identity of who gets paid.
//   2. REAL LISTINGS DON'T USE THIS TABLE AT ALL any more. The Browse API is
//      called with `X-EBAY-C-ENDUSERCTX: affiliateCampaignId=…` (see lib/ebay.ts)
//      and returns `itemAffiliateWebUrl` — a URL eBay itself built, carrying
//      eBay's own correct rotation for that marketplace. ebayAffiliateUrl now
//      PRESERVES that rotation instead of stamping ours over it (it used to
//      overwrite it, which is what would actually have put a guessed id in front
//      of real buyers). This table is now the fallback for links WE construct —
//      chiefly search links.
//   3. Every id here is env-overridable (EBAY_MKRID_<code> / EBAY_SITEID_<code>),
//      so a wrong one is a dashboard value away from being corrected, with no
//      deploy.
//
// Keeping an ebay.es entry at all is still the right call: without one, an
// ebay.es URL hits the generic fallback below, which REWRITES THE HOST to
// www.ebay.com (see ebayAffiliateUrl) — so a European buyer clicking a €-priced
// listing would land on the US site seeing dollars, defeating the market's whole
// premise. A possibly-imperfect rotation id on the right site beats a perfect one
// on the wrong site.
interface EbayMarketIds { mkrid: string; siteid: string; customid: string; code: string }
const EBAY_MARKETS: Record<string, EbayMarketIds> = {
  "ebay.com.au": { mkrid: "705-53470-19255-0", siteid: "15", customid: "rc-au", code: "AU" },
  "ebay.com": { mkrid: "711-53200-19255-0", siteid: "0", customid: "rc-us", code: "US" },
  "ebay.co.uk": { mkrid: "710-53481-19255-0", siteid: "3", customid: "rc-uk", code: "UK" },
  "ebay.ca": { mkrid: "706-53473-19255-0", siteid: "2", customid: "rc-ca", code: "CA" },
  "ebay.es": { mkrid: "1185-53479-19255-0", siteid: "186", customid: "rc-eu", code: "ES" },
};

// Env override for one market's rotation/site ids, e.g. EBAY_MKRID_ES. Read at
// call time rather than module load so a Vercel variable change takes effect on
// the next request without a redeploy — the point being that correcting a
// rotation id should be a 30-second operation, not a code change. `||` (not
// `??`) so a var accidentally set to an empty string falls back to the code
// default rather than emitting `mkrid=`, which would untrack the click outright.
function rotationFor(m: EbayMarketIds): { mkrid: string; siteid: string } {
  return {
    mkrid: process.env[`EBAY_MKRID_${m.code}`] || m.mkrid,
    siteid: process.env[`EBAY_SITEID_${m.code}`] || m.siteid,
  };
}

// eBay Partner Network has NO commissionable program for Singapore at all —
// confirmed against EPN's own help documentation on 2026-08-14. This was never
// a "find the right rotation id" problem the way CA looked like one; there is
// no ebay.com.sg rotation to have. So every ebay.com.sg URL — whether WE built
// it (a search link) or eBay's own Browse API handed it back (a real listing
// found via the EBAY_SG marketplace search — see lib/ebay.ts) — reroutes onto
// the US site/rotation instead of being tagged in place.
//
// Confirmed this is a like-for-like swap, not a guess at some unrelated
// substitute: a real SG-marketplace listing pulled from production for this
// project carried the EXACT SAME eBay item id as that card's UK listing
// (137597929650) — eBay serves the identical inventory across its site
// fronts, it just presents it under a different domain/currency per site.
//
// customid keeps reporting the market as "rc-sg", not "rc-us" — see
// ebayMarket() — specifically so EPN's by-custom-id report can still show
// what Singapore-origin traffic is worth, even though eBay credits it under
// the US rotation.
const SG_HOST = "ebay.com.sg";
const SG_REROUTE_TO = "ebay.com";
const SG_CUSTOM_ID = "rc-sg";

function ebayMarket(hostname: string): (EbayMarketIds & { realHost: string }) | null {
  const h = hostname.replace(/^www\./i, "").toLowerCase();
  if (h === SG_HOST) return { ...EBAY_MARKETS[SG_REROUTE_TO], customid: SG_CUSTOM_ID, realHost: SG_REROUTE_TO };
  if (EBAY_MARKETS[h]) return { ...EBAY_MARKETS[h], realHost: h };
  // Any other eBay TLD still gets tracked — fall back to the US rotation.
  if (/(?:^|\.)ebay\./i.test(h)) return { ...EBAY_MARKETS["ebay.com"], realHost: "ebay.com" };
  return null;
}

// ── ATTRIBUTION: what earns, not just how much ───────────────────────────────
// Both networks give us exactly one free-text field per click — EPN's `customid`
// and Impact's `sharedid` — and it is the only way to learn WHERE revenue comes
// from. Without it every click reports the same id and the reports can answer
// "did eBay earn?" but never "did the card page's price table earn, or the ad
// carousel, or the deal finder?" — which is the question that decides where the
// next placement goes.
//
// Format: rc-<market>-<source>, e.g. `rc-au-ebay`, `rc-us-tcgplayer`,
// `rc-au-amazon_sealed`. Stable, greppable, and sorts sensibly in a report.
//
// Sanitised hard: EPN silently drops a click whose customid contains anything
// outside a conservative set, and a dropped click is unattributed revenue that
// looks exactly like no revenue. 60 chars is well inside EPN's 256 limit and
// Impact's sharedid limit.
const SUBID_MAX = 60;
export function affiliateSubId(...parts: (string | null | undefined)[]): string {
  const s = parts
    .filter(Boolean)
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
  return s.slice(0, SUBID_MAX) || "rc";
}

// Turn a plain eBay item/search URL into an affiliate-tracked one.
//
// `source` segments EPN reporting by placement. Optional so the many existing
// call sites keep working unchanged — they just report the market-level id they
// always did, rather than breaking or silently losing their tag.
export function ebayAffiliateUrl(url: string, source?: string): string {
  try {
    const u = new URL(url);
    const m = ebayMarket(u.hostname);
    if (!m) return url;
    // Applies the SG -> US reroute (see ebayMarket): the URL's own host is
    // swapped to the site whose mkrid/siteid we're actually tagging it with,
    // so the three never disagree with each other. A no-op for every other
    // market, since realHost already equals the URL's own (www-stripped) host.
    const rerouted = u.hostname.replace(/^www\./i, "").toLowerCase() !== m.realHost;
    if (rerouted) {
      u.hostname = `www.${m.realHost}`;
    }
    // ── PREFER EBAY'S OWN ROTATION OVER OUR TABLE'S ───────────────────────────
    // The Browse API is called with our campaign in X-EBAY-C-ENDUSERCTX and hands
    // back `itemAffiliateWebUrl` — a URL eBay built itself, already carrying the
    // correct rotation for whichever marketplace the listing came from. This
    // function used to overwrite that with our own mkrid/siteid unconditionally,
    // which threw away authoritative data in favour of a hand-maintained table
    // and put a hand-written rotation id in front of every real listing click.
    //
    // Now a URL that arrives already tagged keeps its rotation, and we only add
    // the parts eBay cannot know: our campaign and our placement sub-id. Our
    // table becomes the fallback for links WE construct — chiefly search links,
    // which eBay never sees and so cannot tag.
    //
    // NOT applied when rerouting: an ebay.com.sg listing's own rotation is a
    // Singapore one, and Singapore has no EPN program at all (see the SG note
    // above). Carrying it onto ebay.com would tag the click for a rotation that
    // does not exist on the site it lands on — the one case where eBay's answer
    // is the wrong one for us, because we deliberately moved the destination.
    const preTagged = !rerouted && u.searchParams.get("mkevt") === "1" && !!u.searchParams.get("mkrid");
    const rot = rotationFor(m);
    u.searchParams.set("mkevt", "1"); // marks the click as a tracked EPN event (required)
    u.searchParams.set("mkcid", "1"); // channel: eBay Partner Network
    if (!preTagged) {
      u.searchParams.set("mkrid", rot.mkrid); // marketplace rotation id
      u.searchParams.set("siteid", rot.siteid);
    }
    // ALWAYS ours, pre-tagged or not: campid is the campaign that gets credited,
    // and it is the one parameter that must never be left to chance.
    u.searchParams.set("campid", EBAY_CAMPAIGN_ID);
    u.searchParams.set("toolid", "10001");
    // ── LINK SHAPE IS PART OF THE SUB-ID ────────────────────────────────────
    // An eBay outbound link is one of two very different things, and until now
    // EPN could not tell them apart:
    //   • an ITEM link  (/itm/<id>) — the buyer lands on the exact card they
    //     were looking at, one click from checkout;
    //   • a SEARCH link (/sch/i.html?_nkw=…) — they land on a result list and
    //     have to find it themselves, if it is even there.
    // Those should not convert alike, but with both reporting the same customid
    // there was no way to prove it either way — which is exactly the question
    // asked when US conversion (0.78%) was compared against AU (3%).
    //
    // Derived from the URL rather than passed in by callers, deliberately:
    // there are eight separate places that build eBay links, and a parameter
    // every one of them had to remember to set correctly would be wrong
    // somewhere within a month. The URL cannot lie about its own shape.
    const shape = /\/itm\//.test(u.pathname) ? "product" : /\/sch\//.test(u.pathname) ? "search" : null;
    u.searchParams.set("customid", affiliateSubId(m.customid, source, shape));
    return u.toString();
  } catch {
    return url;
  }
}

// The eBay marketplace a given RiftCompare market shops on.
// SG is left as "ebay.com.sg" here too — this is the LOGICAL site the market
// shops on, not necessarily where a link actually ends up; ebayAffiliateUrl's
// SG reroute (see ebayMarket above) is what actually redirects it onto
// ebay.com before tagging, since that happens for BOTH a URL built from this
// map (a search link) and a real listing URL the Browse API hands back
// directly. Keeping the reroute in that one place, rather than also baking
// it in here, means there's exactly one spot that needs to know Singapore has
// no EPN program — not two that could drift apart.
//
// This map lives here, beside ebayAffiliateUrl, because four components had
// grown their own private copy of it (EbayBuyCta, EbayAd, PartnersStrip,
// ArticleShopStrip) and they had already drifted: EbayAd's copy was missing
// SG and CA, so those markets were being sent to ebay.com.au. A map that
// eight surfaces need is a shared fact, not eight local constants.
const EBAY_DOMAIN: Record<string, string> = {
  AU: "ebay.com.au",
  US: "ebay.com",
  UK: "ebay.co.uk",
  SG: "ebay.com.sg",
  CA: "ebay.ca",
  // eBay has no pan-European site front, so the EU market shops on Spain's —
  // the same anchor country the rest of the market resolves to (see country.ts's
  // EU_ANCHOR_ISO) and the marketplace lib/ebay.ts searches (EBAY_ES). All three
  // must name the same country or a listing found in one currency would be
  // linked in another.
  EU: "ebay.es",
};

export function ebayDomain(country: string): string {
  return EBAY_DOMAIN[country] ?? EBAY_DOMAIN.US;
}

// An eBay link with our EPN tracking taken off (2026-10-27). EPN counts email as
// "messaging", a special business model it approves in advance, and we have no
// such approval, so the eBay links in our emails (graded-watch lows, auction
// digests) go out plain. Remove this call from the emails once EPN approves.
const EPN_PARAMS = ["mkevt", "mkcid", "mkrid", "campid", "customid", "toolid", "siteid", "mkgroupid", "_trkparms"];
/**
 * Where an email's eBay button goes (2026-12-19, owner: "I don't want any leakage"). A plain eBay link earns nothing and
 * a tagged one in an email needs EPN's messaging approval, so the button opens OUR page for that card, where the eBay
 * row carries our tag and the click is a visitor's own (the 18 Dec rule: links outside our pages open our page).
 * Any other store's link (already affiliate-wrapped by the alert run) is kept.
 */
export function emailBuyUrl(url: string, ourPage: string): string {
  try {
    return /(?:^|\.)ebay\./i.test(new URL(url).hostname) ? ourPage : url;
  } catch {
    return ourPage;
  }
}

export function plainEbayUrl(url: string): string {
  try {
    const u = new URL(url);
    if (!/(?:^|\.)ebay\./i.test(u.hostname)) return url;
    for (const k of EPN_PARAMS) u.searchParams.delete(k);
    return u.toString();
  } catch {
    return url;
  }
}

// Human-readable label for "which eBay am I searching" copy. Deliberately NOT
// derived from EBAY_DOMAIN: SG's logical domain is still ebay.com.sg (above),
// but the link a Singapore visitor actually lands on is ebay.com (see the SG
// reroute), so a "Singapore" label would claim a site the click never visits.
// Unqualified "eBay" is what US already uses for the same site, so SG reuses
// it verbatim rather than inventing a third phrasing for one destination.
const EBAY_LABEL: Record<string, string> = {
  AU: "eBay Australia",
  US: "eBay",
  UK: "eBay UK",
  SG: "eBay",
  CA: "eBay Canada",
  // "eBay Spain", not "eBay Europe": the click really does land on ebay.es, and
  // this label's whole job (per the note above) is to not claim a site the
  // visitor never visits.
  EU: "eBay Spain",
};

export function ebayLabel(country: string): string {
  return EBAY_LABEL[country] ?? EBAY_LABEL.US;
}

// The keyword string for an eBay search we build, with "Riftbound" in it
// exactly once. Two reasons it has to be there: "Radiance" alone also matches
// Pokémon's Astral Radiance, and eBay ANDs keywords, so every other card game
// sharing a word floods the results. And only once: callers used to append it
// to queries that already carried it ("Riftbound Vendetta Riftbound"), which
// reads as a broken search in eBay's own box. Commas are dropped because a
// champion name is "Shen, Eye of Twilight" and eBay reads commas inside
// parentheses as OR — sellers never type the comma anyway.
export function riftboundEbayQuery(query: string): string {
  const clean = query.replace(/,/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) return "Riftbound";
  return /\briftbound\b/i.test(clean) ? clean : `Riftbound ${clean}`;
}

// The eBay keywords for a SEALED product's search (2026-09-26, "Pushing eBay
// clicks" in DECISIONS.md). riftboundEbayQuery, plus one fix for booster boxes:
// UK and EU sellers title them "Booster Display", so "Radiance Booster Box"
// found only half the market there. eBay reads "(a,b)" as a OR b, so the words
// "booster box" become "booster (box,display)". Applied AFTER riftboundEbayQuery
// on purpose — that helper drops commas, which would break the OR group. Every
// other product type is searched by its name as it stands.
export function ebaySealedQuery(name: string, productType: string): string {
  const q = riftboundEbayQuery(name);
  if (productType !== "Booster Box") return q;
  return q.replace(/\b(booster)\s+box\b/gi, "$1 (box,display)");
}

// An affiliate-tagged eBay SEARCH on the visitor's own marketplace. `source` is
// the placement segment that reaches EPN's customid (see affiliateSubId above),
// so reports can answer "which surface earned?" rather than only "did eBay
// earn?" — pass one at every call site.
export function ebaySearchUrl(country: string, query: string, source?: string): string {
  const url = `https://www.${ebayDomain(country)}/sch/i.html?_nkw=${encodeURIComponent(query)}`;
  return ebayAffiliateUrl(url, source);
}

// ---- Per-store DIRECT affiliate programs (the long tail of Shopify stores) ------
// eBay, Amazon and TCGplayer pay us DIRECTLY (best rate — no middleman cut) and are
// handled above. The 60+ Shopify shops we compare earn nothing UNLESS we sign each
// store's own affiliate/referral program (Shopify Collabs / Refersion / UpPromote,
// a ref= param, etc.). Since 2026-10-26 those programs live in ONE list,
// STORE_PARTNER_DEALS (lib/store-partner-deals.ts), beside the store's exclusive
// discount code: add the store there with its `ref` and this rewrites its links.
// Use the outbound-click leaderboard (maintenance task audit-clicks) to prioritise
// which to sign first.
function directProgramUrl(u: URL): string | null {
  return partnerRefUrl(u);
}

// STORE LINKS SAY WHERE THE VISITOR CAME FROM (2026-10-22, owner: "yes please add
// it we need it", after seeing TCGSnoop's `?utm_source=tcgsnoop` on a store link).
// Our anchors are `noreferrer`, so without this a store's analytics files our
// visitors under "direct" and cannot see what RiftCompare sends them. A store link
// with no affiliate program gets utm_source=riftcompare, utm_medium=referral and
// utm_campaign=<the page type>. A utm_source already on the URL is left alone.
export function withStoreUtm(u: URL, page = "home"): string {
  if (!u.searchParams.has("utm_source")) {
    u.searchParams.set("utm_source", "riftcompare");
    u.searchParams.set("utm_medium", "referral");
    u.searchParams.set("utm_campaign", page);
  }
  return u.toString();
}

// Fetch TCG's referral programme (owner, 2026-12-14; Dhanish Semar's written terms the same day): one code for every site
// of ours, BCOMPARE, on the end of any Fetch page (`?invitedBy=BCOMPARE`). 50% of Fetch's fees on each new customer who
// signs up through it, for 6 months, capped at $250 a person; the portal (fetchtcg.com/affiliates/portal) counts sign-ups
// by code only, so the site and placement ride along in utm_source / utm_campaign, and our click events (retailer
// "fetchtcg") split the clicks by site.
export const FETCH_INVITE_CODE = "BCOMPARE";

/** Whether the Fetch TCG row is pinned at the top with the paid rows. ON again since 2026-12-17 (owner: Fetch has earned real
 *  money, A$30.87 from 24 referrals by 16 Dec; "add the rows higher"). It was OFF from 2026-12-16 (owner: "can we not put fetch rows at the
 *  top until we actually earn some money from them?"): the row sorts by price among the stores, keeps its Ad tag, its BCOMPARE link
 *  and its buy_click (retailer "fetchtcg") so clicks stay measurable. Turn it back on only when the Fetch portal shows real earnings
 *  (the "Fetch TCG referrals" source on /admin/earnings, or the portal's sign-up count). Same switch in the OP, Gundam, Lorcana and
 *  Cyberpunk repos. */
export const FETCH_PINNED = true;

/** A Fetch TCG page with our referral code and this site's own tag. */
export function fetchAffiliateUrl(url: string, sub?: string): string {
  try {
    const u = new URL(url);
    u.searchParams.set("invitedBy", FETCH_INVITE_CODE);
    u.searchParams.set("utm_source", "riftcompare.com");
    u.searchParams.set("utm_medium", "referral");
    if (sub) u.searchParams.set("utm_campaign", sub);
    return u.toString();
  } catch {
    return url;
  }
}

// Append our affiliate identifier to an outbound product link.
//   Priority: eBay EPN → Amazon Associates → TCGplayer (Impact) → per-store DIRECT
//   program → plain link.
// `subId` (the store/retailer key when callers pass it) and `loc` (the source page)
// are accepted for signature compatibility with per-store programs that may want a
// sub-id; unused by the current programs. Safe on any string.
export function affiliateUrl(
  url: string | null | undefined,
  subId = "riftcompare",
  loc: string = SITE_URL,
  opts: { checkout?: boolean } = {},
): string {
  if (!url) return "#";
  // `subId` is the retailer key the caller already had ("ebay_us", "tcgplayer",
  // "amazon_sealed"); `loc` is the page it was rendered on. Both were previously
  // accepted and thrown away (`void subId; void loc;`), which is why every click
  // reported one undifferentiated id. They now reach the networks.
  //
  // Only the PATH of `loc` is used: a full URL would blow the sub-id length and
  // leak query strings into a third party's reports.
  const page = (() => {
    try {
      return new URL(loc, SITE_URL).pathname.split("/").filter(Boolean)[0] ?? "home";
    } catch {
      return undefined;
    }
  })();
  try {
    const u = new URL(url);
    if (/(?:^|\.)ebay\./i.test(u.hostname)) {
      return ebayAffiliateUrl(url, affiliateSubId(subId, page));
    }
    if (/(?:^|\.)amazon\./i.test(u.hostname)) {
      // The tag of THAT Amazon's account (lib/amazon.ts): riftcompare-20 earns only on amazon.com.
      u.searchParams.set("tag", amazonTagForHost(u.hostname));
      // Amazon's own sub-tag field. Associates reports break it out per ascsubtag.
      u.searchParams.set("ascsubtag", affiliateSubId(subId, page));
      return u.toString();
    }
    // TCGplayer via Impact — only once an approved deep-link base is configured.
    // `sharedid` is Impact's sub-id field; it shows up as "SubId1"/"Shared ID" in
    // the TCGplayer partner reports, so placements are comparable to eBay's.
    if (TCGPLAYER_IMPACT_LINK && /(?:^|\.)tcgplayer\.com$/i.test(u.hostname)) {
      const sid = affiliateSubId(subId, page);
      // Every link goes straight to the Impact deep link (2026-12-08, owner: "increase conversion for real human
      // traffic"; "stop worrying about bots for now"). The old hop through /out/tcgplayer added a redirect for every
      // buyer and sent a few bots to TCGplayer untagged. A person now reaches TCGplayer in one hop, tagged the same way.
      // /out/tcgplayer stays in place for links already on cached pages (see its route).
      return impactUrl(url, sid);
    }
    if (/(?:^|\.)fetchtcg\.com$/i.test(u.hostname)) return fetchAffiliateUrl(url, affiliateSubId(subId, page));
    // Cardmarket has no affiliate program we are in (their partnership track is
    // separately "subject to approval" — see lib/cardmarket.ts's header), so
    // nothing is appended. What DOES happen here is a repair: every Cardmarket
    // link written before 2026-09-19 pointed at `/Products/Singles?idProduct=…`,
    // which is the browse-all singles page with an ignored query — it opened
    // Cardmarket but never the card. See lib/cardmarket-url.ts. The importer now
    // writes the resolving form, and this makes every row already in the database
    // right on deploy instead of after the next price refresh.
    if (/(?:^|\.)cardmarket\.com$/i.test(u.hostname)) return normalizeCardmarketUrl(url);
    // A signed per-store direct program (STORE_PARTNER_DEALS) rewrites the URL here.
    const direct = directProgramUrl(u);
    if (direct) return direct;
    const plain = withStoreUtm(u, page);
    // A store that accepted the family on Awin (src/lib/awin.ts): the same page through its tracked deep link.
    // Never in an email: most Awin advertisers allow email only by separate approval.
    if (!page?.startsWith("email")) {
      const awin = awinUrl(plain, clickref("rift", page));
      if (awin) return awin;
    }
    // Straight to checkout (lib/checkout-link.ts): a Shopify row whose priced variant
    // the importer recorded opens the store's checkout with it in the cart. Only for a
    // store with no programme of its own (both returned above: their tracking runs on
    // the store's pages), never in an email, and not where the caller says no.
    if (opts.checkout !== false && !page?.startsWith("email")) {
      const cart = shopifyCartUrl(plain);
      if (cart) {
        const c = new URL(cart);
        c.searchParams.set("utm_content", "checkout");
        return c.toString();
      }
    }
    return plain;
  } catch {
    /* not an absolute URL — leave it untouched */
  }
  return url;
}

// rel attribute for outbound merchant anchors. Links already affiliated — eBay EPN
// (campid), TCGplayer Impact, or Amazon (tag) — are marked "sponsored"; all outbound
// merchant links are nofollow + noopener + noreferrer.
export function outboundRel(_href: string): string {
  void _href;
  return "nofollow sponsored noopener noreferrer";
}

// Is this outbound URL ACTUALLY monetised — i.e. did affiliateUrl() do something to
// it, or would it fall through untouched? Mirrors the three live branches in
// affiliateUrl() above (eBay / Amazon / TCGplayer) plus the store partner programs, which are
// checked structurally so a store added there is automatically covered without a
// second hand-maintained list. Used to gate a per-link "Paid link" disclosure: with
// only signed partners paying, most Shopify store links earn nothing, and
// labelling every row "Paid link" regardless would over-disclose on the majority of
// rows — the FTC concern this exists to address is UNDER-disclosure, not padding
// every link with a label that isn't true for it.
export function isPaidLink(href: string | null | undefined): boolean {
  if (!href) return false;
  try {
    const u = new URL(href, SITE_URL);
    if (u.pathname === OUT_TCGPLAYER_PATH) return true;
    if (/(?:^|\.)ebay\./i.test(u.hostname)) return true;
    if (/(?:^|\.)amazon\./i.test(u.hostname)) return true;
    if (/(?:^|\.)fetchtcg\.com$/i.test(u.hostname) && u.searchParams.get("invitedBy") === FETCH_INVITE_CODE) return true;
    if (TCGPLAYER_IMPACT_LINK && /(?:^|\.)tcgplayer\.com$/i.test(u.hostname)) return true;
    if (/(?:^|\.)awin1\.com$/i.test(u.hostname) || awinProgrammeFor(href)) return true;
    return directProgramUrl(u) != null;
  } catch {
    return false;
  }
}
