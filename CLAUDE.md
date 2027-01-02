# Working in this repo

## Deploys are gated — do not add `[deploy]` to commit messages

**One production build per 12 hours, and production only (owner, 2026-11-02: Vercel spend capped at $5–6 a
day).** `scripts/vercel-ignore-build.sh` skips a `[deploy]` commit within 12 hours of the last production
deployment (it rides the next release); `[urgent]` in the subject shortens that to 8 hours (never less: 2026-11-19, a network ceiling of 57 builds a day), only when the owner says
so. `vercel.json` disables every branch except production (`"**": false`), so no preview is ever built.
Never dispatch a manual release just to ship a merge. DECISIONS.md, 2026-11-02.
**No gap since 2026-12-04 (owner: "get rid of the limit"; "the daily price releases must always ignore the limits"):** the
12-hour and 8-hour gaps are 0 and a price data commit always builds; urgent code releases had kept every site's price release
out on 3 Dec. `[deploy]` in the subject still decides what builds.

Production does **not** build on every push. `vercel.json`'s `ignoreCommand`
(`scripts/vercel-ignore-build.sh`) skips any commit whose SUBJECT LINE lacks
the literal marker `[deploy]`, and `.github/workflows/production-deploy.yml`
lands one such commit a day, dispatched by the morning price import right after
it publishes the public data snapshot (fallback: a 22:00 UTC cron that releases
only if nothing has in 20 hours). The subject only: a body that
mentions the marker in prose must not deploy, and once did.

**Preview and development builds are off** (owner, 2026-10-14). `claude/*`
branches get no deployment at all (`vercel.json`), and the same script skips a
preview of any other branch or pull request unless the commit SUBJECT carries
`[preview]` (any case). Add `[preview]` only when the owner asks for a preview
of that commit: it is a full build against the Preview environment's
databases (schema push, Singapore import, every prerendered page).

Every unnecessary build prerenders ~770 database-backed pages, clears the ISR
page cache and orphans much of the Data Cache (an `unstable_cache` key
contains the callback's minified source). At 10–30 pushes a day that alone
exhausted a Neon transfer allowance every three days — see DECISIONS.md,
"Network transfer: the deploy cadence was the burn", 2026-09-11.

Measured 2026-09-14 ("Find the fifth burn before RM10 dies", DECISIONS.md):
even with every session following this rule as written, `[deploy]` landed on
**16 commits in RM9's four-day life — ~4/day, not the ~1/day the gate assumes**.
About half were legitimate feature commits carrying the marker because "push
to prod" was read as "deploy this specific change right now". The arithmetic
alone explains a project dying on the old three-day schedule. The gate's
mechanism was never broken; its premise was.

So, for automated sessions:

- **Never** put `[deploy]` (any casing) in a commit or merge SUBJECT on your
  own initiative. Ordinary work waits for the daily release; that is the point.
  Explaining the gate in a commit BODY is fine and does not deploy.
- **"Push to prod" / "ship this" defaults to landing on `main` and riding the
  daily release — it does NOT by itself mean "deploy this exact
  commit right now".** Add `[deploy]` only when the user says the release is
  urgent (can't wait for the next scheduled build), and say so explicitly in
  the summary. If it's ambiguous whether a request means "get it live" or
  "get it live immediately", ask rather than defaulting to `[deploy]`.
- Do not add `generateStaticParams` prewarming back to database-backed dynamic
  routes, and do not lower a page's `export const revalidate` — see the egress
  rules at the top of `src/lib/db.ts` before adding any query. Since 2026-10-14
  (owner) no new page, layout or route handler goes under 21600 (six hours):
  21600 for pages buyers act on, 86400 for slow content. A loader cache under
  the page drags it down (rule 5), and a route handler that is a plain function
  on Vercel caches only through its CDN header (DECISIONS.md, "Cached pages
  refresh every 6 to 24 hours").
- Never wrap a loader that already caches itself (`getPriceMovers`,
  `getUndervalued`, `getCachedRisingCards`, `getSealedGroups`, `getMarketIndex`,
  the arbitrage loaders…) in another `unstable_cache`, and never call one from
  inside an `unstable_cache` callback: Next.js bypasses the inner cache there and
  the loader recomputes on every outer miss (`tests/nested-cache.test.ts`).

## Databases

Two Neon projects: operational and history. The live names rotate (RM11 and
`HISTORY_DATABASE_URL_4` as of 2026-12-22) — `OPERATIONAL_VARS` / the history
chain in `src/lib/db-chains.ts` are the source of truth, not this file. Both resolve
through `src/lib/db-chains.ts`; never hand-roll a connection chain in a script
(`tests/db-chain.test.ts` fails if you do). Free-tier transfer is 5 GB/month
per project; `.github/workflows/egress-audit.yml` measures where it goes.

Public price history (the card and sealed series) is NOT in Neon: since
2026-10-03 it is one JSON file per day in `data/price-history/`
(`src/lib/price-history-store.ts`), written by every import and committed to
`main` by `refresh-prices.yml`. The history project keeps only private history
(`ClickEvent`). That directory is published with the source, so never write
anything private to it.

The rest of the PUBLIC data (cards, store listings, sealed and eBay listings)
is also exported to `data/public/` every morning (`src/lib/public-data/`,
`scripts/export-public-data.ts`). `PUBLIC_DATA_MODE` (Vercel variable: `db`
default, `fallback`, `files`) decides whether the site reads it instead of
Neon; reads route through `lib/db.ts` automatically, so call sites need no
change. Never add a private model or column to `PUBLIC_MODELS` or the export,
and keep any cron or alert reader inside `liveRoute` / `withLiveData`.

## The site watches itself

`.github/workflows/ops-monitor.yml` runs `scripts/ops-monitor.ts` every three hours and
prints every RED in its log as `OPEN RED | ...`, which the project reads twice a day. **No email to the owner, ever (owner, 2026-12-27:
"I dont want to receive emails"): alerts and the Monday report are off (`OPS_EMAIL`), and never add another.** It checks (Neon transfer limits, eBay, price imports,
scheduled jobs, the live site, Stripe, email, the inbox); `/admin/health` shows the same.
It also collects every sister site's status for Empire HQ (`/admin/hq`, `src/lib/hq/`). A step only the owner can do goes in
`data/hq/owner-steps.json` (his weekly queue), not in a separate prompt.
It runs in GitHub Actions on purpose, so it works when the database or the deploy is what
broke. **When you add a scheduled job, an external API or anything with a limit, add a check
for it** in `src/lib/ops/checks.ts` (see `docs/ops-monitor.md`). Every new public form
must call `notifyOwnerBounded` after saving. The owner is not watching.

**The Vercel firewall changes one way only (2026-12-22):** edit `src/lib/ops/firewall.ts`, merge, then run "Firewall settings"
(`firewall-settings.yml`) by hand. Never from another script, and never merge a one-off job that changes something live with its
`push` trigger: a later branch push runs it again (one undid the owner's setting on 21 Dec). DECISIONS.md, 2026-12-22.

**Vercel Web Analytics has ONE hourly budget (2026-12-20):** Vercel allows ~400 queries an hour per token and then blanks
every dashboard for an hour. Query it only through `get()` in `src/lib/analytics/vercel.ts` (counted, 300 an hour, 429
breaker); never from a branch script in a loop, never retrying a 429. Read the stored copies instead. DECISIONS.md, 2026-12-20.

## The sister sites' price alerts live here

The other Compare Empire sites (DexCompare, MTG, Gundam, Lorcana, YGO, Cyberpunk, Wargame, Figure)
have no database or mail key, so their "Email me when it drops below" form posts to
`/api/sister-alerts` and `sister-alerts.yml` checks each site's own static `/alert-feed.json` daily
(`src/lib/sister-alerts/`, DECISIONS.md 2026-11-02). Keep it double opt-in, exact-origin CORS, inside
the shared alert budget and its 300-a-day cap, and never take a product name from the form.

## Amazon's price on the sealed page's Amazon row (owner, 2026-11-05)

The sealed page's Amazon row (`SealedOffers` → `AmazonLiveSlot`) asks `/api/amazon/sealed/<slug>?c=<market>` from the
browser; the route (`lib/amazon-live.ts`, `lib/amazon-creators.ts`) makes ONE Creators API search, keeps the first
result the sealed classifier reads as this product (same set, same product type) within 60–160% of the market's store
median, and the CDN holds the answer six hours: nothing is stored, the row shows the price with its time for 24 hours
(Amazon's licence), and a store whose account has no API access yet keeps the search link. Never a store row, the best
price, a deal, an alert, a watch, history or the quick view. Credentials `AMAZON_CREATORS_AU_*` are Vercel Production
variables only; `tests/amazon-api.test.ts` and the ops monitor's `amazon:prices` check pin it.

## Item page order (owner, 2026-12-30)

The quick view's order (`components/ItemLayout.tsx`): left photo and name, TCGplayer's listings, the alert; right eBay's listings, price history, then the
price rows. No best-price box, no jump links; an empty block is not drawn. `tests/item-page-order.test.ts`.

## TCGplayer's and eBay's listings lead every page, under its title (owner, 2026-12-30; no side ads since 2027-01-01)

"Why are the TCGPlayer ads listings at the bottom of every page. They should be higher up or on the sides." One strip right UNDER the page's title at every width
(`<InlineAds at="top">`; `HubIntro` places it), never above it, and then no block below the content. `tests/phone-tcg-ads.test.ts`.
**No side rails (owner, 2027-01-01: "are the ads on the sides doing anything? if not we can get rid of them"):** 4 of ~720 computer buy clicks on five sites.
`GUTTER_ADS_ON` stays false. **TCGplayer first, eBay second, Amazon third (owner, 2027-01-02: "number 1 TCG Player, number 2 would be
eBay, and then number 3 would be Amazon"):** in every strip, ad, pinned row, listing block and buy button. The strip's tiles still take turns, TCGplayer's first. Replaces every older
"eBay first" line. Computer item pages keep their two columns; on a phone TCGplayer's block comes before eBay's. `tests/ebay-attention.test.ts`.

## URL freeze, and no surprise navigation (owner, 2026-11-17; Grok growth report, items 5 and 9)

- **Public URLs are frozen.** No mass path change (renaming a path pattern, moving a folder of pages, a new slug scheme) ships
  without a redirect map that 301s every old URL to its new one, and a test that pins it. An old URL never 404s.
- **Hosts never change.** An agent never flips a site's host or domain. The one change in force is DexCompare's move to
  dexcompare.io (owner); every other host stays as it is.
- **No pop-unders, no `window.open` on load, no cross-host redirects, no interstitials, no ad-network pop scripts.** The only
  automatic navigation is a same-host market choice, and a click never opens anything but what it names.
- **Two sides, one footer link.** The trading-card and wargame sites (tcgprices, Rift, OP, MTG, Dex, Gundam, Lorcana, YGO, Cyberpunk,
  Bandai, Wargame) are one side of the network; Scent, KaeYoung, Motor, Cam, Figure, Sports cards and Compare Empire are the other.
  A site never lists, tiles, searches or links a site on the other side (`sameSide` in `lib/family-network.ts`, the same file in every
  repo). A page carries at most ONE link to another site of ours, in the footer, to `/our-sites` (brand names, one URL each).
  **The one exception (owner, 2026-12-17: "our flagship website should have some really, really strong links to each other"):** the
  flagship card sites (DexCompare, MTG Compare, RiftCompare, OP Compare, TCG Prices) carry ONE thin row of 2-4 sister links under the
  home page's hero (`FlagshipSisters`, `tests/flagship-sisters.test.ts`): home pages only, card side only, plain followed links,
  event `cross_site_click` {from, to}. Never on product, set, browse or guide pages.
  A contextual link from a guide to another game is allowed when it is natural; a block repeated on every page is not.

## Guide and blog thumbnails: a real product photo, always (owner, 2026-12-18)

"Make sure all the guides we output have an image thumbnail of an actual product or card or item ... a requirement for any guide
or blog we write in the future." Every article (`src/lib/articles.ts`) shows a real card or product photo: its own photo `hero`,
or its entry in `src/content/article-photos.ts`, written by `npx tsx scripts/article-photos.ts` (run it after adding an article).
That photo is its card thumbnail, its header picture and its link preview (`lib/og/article-og.tsx`). Never a drawn text-only
cover, a generic illustration or AI art as the picture. `tests/article-photos.test.ts` fails an article without one.

## Price history is a Premium feature (owner, 2026-12-30)

Everyone sees 1D and 7D, 7D first; 30D, 3M and All are locked and a press opens a quiet Premium line in place, never by itself
(`lib/history-access.ts`, `components/GatedPriceChart.tsx`). Never send more than the free week in a page or the quick view's data. A paid
range never draws TCGplayer's market line, and a sealed one reads the store-only series. `tests/price-chart-free-window.test.ts`.

## No best-price spotlight (owner, 2026-12-30)

"We should not have like an area ... spotlighting the best price, like buy from, like cheapest at this site ... It should be like a non-biased price row where
you have all the price rows, and we still just have eBay and TCG Play at the very top." No box, sticky bar, button, tile, sentence, title or link picture
names ONE store as the cheapest or the place to buy. Say "From $X · N stores" and link to the rows. Only the rows name stores, with their small tag; a list
of deals on several products may name each row's store. `tests/no-price-spotlight.test.ts`.

## Three rows first, one button (owner, 2027-01-02)

"CAN WE MAKE THE BUTTON THE SAME - View Deal ... ALL OTHER VIEW DEALS SHOULD BE GREY - BUT THE EBAY AND TCG PLAYER AND AMAZON ONES ARE GREEN"; "EVEN IF THERE ISNT A
PRICE - THE TOP THREE ROWS SHOULD BE 1. TCGPLAYER, 2. EBAY, 3. AMAZON - AND IF THERE IS NO PRICE JUST MAKE THE BUTTON SAY "CHECK ON XXX"". Every price table and quick
view opens with those three rows, always. A price: "View deal". None: a tagged search with "Check on TCGplayer / eBay / Amazon" and no number. Those three buttons are
green, every other store's is grey. With no eBay listing stored, the eBay block shows tagged search tiles (never an API call, never a price). Amazon only ever shows its API's price.
Replaces every older line on button words and colours, "an empty block is not drawn" for eBay, and "no Amazon" in price rows. `tests/ebay-clicks-card.test.ts`.

## Cases first in every ad (owner, 2026-12-31)

"Cases first as well. Big ticket items"; "a big push for big ticket items worth $600+ like cases". Shop ads open with a sealed item at US$600 or more, then cheaper
cases, a box between each (`lib/case-first.ts`, the same file on every card site). A box's page and quick view offer the same set's sealed case between the
price history and the rows (`components/CaseBuy.tsx`): TCGplayer, then eBay (owner, 2027-01-02). Never guess a case's box count. The home, the cases list and set pages open with cases too. `tests/case-first.test.ts`.

## The home page's moving tiles (owner, 2027-01-02)

`components/home/MovingTiles.tsx` (the same file on all eleven card sites: change every one) sits under the price story, never above an ad or a product row. Real products
and today's prices only; motion follows the scroll and no words are hidden. `tests/moving-tiles.test.ts`.

## The card scanner page (owner, 2027-01-02)

`/card-scanner`: `components/scanner/*` is the same on Rift, Dex and MTG, words in `scanner-site.ts`. "Coming to iPhone" until `lib/app-store.ts` has the app's number; no
accuracy claims. `tests/scanner-page.test.ts`.

## Checks

```
npm run typecheck
npm run lint
npm test            # node --test over tests/*.test.ts; needs `npx prisma generate` first
```

Typecheck needs the Prisma client: `npm run db:generate`. The Pokémon section
is self-contained and removable, and has no database: its data is committed
JSON in `data/pokemon/` (`src/lib/pokemon/store.ts`) — read
`docs/pokemon/README.md` before touching anything under `src/**/pokemon/`, and
never point it at a Riftbound database.

Record non-obvious decisions in `DECISIONS.md` (newest at the bottom), in the
same style as the entries already there.

Read `docs/CURRENT-STATE.md` first. It lists the rules and decisions still in
force, each linked to its entry, so check it before proposing something an
entry already settled. If your entry changes or reverses one of its bullets,
update that bullet too. `docs/DECISIONS-INDEX.md` lists every entry by month.
Run `npm run decisions:index` after adding or editing an entry: it regenerates
the index and fails if a CURRENT-STATE link no longer lands on its entry.
