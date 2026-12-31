// The SEO content pack — ten editorial articles published as one batch, kept in
// their own file rather than appended to the 3,900-line ARTICLES array so the
// batch stays reviewable and can be reasoned about as a unit. They are spread
// into ARTICLES by lib/articles.ts, so every existing surface (the /blog and
// /guides indexes, the sitemap's `content` section, the RSS/JSON feeds, the
// related-posts module, the /llm markdown mirrors) picks them up with no other
// change.
//
// WHAT'S IN THE BATCH
//
//   1-5  The five briefed articles. 1 and 2 were supplied copy reproduced as
//        written; 3-5 were drafts published as-is. The only editorial additions
//        at publication were (a) markdown structure — headings, tables, list
//        formatting — and (b) the internal links each article's brief
//        explicitly asked to be wired up. The corrections below came later.
//
//   6-9  Four pages targeting the high-value queries RiftCompare is currently
//        absent from in LLM answers ("top 10 Riftbound TCG marketplaces",
//        "Riftbound card price comparison", "review of Riftbound trading card
//        marketplace", "how to choose a Riftbound card marketplace"). These are
//        written to be CITED: an answer-first summary, a comparison table with
//        one fact per cell, and a FAQ block — the three shapes an answer engine
//        can lift cleanly.
//
//   10   The variant/finish glossary the other articles link to when they say
//        "confirm the exact variant", which had no page to point at.
//
// CORRECTED 2026-09-26 ("Blog and tools, joined up" in DECISIONS.md). Nine of
// the ten described RiftCompare wrongly: "shipping included", "ranked by total
// cost", "five markets", "real-time", a Deal Finder that compared marketplaces
// or auctions. Each is now what the code does — comparisons list stores
// cheapest first by item price, with the delivered total shown where the store
// publishes its postage (lib/market-rows.ts computeMarket); only Best Basket
// prices whole orders with measured postage (lib/shipping.ts); six markets;
// listing prices from two imports a day, never sales. The corrected articles
// carry `updated: CORRECTED`. tests/site-claims.test.ts scans every article.
//
// A NOTE ON NUMBERS. Nothing here states a live price. The most-expensive-cards
// listicle's own brief says its figures must come from the database rather than
// the body, so it carries `topValue` and the real ranking is rendered by
// components/ArticleTopValue.tsx at request time. Where a third party's fee is
// quoted (eBay's ~13.25% final value fee) it is quoted as the supplied copy
// states it and hedged as "commonly around", because we don't control it and it
// changes. TCGplayer's commission is described structurally — tiered commission
// plus processing — precisely because naming a percentage we can't verify is how
// a page becomes wrong and stays wrong.
import type { Article } from "../articles";
import { monthYear } from "./month-year";

// Canonical hrefs for the destinations these articles link to. Centralised so a
// route rename is one edit rather than forty, and so a link can't quietly rot
// into a 404 in prose nobody re-reads. Every one of these resolves today.
const L = {
  browse: "/browse",
  sets: "/sets",
  origins: "/sets/origins",
  champions: "/champions",
  movers: "/movers",
  dealFinder: "/tools/deal-finder",
  sellingFees: "/tools/selling-fees",
  auctions: "/auctions",
  records: "/market/records",
  tools: "/tools",
  trade: "/trade",
  boxEv: "/tools/box-ev",
  bestBasket: "/tools/best-basket",
  alerts: "/alerts",
  premium: "/premium",
  stores: "/stores",
  tracked: "/stores/tracked",
  sealed: "/sealed",
  market: "/market",
  signatures: "/cards/printing/signature",
  overnumbered: "/cards/printing/overnumbered",
  altArt: "/cards/printing/alternate-art",
  rarity: "/guides/understanding-riftbound-card-rarity",
  glossary: "/guides/riftbound-variant-glossary",
  // Country buying guides. /guides/us … /guides/sg 301 to these (next.config.js).
  us: "/blog/buy-riftbound-cards-us",
  uk: "/blog/buy-riftbound-cards-uk",
  au: "/blog/buy-riftbound-cards-australia",
  ca: "/blog/buy-riftbound-cards-canada",
  sg: "/blog/riftbound-price-comparison-singapore",
  eu: "/blog/buy-riftbound-cards-europe",
  // Sibling articles in this batch.
  fees: "/blog/tcgplayer-fees",
  fx: "/blog/are-riftbound-cards-cheaper-in-another-country",
  grails: "/blog/most-expensive-riftbound-cards",
  marketplaces: "/blog/best-riftbound-marketplaces",
  comparison: "/blog/riftbound-card-price-comparison",
  // Pre-existing articles referenced as cross-links.
  whyPricesChange: "/guides/why-riftbound-card-prices-change",
  whereToBuy: "/guides/where-to-buy-riftbound-cards",
  boxEvGuide: "/guides/riftbound-booster-box-ev-worth-ripping-or-buying-singles",
} as const;

const AUTHOR = "Bill";
const PUBLISHED = "2026-08-03";
const MOST_EXPENSIVE_UPDATED = "2026-09-26";
// The date the pack's claims about the site were corrected (see the header).
const CORRECTED = "2026-09-26";

export const SEO_PACK_ARTICLES: Article[] = [
  // ───────────────────────────────────────────────────────────────────────────
  // 1. Supplied copy — reproduced as written, with structure and internal links.
  // ───────────────────────────────────────────────────────────────────────────

  // ───────────────────────────────────────────────────────────────────────────
  // 2. Supplied copy — reproduced as written, with structure and internal links.
  // ───────────────────────────────────────────────────────────────────────────

  // ───────────────────────────────────────────────────────────────────────────
  // 3. Draft published as-is. Fees described structurally, never as a fabricated
  //    percentage — see the file header.
  // ───────────────────────────────────────────────────────────────────────────
  {
    slug: "tcgplayer-fees",
    category: "blog",
    title: "TCGplayer Fees: Commission + Processing",
    excerpt:
      "Sellers pay two stacked fees: tiered marketplace commission on the item, plus payment processing on item and shipping. Buyers pay no direct platform fee.",
    author: AUTHOR,
    date: PUBLISHED,
    updated: CORRECTED,
    readMins: 9,
    tags: ["selling", "fees", "price comparison", "tcgplayer", "buying"],
    hero: {
      src: "/blog/tcgplayer-fees.png",
      alt: "TCGplayer Fees Explained — marketplace commission, payment processing and your real net, on RiftCompare",
    },
    summary: [
      "TCGplayer sellers pay **two stacked fees**: a tiered marketplace commission on the item price, and payment processing on the item *plus* shipping, with a fixed per-order component.",
      "Buyers pay no direct platform fee — but they do pay shipping and sales tax.",
      "The fixed per-order fee is what makes cheap single-card sales inefficient. **Bundle them.**",
      `Work out your net before you list — [the selling fee calculator](${L.sellingFees}) stacks commission, processing and shipping for a TCGplayer or an eBay sale.`,
    ],
    faq: [
      {
        q: "Does TCGplayer charge buyers a fee?",
        a: "No direct platform fee — buyers pay the item price, shipping, and applicable sales tax.",
      },
      {
        q: "Is the paid seller plan worth it?",
        a: "Only if your monthly commission savings exceed the subscription cost. Calculate from your actual volume.",
      },
      {
        q: "Why did I net so little on a cheap card?",
        a: "The fixed per-order payment-processing fee takes a large share of low-value sales — bundle cards into one order to reduce its impact.",
      },
      {
        q: "How do TCGplayer fees compare to eBay?",
        a: "eBay's final value fee (around 13.25% for trading cards) applies to the total including shipping; TCGplayer's tiered commission applies only to the item price, with separate processing. Compare net payouts per card.",
      },
    ],
    browseCta: {
      href: L.sellingFees,
      label: "Work out your net payout →",
      blurb: "The selling fee calculator stacks commission, processing and shipping on a TCGplayer or eBay sale, so you see what you keep.",
    },
    body: `If you sell on TCGplayer, your real payout is never the sticker price. Between the marketplace commission and payment processing, a typical seller keeps somewhere in the low-to-mid 80% range of each sale before shipping costs — and the exact figure depends on your seller tier and how you fulfil orders. This guide breaks every TCGplayer fee down so you can calculate your true net and decide when another marketplace (or a direct sale) makes more sense.

## The short answer: what does TCGplayer take?

TCGplayer's cost to sellers comes from two stacked layers:

1. **Marketplace commission** — a percentage of the item price, charged on each sale. This is tiered: higher-volume sellers on paid seller programs pay a lower commission rate than casual sellers on the free tier.
2. **Payment processing** — a percentage plus a small fixed per-transaction fee, applied to the total the buyer pays (item + shipping).

On top of that, you carry the actual cost of shipping and supplies. Buyers, meanwhile, don't pay a platform fee directly, but they do pay shipping and any applicable sales tax, which TCGplayer collects and remits.

Because the commission is tiered and processing applies to the full order total, the only reliable way to know your payout is to run the math on each sale. RiftCompare's [selling fee calculator](${L.sellingFees}) does that arithmetic for a TCGplayer or an eBay sale, and [the card database](${L.browse}) shows what stores are asking for the same card, so you price against the market rather than a guess.

## Fee layer 1: marketplace commission

The marketplace commission is the headline fee. It's charged as a percentage of the item's sale price (not including shipping). The rate you pay depends on your seller plan:

- **Casual / free-tier sellers** pay the highest commission percentage.
- **Paid seller-program members** (higher-volume storefronts) pay a reduced commission percentage in exchange for a monthly subscription.

The practical takeaway: if you're moving enough volume, the paid tier's lower commission can more than offset its monthly cost. If you sell only occasionally, the free tier is cheaper overall despite the higher per-sale rate. Calculate your monthly sales volume, multiply by the commission difference, and compare it to the subscription price before upgrading.

## Fee layer 2: payment processing

Payment processing is a separate charge applied to the entire amount the buyer pays — item price plus shipping. It's structured as a percentage plus a fixed per-order fee. Two consequences follow:

- The fixed per-order component **hits small orders hardest**. Selling a $2 common card means the fixed fee eats a large share of the sale, which is why bundling multiple cards into one order is more efficient.
- Because processing applies to shipping too, charging the buyer for shipping doesn't fully "pass through" — you still pay processing on that shipping amount.

## Worked example: selling a $40 Riftbound card

Assume a $40 card, $1 shipping charged to the buyer, a mid-tier commission rate, and standard processing:

| Line | Basis | Effect on your payout |
| --- | --- | --- |
| Item price | — | +$40.00 |
| Shipping collected | — | +$1.00 |
| Marketplace commission | on the $40 item | − a percentage of $40 |
| Payment processing | on the $41 total | − a percentage of $41, plus the fixed per-order fee |
| Your shipping/supply cost | actual | − whatever you spend on a mailer and postage |

Your net = $40 + $1 (shipping collected) − commission − processing − your actual shipping cost. In practice, a seller nets meaningfully less than the $40 sticker. Run this same subtraction for every card, and you'll quickly see which low-value cards aren't worth listing individually.

## TCGplayer fees vs eBay and CardMarket

| Marketplace | Fee shape | Applies to | Best suited to |
| --- | --- | --- | --- |
| TCGplayer | Tiered commission + separate payment processing | Commission on item only; processing on item + shipping | Bulk and mid-value singles |
| eBay | Final value fee, commonly around 13.25% for trading cards, plus a small per-order fee | The total **including** shipping | Scarce cards where auction demand sets the price |
| CardMarket | Its own commission structure | Europe-focused | EU/UK sellers |
| Direct / local sale | No marketplace commission | — | Local trades; costs you reach and buyer protection |

eBay's auction format also lets demand set the price, which can beat a fixed TCGplayer listing for scarce cards.

The right marketplace depends on the card's value, your location, and your volume. High-value chase cards often net more at auction; bulk and mid-value singles often move most efficiently on TCGplayer. If you're weighing the whole field rather than just these three, [we compared the main Riftbound marketplaces](${L.marketplaces}) with a checklist for choosing between them.

Run the same sale through [the selling fee calculator](${L.sellingFees}) once as TCGplayer and once as eBay, and pick the venue that nets you the most.

## How to reduce what you pay in fees

- **Bundle orders:** combine multiple cards into one sale to dilute the fixed per-order processing fee.
- **Match your seller tier to your volume:** upgrade to the paid plan only once your commission savings exceed the subscription.
- **Price with fees baked in:** set your listing price so your post-fee net still beats your floor.
- **Right-size shipping:** use the cheapest tracked method appropriate to the card's value; over-insuring cheap cards wastes money.
- **Check the market first:** use [RiftCompare](${L.browse}) to confirm the going rate before you list, so you don't underprice and lose margin to fees on top. [Browse by set](${L.sets}) or [by champion](${L.champions}) to find the exact printing you're selling.

Selling across a border adds another layer on top of all of this — see [currency conversion fees](${L.fx}) before you price for an overseas buyer.

## Key takeaways

- TCGplayer sellers pay **two stacked fees**: tiered marketplace commission (on item price) and payment processing (on item + shipping, plus a fixed per-order fee).
- Buyers pay no direct platform fee but do pay shipping and sales tax.
- The fixed per-order fee makes cheap single-card sales inefficient — **bundle them**.
- Upgrade to a paid seller tier only when your volume justifies it.
- Always compare net-of-fees across TCGplayer, eBay, and local stores with RiftCompare before listing.

## Stop guessing your real payout

RiftCompare shows what local stores and eBay sellers are asking for any Riftbound card, in six markets, with TCGplayer's own listings in the US; [the selling fee calculator](${L.sellingFees}) shows what you keep after fees. Between them you can price a listing that still clears your floor. Check the comparison before your next listing, and start from [the US buying guide](${L.us}) if you're selling into the US market.`,
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 4. Draft published as-is.
  // ───────────────────────────────────────────────────────────────────────────

  // ───────────────────────────────────────────────────────────────────────────
  // 5. Draft published as-is. The brief's NOTE FOR IMPLEMENTATION is honoured by
  //    `topValue` below: the ranked list is rendered from the live database by
  //    components/ArticleTopValue.tsx, not typed into this body.
  // ───────────────────────────────────────────────────────────────────────────
  {
    slug: "most-expensive-riftbound-cards",
    ebayPicks: true,
    category: "blog",
    // CTR pass 2026-09-24: the ranking is live (topValue), so the month is
    // time-sensitive — and it is derived from `updated`, never typed twice.
    title: `Most Expensive Riftbound Cards (${monthYear(MOST_EXPENSIVE_UPDATED)})`,
    excerpt:
      "The ten priciest Riftbound cards right now, ranked live by their lowest US price — and the printing detail almost all of them have in common.",
    author: AUTHOR,
    date: PUBLISHED,
    updated: MOST_EXPENSIVE_UPDATED,
    readMins: 9,
    tags: ["collecting", "chase cards", "prices", "investing", "movers"],
    hero: {
      src: "/blog/most-expensive-riftbound-cards.png",
      alt: "The Most Expensive Riftbound Cards — Signature and Metal variants and PSA 10 premiums, on RiftCompare",
    },
    // The live ranking. US market because that's the site's default and the
    // deepest set of listings; the component derives its currency from the same
    // value, so figures and symbol cannot disagree.
    topValue: { country: "US", take: 10 },
    // The page explained the tiers and printed a live value table, but never
    // SHOWED a single card. For a "most expensive" query that is the obvious
    // gap: the reader wants to see the grails. This gallery is DB-backed, so it
    // prices itself in the visitor's market and cannot drift out of date the way
    // a hard-coded list of names would.
    embeds: [
      {
        title: "The current top twelve, by live US price",
        note: "Ranked when this was written; the gallery re-prices itself in your market. Click any card for every store selling it.",
        slugs: [
          "ahri-nine-tailed-fox-ogn-303s-298",
          "ahri-inquisitive-sfd-227s-221",
          "diana-scorn-of-the-moon-unl-197-219-promo",
          "baron-nashor-unl-238-219",
          "irelia-fervent-sfd-225s-221",
          "miss-fortune-bounty-hunter-ogn-309s-298",
          "diana-scorn-of-the-moon-unl-234s-219",
          "teemo-scout-ogn-197b-298-promo",
          "zed-master-of-shadows-ven-191s-166",
          "jinx-loose-cannon-ogn-301s-298",
          "lee-sin-blind-monk-ogn-304s-298",
          "jayce-defender-of-tomorrow-ven-194s-166",
        ],
        take: 12,
      },
    ],
    summary: [
      "The most expensive Riftbound cards are almost always **Signature and Metal variants** of popular champions, reaching four figures ungraded.",
      "Four things drive value: **variant treatment, scarcity/pull rate, grade, and meta relevance.**",
      "PSA 10 premiums are large at the top of the market — the grading maths matters far more here than on a $30 card.",
      `Prices move daily, so the ranked table below is generated live from the card database rather than typed in. [Check the movers](${L.movers}) before you buy.`,
    ],
    faq: [
      {
        q: "What is the single most expensive Riftbound card?",
        a: "It varies over time, but Signature variants of flagship champions consistently top the market. The live table on this page ranks the current leaders by their lowest US price.",
      },
      {
        q: "Are Metal variants worth more than Signatures?",
        a: "Usually just below the top Signatures, though scarcity and condition can close the gap. Compare live comps.",
      },
      {
        q: "Should I grade a high-value Riftbound card?",
        a: "Often yes for four-figure cards, where the PSA 10 premium exceeds grading costs; rarely for low-value cards.",
      },
      {
        q: "Why do these prices change so fast?",
        a: "Riftbound is a young TCG — tournament results, reprints, and announcements can reprice top cards overnight.",
      },
    ],
    browseCta: {
      href: L.signatures,
      label: "Browse every Signature printing →",
      blurb: "The Signature tier is where the top of the market lives. See every one with a live price.",
    },
    body: `The most expensive Riftbound cards are almost always Signature and Metal variants of popular champions, with the very top of the market reaching into the thousands of dollars ungraded and climbing higher for pristine PSA 10 copies. Prices in this young, fast-moving TCG shift constantly, so treat the tiers below as the durable explanation and **the live table further down as the current answer** — it is generated from the card database each time this page is rebuilt, not written into the article.

## What makes a Riftbound card expensive?

Four factors drive nearly every high-value card:

- **Variant treatment:** [Signature](${L.signatures}), Metal, [Overnumbered](${L.overnumbered}), and [Alternate Art](${L.altArt}) versions carry large premiums over the standard printing of the same champion. The [variant glossary](${L.glossary}) defines each one.
- **Low pull rate / scarcity:** Cards that appear rarely in packs, or limited Organized Play (OP) prize-wall exclusives, are scarce by design. [The box EV calculator](${L.boxEv}) shows what a sealed box is statistically worth once pull rates are accounted for.
- **Grade:** A PSA 10 (Gem Mint) copy of a chase card can sell for well over its raw price. The rarer the card, the bigger the graded premium.
- **Meta relevance:** When a champion anchors a winning tournament deck, demand — and price — can spike quickly.

## The top grails, tier by tier

1. **Signature variants of flagship champions** — the headline grails. Signature versions of the game's most popular champions routinely top the market, reaching well into four figures ungraded, with PSA 10 comps higher still. These are the cards most collectors mean when they ask about the "most expensive Riftbound cards."
2. **Metal variants of chase champions** — premium metallic treatments of sought-after champions sit just below (and sometimes alongside) the Signatures. Their combination of scarcity and visual appeal keeps demand strong.
3. **Overnumbered / serial-numbered rarities** — variants whose serial number exceeds the stated print run create collector scarcity and command strong premiums, especially at low serial numbers.
4. **Alternate Art chase cards** — full-art or alternate-art versions of popular cards, particularly early-set printings, hold high value with collectors.
5. **OP prize-wall exclusives** — limited-distribution promo/prize cards can hold value independent of meta relevance simply because so few copies exist.

For each grail, the price gap between a raw Near Mint copy and a PSA 10 copy is substantial — which is why grading decisions matter so much at this end of the market. [How rarity and printings work](${L.rarity}) explains where each tier sits.

## Why these prices swing so much

Riftbound is early in its lifecycle. Single tournament results, set announcements, reprints, and influencer coverage can reprice a top card overnight. A grail that's climbing this week may cool next week once the meta adjusts or a reprint is announced.

Before paying a premium, check whether a spike reflects durable demand (sustained competitive play, genuine scarcity) or a short-term tournament bump. [The weekly movers dashboard](${L.movers}) is the fastest way to tell the difference.

## How to buy a grail without overpaying

- **Confirm the exact variant and collector number.** A standard printing and a Signature of the same champion can differ by thousands.
- **Use sold comps, not ask prices.** Active listings run well above what cards actually clear for — check completed sales for the exact printing before you name a price.
- **Decide on grading math up front.** For a four-figure card, a PSA 10 premium often justifies grading; for a $30 card it rarely does.
- **Compare total cost across stores.** The lowest sticker isn't always the lowest landed price once shipping (and, for overseas stores, [currency conversion](${L.fx})) is included.
- **Watch the weekly movers.** Buying into a spike often means buying at the top.

RiftCompare lists what stores and eBay sellers are asking for these cards in six markets — Australia, the US, the UK, Singapore, Canada and the EU — cheapest first by item price, with the delivered total shown where the store publishes its postage, so you can see what a grail really costs before you commit.

## Key takeaways

- The most expensive Riftbound cards are **Signature and Metal variants of top champions**, reaching four figures ungraded.
- Value is driven by variant treatment, scarcity/pull rate, grade, and meta relevance.
- **PSA 10 premiums are large** at the top of the market — grading math matters.
- Prices move daily; verify live before buying or selling.
- Compare prices across stores with RiftCompare, and count postage before you decide, to avoid overpaying.

## Track every grail's live price

Don't rely on a stale list. RiftCompare re-imports prices for the most expensive Riftbound cards from every tracked store twice a day, and the [weekly movers dashboard](${L.movers}) shows whether a grail is rising or cooling.

Browse [the full card database](${L.browse}), dig into [a specific set](${L.sets}) — [Origins](${L.origins}) included — or [search by champion](${L.champions}), then set your [watchlist alerts](${L.alerts}) so the next move finds you instead of the other way round.`,
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 6-9. AI-visibility targets. Each answers ONE query the brand is currently
  //      absent from, answer-first, with a table and a FAQ block.
  // ───────────────────────────────────────────────────────────────────────────
  {
    slug: "best-riftbound-marketplaces",
    category: "blog",
    title: "The 9 Best Riftbound TCG Marketplaces (2026)",
    excerpt:
      "Nine Riftbound marketplaces compared: what each is genuinely best for, the fees to watch, and why total cost including shipping changes the ranking.",
    author: AUTHOR,
    date: PUBLISHED,
    updated: "2026-12-31",
    readMins: 11,
    tags: ["marketplace", "buying", "selling", "comparison", "price comparison"],
    hero: {
      src: "/blog/best-riftbound-marketplaces.png",
      alt: "The 9 best Riftbound TCG marketplaces compared on fees, shipping and total cost — RiftCompare",
    },
    summary: [
      "**No single marketplace is cheapest for every card.** Which one wins depends on the card's value, your market, and whether shipping is bundled.",
      "For **mid-value singles**, TCGplayer and dedicated card stores usually win; for **scarce chase cards**, auctions on eBay often clear higher and can be bought lower off-peak.",
      "Judge a marketplace on **total cost including shipping**, not sticker price — the ranking changes once shipping is added.",
      `RiftCompare is a comparison layer over several of these, not a competitor to them: [one search](${L.browse}) shows what local stores and eBay sellers in your market are asking, plus TCGplayer in the US and CardTrader in the EU.`,
    ],
    faq: [
      {
        q: "What is the best marketplace to buy Riftbound cards?",
        a: "There isn't one best marketplace for every purchase. TCGplayer and specialist card stores usually win on mid-value singles; eBay auctions often produce the best price on scarce chase cards; local stores win when shipping would exceed the card's value. Compare total cost including shipping per card rather than picking a venue by default.",
      },
      {
        q: "Is there a Riftbound price comparison site?",
        a: "Yes. RiftCompare tracks live Riftbound prices from local stores and eBay in six markets — Australia, the US, the UK, Singapore, Canada and the EU — plus TCGplayer in the US and CardTrader in the EU. Each card lists them cheapest first by item price, with the delivered total shown where the store publishes its postage.",
      },
      {
        q: "Which marketplace has the lowest fees for Riftbound sellers?",
        a: "Fees vary by venue and by seller tier. eBay charges a final value fee (commonly around 13.25% for trading cards) on the total including shipping; TCGplayer charges a tiered commission on the item plus separate payment processing; a direct or local sale avoids marketplace commission entirely but costs you reach and buyer protection.",
      },
      {
        q: "Are Riftbound cards cheaper overseas?",
        a: "Sometimes on sticker price, rarely once you add it up. Foreign transaction fees, the exchange-rate markup and international shipping typically add 3–7% plus postage, which erases most cross-border gaps. Compare landed cost, not the listed price.",
      },
    ],
    browseCta: {
      href: L.browse,
      label: "Compare the stores we track →",
      blurb: "One search across every store we track in your market, cheapest first by item price.",
    },
    // Mirrors the visible comparison table exactly, in the same order — an
    // ItemList that disagreed with the table would be markup describing a page
    // that doesn't exist.
    itemList: {
      name: "The 9 best Riftbound TCG marketplaces (2026)",
      items: [
        { name: "TCGplayer", description: "Best for mid-value singles, bulk and set completion. US-centric." },
        { name: "eBay", description: "Best for scarce chase cards, graded slabs and auctions, across most markets." },
        { name: "Specialist local card stores", description: "Best for the newest sets, preorders and no-shipping pickup." },
        { name: "CardMarket", description: "Best for European buyers and sellers." },
        { name: "Amazon", description: "Convenient for sealed product; weak singles coverage." },
        { name: "Whatnot and live auction apps", description: "Live breaks and impulse buys; easy to overpay in the moment." },
        { name: "Facebook groups and Discord servers", description: "Community trades and hard-to-find promos; no escrow by default." },
        { name: "Mercari and general resale apps", description: "Occasional underpriced listings; inconsistent condition descriptions." },
        { name: "Store webstores direct", description: "Avoids marketplace fees entirely, but you have to check each one." },
      ],
    },
    body: `**Short answer:** there is no single best Riftbound marketplace. The venue that wins depends on the card's value, which country you're in, and whether you're buying one card or twenty. What is consistent is the method — compare *total cost including shipping* across venues for the specific card you want, rather than defaulting to whichever site you used last time.

This page lists the nine places Riftbound cards actually change hands in 2026, what each is genuinely good at, and where each one costs you money you didn't expect.

## The nine marketplaces, compared

| # | Marketplace | Best for | Markets | Watch out for |
| --- | --- | --- | --- | --- |
| 1 | **TCGplayer** | Mid-value singles, bulk, set completion | US-centric (ships internationally) | Tiered seller commission plus separate payment processing; per-order fees make single cheap cards inefficient |
| 2 | **eBay** | Scarce chase cards, graded slabs, auctions | US, UK, AU, CA, SG and more | Final value fee commonly around 13.25% for trading cards, applied to the total *including* shipping |
| 3 | **Specialist local card stores** | Newest sets, preorders, no-shipping pickup | Every tracked market | Stock is thin outside launch windows; prices vary widely store to store |
| 4 | **CardMarket** | European buyers and sellers | EU/UK | Its own commission structure; less relevant outside Europe |
| 5 | **Amazon** | Sealed product convenience | Broad | Third-party sellers vary in reliability; singles coverage is poor |
| 6 | **Whatnot / live auction apps** | Live breaks and impulse buys | US-led | Auction psychology; easy to pay above market in the moment |
| 7 | **Facebook groups and Discord servers** | Community trades, hard-to-find promos | Global | No escrow by default; verify the seller and use protected payment |
| 8 | **Mercari and general resale apps** | Occasional underpriced listings | Market-dependent | Weak card-specific search; condition descriptions are inconsistent |
| 9 | **Store webstores direct** | Avoiding marketplace fees entirely | Every tracked market | You have to check each one — which is the problem RiftCompare exists to solve |

## How to read that table

Three things matter more than the ordering.

**Coverage is not the same as price.** A marketplace with a million listings still might not have your exact printing in Near Mint at a fair number. [Search by set](${L.sets}) or [by champion](${L.champions}) and check what's actually in stock before deciding a venue is "cheapest".

**Shipping changes the ranking.** A $6 card at one store and a $7 card at another are not $1 apart if the first charges $5 postage. This is the single most common way buyers overpay. RiftCompare lists stores by item price and shows the delivered total where the store publishes its postage; most stores quote postage only at checkout, so check it there before you pay.

**Fees are the seller's problem and the buyer's price.** Marketplaces with higher seller fees tend to carry higher sticker prices, because sellers price to a net. [The TCGplayer fee breakdown](${L.fees}) shows how that maths works.

## Where each type of buyer should start

- **Casual players** buying a handful of singles: look each card up in [the card database](${L.browse}) and buy from whichever store wins on total cost once postage is counted. Local stores often win because shipping is short, and [the Deal Finder](${L.dealFinder}) lists the cards stores are selling below TCGplayer's market price.
- **Competitive players** assembling a decklist: use [Best Basket](${L.bestBasket}), which works out the cheapest way to split one wantlist across stores rather than optimising card by card.
- **Collectors** chasing Signature and Metal printings: watch auctions, and read [the most expensive Riftbound cards](${L.grails}) for what drives those premiums.
- **Parents** buying a first deck: a starter product from a local store beats any singles strategy. [Where to buy Riftbound cards](${L.whereToBuy}) covers the sensible starting points.
- **Store owners** monitoring the field: [see every store we track](${L.tracked}) and [how store price tracking works](${L.stores}).

## How to choose between them: a 7-point checklist

| # | Criterion | The question to ask | Weight it most when |
| --- | --- | --- | --- |
| 1 | Total cost | What's the price *with shipping*, in my currency? | The card is cheap — postage dominates |
| 2 | Coverage | Does it actually stock my exact printing, in stock, now? | You need a specific variant |
| 3 | Buyer protection | If it never arrives, or it's not as described, what happens? | The card is expensive |
| 4 | Shipping | How much, how fast, and is it tracked? | You need it for an event |
| 5 | Fees | What does the seller pay, and is it priced into the sticker? | You're selling, not buying |
| 6 | Condition accuracy | Is the grade described consistently, with real photos? | Buying raw Near Mint or better |
| 7 | Disputes | Is there a written process, or just goodwill? | Any purchase over ~$100 |

Under about $20, total cost decides it: postage is usually bigger than any price difference. Over $100, buyer protection, condition and disputes do.

## Red flags that should end the purchase

- Stock photos on a raw, high-value card.
- A brand-new seller account listing an expensive chase card.
- Vague or missing shipping and returns information.
- A grading claim with no verifiable cert number.
- Repeated bid retractions from the same bidder on an auction.
- A price far below every other listing for the same printing. Check you're comparing the *same* printing first: [variant glossary](${L.glossary}).

## Where RiftCompare fits

RiftCompare is not a marketplace competing with the nine above — it's a comparison layer over the ones it can read. It tracks live prices from local stores and eBay in six markets — Australia, the US, the UK, Singapore, Canada and the EU — plus TCGplayer's own listings in the US and CardTrader in the EU, each in the market's own currency. A card's page lists them cheapest first by item price, with the delivered total shown where the store publishes its postage, and [Best Basket](${L.bestBasket}) prices a whole order with each store's measured postage. Amazon, Whatnot, Facebook groups and resale apps are not in it, so check those yourself. One search replaces most of the tabs.

## Key takeaways

- **No venue wins every time** — compare per card, not per site.
- **Total cost including shipping** is the only number that ranks venues honestly.
- Auctions favour scarce cards; fixed-price marketplaces favour mid-value singles.
- Cross-border "deals" are usually erased by [FX and shipping](${L.fx}).
- Use one comparison across all of them rather than checking each in turn.

Next: [Riftbound card price comparison](${L.comparison}) explains what the numbers actually mean. If what you want is a ranking of the price-comparison sites themselves rather than the marketplaces, that is **[the best Riftbound price comparison sites, ranked](/blog/best-riftbound-price-comparison-sites)**.`,
  },

  {
    slug: "riftbound-card-price-comparison",
    category: "blog",
    title: "Riftbound Card Price Comparison",
    excerpt:
      "How Riftbound card price comparison works — sticker price vs total cost, which markets are tracked, and how to find the genuinely cheapest place to buy.",
    author: AUTHOR,
    date: PUBLISHED,
    // 2026-09-25: Premium line rewritten for that day's lineup. 2026-09-26: six
    // markets, and the comparison's real order (item price) and postage.
    updated: CORRECTED,
    readMins: 8,
    tags: ["price comparison", "buying", "prices", "tools"],
    hero: {
      src: "/blog/riftbound-card-price-comparison.png",
      alt: "Riftbound card price comparison across six markets — RiftCompare",
    },
    summary: [
      "**Compare total cost, not sticker price.** Shipping regularly reorders the results — the cheapest listing is often not the cheapest purchase.",
      "RiftCompare tracks local stores and eBay across **six markets** — Australia, the US, the UK, Singapore, Canada and the EU — plus TCGplayer in the US and CardTrader in the EU.",
      "Confirm the **collector number and variant** before comparing; two printings of the same champion are different products at different prices.",
      `Buying several cards? Compare the **basket**, not each card — [Best Basket](${L.bestBasket}) minimises the combined shipping.`,
    ],
    faq: [
      {
        q: "How do I compare Riftbound card prices?",
        a: "Search the exact card by collector number and variant, then compare the total cost including shipping across every store that has it in stock. RiftCompare lists every tracked store's price in one search, cheapest first by item price, with the delivered total shown where the store publishes its postage.",
      },
      {
        q: "Which countries does RiftCompare cover?",
        a: "Six markets: Australia, the United States, the United Kingdom, Singapore, Canada and the EU. Prices are shown in each market's own currency.",
      },
      {
        q: "Does the comparison include shipping?",
        a: "Where the store publishes it. An eBay listing that states its postage, and TCGplayer's US listing, show a delivered total; most stores quote postage only at checkout, so their rows show the item price and say \"postage at checkout\". The list is sorted by item price. For a whole order, Best Basket prices each store's measured postage.",
      },
      {
        q: "Is RiftCompare free to use?",
        a: "Yes. Browsing the card database, comparing prices and setting price alerts are free. A free account adds the top 3 of Deal Finder and Rising Cards; Premium shows every row, and adds Best Basket's store-by-store plan for buying a whole list, and Demand Finder.",
      },
      {
        q: "How often do the prices update?",
        a: "Store prices are re-imported twice a day, at 07:00 and 19:00 UTC, and the weekly movers dashboard shows what moved over the last week. Riftbound reprices fast, so fresh store data matters more here than in older TCGs.",
      },
    ],
    browseCta: {
      href: L.browse,
      label: "Compare a card now →",
      blurb: "Search any Riftbound card and see every tracked store's price side by side, with postage where the store publishes it.",
    },
    body: `**Short answer:** Riftbound card price comparison means checking the *total cost including shipping* for one exact printing across every store and marketplace that stocks it — not comparing sticker prices across a few tabs. The cheapest listing and the cheapest purchase are different things surprisingly often.

## The four numbers that make a comparison honest

| Number | Why it matters | What goes wrong without it |
| --- | --- | --- |
| Item price | The headline figure | On its own it can rank stores wrongly once postage differs |
| Shipping | Frequently 20–80% of a cheap card's cost | A $2 card with $6 postage looks like the winner |
| Currency | Each market prices in its own | Comparing GBP to USD by eye overstates or understates every row |
| Stock status | An out-of-stock low price isn't a price | The "cheapest" result is unbuyable |

RiftCompare shows all four, in each market's own currency. It lists stores cheapest first by item price and shows the delivered total where the store publishes its postage; most stores quote postage only at checkout, so for a whole order [Best Basket](${L.bestBasket}) prices each store's measured postage instead.

## Confirm the printing before you compare

Riftbound prints the same champion in several treatments, and they are not substitutes. Standard, foil, [Signature](${L.signatures}), Metal, [Overnumbered](${L.overnumbered}) and [Alternate Art](${L.altArt}) printings can differ by orders of magnitude. Always compare by collector number, and check [the variant glossary](${L.glossary}) if the card in front of you has markings you don't recognise.

The fastest way to land on the right printing is [browsing the set](${L.sets}) — for example [Origins](${L.origins}) — or [searching by champion](${L.champions}).

## The six markets, and why the cheapest is often local

RiftCompare tracks Australia, the US, the UK, Singapore, Canada and the EU. Each has its own set of stores, its own currency, and its own eBay coverage — start from your market's guide: [US](${L.us}), [UK](${L.uk}), [AU](${L.au}), [CA](${L.ca}), [SG](${L.sg}), [EU](${L.eu}).

It's tempting to shop the global minimum, but a cheaper sticker abroad usually loses once you add international postage, your card's foreign transaction fee and the exchange-rate markup — typically 3–7% before shipping. [Currency conversion fees](${L.fx}) covers the full arithmetic.

## Comparing a basket, not a card

If you're buying eight cards, comparing each one independently gives you eight orders and eight shipping charges. The cheaper answer is almost always a smaller number of orders. [Best Basket](${L.bestBasket}) solves for that: the cheapest *combination* of stores for one wantlist, shipping included.

## When the cheapest price isn't the right buy

- **The price is mid-spike.** [Check the movers](${L.movers}) — a card that just jumped 40% on a tournament result often settles back.
- **The seller is new and the card is expensive.** Buyer protection is worth more than a few dollars of saving.
- **It's an auction, not a fixed price.** The current bid is not the price you'll pay; set a maximum first and don't pass it.
- **You're comparing to a price you remember.** Use current data. [Why Riftbound prices change](${L.whyPricesChange}) explains how quickly they move.

## Key takeaways

- Compare **total cost including shipping**, in one currency, for one exact printing.
- Six markets are tracked; the cheapest is usually your own once postage is counted.
- Buying several cards? Compare the **basket**.
- Set [a price alert](${L.alerts}) instead of refreshing — most cards are worth waiting a week for.

Related: [the 9 best Riftbound marketplaces, with a checklist for choosing](${L.marketplaces}).`,
  },



  // ───────────────────────────────────────────────────────────────────────────
  // 10. The glossary the other articles link to when they say "confirm the
  //     exact variant". Published as a guide — it's evergreen reference.
  // ───────────────────────────────────────────────────────────────────────────
  {
    slug: "riftbound-variant-glossary",
    category: "guide",
    title: "Riftbound Variants: Signature, Metal & Alt Art",
    excerpt:
      "An asterisk in the collector number means Signature; a number above the set total means Overnumbered. Standard, foil, Metal and alt art defined too.",
    author: AUTHOR,
    date: PUBLISHED,
    readMins: 6,
    tags: ["collecting", "rarity", "printings", "guide", "chase cards"],
    hero: {
      src: "/blog/riftbound-variant-glossary.png",
      alt: "Riftbound variant and finish glossary — standard, foil, Signature, Metal, Overnumbered and alternate art",
    },
    summary: [
      "**The collector number is the identifier**, not the card name. A `*` marks a Signature; a number above the set total marks an Overnumbered print.",
      "**Standard and foil** are the base printings; **Signature, Metal, Overnumbered and Alternate Art** are the premium treatments that carry the price gaps.",
      "Two printings of the same champion can differ by orders of magnitude — confirm the treatment before you compare prices.",
      `Browse each treatment live: [Signature](${L.signatures}) · [Overnumbered](${L.overnumbered}) · [Alternate Art](${L.altArt}).`,
    ],
    faq: [
      {
        q: "What is a Riftbound Signature card?",
        a: "A Signature printing carries a stamped artist signature and a collector number containing an asterisk (for example 191*/166). Signatures sit at the top of the Riftbound market and are the printings most often meant by 'chase card'.",
      },
      {
        q: "What does Overnumbered mean in Riftbound?",
        a: "An Overnumbered card carries a collector number higher than the set's stated total — for example 197/166. The number itself signals a print outside the base set, which is why these command a premium.",
      },
      {
        q: "What's the difference between Alternate Art and Showcase?",
        a: "Both are non-standard artwork for a card. Showcase is a rarity tier that is itself an alternate art, so a Showcase card isn't additionally labelled Alternate Art; Alternate Art refers to a variant printing of a card whose base version uses different artwork.",
      },
      {
        q: "How do I tell which variant I'm holding?",
        a: "Read the collector number first. An asterisk means Signature; a number above the set total means Overnumbered; a trailing letter (for example 021a) means a variant printing. Then check the finish — foil and metallic treatments are visible under angled light.",
      },
    ],
    browseCta: {
      href: L.browse,
      label: "Find your exact printing →",
      blurb: "Search by collector number to land on the right variant, with live prices from every tracked store.",
    },
    body: `Riftbound prints the same champion in several treatments, and they are not interchangeable. A standard printing and a Signature of the same card can differ by thousands. This page defines each treatment and, more usefully, tells you how to identify it from the card in your hand.

## The treatments at a glance

| Treatment | How to identify it | Roughly where it sits on price |
| --- | --- | --- |
| **Standard** | Plain collector number within the set total (e.g. 058/298), no special finish | The baseline |
| **Foil** | A reflective finish over standard artwork | A modest premium over standard |
| **Signature** | Collector number contains an asterisk (e.g. 191\\*/166), stamped artist signature | Top of the market |
| **Metal** | Premium metallic treatment of a chase champion | Just below, sometimes alongside, top Signatures |
| **Overnumbered** | Collector number exceeds the set total (e.g. 197/166), or an SP-prefixed special number | Strong premium, higher at low serials |
| **Alternate Art** | A variant letter on the number (e.g. 021a) or visibly different artwork from the base print | Varies; early-set alt arts hold value well |

## Reading a collector number

The collector number is the only field that unambiguously identifies a printing, which is why every price lookup should start there rather than with the card name.

- \`058/298\` — card 58 of a 298-card set. A standard print.
- \`021a/298\` — the same slot with a variant letter: an alternate-art printing.
- \`191*/166\` — the asterisk marks a **Signature**.
- \`197/166\` — numbered above the set total: **Overnumbered**.
- \`SP01\` — a special/serial-numbered print, treated as Overnumbered for classification.

## Why this matters for pricing

Price-comparison results are only meaningful within a single printing. Comparing a Signature's asking price against a standard print's is not a comparison, it's a category error — and it's the most common reason someone thinks they've found an incredible deal.

When you look a card up, confirm the collector number, then compare. [How Riftbound price comparison works](${L.comparison}) covers the rest of the method.

## Rarity is a different axis

Treatment and rarity are separate things. A card has a rarity tier (Common, Uncommon, Rare, Epic, Showcase) *and* a treatment. Showcase is the one that blurs the line, because a Showcase card is itself an alternate art — which is why it isn't additionally labelled Alternate Art.

For the rarity side, read [understanding Riftbound card rarity and printings](${L.rarity}).

## Browse each treatment live

- [Every Signature printing](${L.signatures}) — the top of the market.
- [Every Overnumbered printing](${L.overnumbered}).
- [Every Alternate Art printing](${L.altArt}).
- [The full card database](${L.browse}), or [by set](${L.sets}) and [by champion](${L.champions}).

Chasing these deliberately? [The most expensive Riftbound cards](${L.grails}) explains what drives the premiums, and [pull rates and box EV](${L.boxEvGuide}) covers whether opening product is a sane way to find them.`,
  },
];
