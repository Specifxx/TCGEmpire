import type { Metadata } from "next";
import { FREE_PLANS_PER_MONTH } from "@/lib/basket-meter";
import Link from "next/link";
import { premiumPlusEnabled } from "@/lib/premium";
import { SITE_URL } from "@/lib/site";

import { DECK_WATCH_LIMIT, SEALED_CHECK_CADENCE, SEALED_WATCH_LIMIT_PLUS } from "@/lib/alert-limits";
import { withDealFinderName } from "@/components/DealFinderName";

// The badge on the two "full list" tools (Deal Finder, Rising Cards) — Plus
// once it's configured; dark (Plus unconfigured), they read exactly as they
// did before the split. Best Basket's per-store plan and Demand Finder are
// always Premium.
const LIST_BADGE = premiumPlusEnabled() ? "Plus" : "Premium";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { HubFaq } from "@/components/HubFaq";
import { HubIntro } from "@/components/HubIntro";
import { RelatedGuides } from "@/components/RelatedGuides";
import { guidesForTool } from "@/lib/content/tool-guides";
import { faqPage, ldJson, webPage } from "@/lib/jsonld";
import { pageAlternates, pageOpenGraph } from "@/lib/seo";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: { absolute: "Free Riftbound TCG Tools & Calculators | RiftCompare" },
  description:
    "Every RiftCompare tool in one place: box EV, deck and list pricing and trade calculators free for everyone, plus Deal Finder, Rising Cards, Best Basket for buying a whole list for less, and Demand Finder for what players are searching for.",
  alternates: pageAlternates("/tools"),
  keywords: [
    "riftbound tools",
    "riftbound tcg calculator",
    "riftbound card value calculator",
    "riftbound box ev",
  ],
  openGraph: pageOpenGraph({
    title: "Free Riftbound TCG Tools & Calculators",
    description: "Box EV, deck and list pricing and trade calculators free for everyone, plus Deal Finder, Rising Cards, Best Basket and Demand Finder.",
    url: "/tools",
  }),
};

// The questions this hub should own in an answer engine. Kept next to the tool
// list so a new tool and its answer move together.
const FAQS = [
  {
    q: "Are the RiftCompare tools free?",
    // Deliberately does NOT say "unlock the full …" — that exact phrase is one of
    // the paywall markers scripts/adsense-audit.ts scans for, and this page merely
    // DESCRIBES the tiers rather than gating anything, so it was being reported as
    // a paywalled indexable page on the strength of its own FAQ copy. Reworded
    // rather than removing the marker, which still needs to catch a real paywall.
    //
    // THE REAL ACCESS, stated per level (2026-09-25). This used to promise
    // "their single best result free", which stopped being true on 09-22: a
    // signed-out visitor sees nothing, a free account the top 3. Emitted as
    // FAQPage JSON-LD too, so a wrong answer here is a wrong rich result.
    a: `Most of them. The box EV calculator, deck builder and list pricer, trade calculator and sealed prices need no account at all. Deal Finder and Rising Cards show nothing when you're signed out, the top 3 with a free account, and every row with ${LIST_BADGE}. Best Basket shows your own list's delivered total with a free account, plus ${FREE_PLANS_PER_MONTH} store-by-store plans a month; Premium plans without a limit. Demand Finder shows everyone the top 10 most searched cards of the week; its full most-searched and most-viewed lists are part of Premium.`,
  },
  {
    q: "What does the Deal Finder do?",
    a: `It lists every Riftbound card a real store or eBay is selling for less than TCGplayer's US market price, converted into your currency and ranked by how far below it is. That is its Underpriced vs TCGplayer tab, which you can filter by store, and with ${LIST_BADGE} narrow to only the cards on your watchlist or in your binder. Two more tabs compare against eBay: Cheapest on eBay, free for everyone, and Underpriced vs eBay. Signed out the two Underpriced lists show nothing, a free account sees the top 3 of each, and ${LIST_BADGE} shows every row.`,
  },
  {
    q: "Do I need an account to use RiftCompare tools?",
    a:
      LIST_BADGE === "Plus"
        ? `Not for most of them. Browsing, comparing prices and running the calculators need no account. A free account adds an unlimited watchlist with weekly new-low alerts, an unlimited portfolio with a set checklist of what each set is missing, the top 3 of Deal Finder and Rising Cards, and your own Best Basket total with ${FREE_PLANS_PER_MONTH} store-by-store plans a month. Plus adds an unlimited watchlist and portfolio (a whole set fits), every row of both lists, target-price alerts, sealed watches on up to ${SEALED_WATCH_LIMIT_PLUS} products (an email when a box is back in stock or at RRP); Premium adds a deck price watch (a saved list re-priced delivered after every update, up to ${DECK_WATCH_LIMIT} lists), unlimited Best Basket plans (at the minimum condition you set, and for the rest of a set) and the full Demand Finder.`
        : `Not for most of them. Browsing, comparing prices and running the calculators need no account. A free account adds an unlimited watchlist with weekly new-low alerts, an unlimited portfolio with a set checklist of what each set is missing, the top 3 of Deal Finder and Rising Cards, one target-price alert and one sealed watch, and your own Best Basket total with ${FREE_PLANS_PER_MONTH} store-by-store plans a month. Premium adds an unlimited watchlist and portfolio (a whole set fits), every row of both lists, target-price alerts on every card, sealed watches on every product (an email when a box is back in stock or at RRP), a deck price watch (a saved list re-priced delivered after every update; up to ${DECK_WATCH_LIMIT} lists), unlimited Best Basket plans, Buy this list included and the full Demand Finder.`,
  },
  {
    q: "Which Riftbound tool should I use to buy a whole decklist?",
    a: `Best Basket. It searches store combinations for the lowest total including postage, and its store-by-store plan shows the best one-store and two-store orders beside it. Any signed-in account sees its own delivered total, can skip the copies it already owns, and gets ${FREE_PLANS_PER_MONTH} store-by-store plans a month; Premium plans without a limit.`,
  },
  {
    q: "Is a Riftbound booster box worth opening?",
    a: "Use the box EV calculator: it compares a sealed box's live price against the expected value of its pulls at current singles prices. As a rule, buying the singles you actually want is cheaper than opening product for them.",
  },
];

interface Tool {
  href: string;
  title: string;
  desc: string;
  badge?: string;
}
interface ToolGroup {
  label: string;
  tools: Tool[];
}

const GROUPS: ToolGroup[] = [
  {
    // THE 2026-09-25 LINEUP. Value Finder, Rising Sealed, the Condition
    // Calculator and the Bulk Pricer left the product and 301 to the free
    // pages that carry their useful part (next.config.js), so they are not
    // listed; the Bulk Pricer's list pricing is the deck builder's now.
    // Demand Finder left too and came back the same day as a Premium tool
    // (DECISIONS.md, "Demand Finder returns as a Premium tool").
    label: "Buying & value",
    tools: [
      {
        href: "/tools/is-this-a-good-price",
        title: "Is This a Good Price?",
        desc: "Paste any store's link to a single or a sealed product and see how its price compares with the cheapest and the typical in-stock price at every store we read in that country.",
      },
      {
        href: "/tools/deal-finder",
        title: "Deal Finder",
        desc: "Underpriced vs TCGplayer, Cheapest on eBay and Underpriced vs eBay: three lists of the cards a real store or eBay sells for less — narrowed, with " + LIST_BADGE + ", to only the cards you watch or own.",
        badge: LIST_BADGE,
      },
      {
        href: "/tools/rising",
        title: "Rising Cards",
        desc: "Cards with high or rising demand whose price hasn't moved up yet, each with the reason it ranks.",
        badge: LIST_BADGE,
      },
      {
        href: "/tools/best-basket",
        title: "Best Basket",
        desc: "Buying a whole list, or the rest of a set? The cheapest delivered order across your country's stores, postage included, at the condition you'll play — see your total free with an account.",
        badge: "Premium",
      },
      {
        href: "/tools/demand",
        title: "Demand Finder",
        desc: "The cards players are searching for and opening most, over 7 or 30 days. The top 10 most searched this week are free.",
        badge: "Premium",
      },
    ],
  },
  // The set tracker (2026-09-29): free within the portfolio's card limit.
  {
    label: "Your collection",
    tools: [
      {
        href: "/portfolio/sets",
        title: "Set checklist",
        desc: `Tick what's in your binder and see what a set is missing and the cheapest listing for each card, before postage. Free, with no card limit.`,
      },
    ],
  },
  {
    label: "Sealed & boxes",
    tools: [
      {
        href: "/tools/box-ev",
        title: "Box EV calculator",
        desc: "Is ripping a booster box worth it? Compare a box's price against the expected pull value.",
      },
      {
        href: "/tools/pull-tracker/radiance",
        title: "Pull tracker",
        desc: "Opened a box? Tap what you pulled, see what it is worth against what you paid, save it to your binder or share it.",
      },
      {
        href: "/pull-rates",
        title: "Community pull rates",
        desc: "How often Epics, alt arts and overnumbered cards really turn up, from packs members logged, beside Riot's odds.",
      },
      {
        href: "/sealed",
        title: "Sealed prices",
        desc: `Booster boxes, packs, Proving Grounds and bundles priced across stores, with an in-stock-at-MSRP flag — and, with ${LIST_BADGE}, a watch that emails you on a restock or at RRP, checked ${SEALED_CHECK_CADENCE}.`,
      },
    ],
  },
  {
    label: "Decks, trading & selling",
    tools: [
      {
        href: "/deck",
        title: "Deck builder & list pricer",
        desc: "Build a deck, or paste any card list, and price every card across stores as you go.",
      },
      {
        href: "/trade",
        title: "Trade calculator",
        desc: "Value both sides of a card trade fairly before you commit.",
      },
      // Free and signed-out in the lineup spec, in the nav and in core.xml —
      // and missing from this index until the QA pass (2026-09-25).
      {
        href: "/tools/selling-fees",
        title: "Selling fee calculator",
        desc: "What you actually keep selling a card on TCGplayer or eBay, after commission, processing and postage.",
      },
    ],
  },
];

export default function ToolsHubPage() {
  const itemListLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "RiftCompare Tools & Calculators",
    url: `${SITE_URL}/tools`,
    itemListElement: GROUPS.flatMap((g) => g.tools).map((t, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: t.title,
      url: `${SITE_URL}${t.href}`,
    })),
  };

  const ld = ldJson(
    // Ties this hub to the site-level Organization/WebSite graph in app/layout.tsx
    // — without it the ItemList is an island and none of the entity signals on
    // that graph propagate here.
    webPage({
      name: "Riftbound TCG Tools & Calculators",
      href: "/tools",
      description: "Every RiftCompare tool and calculator for Riftbound TCG players, buyers and collectors.",
      type: "CollectionPage",
    }),
    itemListLd,
    faqPage(FAQS)
  );

  return (
    <div className="mx-auto max-w-4xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      {/* Was a visible-only breadcrumb with no BreadcrumbList markup behind it —
          the exact split <Breadcrumbs> exists to close. */}
      <Breadcrumbs trail={[{ name: "Tools", href: "/tools" }]} />

      <h1 className="text-2xl font-extrabold text-white sm:text-3xl">Tools &amp; calculators</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
        Every RiftCompare tool in one place. Price-check a card, work out whether a box is worth ripping, and build or
        price decks for less — most need no sign-up at all. A free account adds an unlimited watchlist and portfolio and the top 3 of each deal list;{" "}
        {LIST_BADGE === "Plus" ? <>Plus lifts those limits and shows every deal, and </> : null}
        <span className="text-gold">Premium</span> works out the cheapest way to buy a whole want-list.
      </p>
      {/* What the tools share and what none of them does (2026-09-26, "Blog
          and tools, joined up"): lib/content/hub-intros.ts. Under the lede
          above, which carries the tier lines and is left as it is while the
          trial is measured. */}
      <HubIntro path="/tools" />

      {GROUPS.map((group) => (
        <section key={group.label} className="mt-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">{group.label}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {group.tools.map((t) => (
              <Link
                key={t.href}
                href={t.href}
                className="card-surface group flex gap-3 p-4 transition-colors hover:border-ink-600"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-white group-hover:text-brand-300">{withDealFinderName(t.title)}</h3>
                    {t.badge && (
                      <span
                        className={`chip text-[10px] font-semibold ${
                          t.badge === "Premium"
                            ? "bg-gold/20 text-gold"
                            : t.badge === "Plus"
                              ? "bg-slate-500/20 text-slate-300"
                              : t.badge === "Account"
                                ? "bg-ink-700 text-slate-300"
                                : "bg-brand-500/15 text-brand-300"
                        }`}
                        title={t.badge === "Account" ? "Free — needs a RiftCompare account" : undefined}
                      >
                        {t.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{t.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}

      {/* The guides that show the tools in use, after the tool list. */}
      <RelatedGuides guides={guidesForTool("/tools")} className="card-surface mt-8 p-5" />

      <HubFaq faqs={FAQS} />
    </div>
  );
}
