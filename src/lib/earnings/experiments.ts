import { credentials, get, listProjects } from "@/lib/analytics/vercel";
import { compare, normalCdf } from "./ab-test";
import { scrubSecrets } from "./sources";
import { siteForProject } from "./sites";
import { readStored, writeStored } from "./stored";
import { valueCounts } from "./search-test";

// THE A/B PROGRAMME'S READER (owner, 2026-12-03: "we need to do some more A/B testing on these major areas: revenue (ads / Premium),
// growth (buy clicks, analytics, visitors), retention"; DECISIONS.md "The A/B programme's reader"; plan
// strategy/ab-programme-2026-12-03.html). Every test the sites send as ONE event with ONE property k = "<arm>:<stage>" (the older
// hand-built tests: mkt_order, bar_test, popup_ab) or as the test kit's `xp` event, k = "<test>:<arm>:<stage>" (lib/xp.ts on
// DexCompare, MTG Compare and TCG Prices, from 5 Dec), is a line in EXPERIMENTS. The earnings refresh (every three hours) asks Vercel's
// PUBLIC Web Analytics API once per site and event (by eventData/k, limit 100: the API otherwise keeps 10 rows and folds the rest into
// "Others", the 26 Nov reader bug), keeps one copy, and Empire HQ and the Monday report print it. No browser, no owner's Chrome.
//
// THE RULE, fixed before any number (ops/ab-daily/RULES.md): no verdict before the end date. From the day after it, the FIRST goal
// decides: two-sided two-proportion test, p < 0.05 → the better arm ships to everyone; otherwise the control (arms[0]) stays. A goal
// read on `first` (a return, `back`) is read XP_BACK_DAYS after the end. Guardrail only, while running: an arm with 300+ hits in the
// deciding goal (both arms), 30%+ under the other at p < 0.01 → "STOP: switch it off" (protects money; it is not a win).
//
// SEQUENTIAL TESTS (owner, 2026-12-14: "we can perhaps reduce our conversion time for these tests"): a test marked `sequential`, fixed
// before it starts, is looked at every day from its 3rd full day: 100+ hits in the deciding goal and p < SEQ_EARLY_P (0.005) calls it
// early; otherwise at the end p < SEQ_FINAL_P (0.04) decides. Simulated (13 daily looks, 300 exposures an arm a day, 10% rate): 5.3%
// false calls under no difference, the same as one look at 0.05; a 30% lift is called in about 6 days, a 50% lift in about 4.
// Never switch a running test to sequential: the rule is the test's from its first day.
//
// CUT A LOSING ARM EARLY (owner, 2026-12-20: "if they're significantly underperforming, we need to cut them early. They might be
// causing really big issues ... the one that fucked everything up is not the answer"). Replaces the old 300-hit, 30%, first-goal-only
// STOP. Every running test (old rule or sequential), every read from its 2nd day: on each MONEY metric it counts (its first goal,
// its guard, paid, buy; never a return or a theme switch), when the variant is HARM_DROP (20%)+ under the control, at p < HARM_P
// (0.01), with HARM_MIN_HITS+ control hits on that metric, the line says CUT and the variant is switched off the same day: everyone
// gets the control, which is the answer. Simulated (14 daily looks, three nested money metrics, 50 to 400 exposures an arm a day):
// 2-5% of tests with no real difference are cut by chance (a lost test, never lost money), a 30% drop is cut in 2-7 days, a 15% drop
// about half the time. Per-arm EARNINGS are not in the counts (no network reports per arm): paid clicks stand in for them.
// The ops monitor turns a CUT red (email to the owner) through /api/cron/ops-notify (`abCuts`), at most three hours after the read.

export const EXPERIMENTS_KEY = "experiments";
export type Area = "revenue" | "growth" | "retention";

export interface Experiment {
  /** The test's id: for the kit, its XP_TESTS id; else a name. */
  id: string;
  /** A kit test with three arms (A/B/C) is read as one line per variant against the same control: the line's own id ("k1-go"), and
   *  here the XP_TESTS id inside k ("k1"). */
  kitId?: string;
  /** How many variants of the same test are compared with its control (A/B/C: 2). Every p bound is divided by it (Bonferroni), so
   *  the chance of one false call over the whole test stays what a two-arm test has. */
  compares?: number;
  area: Area;
  what: string;
  /** Earnings site keys (lib/earnings/sites.ts) the test runs on; their numbers are also pooled when there are several. */
  sites: string[];
  /** The Vercel event, and for the kit the id prefix inside k. */
  event: string;
  kit: boolean;
  /** arms[0] is the control. */
  arms: [string, string];
  /** The exposure stage, and its sampling weight (bar_test's `seen` is sent by 1 in 10 visitors with w: 10). */
  seen: string;
  seenWeight?: number;
  /** The share of visitors the coin gives arms[1] when it is not half (bx: 0.8, op-meta: 0.8). The uneven-arms check and the evened
   *  counts use it; without it a 80/20 holdout reads as "uneven" and its goals as counts at 50/50, which multiplies arms[1]'s lead
   *  by four (bx-all read +380% on buy on 25 Dec; per exposure it was +13%). Set before the test starts. */
  variantShare?: number;
  /** Goal stages, the FIRST decides. `back` and `switch` (th1, once a browser) are divided by `first`, every other goal by the exposure. */
  goals: string[];
  /** A goal the variant must not lose (GUARD below). Set before the test starts. */
  guard?: string;
  /** First and last whole day (UTC) the test runs. */
  from: string;
  to: string;
  /** Read every day from the 3rd full day with the early-call bound (SEQUENTIAL TESTS above); set before the test starts, never after. */
  sequential?: boolean;
  /** The owner ended the test (why, in a few words): its numbers still print, but no rule calls a winner or a cut on it after `to`. */
  endedByOwner?: string;
  /** No holdout (owner, 2026-12-18: "can we not do half and half?"): every visitor gets arms[1]; the line prints that arm's rates per
   *  goal and this baseline note, and no rule calls a winner: the before/after read is made by hand against the baseline. */
  beforeAfter?: string;
  /** A Premium test (lib/premium-ab.ts) that sends each stage as its OWN event with one property, pk = "<prefix>-<arm>" (pab_seen,
   *  premium_checkout_started), instead of one event with k. The reader asks each stage's event by eventData/pk and files the
   *  counts under `event` as "<arm>:<stage>", so the rule below reads it like any other test (Premium plan A27, 2026-12-18). */
  pkEvents?: { prefix: string; stages: Record<string, string> };
}

export const SEQ_EARLY_P = 0.005;
export const SEQ_FINAL_P = 0.04;
export const SEQ_FIRST_LOOK_DAYS = 3;
export const SEQ_MIN_HITS = 100;

export const BACK_DAYS = 14;

export const HARM_P = 0.01;
export const HARM_DROP = 0.2;
export const HARM_MIN_HITS = 40;
/** The metrics the cut rule watches: money only (a lower return or theme-switch rate is read at the end, never cut on). */
export const HARM_METRICS = ["paid", "buy"];

// THE WHOLE VISIT DECIDES (owner, 2026-12-21: "every time we add something, it might take away from another area that is doing okay or
// relatively well. So we got to make sure we factor that in"). A new placement's own clicks prove nothing: they may only be clicks the
// price rows would have had. The kit already counts `buy`, `paid`, `tcg` and `ebay` for ANY click later in a visit that saw the test,
// anywhere on the site, and the holdout arm gets none of the new thing, so arm against arm is the whole page's total, cannibalisation
// included. Two things were missing: paid clicks are not worth the same, and the rule
// shipped a first-goal win without asking whether the whole visit was worth more. So every line also prints the WHOLE VISIT: buy
// clicks per visit and an estimated A$ per 1,000 visits (tcg x EPC_AUD.tcg + ebay x EPC_AUD.ebay + the rest of paid x EPC_AUD.other;
// each counted once a visit, so it is a floor, the same floor in both arms). A variant ships only when, on top of the rule below, its
// estimated A$ per visit is higher AND its buy clicks per visit are not lower at p < NET_BUY_P; otherwise the line says "moved, not
// added" and the control stays. Earnings per click: TCGplayer's 1-17 Dec tagged earnings over its clicks (A$0.28) and
// Amazon's A$0.18 (growth report, 14 Dec). eBay's is ALL its earnings over its clicks (A$0.40), not the tagged ones alone (A$0.16): a
// phone sale finished in eBay's app comes back without our tag, and that was over half of eBay's money (owner, 2027-01-01: "the ads might
// actually be earning a lot of money. It's just that, we can't track the ID"). Never judge a phone ad on tagged sales. Refresh these
// when the monthly read moves them by a quarter. DECISIONS.md, 2026-12-21 and 2027-01-01.
export const EPC_AUD = { tcg: 0.28, ebay: 0.4, other: 0.18 } as const;
export const NET_BUY_P = 0.1;

/** Estimated A$ per 1,000 exposed visits for one arm, from its once-a-visit paid, tcg and ebay counts; null without exposure. Pure. */
export function visitValue(arm: Record<string, number>, seen: string): number | null {
  const n = arm[seen] ?? 0;
  if (n <= 0) return null;
  const tcg = arm.tcg ?? 0;
  const ebay = arm.ebay ?? 0;
  const other = Math.max(0, (arm.paid ?? 0) - tcg - ebay);
  return ((tcg * EPC_AUD.tcg + ebay * EPC_AUD.ebay + other * EPC_AUD.other) / n) * 1000;
}

/** The whole-visit read of a two-arm test: buy per visit, est. A$ per 1,000 visits, and whether arms[1] adds value. Pure. */
export function wholeVisit(x: Experiment, c: Record<string, Record<string, number>>): { line: string; adds: boolean; why: string } | null {
  const [a, b] = x.arms;
  const va = visitValue(c[a] ?? {}, x.seen);
  const vb = visitValue(c[b] ?? {}, x.seen);
  const counted = ["paid", "tcg", "ebay"].some((g) => (c[a]?.[g] ?? 0) + (c[b]?.[g] ?? 0) > 0);
  if (va == null || vb == null || !counted) return null;
  const buy = compare({ hits: c[a]?.buy ?? 0, n: c[a]?.[x.seen] ?? 0 }, { hits: c[b]?.buy ?? 0, n: c[b]?.[x.seen] ?? 0 });
  const hasBuy = (c[a]?.buy ?? 0) + (c[b]?.buy ?? 0) > 0;
  const vLift = va > 0 ? Math.round((vb / va - 1) * 100) : null;
  const signed = (v: number) => `${v >= 0 ? "+" : ""}${v}%`;
  const buyPart = buy && hasBuy ? `buy ${pc(buy.rateA)} vs ${pc(buy.rateB)}${buy.lift == null ? "" : ` (${signed(Math.round(buy.lift * 100))})`}, ` : "";
  const line = `WHOLE VISIT: ${buyPart}est. A$${va.toFixed(2)} ${a} vs A$${vb.toFixed(2)} ${b} per 1,000 visits${vLift == null ? "" : ` (${signed(vLift)})`}`;
  const buyDown = !!buy && hasBuy && buy.rateB < buy.rateA && buy.p < NET_BUY_P;
  const valueUp = vb > va;
  const why = buyDown ? `buy clicks per visit ${Math.round((1 - buy!.rateB / buy!.rateA) * 100)}% lower, p ${buy!.p.toFixed(3)}` : !valueUp ? "est. A$ per visit not higher" : "";
  return { line, adds: valueUp && !buyDown, why };
}

export const EXPERIMENTS: readonly Experiment[] = [
  // P2 (Premium team): the upgrade pop-up opens on Annual (b) or Monthly (a), 7 to 20 Dec (lib/premium-ab.ts PAB2). Its read had
  // waited on a browser since 3 Dec; this line reads it from Vercel's API like every other test (action A27, call 21 Dec).
  // P4 (Premium team, action A27): a new account's welcome toast offers the Day Pass (b) or today's setup link (a), 21 to 27 Dec.
  { id: "pab4", area: "revenue", what: "Rift upgrade pop-up shows a Day Pass button (b) vs the small pass line (a)", sites: ["rc"], event: "pab4", kit: false, arms: ["a", "b"], seen: "seen", goals: ["checkout"], from: "2026-12-29", to: "2027-01-04", pkEvents: { prefix: "pab4", stages: { seen: "pab_seen", checkout: "premium_checkout_started" } } },
  { id: "pab3", area: "revenue", what: "Rift welcome toast offers the US$0.99 Day Pass (b) vs the setup link (a)", sites: ["rc"], event: "pab3", kit: false, arms: ["a", "b"], seen: "seen", goals: ["checkout"], from: "2026-12-21", to: "2026-12-27", pkEvents: { prefix: "pab3", stages: { seen: "pab_seen", checkout: "premium_checkout_started" } } },
  { id: "pab2", area: "revenue", what: "Rift upgrade pop-up opens on Annual (b) vs Monthly (a)", sites: ["rc"], event: "pab2", kit: false, arms: ["a", "b"], seen: "seen", goals: ["checkout"], from: "2026-12-07", to: "2026-12-20", pkEvents: { prefix: "pab2", stages: { seen: "pab_seen", checkout: "premium_checkout_started" } } },
  // The test kit's first wave (lib/xp.ts, DECISIONS.md "The test kit", 2026-12-03).
  { id: "r1", area: "revenue", what: '"Also on TCGplayer" (Ad) under the best-price card when the best store pays nothing', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["paid", "tcg", "buy"], from: "2026-12-08", to: "2026-12-21" },
  // g1, h1, c1, a1, mkt-order ended 10 Dec 2026 (owner, focus plan 11 Dec): g1 and h1 past their guardrails, the rest unreadable.
  { id: "g1", area: "growth", what: 'best-price card button "View deal at <store>" (b) vs today\'s words (a)', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["a", "b"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-08", to: "2026-12-10" },
  { id: "t1", area: "retention", what: "weekly price-drops email box on product pages", sites: ["dex", "mtg", "tcgprices"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["signup", "back", "buy"], from: "2026-12-08", to: "2026-12-21" },
  // Wave 1 restarted on 8 Dec: from 5 to 7 Dec the exposure (`seen`, sent on load) was dropped before Vercel's queue existed, so only
  // a few visits were counted against all their clicks (9 seen, 83 buy clicks). Fixed in each site's boot script (DECISIONS.md, 2026-12-07).
  // Wave 2 (owner, 2026-12-07: "a series of more A/B testings").
  { id: "h1", area: "growth", what: 'a "View deals" button on every in-stock product tile (b) vs today\'s tile (a)', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["a", "b"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-08", to: "2026-12-10" },
  { id: "s1", area: "revenue", what: '"See recent eBay sales" under the price history (on) vs none (off)', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["on", "off"], seen: "seen", goals: ["paid", "ebay", "buy"], from: "2026-12-08", to: "2026-12-21" },
  { id: "c1", area: "growth", what: 'Compare Empire\'s "Buy at <store>" button on every card (on, shipped 7 Dec) vs the card without it (off)', sites: ["ce"], event: "xp", kit: true, arms: ["on", "off"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-08", to: "2026-12-10" },
  // a1 (Owned Audience, mtgcompare #402): the price alert's words vs "Email me if it drops below <price -5%>"; buy is the guard.
  { id: "a1", area: "retention", what: 'price-alert button: today\'s words (a) vs "Email me if it drops below <price −5%>" (b)', sites: ["mtg"], event: "xp", kit: true, arms: ["a", "b"], seen: "seen", goals: ["signup", "buy"], from: "2026-12-08", to: "2026-12-10" },
  // The hand-built tests already running, read here too so nothing needs the owner's Chrome.
  { id: "mkt-order", area: "revenue", what: "non-US product pages: the region's Amazon pinned above TCGplayer (restarted on the pinned rows)", sites: ["dex"], event: "mkt_order", kit: false, arms: ["now", "local"], seen: "seen", goals: ["ebay", "amz", "tcg"], from: "2026-12-08", to: "2026-12-10" },
  { id: "bar-test", area: "revenue", what: "phone buy bar carries the paid link instead of an unpaid store", sites: ["mtg"], event: "bar_test", kit: false, arms: ["store", "paid"], seen: "seen", seenWeight: 10, goals: ["paid", "store"], from: "2026-12-08", to: "2026-12-15" },
  // OP Compare's smart ad test (owner, 2026-12-11; OpCompare lib/smart-ads.ts): four sticky arms, one event `op_ads` k = "<arm>:<stage>",
  // read as three lines, each format against the same holdout. Four weeks because OP has ~2,300 visits a week.
  { id: "op-fit", area: "revenue", what: 'OP "Goes with this" row under the prices (set box, chase cards, eBay) vs nothing new', sites: ["oc"], event: "op_ads", kit: false, arms: ["hold", "fit"], seen: "seen", goals: ["paid", "buy", "ad"], from: "2026-12-14", to: "2027-01-10" },
  { id: "op-picks", area: "revenue", what: 'OP "Picked for you" row from the sets the visitor looked at vs nothing new', sites: ["oc"], event: "op_ads", kit: false, arms: ["hold", "picks"], seen: "seen", goals: ["paid", "buy", "ad"], from: "2026-12-14", to: "2027-01-10" },
  { id: "op-bar", area: "revenue", what: "OP one-a-visit deal bar after the prices were read and passed vs nothing new", sites: ["oc"], event: "op_ads", kit: false, arms: ["hold", "bar"], seen: "seen", goals: ["paid", "buy", "ad"], from: "2026-12-14", to: "2027-01-10" },
  // OP Compare's sealed buy test (OpCompare #377, 2026-12-08): a large buy button vs Watch as the main action on sealed pages.
  // Read from 15 Dec, not 8 Dec: until OP's 14 Dec release its "seen" was sent before Vercel Analytics existed and mostly dropped,
  // while the clicks were counted, so the first week's rates are not rates (OpCompare DECISIONS.md, 2026-12-11).
  // op-meta (owner, 2026-12-21: tournament decks, OpCompare lib/meta-decks.ts): the "This week's tournament decks" strip on /decks
  // and /deck for 80% of browsers vs a 20% holdout (small, the owner dislikes half-and-half; kept so the cut rule can see harm).
  { id: "op-meta", area: "growth", what: 'OP "This week\'s tournament decks" strip on /decks and /deck (on, 80%) vs none (off, 20%)', sites: ["oc"], event: "op_meta", kit: false, arms: ["off", "on"], seen: "seen", goals: ["buy", "paid", "cart"], guard: "paid", from: "2026-12-21", to: "2027-01-17", variantShare: 0.8, sequential: true },
  // RiftCompare's twin (TCGEmpire #902, 2026-12-08, lib/sealed-buy-test.ts): the same event and arms on Rift's sealed pages, where
  // the Watch button stays in both arms. It was never added here, so nothing read it; added 22 Dec at its planned end.
  { id: "rc-sealed-buy", area: "growth", what: "Rift sealed page: a large buy button above Watch (buy) vs Watch alone (watch)", sites: ["rc"], event: "sealed_buy", kit: false, arms: ["watch", "buy"], seen: "seen", goals: ["paid", "store"], from: "2026-12-08", to: "2026-12-22" },
  { id: "op-sealed-buy", area: "growth", what: "OP sealed page: a large buy button (buy) vs Watch as the main action (watch)", sites: ["oc"], event: "sealed_buy", kit: false, arms: ["watch", "buy"], seen: "seen", goals: ["paid", "store"], from: "2026-12-15", to: "2026-12-27" },
  // q1 (owner, 2026-12-14: "paid links in the most subtle of areas"; mtgcompare lib/xp.ts, components/QuietLinks.tsx): quiet paid text
  // links on MTG product pages (jump-link chip, Quick facts line, About sentence) vs the holdout. The first sequential test.
  { id: "q1", area: "revenue", what: "quiet paid text links on product pages (jump links, Quick facts, About) vs none", sites: ["mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["paid", "buy", "tcg", "ebay"], from: "2026-12-15", to: "2026-12-28", sequential: true },
  // Bold new formats (owner, 2026-12-14: "be bold and try new things, new formats, new concepts, new ideas"), both sequential:
  // p1 (mtgcompare lib/xp.ts, components/box-worth/PackOpener.tsx): "Open a virtual pack" on Play/Collector booster product pages of the
  // sets with Wizards' published odds (TRK, ECL, EOE) vs the holdout. Does playing with the product make more people buy it?
  { id: "p1", area: "growth", what: '"Open a virtual pack" (real odds, TCGplayer prices) on booster product pages vs none', sites: ["mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-15", to: "2026-12-28", sequential: true },
  // d1 (CompareEmpire apps/dexcompare-sealed lib/xp.ts, components/DuelTeaser.tsx): the daily Price Duel's card (today's first pair,
  // "Which one costs more?") on the home and product pages vs the holdout. A hook: does a daily game bring people back?
  { id: "d1", area: "retention", what: "daily Price Duel card (today's pair) on home + product pages vs none", sites: ["dex"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["back", "buy"], from: "2026-12-15", to: "2026-12-21", sequential: true },
  // d1 CUT 22 Dec (20 Dec cut rule): buy 351 off vs 240 on with new visitors even (1,079 vs 1,037), paid 149 vs 108, back 87 vs 75.
  // w1 (owner, 2026-12-14: untapped-demand research item 6; CompareEmpire dexcompare-sealed lib/xp.ts, /us/missed-the-drawing): the
  // drawing products' rows open the quick view (compare) vs a large "Buy at <store> · $X" button straight to the cheapest offer (direct).
  { id: "w1", area: "growth", what: '/us/missed-the-drawing rows: quick view (compare) vs a direct "Buy at <store>" button (direct)', sites: ["dex"], event: "xp", kit: true, arms: ["compare", "direct"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-15", to: "2026-12-28", sequential: true },
  // x1 (owner, 2026-12-16: "recommend our compare sites to a friend"; CompareEmpire 602, mtgcompare 492): "Split this with friends"
  // (group size, each share of the cheapest store price, packs each, send the plan) under the price table of 6+ pack products vs none.
  // Buy is the guard; the word-of-mouth result is the `split` {k: share|arrive} and share_visit {medium: split} events.
  { id: "x1", area: "growth", what: '"Split this with friends" card (send the plan to a group chat) on 6+ pack product pages vs none', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-17", to: "2026-12-30", sequential: true },
  // k1, THE FIRST A/B/C TEST (owner, 2026-12-16: "use fable to research and implement more revenue boosting A/B tests ... A/B/C tests
  // could work as well with C being a control"; DexCompare and MTG Compare lib/xp.ts k1, components/QuickView.tsx): the quick view's
  // "Cheapest price" box as it is (off, the control), with one large "View deal at <store>" button (go), or with that button and
  // TCGplayer and eBay under it, marked Ad (duo). A third of visitors each; exposure = a quick view that drew the box. Two lines, each
  // variant against the same control, at half the p bounds: go decides on buy clicks, duo on paid clicks (buy is its guard: a duo that
  // wins paid but loses buy is not shipped without a look). If both win, the one with the higher paid rate ships.
  // k1 ENDED 22 Dec 2026 by the owner while "go" led on buy clicks (53% vs 38%, p about 0.008, short of the 0.0025 early bound).
  { id: "k1-go", kitId: "k1", compares: 2, area: "growth", what: 'quick view "Cheapest price" box with a "View deal at <store>" button (go) vs today\'s box (off)', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["off", "go"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-18", to: "2026-12-21", sequential: true, endedByOwner: "22 Dec: the button took too much space and pulled buyers past the eBay and TCGplayer rows; the box has no button for anyone" },
  { id: "k1-duo", kitId: "k1", compares: 2, area: "revenue", what: "quick view box with the button plus TCGplayer and eBay under it, marked Ad (duo) vs today's box (off)", sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["off", "duo"], seen: "seen", goals: ["paid", "buy", "tcg", "ebay"], guard: "buy", from: "2026-12-18", to: "2026-12-21", sequential: true, endedByOwner: "22 Dec: the button took too much space and pulled buyers past the eBay and TCGplayer rows; the box has no button for anyone" },
  // v1 (tcgcompare lib/xp.ts, components/ProductTile.tsx): TCG Prices' bare tile (a) vs the tile with a visible "View deals" button (b),
  // the h1 winner on DexCompare and MTG Compare (11 Dec), asked here as a test. Exposure: a page that drew a buyable tile.
  { id: "v1", area: "growth", what: 'a "View deals" button on every buyable product tile (b) vs today\'s tile (a)', sites: ["tcgprices"], event: "xp", kit: true, arms: ["a", "b"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-18", to: "2026-12-31", sequential: true },
  // m1 (Dex/MTG lib/xp.ts, components/CompareTwo.tsx; UI pass 16 Dec): a "Compare with another product" button in the quick view (on)
  // vs none (off). Exposure: a quick view whose prices loaded, both arms. Runs beside k1 (independent coin, same quick view).
  { id: "m1", area: "growth", what: 'quick view "Compare with another product" side-by-side (on) vs none (off)', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-17", to: "2026-12-24", sequential: true },
  // m1 CUT 25 Dec (20 Dec cut rule): buy -10% (p 0.049), MTG -21% (p 0.001) with even visitors; paid -15%.
  // wt1, the winter look (owner, 2026-12-17: "light blue and snowflakes ... we need to be constantly changing until we optimize";
  // DexCompare, MTG Compare and TCG Prices lib/xp.ts wt1, globals.css winter-wt1): ice-blue / midnight-blue surfaces, a light snowfall
  // in the top band and Penny in winter gear, site-wide (on) vs today's look (off). Exposure: every page. `deep` = a second page in
  // the visit (the opposite of a bounce). Ends with the year.
  // wt1 CUT 21 Dec 2026 by the cut rule (buy clicks per visitor about half the control's, p < 0.01): ends now, everyone gets "off".
  { id: "wt1", area: "growth", what: "winter look site-wide: ice/midnight-blue surfaces, light snowfall, Penny in winter gear (on) vs today's look (off)", sites: ["dex", "mtg", "tcgprices"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["buy", "deep", "signup", "back"], from: "2026-12-18", to: "2026-12-21", sequential: true },
  // f1 (Dex/MTG lib/xp.ts, components/EbayStrip.tsx; owner 17 Dec: ~80% of buy clicks to eBay/TCGplayer/Amazon): every price list shows
  // the paid rows, the cheapest store, then "Compare N more stores" (fold) vs today's list (off). Paid clicks are the money; buy guards.
  { id: "f1", area: "revenue", what: 'price lists: paid rows + cheapest store, other stores behind "Compare N more" (fold) vs today (off)', sites: ["dex", "mtg", "tcgprices"], event: "xp", kit: true, arms: ["off", "fold"], seen: "seen", goals: ["paid", "buy", "tcg", "ebay"], guard: "buy", from: "2026-12-18", to: "2026-12-20", sequential: true },
  // OP Compare's twin of f1 (OpCompare #435, lib/fold-test.ts): its own coin `f1-arm`, one event `op_f1` k = "<arm>:<stage>". OP
  // releases weekly, so it goes live Mon 21 Dec.
  // f1, op-f1 and rc-f1 ENDED 20 Dec 06:00Z (owner: a comparison site must show every store, not only eBay and TCGplayer;
  // the fold hid all but the cheapest store). op-f1 never started; its boot ends before its start.
  { id: "op-f1", area: "revenue", what: 'OP price lists: paid rows + cheapest store, other stores behind "Compare N more" (fold) vs today (off)', sites: ["oc"], event: "op_f1", kit: false, arms: ["off", "fold"], seen: "seen", goals: ["paid", "buy"], guard: "buy", from: "2026-12-21", to: "2026-12-21", sequential: true },
  // hb1, the box-first home (owner, 2026-12-17; lib/home-box-boot.ts): RiftCompare's home with a shelf of booster boxes and cases
  // (pre-orders, then newest sets first) under the hero vs today's home. Coin `hb1-arm`, one event `home_box` k = "<arm>:<stage>";
  // seen = a visit that drew the home, buy/paid = that visit's first buy and paid click anywhere, nav = it went on to another page.
  // NO HOLDOUT since 2026-12-18 (owner: "can we not do half and half? Lets just change it to boxes for now and see how it performs in
  // 7 days"): every home visitor gets the shelf, counted as arm "all" from the release that carries it. Read as before/after.
  // Rift's shelf left the home on 28 Dec 2026 (owner: one section of moving prices, components/home/HomeMoving.tsx).
  { id: "hb1", area: "growth", what: "Rift home: cases and booster boxes shelf under the hero for every visitor (no holdout)", sites: ["rc"], event: "home_box", kit: false, arms: ["off", "all"], seen: "seen", goals: ["buy", "paid", "nav"], from: "2026-12-18", to: "2026-12-25", beforeAfter: "compare with 10-17 Dec: Vercel buy_click on the home paths per home visitor, and paid clicks per home visitor (ops/home-box-read)" },
  { id: "op-hb1", area: "growth", what: "OP home: cases and booster boxes under the hero for every visitor (no holdout)", sites: ["oc"], event: "op_hb1", kit: false, arms: ["off", "all"], seen: "seen", goals: ["buy", "paid", "nav"], from: "2026-12-18", to: "2026-12-25", beforeAfter: "compare with 10-17 Dec: Vercel buy_click on the home paths per home visitor, and paid clicks per home visitor (ops/home-box-read)" },
  // cb1, "open the set" on card pages (owner, 2026-12-17: TCGplayer earnings; lib/card-box-boot.ts): under a card's price
  // comparison, its set's booster box with the paid row (TCGplayer, else eBay) as the button vs today's card page. Coin `cb1-arm`,
  // one event `card_box` k = "<arm>:<stage>"; seen = a visit that drew a card page whose set has an open box in its market.
  // cb1 CUT 29 Dec 2026 by the cut rule (paid clickers per seen visitor 7.2% box vs 11.8% off, buy flat): ends now, everyone gets "off".
  { id: "cb1", area: "revenue", what: "Rift card pages: the set's booster box under the price comparison, paid row first (box) vs today (off)", sites: ["rc"], event: "card_box", kit: false, arms: ["off", "box"], seen: "seen", goals: ["paid", "buy"], guard: "buy", from: "2026-12-18", to: "2026-12-29", sequential: true },
  // tt1 (Dex/MTG lib/xp.ts, components/TileTcg.tsx; owner 18 Dec: "how do we boost our tcgplayer revenue … A/B tests starting
  // immediately"): a US product tile TCGplayer has in stock carries "or TCGplayer $… ↗ · Ad" under its View deals button (on) vs today's
  // tile (off). Exposure: a US tile with TCGplayer in stock was drawn. Paid clicks are the money; buy guards.
  // tt1 CUT 21 Dec 2026 by the cut rule (buy clicks per visitor about half the control's, p < 0.01): ends now, everyone gets "off".
  { id: "tt1", area: "revenue", what: 'product tiles: "or TCGplayer $… ↗ · Ad" line under View deals (on) vs today\'s tile (off)', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["paid", "buy", "tcg"], guard: "buy", from: "2026-12-18", to: "2026-12-21", sequential: true },
  // bb1, "open the set" on the card list (owner 18 Dec, same ask; lib/browse-box-boot.ts): under /browse's header, the booster box of
  // the filtered (else featured) set, paid row first (box) vs today's list (off). Coin `bb1-arm`, one event `browse_box` k = "<arm>:<stage>".
  { id: "bb1", area: "revenue", what: "Rift card list (/browse): the set's booster box under the header, paid row first (box) vs today (off)", sites: ["rc"], event: "browse_box", kit: false, arms: ["off", "box"], seen: "seen", goals: ["paid", "buy"], guard: "buy", from: "2026-12-18", to: "2027-01-01", sequential: true },
  // tg1, the TCGplayer row glow (owner, 2026-12-18: "TCG player is our biggest lever … maybe TCG player can have a bit of a glow").
  // Dex/MTG/TCG Prices lib/xp.ts: the TCGplayer row of a price list gets a soft blue wash, a left edge and a ring on its button (glow)
  // vs today (off). TCGplayer clicks decide; paid clicks guard, because eBay's untagged app sales make an eBay click worth more than
  // its tags say. RiftCompare's twin is rc-tg1 (lib/tcg-glow.ts), its own coin `tg1-arm`, event `rift_tg1` k = "<arm>:<stage>".
  { id: "tg1", area: "revenue", what: "price lists: the TCGplayer row glows (soft blue wash, left edge, ring on its button) vs today (off)", sites: ["dex", "mtg", "tcgprices"], event: "xp", kit: true, arms: ["off", "glow"], seen: "seen", goals: ["tcg", "paid", "buy", "ebay"], guard: "paid", from: "2026-12-19", to: "2026-12-30", endedByOwner: "owner asked for more eBay clicks: only TCGplayer's row was lit", sequential: true },
  // lb1, the leaderboard ad (owner, 2026-12-29: "a leaderboard ad to either eBay or TCGPlayer that's nicely designed and do some testing to
  // see if it actually earns money on tcgprices and dexcompare"; both sites' lib/xp.ts lb1, components/Leaderboard.tsx): one wide ad bar
  // above the title of the shopping pages. A third of visitors each: none (off, the control), eBay's, TCGplayer's. Exposure: a shopping page,
  // every arm alike. Two lines against the same control, at half the p bounds. The whole visit decides, never the bar's own clicks.
  { id: "lb1-ebay", kitId: "lb1", compares: 2, area: "revenue", what: "leaderboard ad above the title of shopping pages: eBay's (ebay) vs none (off)", sites: ["dex", "tcgprices"], event: "xp", kit: true, arms: ["off", "ebay"], seen: "seen", goals: ["paid", "buy", "tcg", "ebay"], guard: "buy", from: "2026-12-31", to: "2027-01-13", sequential: true },
  { id: "lb1-tcg", kitId: "lb1", compares: 2, area: "revenue", what: "leaderboard ad above the title of shopping pages: TCGplayer's (tcg) vs none (off)", sites: ["dex", "tcgprices"], event: "xp", kit: true, arms: ["off", "tcg"], seen: "seen", goals: ["paid", "buy", "tcg", "ebay"], guard: "buy", from: "2026-12-31", to: "2027-01-13", sequential: true },
  // rc-qv0, the quick view holdout (owner 22 Dec, card "Rift 50/50 test, 29 Dec-12 Jan"; lib/qv-holdout-boot.ts): a tap on a card or
  // sealed quick view entry opens the pop-up (on, the control) or goes straight to the product page (off). Seen = the visit's first such
  // tap in either arm; buy/paid/tcg = the rest of the visit, wherever the click happens (whole visit). Coin `qv0-arm`, event `rift_qv0`.
  // qv0 ENDED 31 Dec 2026 (owner asked to decide; ops cut alarm): by visitor, buy 28/103 off vs 48/119 on (-33%, p~0.04), paid 12 vs 26
  // (-47%, p~0.045). Not under the cut rule's p<0.01 per visitor, but every goal points the same way: the quick view stays for everyone.
  { id: "rc-qv0", area: "revenue", what: "Rift quick view: tap opens the pop-up (on) vs goes straight to the product page (off)", sites: ["rc"], event: "rift_qv0", kit: false, arms: ["on", "off"], seen: "seen", goals: ["buy", "paid", "tcg"], guard: "buy", from: "2026-12-29", to: "2026-12-30", sequential: true },
  { id: "rc-tg1", area: "revenue", what: "Rift price lists: the TCGplayer row glows vs today (off)", sites: ["rc"], event: "rift_tg1", kit: false, arms: ["off", "glow"], seen: "seen", goals: ["tcg", "paid", "buy"], guard: "paid", from: "2026-12-19", to: "2026-12-30", endedByOwner: "owner asked for more eBay clicks: only TCGplayer's row was lit", sequential: true },
  // RiftCompare's f1 (TCGEmpire #1061, lib/fold-test.ts) had no line here and no countable events until the 17 Dec audit: one event
  // `rift_f1` k = "<arm>:<stage>", seen once a visit, then the visit's first buy and first paid click. Counted from the release that
  // carries it (18 Dec).
  { id: "rc-f1", area: "revenue", what: 'Rift price lists: paid rows + cheapest store, other stores behind "Compare N more" (fold) vs today (off)', sites: ["rc"], event: "rift_f1", kit: false, arms: ["off", "fold"], seen: "seen", goals: ["paid", "buy"], guard: "buy", from: "2026-12-18", to: "2026-12-20", sequential: true },
  // th1, the default theme (owner, 2026-12-18: "the default theme for … our compare sites except for TCG prices should be dark theme.
  // Actually, we should do some A/B testing on the theme … see which themes are better for users"; DexCompare, MTG Compare and TCG Prices
  // lib/xp.ts th1, lib/theme.ts). Only browsers with no saved theme of their own when they first met the test are drawn and counted;
  // a saved choice always wins. DexCompare and MTG Compare open dark (control) or light; TCG Prices, reversed, light (control) or dark.
  // `switch` = flipped the toggle away from the drawn theme, once a browser, read on `first` like `back`. The two lines are also
  // pooled by hand at the read as dark vs light (the arms carry the theme's name on every site).
  { id: "th1", area: "growth", what: "default theme for a browser with no saved choice: light (light) vs today's dark (dark)", sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["dark", "light"], seen: "seen", goals: ["buy", "paid", "deep", "switch", "back"], guard: "paid", from: "2026-12-19", to: "2027-01-01", sequential: true },
  { id: "th1-tcgp", kitId: "th1", area: "growth", what: "TCG Prices default theme for a browser with no saved choice: dark (dark) vs today's light (light)", sites: ["tcgprices"], event: "xp", kit: true, arms: ["light", "dark"], seen: "seen", goals: ["buy", "paid", "deep", "switch", "back"], guard: "paid", from: "2026-12-19", to: "2027-01-01", sequential: true },
  // dfn1, the Deal Finder name (owner, 2026-12-17: "A/B testing on the wording of deal finder with arbitrage and flip finder etc.";
  // TCGEmpire lib/deal-finder-name-boot.ts, OpCompare the same): the Premium tool drawn as "Flip Finder" or "Arbitrage Finder" in the
  // menus, Premium page, upsells and the tool's own heading, vs "Deal Finder" (today). Server HTML and SEO unchanged. Coin `dfn1-arm`,
  // a third each, one event `dfn` k = "<arm>:<stage>" on Rift and OP (pooled; OP from its 21 Dec release). A/B/C: one line per variant.
  { id: "dfn1-flip", compares: 2, area: "revenue", what: 'Premium tool named "Flip Finder" (flip) vs "Deal Finder" (deal)', sites: ["rc", "oc"], event: "dfn", kit: false, arms: ["deal", "flip"], seen: "seen", goals: ["open", "prem", "checkout", "buy"], guard: "buy", from: "2026-12-19", to: "2026-12-27", sequential: true },
  { id: "dfn1-arb", compares: 2, area: "revenue", what: 'Premium tool named "Arbitrage Finder" (arb) vs "Deal Finder" (deal)', sites: ["rc", "oc"], event: "dfn", kit: false, arms: ["deal", "arb"], seen: "seen", goals: ["open", "prem", "checkout", "buy"], guard: "buy", from: "2026-12-19", to: "2027-01-01", sequential: true },
  // THE BOXES AND CASES PROGRAMME (owner, 2026-12-18: "we need boxes and cases everywhere"; lib/bx-boot.ts, plan
  // strategy/boxes-cases-plan-2026-12-18.md): ONE 20% holdout (`bx-arm`) hides every always-on placement of the programme (search
  // sealed row, guide "Open the set" box, case line, case chip, last-viewed tile, return card) instead of a test each. One event `bx`
  // k = "<arm>:<stage>"; sealed = the visit's first paid click on a sealed product (the deciding goal), case = its first case click,
  // buy guards. Starts Tue 22 Dec (weekend rhythm), final read 16 Jan 2027; then the holdout drops to 5% as a standing control. A site
  // joins bx-all when it carries the boot script (Rift, Dex, MTG on 18 Dec; the sites moving onto the Dex engine when swept).
  { id: "bx-all", area: "revenue", what: "boxes and cases programme, every placement (on, 80%) vs the 20% holdout (hold), pooled", sites: ["rc", "dex", "mtg"], event: "bx", kit: false, arms: ["hold", "on"], seen: "seen", goals: ["sealed", "paid", "buy", "case"], guard: "buy", from: "2026-12-22", to: "2027-01-15", variantShare: 0.8, sequential: true },
  { id: "bx-rc", area: "revenue", what: "boxes and cases programme on Rift (on vs hold)", sites: ["rc"], event: "bx", kit: false, arms: ["hold", "on"], seen: "seen", goals: ["sealed", "paid", "buy", "case"], guard: "buy", from: "2026-12-22", to: "2027-01-15", variantShare: 0.8, sequential: true },
  { id: "bx-dex", area: "revenue", what: "boxes and cases programme on Dex (on vs hold)", sites: ["dex"], event: "bx", kit: false, arms: ["hold", "on"], seen: "seen", goals: ["sealed", "paid", "buy", "case"], guard: "buy", from: "2026-12-22", to: "2027-01-15", variantShare: 0.8, sequential: true },
  { id: "bx-mtg", area: "revenue", what: "boxes and cases programme on MTG (on vs hold)", sites: ["mtg"], event: "bx", kit: false, arms: ["hold", "on"], seen: "seen", goals: ["sealed", "paid", "buy", "case"], guard: "buy", from: "2026-12-22", to: "2027-01-15", variantShare: 0.8, sequential: true },
  // cm1 (half of visitors on Dex and MTG, from 2 Jan) never started: on 31 Dec 2026 the owner asked for cases first, so the sealed case
  // is offered above every box's price rows for everyone (components/CaseBuy.tsx). Read it by buy_click placement "case-buy".
  // pb1, the deals bubble against the pop-up on PHONES (owner, 2026-12-19: "a little bubble in the bottom left ... TCG player deals ...
  // the three dots and then dismiss ... it's either the pop-up ads or that ... do it on our flagship websites"; lib/deals-bubble.ts,
  // the same file on all four sites). A phone the takeover's holdout did not take is dealt "popup" (the toned-down k3 takeover, the
  // control) or "bubble" (no pop-up; a bottom-left "TCGplayer deals" pill from the visit's 2nd page that opens a sheet of TCGplayer's
  // sealed deals, ⋮ to hide it). Exposure: the visit's 2nd page on a phone (the first page either format may use). Paid clicks decide
  // (the money), buy guards (the pop-up took about a third of other buy clicks on Dex), deep (a 3rd page) and back (a later day within
  // 14 days, read 16 Jan) are the retention answer: a bubble that holds paid clicks level and raises back or deep is the "less
  // intrusive and still works" result the owner asked about, called by hand from these numbers even when paid alone is a tie. Kit
  // sites pooled (Dex, MTG, TCG Prices: xp pb1); RiftCompare's twin event `rift_pb1` (lib/pb1.ts). How the bubble is used: event
  // `bubble` {k: shown|open|click|close|dismiss}.
  { id: "pb1", area: "revenue", what: "phones: deals bubble bottom-left (bubble) vs the toned-down pop-up (popup)", sites: ["dex", "mtg", "tcgprices"], event: "xp", kit: true, arms: ["popup", "bubble"], seen: "seen", goals: ["paid", "buy", "tcg", "deep", "back"], guard: "buy", from: "2026-12-20", to: "2026-12-20", sequential: true }, // ended 20 Dec (owner: pop-ups off, no control arm)
  { id: "rc-pb1", area: "revenue", what: "Rift phones: deals bubble bottom-left (bubble) vs the toned-down pop-up (popup)", sites: ["rc"], event: "rift_pb1", kit: false, arms: ["popup", "bubble"], seen: "seen", goals: ["paid", "buy", "tcg", "deep", "back"], guard: "buy", from: "2026-12-20", to: "2026-12-20", sequential: true }, // ended 20 Dec (owner: pop-ups off, no control arm)
  // db1, the deals bubble ON ITS OWN, phones and desktop (owner, 2026-12-21, the day after every pop-up was switched off: "Yes let's do
  // that and we can also have something similar on the desktops websites"; lib/deals-bubble.ts, the same file on all four sites). No
  // pop-up runs, so the bubble is read against nothing: "hold" (the control, no bubble) or "bubble" (from the visit's 2nd page a
  // bottom-left "TCGplayer deals" pill; a phone opens a sheet, a desktop a small panel above the pill with no backdrop). A coin per
  // device: db1p (under 768px) and db1d (768px up) are separate lines. Exposure: the visit's 2nd page on an allowed path, both arms.
  // Paid clicks decide, buy guards (the pop-ups moved money rather than adding it, 20 Dec read), deep and back say whether it costs
  // visits. Ship rule: paid up with buy, deep and back not down, else the bubble goes. Kit sites pooled (Dex, MTG, TCG Prices: xp
  // db1p/db1d); RiftCompare's twin events `rift_db1p` / `rift_db1d` (lib/db1.ts). Use: event `bubble` {k} (v ends ":desk" on a desktop open).
  { id: "db1p", area: "revenue", what: "phones: deals bubble bottom-left (bubble) vs nothing (hold), no pop-ups", sites: ["dex", "mtg", "tcgprices"], event: "xp", kit: true, arms: ["hold", "bubble"], seen: "seen", goals: ["paid", "buy", "tcg", "deep", "back"], guard: "buy", from: "2026-12-21", to: "2026-12-22", sequential: true },
  { id: "db1d", area: "revenue", what: "desktops: deals bubble + corner panel, no backdrop (bubble) vs nothing (hold)", sites: ["dex", "mtg", "tcgprices"], event: "xp", kit: true, arms: ["hold", "bubble"], seen: "seen", goals: ["paid", "buy", "tcg", "deep", "back"], guard: "buy", from: "2026-12-21", to: "2026-12-22", sequential: true },
  { id: "rc-db1p", area: "revenue", what: "Rift phones: deals bubble bottom-left (bubble) vs nothing (hold)", sites: ["rc"], event: "rift_db1p", kit: false, arms: ["hold", "bubble"], seen: "seen", goals: ["paid", "buy", "tcg", "deep", "back"], guard: "buy", from: "2026-12-21", to: "2026-12-22", sequential: true },
  { id: "rc-db1d", area: "revenue", what: "Rift desktops: deals bubble + corner panel (bubble) vs nothing (hold)", sites: ["rc"], event: "rift_db1d", kit: false, arms: ["hold", "bubble"], seen: "seen", goals: ["paid", "buy", "tcg", "deep", "back"], guard: "buy", from: "2026-12-21", to: "2026-12-22", sequential: true },
  // CLOSED 2026-12-28, the day before it would start (owner: "let's bring back the pop-up ads for non-premium users"): no arm, no data.
  // sg1, "Suggested for you" (owner, 2026-12-27: "maybe the pop-up ads are actually a good thing … we probably shouldn't put a timer on
  // that, and we should make it more friendly, like … suggested products for you … something that like people can minimize off to the
  // side"; lib/suggest-panel.ts, the same file on all four sites). "hold" (the control) gets nothing; "suggest" gets a small card of
  // products from the sets they opened, once a visit from its 2nd page, no timer, minimised to a tab on the right edge. A coin per
  // device. Exposure: the visit's 2nd page on an allowed path, both arms. Paid decides, buy guards, deep and back say whether it costs
  // visits; the WHOLE VISIT rule applies (est. earnings a visit up, buy not down), because the old pop-ups mostly moved sales. Use: event
  // `suggest` {k: shown|open|minimise|close|click}.
  { id: "sg1p", area: "revenue", what: 'phones: "Suggested for you" card that minimises to the side (suggest) vs nothing (hold)', sites: ["dex", "mtg", "tcgprices"], event: "xp", kit: true, arms: ["hold", "suggest"], seen: "seen", goals: ["paid", "buy", "tcg", "deep", "back"], guard: "buy", from: "2026-12-28", to: "2026-12-28", sequential: true }, // closed 28 Dec before its first day (owner: the panel for every visitor who is not Premium)
  { id: "rc-sg1p", area: "revenue", what: 'Rift phones: "Suggested for you" card that minimises to the side (suggest) vs nothing (hold)', sites: ["rc"], event: "rift_sg1p", kit: false, arms: ["hold", "suggest"], seen: "seen", goals: ["paid", "buy", "tcg", "deep", "back"], guard: "buy", from: "2026-12-28", to: "2026-12-28", sequential: true }, // closed 28 Dec before its first day (owner: the panel for every visitor who is not Premium)
  { id: "sg1d", area: "revenue", what: 'desktops: "Suggested for you" corner card that minimises to the side (suggest) vs nothing (hold)', sites: ["dex", "mtg", "tcgprices"], event: "xp", kit: true, arms: ["hold", "suggest"], seen: "seen", goals: ["paid", "buy", "tcg", "deep", "back"], guard: "buy", from: "2026-12-28", to: "2026-12-28", sequential: true }, // closed 28 Dec before its first day (owner: the panel for every visitor who is not Premium)
  { id: "rc-sg1d", area: "revenue", what: 'Rift desktops: "Suggested for you" corner card that minimises to the side (suggest) vs nothing (hold)', sites: ["rc"], event: "rift_sg1d", kit: false, arms: ["hold", "suggest"], seen: "seen", goals: ["paid", "buy", "tcg", "deep", "back"], guard: "buy", from: "2026-12-28", to: "2026-12-28", sequential: true }, // closed 28 Dec before its first day (owner: the panel for every visitor who is not Premium)
  // gp1, the price checker's entry line on TCG Prices product pages (owner, 2026-12-21: build "is this a good price?"; brief: guard buy
  // clicks and earnings per visitor). "on": one line under the price table to the product's checker; "off": none. Buy decides (a line
  // that takes buy clicks off the page is cut by harmOf); the checks it brings are the site's `gp_check` event. tcgcompare PR 464.
  { id: "gp1", area: "growth", what: 'TCG Prices product pages: a "Check if it\'s a good deal" line to the price checker (on) vs none (off)', sites: ["tcgprices"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["buy", "paid"], guard: "paid", from: "2026-12-22", to: "2027-01-04", sequential: true },
  // gw1, "Goes with this" under the product page's price table (owner, 2026-12-21, idea 4 of the 21 Dec growth ideas, "Ok go"; Dex and
  // MTG components/GoesWith.tsx): this set's case, box, ETB or bundle in stock on TCGplayer, cases first, 2 to 4, each with TCGplayer's
  // price as its button, labelled Ad (on), against none (off). An extra product offered beside the table, not a click moved: the table,
  // its order and the best price never change. Exposure: a product page whose set has 2+ such products. Paid decides, buy guards.
  // Replaces the OP under-table test planned for 11 Jan.
  { id: "gw1", area: "revenue", what: 'product page: "Goes with this" row of the set\'s case/box/bundle on TCGplayer under the price table (on) vs none (off)', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["paid", "tcg", "buy"], guard: "buy", from: "2026-12-21", to: "2027-01-03", sequential: true },
  // gb1, "Open the set" on MTG Compare's 13 set guides (owner, 2026-12-21: "there are things ads that we should start putting on the
  // websites just as a test"; mtgcompare components/GuideSetBox.tsx): the set's case, then its booster box, on TCGplayer, labelled Ad
  // (on), against none (off). Ported from DexCompare's guides. Exposure: a set guide whose set has a case or box on TCGplayer.
  { id: "gb1", area: "revenue", what: 'MTG set guides: "Open the set" box, the set\'s case then box on TCGplayer (on) vs none (off)', sites: ["mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["paid", "tcg", "buy"], guard: "buy", from: "2026-12-22", to: "2027-01-04", sequential: true },
  // nv1, one pop-up per new visitor on MTG Compare (owner, 2027-01-01: "give them incentive to click a link and open a tab ... like shop on
  // TCG Player. If they click that, it closes the ads"; mtgcompare components/WelcomeTcg.tsx): three sealed products at TCGplayer's price and
  // one button, once ever per browser (on), against none (off). Both arms are counted at the moment it would open. Paid decides, buy guards:
  // a click it only takes from the price rows is no gain.
  { id: "nv1", area: "revenue", what: 'one pop-up per new visitor, "Shop on TCGplayer" with three priced products (on) vs none (off)', sites: ["mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["paid", "tcg", "buy"], guard: "buy", from: "2027-01-02", to: "2027-01-15", sequential: true },
  { id: "popup-adv", area: "revenue", what: "corner pop-up: TCGplayer card vs live eBay listings", sites: ["dex", "mtg"], event: "popup_ab", kit: false, arms: ["tcg", "ebay"], seen: "shown", goals: ["click"], from: "2026-12-03", to: "2026-12-09" },
];

export interface ExperimentsData {
  status: "ok" | "not-configured" | "error";
  detail?: string;
  fetchedAt: number;
  /** "<site>|<event>" → k → count. */
  counts: Record<string, Record<string, number>>;
}

/** Sum one test's counts for a site (or several, pooled) into arm → stage → count. Pure. */
export function armCounts(x: Experiment, data: ExperimentsData, sites: string[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = Object.fromEntries(x.arms.map((a) => [a, {}]));
  for (const site of sites) {
    for (const [k, n] of Object.entries(data.counts[`${site}|${x.event}`] ?? {})) {
      const parts = k.split(":");
      const [arm, stage] = x.kit ? (parts[0] === (x.kitId ?? x.id) && parts.length === 3 ? [parts[1], parts[2]] : [null, null]) : parts.length === 2 ? [parts[0], parts[1]] : [null, null];
      if (!arm || !stage || !(arm in out)) continue;
      const w = stage === x.seen ? (x.seenWeight ?? 1) : 1;
      out[arm][stage] = (out[arm][stage] ?? 0) + n * w;
    }
  }
  return out;
}

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** The last day a test's numbers can still change (its end, or BACK_DAYS later for a return goal). Pure. */
export const readUntil = (x: Experiment) => (x.goals.includes("back") ? addDays(x.to, BACK_DAYS) : x.to);
const pc = (v: number) => `${(v * 100).toFixed(1)}%`;
const num = (v: number) => Math.round(v).toLocaleString("en-US");
const SITE_LABEL: Record<string, string> = { dex: "Dex", mtg: "MTG", tcgprices: "TCG Prices", ce: "Compare Empire", oc: "OP", rc: "Rift" };
const AREA_LABEL: Record<Area, string> = { revenue: "Revenue", growth: "Growth", retention: "Retention" };

// GUARD (Fable audit, 2026-12-17). A test whose first goal is paid clicks can "win" by moving clicks from unpaid stores to paid rows
// while fewer visitors click through at all (f1: the stores are folded away). With `guard` set, a variant that wins the first goal
// while its guard rate is lower at p < GUARD_P is NOT shipped by the rule: the line says so and the owner decides.
// UNEVEN ARMS. Every coin here is 50/50 (an A/B/C line compares two arms of equal odds), so the two exposure counts must be close.
// When they differ at p < SRM_P with SRM_MIN_SEEN+ exposures, the assignment or an event is broken and no rate can be trusted: the
// line says so and the goals are read as counts at the even split (evenedCounts, 2026-12-21). Skipped for a sampled exposure (seenWeight).
export const GUARD_P = 0.05;
export const SRM_P = 0.001;
export const SRM_MIN_SEEN = 400;

/** The exposure counts of two 50/50 arms differ more than chance allows. Pure. */
export function unevenArms(seenA: number, seenB: number, shareB = 0.5): { p: number } | null {
  const n = seenA + seenB;
  if (n < SRM_MIN_SEEN) return null;
  // One-sample test of seenA/n against the control's share: z = (a - n·q) / sqrt(n·q·(1-q)), q = 1 - shareB (0.5 for most tests).
  const q = 1 - shareB;
  const z = Math.abs(seenA - n * q) / Math.sqrt(n * q * (1 - q));
  const p = 2 * (1 - normalCdf(z));
  return p < SRM_P ? { p } : null;
}
/**
 * UNEVEN ARMS, READ ON GOAL COUNTS (2026-12-21: the health email flagged s1, t1 and wt1). In every flagged kit test the people were
 * split as the coin says and only the exposures were not: Dex s1 `first` (one per browser) 1,891 off vs 1,898 on while `seen` (one
 * per visit) was 6,274 vs 3,804, and the goal counts stayed close (buy 651 vs 582, paid 288 vs 326). A few automated browsers that
 * load many pages and never buy land in one arm per test (each test has its own coin) and add views, not goals. So when the arms are
 * uneven both arms' exposures are set to their mean: the goals are then compared as counts at the coin's even split, which those
 * views cannot move. The line still says the arms were uneven. Pure.
 */
export function evenedCounts(x: Experiment, c: Record<string, Record<string, number>>): Record<string, Record<string, number>> {
  if (x.seenWeight || x.beforeAfter || x.arms.length < 2) return c;
  const [a, b] = x.arms;
  const sa = c[a]?.[x.seen] ?? 0;
  const sb = c[b]?.[x.seen] ?? 0;
  const shareB = x.variantShare ?? 0.5;
  if (!unevenArms(sa, sb, shareB)) return c;
  // Each arm's exposures become its share of the total, the coin's split (the mean for a 50/50 coin).
  const n = sa + sb;
  return { ...c, [a]: { ...c[a], [x.seen]: Math.round(n * (1 - shareB)) }, [b]: { ...c[b], [x.seen]: Math.round(n * shareB) } };
}
export type Verdict = { kind: "waiting" | "running" | "stop" | "call" | "no-call"; arm?: string; line: string };

/**
 * One test's read: its numbers per goal (pooled over its sites) and what the rule says on `today`. Pure.
 * The first goal decides; for `back`, the verdict waits BACK_DAYS past the end.
 */
export function readExperiment(x: Experiment, data: ExperimentsData | null, today: string, sites: string[] = x.sites): { parts: string[]; verdict: Verdict } {
  const r = readByRule(x, data, today, sites);
  if (x.endedByOwner && today > x.to) return { parts: r.parts, verdict: { kind: "no-call", line: `ended by the owner (${x.endedByOwner})` } };
  if (!data || data.status !== "ok" || today < x.from || x.seenWeight || x.beforeAfter) return r;
  const c = armCounts(x, data, sites);
  const [sa, sb] = [c[x.arms[0]][x.seen] ?? 0, c[x.arms[1]][x.seen] ?? 0];
  const shareB = x.variantShare ?? 0.5;
  const uneven = unevenArms(sa, sb, shareB);
  if (!uneven) return r;
  const coin = shareB === 0.5 ? "50/50" : `${Math.round((1 - shareB) * 100)}/${Math.round(shareB * 100)}`;
  return { parts: r.parts, verdict: { ...r.verdict, line: `ARMS UNEVEN (${num(sa)} ${x.arms[0]} vs ${num(sb)} ${x.arms[1]} seen, p ${uneven.p.toExponential(1)} for a ${coin} coin): extra views with no buys in one arm (automated browsers), so the goals are read as counts at the coin's split. ${r.verdict.line}` } };
}

/** The money metrics a test counts, the cut rule's list: its first goal, its guard, paid, buy (only those it sends). Pure. */
export function harmMetrics(x: Experiment): string[] {
  const want = [x.goals[0], x.guard, ...HARM_METRICS].filter((g): g is string => !!g && g !== "back" && g !== "switch" && x.goals.includes(g));
  return [...new Set(want)];
}

/** The variant (arms[1]) is significantly losing a money metric while the test runs (CUT A LOSING ARM EARLY above). Pure. */
export function harmOf(x: Experiment, c: Record<string, Record<string, number>>, today: string): { metric: string; drop: number; p: number } | null {
  if (x.beforeAfter || today < addDays(x.from, 1) || today > x.to) return null;
  const [a, b] = x.arms;
  const na = c[a]?.[x.seen] ?? 0;
  const nb = c[b]?.[x.seen] ?? 0;
  let worst: { metric: string; drop: number; p: number } | null = null;
  for (const g of harmMetrics(x)) {
    const ha = c[a]?.[g] ?? 0;
    if (ha < HARM_MIN_HITS) continue;
    const r = compare({ hits: ha, n: na }, { hits: c[b]?.[g] ?? 0, n: nb });
    if (!r || !(r.rateA > 0) || r.rateB > r.rateA * (1 - HARM_DROP) || !(r.p < HARM_P)) continue;
    const drop = Math.round((1 - r.rateB / r.rateA) * 100);
    if (!worst || drop > worst.drop) worst = { metric: g, drop, p: r.p };
  }
  return worst;
}

/** Every running test whose variant the cut rule says to switch off today, for the ops monitor's alert (ids and percentages only). Pure. */
export function experimentCuts(data: ExperimentsData | null, today: string): string[] {
  if (!data || data.status !== "ok") return [];
  const out: string[] = [];
  for (const x of EXPERIMENTS) {
    const v = readExperiment(x, data, today).verdict;
    if (v.kind === "stop") out.push(`${x.id} (${x.sites.map((s) => SITE_LABEL[s] ?? s).join(" + ")}): ${v.line}`);
  }
  return out;
}

function readByRule(x: Experiment, data: ExperimentsData | null, today: string, sites: string[]): { parts: string[]; verdict: Verdict } {
  if (today < x.from) return { parts: [], verdict: { kind: "waiting", line: `starts ${x.from}` } };
  if (!data || data.status !== "ok") return { parts: [], verdict: { kind: "waiting", line: data ? `not read: ${data.detail ?? data.status}` : "not collected yet" } };
  const c = evenedCounts(x, armCounts(x, data, sites));
  const [a, b] = x.arms;
  const parts: string[] = [];
  if (x.beforeAfter) {
    // One arm, no holdout: its rates per goal, and the baseline it is read against by hand.
    const seen = c[b][x.seen] ?? 0;
    for (const g of x.goals) {
      const base = g === "back" || g === "switch" ? (c[b].first ?? 0) : seen;
      if (base > 0) parts.push(`${g} ${pc((c[b][g] ?? 0) / base)} (${num(c[b][g] ?? 0)}/${num(base)})`);
    }
    const ended = today > x.to;
    return { parts, verdict: { kind: ended ? "no-call" : "running", line: ended ? `ended: before/after read due (no holdout; ${x.beforeAfter})` : `every visitor, no holdout, to ${x.to}; then ${x.beforeAfter}` } };
  }
  let decide: ReturnType<typeof compare> = null;
  let guard: ReturnType<typeof compare> = null;
  let decideHits = 0;
  x.goals.forEach((g, i) => {
    const base = g === "back" || g === "switch" ? "first" : x.seen;
    const r = compare({ hits: c[a][g] ?? 0, n: c[a][base] ?? 0 }, { hits: c[b][g] ?? 0, n: c[b][base] ?? 0 });
    if (!r) return;
    parts.push(`${g} ${a} ${pc(r.rateA)} (${num(c[a][g] ?? 0)}/${num(c[a][base] ?? 0)}) vs ${b} ${pc(r.rateB)} (${num(c[b][g] ?? 0)}/${num(c[b][base] ?? 0)})${r.lift == null ? "" : `, ${r.lift >= 0 ? "+" : ""}${Math.round(r.lift * 100)}%`}, p ${r.p.toFixed(3)}`);
    if (g === x.guard && i > 0) guard = r;
    if (i === 0) {
      decide = r;
      decideHits = (c[a][g] ?? 0) + (c[b][g] ?? 0);
    }
  });
  const d = decide as ReturnType<typeof compare>;
  const ended = today > (x.goals[0] === "back" ? readUntil(x) : x.to);
  if (!d) return { parts, verdict: { kind: ended ? "no-call" : "running", line: ended ? `ended with no exposure in both arms: ${a} (control) stays` : "no exposure in both arms yet" } };
  const win = d.rateB > d.rateA ? b : a;
  // The variant wins the first goal but loses its guard: the rule does not ship it.
  const gr = guard as ReturnType<typeof compare>;
  const guardLost = win === b && gr && gr.rateB < gr.rateA && gr.p < GUARD_P;
  // THE WHOLE VISIT DECIDES (above): a first-goal win that does not raise the whole visit's value is a move, not a gain.
  const whole = wholeVisit(x, c);
  if (whole) parts.push(whole.line);
  const moved = win === b && !guardLost && !!whole && !whole.adds;
  const ship = guardLost
    ? `but ${x.guard} is ${Math.round((1 - gr.rateB / gr.rateA) * 100)}% lower (p ${gr.p.toFixed(3)}): NOT shipped by the rule, the owner decides`
    : moved
      ? `but the whole visit is not better (${whole!.why}): moved, not added, so ${a} (the control) stays`
      : win === a
        ? "the control stays"
        : "ship it to everyone";
  // A/B/C: each variant's line has its bounds divided by the number of comparisons.
  const n = Math.max(1, x.compares ?? 1);
  const earlyP = SEQ_EARLY_P / n;
  const finalP = (x.sequential ? SEQ_FINAL_P : 0.05) / n;
  // A losing variant is cut before any early call: a paid "win" that costs buy clicks is not the answer (owner, 20 Dec).
  if (!ended) {
    const harm = harmOf(x, c, today);
    if (harm) return { parts, verdict: { kind: "stop", arm: b, line: `CUT NOW: ${b} is ${harm.drop}% under ${a} on ${harm.metric} (p ${harm.p.toFixed(4)}); switch ${b} off today so everyone gets ${a} (the answer), never wait for ${x.to}` } };
  }
  if (!ended && x.sequential && today >= addDays(x.from, SEQ_FIRST_LOOK_DAYS) && decideHits >= SEQ_MIN_HITS && d.p < earlyP)
    return { parts, verdict: { kind: "call", arm: moved ? a : win, line: `EARLY CALL: ${win} wins on ${x.goals[0]} (p ${d.p.toFixed(4)} under the sequential bound ${earlyP}); ${ship}` } };
  if (!ended) {
    return { parts, verdict: { kind: "running", line: x.sequential ? `running to ${x.to}; read daily from day ${SEQ_FIRST_LOOK_DAYS}, early call at p < ${earlyP}` : `running to ${x.to}; no verdict before the end` } };
  }
  if (d.p < finalP) {
    return { parts, verdict: { kind: "call", arm: moved ? a : win, line: `CALL: ${win} wins on ${x.goals[0]} (p ${d.p.toFixed(3)}); ${ship}` } };
  }
  return { parts, verdict: { kind: "no-call", line: `no difference on ${x.goals[0]} (p ${d.p.toFixed(3)}): ${a} (the control) stays` } };
}

/** Empire HQ's and the Monday report's lines: every test from its start until a week after its last read. Pure. */
export function experimentLines(data: ExperimentsData | null, today: string): string[] {
  const shown = EXPERIMENTS.filter((x) => today >= x.from && today <= addDays(readUntil(x), 7));
  if (!shown.length) return [];
  const out: string[] = [];
  for (const x of shown) {
    const pooled = readExperiment(x, data, today);
    const where = x.sites.map((s) => SITE_LABEL[s] ?? s).join(" + ");
    out.push(`${AREA_LABEL[x.area]} · ${x.id} (${where}, ${x.from} to ${x.to}): ${x.what}. ${pooled.verdict.line}.${pooled.parts.length ? ` ${pooled.parts.join("; ")}.` : ""}`);
    if (x.sites.length > 1 && pooled.parts.length) {
      for (const s of x.sites) {
        const one = readExperiment(x, data, today, [s]);
        if (one.parts.length) out.push(`  ${SITE_LABEL[s] ?? s}: ${one.parts[0]}.`);
      }
    }
  }
  return out;
}

/** Ask Vercel once per (site, event) any shown test needs. */
export async function refreshExperiments(today: string): Promise<ExperimentsData> {
  const base: ExperimentsData = { status: "ok", fetchedAt: Date.now(), counts: {} };
  const cred = credentials();
  if (!cred) return { ...base, status: "not-configured", detail: "VERCEL_ANALYTICS_TOKEN or VERCEL_BILLING_TOKEN and VERCEL_TEAM_ID are not set." };
  const live = EXPERIMENTS.filter((x) => today >= x.from && today <= addDays(readUntil(x), 7));
  if (!live.length) return base;
  // The older tests: one window per (site, event), the earliest start to the latest read of the tests that share it.
  // The kit's tests (since 2026-12-16): one query per (site, event, window), and from each answer only the keys of the tests with
  // exactly that window. All the kit's tests on a site share ONE event and the API answers at most 100 values of k, largest first:
  // with eight tests of up to eight stages an arm in one window since 8 Dec, the small counts (back, signup, a new test's first
  // days) could fall off the end. A test's own window holds fewer keys and no day before its start.
  const want = new Map<string, { site: string; event: string; since: string; until: string; ids: Set<string> | null }>();
  for (const x of live)
    for (const site of x.sites) {
      if (x.pkEvents) continue; // asked below, one query per stage event
      const until = readUntil(x) < today ? readUntil(x) : today;
      if (x.kit) {
        const key = `${site}|${x.event}|${x.from}|${until}`;
        const w = want.get(key) ?? { site, event: x.event, since: x.from, until, ids: new Set<string>() };
        w.ids!.add(x.kitId ?? x.id);
        want.set(key, w);
        continue;
      }
      const key = `${site}|${x.event}`;
      const w = want.get(key);
      want.set(key, w ? { ...w, since: x.from < w.since ? x.from : w.since, until: until > w.until ? until : w.until } : { site, event: x.event, since: x.from, until, ids: null });
    }
  try {
    const projects = (await listProjects(cred.token, cred.team)).map((p) => ({ ...p, site: siteForProject(p.name) }));
    await Promise.all(
      [...want.values()].map(async (w) => {
        const found: Record<string, number> = {};
        for (const p of projects.filter((q) => q.site === w.site)) {
          // A kit test is asked by its own key prefix (2026-12-19: on day 1 of k1 the window alone still held 100+ values of k,
          // and k1's paid, tcg and ebay counts fell off the end of the answer). startswith() is answered exactly.
          for (const id of w.ids ?? [null]) {
            const filter = id ? `eventName eq '${w.event}' and startswith(eventData/k,'${id}:')` : `eventName eq '${w.event}'`;
            const m = valueCounts(
              await get("/v1/query/web-analytics/events/aggregate", { teamId: cred.team, projectId: p.id, since: w.since, until: w.until, by: "eventData/k", limit: "100", filter }, cred.token),
            );
            for (const [k, v] of m) if (k && (!id || k.split(":")[0] === id)) found[k] = (found[k] ?? 0) + v;
          }
        }
        // Written after the await, in one step: several windows of one (site, event) fill the same map, each with its own tests' keys.
        const into = (base.counts[`${w.site}|${w.event}`] ??= {});
        for (const [k, v] of Object.entries(found)) into[k] = (into[k] ?? 0) + v;
      }),
    );
    // The Premium tests' separate stage events (pkEvents above).
    for (const x of live.filter((t) => t.pkEvents)) {
      const until = readUntil(x) < today ? readUntil(x) : today;
      for (const site of x.sites) {
        const into = (base.counts[`${site}|${x.event}`] ??= {});
        for (const [stage, event] of Object.entries(x.pkEvents!.stages)) {
          for (const p of projects.filter((q) => q.site === site)) {
            const m = valueCounts(
              await get("/v1/query/web-analytics/events/aggregate", { teamId: cred.team, projectId: p.id, since: x.from, until, by: "eventData/pk", limit: "100", filter: `eventName eq '${event}'` }, cred.token),
            );
            for (const [k, v] of m) {
              const arm = pkArm(k, x.pkEvents!.prefix);
              if (arm) into[`${arm}:${stage}`] = (into[`${arm}:${stage}`] ?? 0) + v;
            }
          }
        }
      }
    }
    return base;
  } catch (e) {
    return { ...base, status: "error", detail: e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed" };
  }
}

/** "pab2-b" with prefix "pab2" → "b"; anything else → null. Pure. */
export function pkArm(value: string, prefix: string): string | null {
  const m = new RegExp(`^${prefix}-([a-z])$`).exec(value ?? "");
  return m ? m[1] : null;
}

const todayUtc = () => new Date().toISOString().slice(0, 10);

/** Refresh and keep, only while a test is shown. A failed refresh never replaces a good copy. */
export async function storeExperiments(): Promise<{ status: ExperimentsData["status"] | "idle" }> {
  const d = todayUtc();
  if (!EXPERIMENTS.some((x) => d >= x.from && d <= addDays(readUntil(x), 7))) return { status: "idle" };
  const fresh = await refreshExperiments(d);
  if (fresh.status === "ok") await writeStored(EXPERIMENTS_KEY, fresh);
  return { status: fresh.status };
}

export async function loadExperiments(): Promise<ExperimentsData | null> {
  return (await readStored<ExperimentsData>([EXPERIMENTS_KEY])).get(EXPERIMENTS_KEY) ?? null;
}
