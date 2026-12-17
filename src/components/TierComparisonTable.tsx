// THE TIER COMPARISON — ONE TABLE, ONE LIST OF ROWS, TWO PLACES THAT SHOW IT.
//
// This lived inside app/premium/page.tsx as a local `COMPARE` array. The Premium
// upsell DIALOG could not reach it (a page module, and the dialog is a client
// component), so the dialog showed its own hand-written six-item list of
// Premium-only perks instead — a second, shorter, differently-worded answer to
// "what do I get?".
//
// That is the drift this repo keeps paying for: the same product claim written
// twice, updated once. The Best Basket tier change had to be chased through six
// files for exactly this reason. So the rows and the renderer live here, and both
// surfaces import them.
//
// NOT a client component on purpose — it is pure presentation with no state or
// handlers, so it renders inside the server-rendered /premium page AND inside the
// client-side dialog without forcing either into the other's model.
//
// EVERY ROW IS A REAL ENTITLEMENT, checkable against the code
// (tests/premium-tiers.test.ts reads the paid rows against their gates):
//   account gates        lib/premium.ts — hasAccount() / isPremium()
//   Deal Finder,         tools/deal-finder + tools/rising: no query signed
//   Rising Cards         out, a three-row query for a free account, the full
//                        list for any paid tier (2026-09-23). Deal Finder's
//                        ?mine=watch|own ("only my cards") is honoured only
//                        for a paid tier.
//   Target-price alerts  lib/alert-limits.ts targetAlertLimit(tier) — the
//                        same constant the route that sets a target enforces;
//                        FREE_TARGET_ALERT_LIMIT (one) on a free account
//                        (2026-10-23), checked by the daily run
//   Best Basket,         api/basket: any signed-in account can send a pasted
//   Buy this list        list, its watchlist or its binder, with "skip copies
//                        I own" (not for the binder, which prices
//                        replacement), and gets back its own total. The
//                        store-by-store plan for any of them is unlimited
//                        for isPremium(user, "premium") and
//                        FREE_PLANS_PER_MONTH a UTC month for any other
//                        signed-in account (lib/basket-meter.ts, 2026-10-22).
//   Demand Finder        tools/demand: isPremium(user, "premium") sees the
//                        top 25 by searches and by views, 7 or 30 days;
//                        everyone else the /movers strip's top 10 most
//                        searched this week (lib/demand-view.ts).
//   Sealed watches       lib/sealed-watch.ts: restock, at-RRP, target and drop
//                        emails for a sealed product; FREE_SEALED_WATCH_LIMIT
//                        (one) on a free account (2026-10-23), Plus up to
//                        SEALED_WATCH_LIMIT_PLUS (lib/alert-limits.ts).
//                        Checked about every six hours (SEALED_CHECK_CADENCE:
//                        four store reads a day), never "instant".
//   Deck price watch     lib/deck-watch.ts: a saved list re-priced delivered
//                        after every import; isPremium(user, "premium"), up
//                        to DECK_WATCH_LIMIT
//   Set tracker          lib/set-scope.ts + /portfolio/sets: free within the
//                        portfolio's FREE_PORTFOLIO_LIMIT cards (the tick is
//                        POST /api/collection, so the 402 is the route's);
//                        any paid tier has no limit (2026-09-29)
//   Finish this set      lib/set-gap.ts + Best Basket's "set" source: any
//                        signed-in account gets its own total and saving
//                        (basketPreview), the store-by-store plan is
//                        Premium's without limit and shares the
//                        FREE_PLANS_PER_MONTH allowance below it;
//                        SET_GAP_CHUNK cards a plan (2026-09-29)
//   Watchlist, Portfolio lib/free-limits.ts: a free account adds up to
//                        FREE_WATCHLIST_LIMIT / FREE_PORTFOLIO_LIMIT distinct
//                        cards (api/alerts/watchlist, api/alerts/subscribe,
//                        api/collection, api/collection/import); any paid
//                        tier is unlimited (2026-09-28)
//
// THE 2026-09-25 LINEUP (owner: fewer tools, each one worth paying for). Value
// Finder, Rising Sealed and the Condition Impact Calculator left the product,
// each 301'd to the free page that now carries its useful part
// (next.config.js), and the Bulk Pricer's paste-a-list pricing folded into the
// free /deck — so their rows are gone, not ticked for everyone. Plus is "every
// deal, and an email naming the store when a card you watch hits your price";
// Premium is "buy your whole list for less, and see what players are hunting
// for". There is deliberately no ad-free row: Premium sees all ads (owner,
// 2026-12-02), so "no ads" is not a Premium benefit any more. Demand Finder
// left the same morning and came back that day as a Premium row (owner: Plus
// was "not much different to premium").
//
// NO "NO ACCOUNT" COLUMN (2026-09-22, owner's call). It had four columns doing
// the work of three: signed-out and free-account differ on exactly two rows
// (price alerts, portfolio), and a reader deciding whether to PAY does not need
// that distinction spelled out on the pricing page. The signed-out pitch is its
// own surface — the in-page sign-up prompts (InlineSignupPrompt, since the
// sign-up popup and its FreeAccountCompare were removed on 2026-09-30) and the
// homepage's AccountStrip — and that is where "what does an account add" belongs. The dialog had already dropped the column
// for space; this makes both surfaces agree.
//
// `false` renders an em dash, `true` a tick, a string renders as-is — the rows
// that are neither a flat yes nor a flat no are the honest part of the table and
// must stay strings rather than being rounded to a tick.

import { DECK_WATCH_LIMIT, FREE_SEALED_WATCH_LIMIT, FREE_TARGET_ALERT_LIMIT, PLUS_TARGET_ALERT_LIMIT, SEALED_CHECK_CADENCE, SEALED_RRP_MARKETS, SEALED_WATCH_LIMIT_PLUS } from "../lib/alert-limits";

import { SET_GAP_CHUNK } from "../lib/set-gap";
import { FREE_HISTORY_DAYS } from "../lib/history-access";
import { FREE_PLANS_PER_MONTH } from "../lib/basket-meter";
import { DECK_LINE_CAP, FREE_BULK_LINES } from "../lib/deck";
import { withDealFinderName } from "./DealFinderName";

// Best Basket, Buy this list and Finish this set share one plan output and one
// monthly allowance below Premium (lib/basket-meter.ts, 2026-10-22).
const FREE_PLANS_CELL = `${FREE_PLANS_PER_MONTH} plans a month`;

export type TierRow = {
  feature: string;
  account: boolean | string;
  // Plus (2026-09-11): the cheaper tier. Since 2026-09-25 it is "no ads,
  // every deal, and target alerts"; every row where plus !== premium is
  // exactly the pitch for upgrading from Plus to Premium (the list tools and
  // unlimited targets).
  plus: boolean | string;
  premium: boolean | string;
};

export const TIER_COMPARISON: TierRow[] = [
  { feature: "Compare prices across every store + eBay", account: true, plus: true, premium: true },
  { feature: "Full card database & charts", account: true, plus: true, premium: true },
  // No search row since 2026-10-15: searching is unlimited for everyone again
  // (lib/search-quota.ts, owner: "completely remove the search limit").
  // The Bulk Pricer's paste-a-list pricing lives in the free /deck now.
  { feature: "Deck & list pricer, trade calculator & box EV", account: true, plus: true, premium: true },
  // "Weekly" as in a 7-day move: /movers compares each card's latest daily
  // price with its price about seven days earlier.
  { feature: "RiftCompare Index & weekly price movers", account: true, plus: true, premium: true },
  // THE FREE LIMITS (2026-09-28, owner: "charge for the features people use
  // every week"). The numbers are the enforced ones (lib/free-limits.ts, read
  // by the create routes), never typed here. Cards already tracked are kept
  // past the limit; only a NEW card needs a paid tier.
  { feature: "Watchlist & new-low alerts", account: "Unlimited", plus: "Unlimited", premium: "Unlimited" },
  // The delivered replacement-cost TOTAL is free; the store-by-store plan
  // behind it is Premium's (the Best Basket row).
  { feature: "Portfolio — value, P&L, CSV & replacement cost", account: "Unlimited", plus: "Unlimited", premium: "Unlimited" },
  // THE SET TRACKER (2026-09-29, lib/set-scope.ts, /portfolio/sets): what a
  // binder is missing from a set, and the cheapest listing for each missing card.
  // The tick, the missing list and the cost to finish are free; the only meter is
  // the portfolio's card count (FREE_PORTFOLIO_LIMIT), so it is Plus's "no limit"
  // that lets a whole set fit. The number is the enforced one, never typed here.
  { feature: "Set tracker — what your binder is missing and the cheapest listing to finish", account: "Whole sets, no limit", plus: "Whole sets, no limit", premium: "Whole sets, no limit" },
  // "Top 3" since 2026-09-23: a signed-in free account sees the top three rows
  // of each (queried at that size — see FREE_PREVIEW_ROWS in both pages). They
  // were a flat "no" from 2026-09-22, and "Top pick" before that.
  // Short cells since 2026-10-22 (owner: "show actual limits instead of bare
  // ticks"): "Full" is the whole list, and a paid tier's Deal Finder adds "only
  // my cards", which the feature name says.
  { feature: "Deal Finder", account: "Top 3", plus: "Full", premium: "Full" },
  { feature: "Rising Cards", account: "Top 3", plus: "Full", premium: "Full" },
  // Checked after both daily price imports, with no weekly cap. The number
  // is the enforced one (lib/alert-limits.ts), never typed here.
  { feature: "Target-price alerts after every price update", account: `${FREE_TARGET_ALERT_LIMIT} card, daily`, plus: `${PLUS_TARGET_ALERT_LIMIT} cards`, premium: "Unlimited" },
  // Every signed-in account sees its own delivered total, store count and
  // saving on every run. Which store to buy each card from (the plan) is
  // unlimited on Premium and FREE_PLANS_PER_MONTH a month below it, counted
  // server-side when a plan is shown (2026-10-22, lib/basket-meter.ts).
  { feature: "Best Basket — store-by-store plan for the cheapest delivered order", account: FREE_PLANS_CELL, plus: FREE_PLANS_CELL, premium: "Unlimited" },
  // BULK PRICING (2026-10-25, lib/deck.ts FREE_BULK_LINES): /deck prices a list
  // of up to that many card lines for anyone, no account; a longer one (a
  // binder, a collection) is Premium's, up to the DECK_LINE_CAP every list
  // tool shares. Both numbers are the enforced ones, never typed here.
  { feature: "Bulk price a list — paste a binder or collection, every card priced", account: `${FREE_BULK_LINES} lines`, plus: `${FREE_BULK_LINES} lines`, premium: `${DECK_LINE_CAP} lines` },
  // Sending a deck or the watchlist in, skipping owned copies, is open to every
  // account (lib/basket-request.ts takes no tier); what Premium adds is the
  // plan for it. The binder is a source too, but it prices replacement, so it
  // is not named here beside "skipping cards you own".
  { feature: "Buy this list — deck or watchlist, skipping cards you own", account: `Same ${FREE_PLANS_PER_MONTH} plans`, plus: `Same ${FREE_PLANS_PER_MONTH} plans`, premium: "Unlimited" },
  // FINISH THIS SET (2026-09-29, lib/set-gap.ts): Best Basket's fourth source, the
  // cards a member is MISSING from one set. The same split as the row above: any
  // signed-in account sees its own total and Best Basket's own computed saving
  // (the route withholds every store name, line and link), Premium gets the
  // store-by-store plan. The 200 is the enforced chunk (SET_GAP_CHUNK), never typed.
  { feature: `Finish this set — store-by-store plan for what's missing, postage included, up to ${SET_GAP_CHUNK} cards a plan`, account: `Same ${FREE_PLANS_PER_MONTH} plans`, plus: `Same ${FREE_PLANS_PER_MONTH} plans`, premium: "Unlimited" },
  // MINIMUM CONDITION (2026-09-29, lib/basket-condition.ts): Premium sets the
  // lowest condition the plan, Buy this list and the deck watch may use. Below
  // Premium the total counts every condition and says how many played copies it
  // includes (an honesty line, not an entitlement).
  { feature: "Minimum condition — NM only or LP or better, in the plan and the deck watch", account: false, plus: false, premium: true },
  // Premium only, to widen the Plus→Premium gap (2026-09-25). Below Premium
  // it is exactly the free top 10 most searched this week that /movers shows
  // everyone — FREE_DEMAND_ROWS in lib/demand-view.ts, the one constant both
  // pages read.
  { feature: "Demand Finder — most searched & viewed cards", account: "Top 10 searched", plus: "Top 10 searched", premium: true },
  // THE WATCHES THAT RUN WHILE YOU'RE AWAY (2026-09-29, DECISIONS.md "Premium
  // works while you're away"). Both numbers are the enforced ones
  // (lib/alert-limits.ts), never typed here.
  { feature: `Sealed watches — restock, at-RRP (${SEALED_RRP_MARKETS}) and price alerts, checked ${SEALED_CHECK_CADENCE}`, account: `${FREE_SEALED_WATCH_LIMIT} product`, plus: `${SEALED_WATCH_LIMIT_PLUS} products`, premium: "Unlimited" },
  { feature: "Deck price watch — email when a deck's delivered total drops", account: false, plus: false, premium: true },
  // 2026-10-09 (owner: "add more premium features"). lib/history-access.ts,
  // lib/graded-history.ts + lib/graded-watch.ts, lib/auction-alerts.ts.
  { feature: "Full price history — every day since tracking began, with CSV download", account: `${FREE_HISTORY_DAYS} days`, plus: "Full + CSV", premium: "Full + CSV" },
  { feature: "Graded price tracking — history and new-low alerts for each grade (PSA 10, BGS 9.5…)", account: false, plus: true, premium: true },
  { feature: "Auction alerts — email when a card you watch has an eBay auction ending within 24 hours", account: false, plus: false, premium: true },
  // THE ADVANCED FILTERS (2026-12-03, owner: make the user-suggested filters Premium so
  // people have a reason to buy). Visible and locked for everyone else
  // (components/useFeatureGate.ts). The listings themselves, every price and the
  // "under market" badge on each lot stay free; only narrowing and ranking by it is gated.
  { feature: "Advanced auction filters — Under market, Biggest discount and a minimum % under market", account: false, plus: true, premium: true },
  // RiftCompare Coins (2026-10-16) left this table on 2026-10-29 when the owner
  // switched them off (lib/coins.ts COINS_ENABLED).
  // Ad-free moved Plus → Premium on 2026-09-14 and back to every paid tier on
  // 2026-09-25 (owner's call — DECISIONS.md, "Plus is ad-free again"): with
  // the half-price intro, $2.49/mo Plus is the entry tier, and "no ads" is
  // the most broadly understood reason to pay anything at all. Kept LAST.
];

export function TierCell({ v, dialog = false }: { v: boolean | string; dialog?: boolean }) {
  if (v === true) return <span className="font-bold text-brand-400" aria-label="Included">✓</span>;
  if (v === false)
    return dialog ? (
      <span className="font-bold text-red-500" aria-label="Not included">✗</span>
    ) : (
      <span className="text-slate-600" aria-label="Not included">—</span>
    );
  return <span className="text-xs font-semibold text-slate-300">{v}</span>;
}

// The compact dialog is a fast glance, not the full accounting — /premium (the
// link right below the table) is where the complete, unabridged list lives.
//
// A row is omitted here for one reason: NO SIGNAL. A row that is a tick for
// every column tells a reader deciding whether to pay nothing at all, and the
// popup caps its own height, so each such row pushes the rows that DO make the
// case further down. What survives is exactly what a payment changes: the full
// lists, the watchlist and portfolio limits (2026-09-28), target alerts, Best
// Basket's plan, Buy this list, Demand Finder — and the ad-free row. That one used to be omitted "for length" (until 2026-09-25), which hid
// the most broadly understood reason to take Plus on the two surfaces that
// actually convert (this dialog and the slide-in).
//
// DERIVED, not hand-listed: it was a hand-typed Set until 2026-09-25, and a
// typo or a reworded row made an entry silently match nothing. Exported for
// tests/access-tiers.test.ts, which still checks both sets against the rows.
export const DIALOG_OMIT_FEATURES = new Set(
  TIER_COMPARISON.filter((r) => r.account === true && r.plus === true && r.premium === true).map((r) => r.feature)
);

// /premium spells these out as "Full list …" for the paid columns, which is the
// spec-sheet answer. The dialog is a conversion surface rather than a spec
// sheet, so there they collapse to the same tick/✗ vocabulary as every other
// row (a 64px dialog column can't hold "Full list + only my cards" anyway). The
// free column keeps its "Top 3" string on both surfaces (2026-09-23) — it is
// the honest answer, and a reason to create the account. Only rows where BOTH
// paid columns get the full thing belong here: collapsing Best Basket's would
// tick "Store-by-store plan" for Plus, which Plus does not get.
export const DIALOG_BINARY_FEATURES = new Set(["Deal Finder", "Rising Cards"]);

/**
 * `compact` is also "is this the dialog?" — it trims padding/type scale AND
 * switches the popup-specific presentation above (fewer rows, red ✗ instead of
 * an em dash). Both surfaces now show the same COLUMNS. The underlying
 * TIER_COMPARISON rows — and what /premium renders from them — are untouched
 * either way.
 *
 * `showPlus` renders the Plus column between Free account and Premium — pass
 * it only once Plus is actually configured (premiumPlusEnabled()) so a dark
 * Plus tier never appears as a real, choosable column.
 *
 * `tinted` gives each paid column a faint background wash (Plus: slate,
 * Premium: gold) instead of a flat table — the comp-page pattern the pricing
 * cards above this table borrow their whole layout from. Cosmetic only, no
 * new data; off by default so the dialog's compact table is unaffected.
 */
export function TierComparisonTable({
  compact = false,
  showPlus = false,
  tinted = false,
}: {
  compact?: boolean;
  showPlus?: boolean;
  tinted?: boolean;
}) {
  // The compact (dialog) strings are unchanged; only the /premium table
  // narrows its tier columns below sm (see the comment on the wrapper).
  // lnum without tnum (2026-09-23): feature names are prose, and body's default
  // tabular figures gave Inter's hyphen a digit-wide advance ("Ad -free").
  const featureCell = compact ? "px-2 py-1.5 [font-feature-settings:'lnum'_1]" : "px-2.5 py-2.5 text-[13px] sm:px-3 sm:text-sm [font-feature-settings:'lnum'_1]";
  const tierHead = compact ? "w-16 px-2 py-1.5" : "w-14 px-1 py-2.5 text-xs sm:w-24 sm:px-3 sm:text-sm";
  const tierData = compact ? "px-2 py-1.5" : "w-14 px-1 py-2.5 text-xs sm:w-24 sm:px-3 sm:text-sm";
  const rows = compact
    ? TIER_COMPARISON.filter((r) => !DIALOG_OMIT_FEATURES.has(r.feature)).map((r) =>
        DIALOG_BINARY_FEATURES.has(r.feature) ? { ...r, plus: true, premium: true } : r
      )
    : TIER_COMPARISON;
  const plusWash = tinted ? "bg-slate-500/[0.06]" : "";
  const premiumWash = tinted ? "bg-gold/[0.07]" : "";
  return (
    // On phones every column fits: a tier cell holds a tick, a dash or a short
    // string, so 56px columns at 12px text are enough (2026-09-23); the two
    // longer ones ("Full list + only my cards", "Store-by-store plan") wrap
    // inside their cell rather than widening the table.
    // The old 560px floor put the table in a 348px box at 390, with Free
    // account 79% visible and Plus and Premium entirely off-screen behind a
    // sideways scroll (a 22rem floor still clipped Premium at 390 and hid it
    // completely at 320, so it is min-w-0). The cost is taller rows
    // at 320. From sm up the min-width keeps the columns roomy and the wrapper
    // still contains its own scroll.
    //
    // The COMPACT table lost its floor too (2026-09-29). It had 380px (440 with
    // Plus), which the restored Premium slide-in's ~350px body could not hold:
    // Premium, the column the card exists to sell, sat off-screen behind a
    // sideways scroll ("Prem", "Unlim" at the edge), and the free limits' "10
    // cards" / "50 cards" had widened the free column further. Its tier columns
    // are a fixed 64px, so the feature column takes the rest and wraps.
    <div className="overflow-x-auto">
      <table
        className={`w-full border-collapse ${
          compact
            ? "min-w-0 text-xs"
            : (showPlus ? "min-w-0 sm:min-w-[560px]" : "min-w-0 sm:min-w-[440px]") + " text-sm"
        }`}
      >
        <thead>
          <tr className="border-b border-ink-700 text-left">
            <th scope="col" className={`${featureCell} font-semibold text-slate-400`}>Feature</th>
            <th scope="col" className={`${tierHead} text-center font-bold text-brand-400`}>
              Free account
            </th>
            {showPlus && (
              <th scope="col" className={`${tierHead} ${plusWash} text-center font-bold text-slate-200`}>
                Plus
              </th>
            )}
            <th scope="col" className={`${tierHead} ${premiumWash} text-center font-bold text-gold`}>
              Premium
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.feature} className="border-b border-ink-800 last:border-0">
              <th scope="row" className={`${featureCell} text-left font-normal text-slate-200`}>{withDealFinderName(r.feature)}</th>
              <td className={`${tierData} text-center`}><TierCell v={r.account} dialog={compact} /></td>
              {showPlus && <td className={`${tierData} ${plusWash} text-center`}><TierCell v={r.plus} dialog={compact} /></td>}
              <td className={`${tierData} ${premiumWash} text-center`}><TierCell v={r.premium} dialog={compact} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
