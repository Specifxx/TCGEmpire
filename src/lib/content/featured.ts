// ─────────────────────────────────────────────────────────────────────────────
// Owner-curated reading lists: the "Editor's picks" on /blog and /guides. The
// homepage band's own picks went with the band (owner, 2026-12-25).
// ─────────────────────────────────────────────────────────────────────────────
// WHY CURATED, AND NEVER "MOST READ" (2026-09-26, "Blog and tools, joined up" in
// DECISIONS.md). /blog and /guides used to label their picks "Most read", from a
// 30-day Top Pages export taken in August. Nothing on the site counts views per
// article (Card.viewCount is cards only), so that label could not be kept true
// and had already drifted: all six picks were July–August pieces tied to one set.
// These lists are editorial choices, and every surface labels them as such.
//
// Rules for a pick:
//  - evergreen and substantial (roughly 600 words or more): the rejection these
//    lists answer was for low-value content, and a pick is the first page a
//    reviewer following "Start here" will open;
//  - set-agnostic: no slug here names a set, so nothing goes stale when the next
//    one releases;
//  - published, in the category its list says, and not a next.config.js
//    redirect source (tests/home-editorial.test.ts);
//  - its claims about the site pass tests/site-claims.test.ts.
//
// Pure data: no query, no cache, safe on any ISR page (src/lib/db.ts rules).

/** "Editor's picks" on /blog, in order. Blog posts only. */
export const BLOG_PICKS: readonly string[] = [
  "are-riftbound-cards-cheaper-in-another-country",
  "most-expensive-riftbound-cards",
  "how-to-choose-a-riftbound-marketplace",
];

/** "Editor's picks" on /guides, in order. Guides only. */
export const GUIDE_PICKS: readonly string[] = [
  "riftbound-banlist-explained",
  "why-riftbound-card-prices-change",
  "riftbound-empower-explained",
  "how-much-is-your-riftbound-collection-worth",
];
