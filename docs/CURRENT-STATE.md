# Current state: the rules and decisions in force

Last reviewed 2026-09-23, against DECISIONS.md up to and including the
overlays entry, [2026-09-23](../DECISIONS.md#L11348); the free-limits bullets
updated on [2026-09-28](../DECISIONS.md#L14549); the trial and tiers bullets on
[2026-09-30](../DECISIONS.md#L15595); the Pokémon section on
[2026-10-01](../DECISIONS.md#L16105); the search allowance and paid history,
graded and auction bullets on [2026-10-09](../DECISIONS.md#L16846); the
Pokémon section's DexCompare connection on [2026-10-15](../DECISIONS.md#L17162).

The short version of [DECISIONS.md](../DECISIONS.md): what still stands,
with the latest position where an entry was reversed. Each bullet ends with
links to its sources, labelled by date; [DECISIONS-INDEX.md](DECISIONS-INDEX.md)
gives each line's title. If this page and an entry disagree, the entry wins:
fix the page. When a new entry changes or reverses a bullet, update the
bullet in the same commit. `npm run decisions:index` fails if a link here no
longer lands on its entry.

## Deploys & egress

- **Production builds only on `[deploy]` in a commit SUBJECT** (any case; the
  body does not count), via `vercel.json`'s `ignoreCommand`, which fails
  open. [2026-09-11](../DECISIONS.md#L4871),
  [2026-09-11](../DECISIONS.md#L5195)
- **Previews are off (2026-10-14):** `claude/*` branches never deploy, and any
  other branch or pull request builds a preview only when the commit SUBJECT
  carries `[preview]` (any case), added only when the owner asks. A preview
  build was the full pipeline against the Preview environment's databases
  (schema push, Singapore import, ~475 prerendered database-backed pages); an
  unreadable message builds no preview. Production is unchanged.
  [2026-10-14](../DECISIONS.md#L17091)
- **At most one production build every 12 hours, and production only (owner, 2026-11-02):**
  Vercel spend is capped at $5–6 a day; 1 November cost $11.82 after 14 `[deploy]` builds here. The
  ignore script skips a `[deploy]` commit within 12 hours of the last production deployment
  (`VERCEL_GIT_PREVIOUS_SHA`); `[urgent]` in the subject shortens the wait to 8 hours, only on the owner's word ([2026-11-19](../DECISIONS.md#2026-11-19-urgent-needs-eight-hours-too-a-network-ceiling-of-57-builds-a-day)).
  `vercel.json` sets `"**": false` with `"main": true`, so no branch or pull request builds a
  preview, `[preview]` included. [2026-11-02](../DECISIONS.md#L21685)
- **The firewall changes one way only (2026-12-22):** the settings are in `src/lib/ops/firewall.ts` (Bot Protection "log" on Dex, MTG
  and TCG Prices) and only `firewall-settings.yml`, run by hand from `main`, may write them; the ops monitor says when the live ones
  differ. `bot-log-mode.yml` and `aeo-firewall-apply.yml` stay as empty shells, switched off.
  [2026-12-22](../DECISIONS.md#2026-12-22-bot-protection-stays-on-log-and-one-hand-run-job-may-change-the-firewall)
- **Core updates have one playbook and a daily watch (2026-12-07):** `core-update-watch.yml` judges every site's newest three
  settled days against a frozen baseline and fails (emailing the owner) when a site sits under 60% of it;
  [`docs/core-update-playbook.md`](core-update-playbook.md) is the checklist, the first two weeks and what not to do. Nothing
  structural ships on any site while Google's dashboard shows an update rolling out.
- **The after-deploy check reads the public site (2026-11-13):** `seo-preview-gate.yml` checks a
  Production deployment at `https://riftcompare.com`, never at the deployment's own address, which
  is behind Vercel's sign-in (the gate had been reading the login page, and passing). An address
  that shows a check nothing fails it: `template-seo-check.ts` exits 1 with no sitemap, no page or
  no template sampled, and `lighthouse-budget.ts` refuses a run that ended on another host and
  names the page and the largest paint's element. The every-page content-quality crawl is a
  Preview-only step, never production (it would prewarm the site after a release). Lighthouse is
  still report-only, on trial since this date; accessibility, best practices and SEO have no slack,
  performance 0.08. A failed gate reaches the ops monitor (`JOBS`). "Run workflow" checks
  production without a deploy. [2026-11-13](../DECISIONS.md#L23671)
- **One release a day, after the snapshot (2026-10-15):** the morning import
  (`refresh-prices.yml`) exports and commits the public data snapshot, then
  dispatches `production-deploy.yml`, which lands an empty `[deploy]` commit;
  so in `PUBLIC_DATA_MODE=files` every release serves that day's data. The old
  08:00 cron fired 5 to 9 hours late and beat the snapshot by minutes. The
  schedule is now a 22:00 UTC fallback that skips if any `[deploy]` landed in
  the last 20 hours. "Run workflow" releases at once.
  **Since 2026-12-09 both scheduled imports export and release** (GitHub ran the 07:00 cron 12-15 h late
  and only it exported, so live prices reached 25 h), and `price-freshness.yml` re-exports and releases
  whenever the snapshot on main is over 14 h old after a newer successful import.
  [2026-12-09](../DECISIONS.md#L27716) [2026-10-15](../DECISIONS.md#L17436)
  [2026-09-11](../DECISIONS.md#L4871), [2026-09-14](../DECISIONS.md#L6263),
  [2026-10-03](../DECISIONS.md#L16553)
- **Sessions never add `[deploy]` on their own**; "push to prod" means land
  on `main` and ride the release. RM9's four days saw 16 marked builds, about
  4 a day, and `egress-audit.yml` now counts them. The log names one standing
  exception, a database cutover. Two other off-schedule releases were
  one-offs: an explicit owner request, and an importer change whose
  auto-started import needed its site code live. Automated sessions still
  follow CLAUDE.md: add `[deploy]` only when the user says it is urgent.
  [2026-09-14](../DECISIONS.md#L6263), [2026-09-14](../DECISIONS.md#L6203),
  [2026-09-21](../DECISIONS.md#L9167), [2026-09-23](../DECISIONS.md#L11091)
- **A build is the expensive event:** it prerenders DB-backed pages and
  orphans much of the Data Cache. Card pages prerender nothing; don't re-add
  prewarming or lower a page's `revalidate`. The six egress rules atop
  `src/lib/db.ts` stand; rule 6 (no self-cached loader inside another
  `unstable_cache`) came from the nested-cache burn. Freshness shorter than a
  page's TTL is done client-side, like the `/auctions` countdown.
  [2026-09-11](../DECISIONS.md#L4871), [2026-09-11](../DECISIONS.md#L5042),
  [2026-09-16](../DECISIONS.md#L6683)
- **Card pages are cached by the CDN, not ISR (2026-10-17):** `/card/[id]` is `force-dynamic` with `Vercel-CDN-Cache-Control` (a day, plus a day stale) from `next.config.js`; nothing in its tree may read the visitor (`tests/card-cdn.test.ts`). An ISR write of a card was ~70 units after every release. [2026-10-17](../DECISIONS.md#L18379)
- **Page TTLs are six hours or more (owner, 2026-10-14):** `revalidate` 21600
  for what buyers act on (homes, decks, pre-orders, release dates, per-card API
  and embeds), 86400 for slow content. The import's purge and the daily release
  are what refresh prices; the TTL is the fallback. A loader's TTL moves with
  its page (rule 5), and a route handler that is a plain function on Vercel
  (reads `request.url`, or a dynamic segment with no `generateStaticParams`)
  caches through its CDN header, which moves with it. `/auctions` no longer
  carries 1800: since 2026-11-05 it, `/market`, `/market/records` (the pages
  that read `?market=`), `/sealed` (baseline market in the HTML, the
  visitor's from `/api/sealed-view`), `/price-guide` (the same, from
  `/api/price-guide-view`; a `?market=` link pins its market), `/browse`
  (the same, from `/api/browse-view`; a `?q=` search is rewritten to
  `app/browse/search`, metered and rendered per visit, never cached) and
  `/sets/[set]` (the same, from `/api/set-view`; the hubs' per-market blocks
  are drawn for every market and `MarketSlots` shows the visitor's) are
  force-dynamic behind a six-hour CDN copy per URL. [2026-10-14](../DECISIONS.md#L17060)
- **Guards:** `cachedOrDirect` logs nested-cache, cache-miss and oversize
  (past ~1.2 MB, where an `unstable_cache` entry silently drops).
  `BIG_RESULT_ROWS` / `_BYTES` are temporarily 200 rows / 400 KB; restore
  500 / 1 MB once audit-egress has measured the fix.
  [2026-09-14](../DECISIONS.md#L6263)
- **No import purge in files mode (2026-10-16):** with `PUBLIC_DATA_MODE=files`
  the pages serve the release's snapshot, so `/api/revalidate` answers 202
  "skipped" (`importPurgeIsNoop`) unless `?force=1`; the daily release is what
  refreshes them. In `db`/`fallback` mode card pages purge after each import as
  before. The 5-minute keep-warm is gone (2026-11-07: GitHub's Actions terms, and it ran
  two or three times a day). Still the
  owner's call: narrowing `refresh-prices.yml`'s `push` trigger, and the
  Pokémon section (off, or 301 to DexCompare).
  [2026-10-16](../DECISIONS.md#L18017)
  [2026-09-11](../DECISIONS.md#L4871), [2026-09-11](../DECISIONS.md#L5303),
  [2026-09-11](../DECISIONS.md#L5370), [2026-09-23](../DECISIONS.md#L11091)
- **The burn is still unidentified.** RM9, RM10 and RM12 all went live after
  the gate and each neared or hit the cap in 3–4 days. Run audit-egress after
  each cutover (`RetailerPrice` is the first suspect); never sample during a
  deploy, import or purge. [2026-09-11](../DECISIONS.md#L5370),
  [2026-09-18](../DECISIONS.md#L8523), [2026-09-22](../DECISIONS.md#L10455)

- **Home lists rank by demand × value (owner, 2026-11-18):** `src/lib/home-rank.ts` (same file in every repo) orders each home list by product page views and buy clicks (`data/demand.json`, from `/api/demand/<site>`, `src/lib/analytics/item-demand.ts`) times stock, paid rows, price and recency; one exploration slot in eight; `NEXT_PUBLIC_HOME_RANK=off` turns it off. [2026-11-18](../DECISIONS.md#2026-11-18-home-pages-rank-items-by-demand-owner-the-most-popular-items-should-be-on-the-homepage-in-that-order)
- **eBay calls go to sealed first (owner, 2026-11-19):** the singles passes prime with `hold: SEALED_EBAY_HOLD` (500) so the sealed pass after them always has its calls; the 600 live-remaining reserve is the hard stop. Cards get eBay only from what sealed leaves. [2026-11-19](../DECISIONS.md#ebay-calls-go-to-sealed-first-the-most-popular-first-cards-get-what-is-left-2026-11-19-owner)

- **Vercel Web Analytics has one hourly budget (2026-12-20):** every query goes through `lib/analytics/vercel.ts` `get()`, counted against `VERCEL_WA_HOURLY_BUDGET` (300 of Vercel's ~400) with a shared 429 breaker; the dashboard's Visitors and Clicks views and the earnings/HQ counts draw stored copies with an "as of" time; never query Web Analytics from a branch script in a loop. `get()` also makes a date-only `until` cover its whole last day (2026-12-24). [2026-12-20](../DECISIONS.md#2026-12-20-web-analytics-api-one-hourly-budget-stored-copies-and-a-breaker-owner-i-cant-even-see-any-of-our-analytics)
- **Visit signals feed the weekly list (owner, 2026-12-22):** one visit in three on the five main sites sends `visit_step`, `page_speed` and its failed searches (`lib/visit-signals.ts`, same file in each repo); `lib/analytics/signals.ts` reads them once a day into "What the data says, what we change" on /admin/earnings and the Monday email. [2026-12-22](../DECISIONS.md#2026-12-22-visit-signals-steps-to-a-buy-click-real-page-speed-searches-that-find-nothing-owner-collect-more-data-and-keep-improving)

## Databases

- **Public data can be served from files** (`data/public/`, `src/lib/public-data/`):
  every public table is exported after the 07:00 import and committed without
  a deploy marker. `PUBLIC_DATA_MODE` (`db` default / `fallback` / `files`)
  decides whether public reads hit Neon; cron routes, alert baselines and the
  auction board always ask Neon first. Private data never goes to files.
  Demand counters are published only as ranks. [2026-10-09](../DECISIONS.md#L16803)
- **The deploy bundles a gzipped pack of the snapshot, not data/public/ (2026-10-26):**
  `npm run build` writes `.public-data-pack/` (`scripts/pack-public-data.ts`) and
  `next.config.js` traces it instead of 1,700 files. The committed format is
  unchanged. It did not shorten builds; the store-page index below did. [2026-10-26](../DECISIONS.md#L19723)
- **Listings are indexed by store as well as by card (2026-10-26):** in files mode
  a `where: { retailer }` query reads the `retailer` index, not every listing;
  the 226 store pages were most of the build's prerender. [2026-10-26](../DECISIONS.md#L19878)
- **The site watches itself (2026-10-14):** `ops-monitor.yml` (GitHub Actions, every
  3 h) checks Neon transfer limits, eBay, price imports, scheduled
  jobs, the live site, Stripe, email and the inbox, stores the result for
  `/admin/health`, and prints every RED in its log for the project to read (**no owner email since [2026-12-27](../DECISIONS.md#2026-12-27-no-more-emails-to-the-owner)**); amber waits for
  Empire HQ (`/admin/hq`, every site in one row, sisters' `ops-status` files) and the
  one Monday report (off since 27 Dec; the weekly data list and the A/B lines are in the growth report instead, [2026-12-28](../DECISIONS.md#2026-12-28--the-weekly-data-list-has-a-new-home-and-the-search-reads-a-number-or-a-set-beside-a-name)), which replaced the Sunday digest and the growth report email
  [2026-11-02](../DECISIONS.md#L21386). The report shows each site's visitors, buy clicks and
  
  [2026-11-10](../DECISIONS.md#L23298). Its
  memory is the Actions cache, not the database it watches. Every new public form
  calls `notifyOwnerBounded` (capped 8/h, 25/day), which emails the SITE inbox
  (`CONTACT_EMAIL`, Reply-To the visitor), not the owner, written feedback included
  and ratings excluded [2026-10-30](../DECISIONS.md#L20941); a new job, API or limit gets a
  check in `lib/ops/checks.ts`. The Neon rows need the `NEON_API_KEY` Actions secret.
  `docs/ops-monitor.md`. [2026-10-14](../DECISIONS.md#L16978)
- **A QA guard walks every live site like a buyer (owner, 2026-11-26):** `qa-guard.yml` (hourly after each release, all
  sites daily) searches a single and a sealed product from each site's header box, opens it, checks the price and our buy
  tags, the list filter and Best Basket, at 1366px and 390px, with no console errors or overflow; a broken site is one
  `qa-guard` issue here that a daily Claude session fixes, and only `qa:owner` reaches the owner. `docs/qa-guard.md`.
  [2026-11-26](../DECISIONS.md#2026-11-26-a-daily-qa-guard-walks-every-live-sites-core-journeys-search-product-filters-best-basket)
- **Price reports and store suggestions are also filed in GitHub (2026-10-31):** each site's own
  repo, on a `reports` branch that never deploys or merges, one JSON file per report
  (`lib/reports-github.ts`, `REPORTS_GITHUB_TOKEN`); no user id, email or IP, and no page reads it. The daily
  `reports-triage.yml` here keeps one issue per site. [2026-10-31](../DECISIONS.md#L21011)
- **Stores are vetted before listing and checked weekly (2026-11-02):** criteria in `docs/store-vetting.md`;
  `store-vetting.yml` checks every site's store domains from outside (red: banned, dead, parked, new domain with no
  contact); `data/store-vetting/banned.json` is the shared ban list (TCG Synergy; HBT Collectables, who asked not to be linked, 2026-11-04); Rift store singles under a quarter of
  TCGplayer's US market are dropped (`lib/price-sanity.ts`), and since 2026-12-23 eBay's and Cardmarket's ranked prices too
  ([entry](../DECISIONS.md#2026-12-23-a-graded-copy-a-filler-price-or-another-stamp-is-not-this-cards-price)). [2026-11-02](../DECISIONS.md#L21642)
- **Stores come to us (2026-11-04):** every site has `/list-your-store`; an owner's request is a `suggest-store`
  report with `issue: "owner"`, first in the daily triage, answered within two days; no cold outreach
  ([entry](../DECISIONS.md#2026-11-04--list-your-store-stores-come-to-us)).
- **The sister sites' price alerts run here (2026-11-02):** one shared service (`lib/sister-alerts/`): their form
  posts to `/api/sister-alerts` (exact-origin CORS, double opt-in), the daily `sister-alerts.yml` reads each site's own
  static `/alert-feed.json` from its CDN (never its repo or a database) and emails under the shared alert budget plus a
  300-a-day cap since 2027-01-02, Resend Pro; 30 before (DexCompare's mail, sent through its own Brevo account, counts on its own 250-a-day lane since 2026-11-12). Private tables `SisterAlert`, `SisterAlertAddress`. KaeYoung, OP Compare, CamCompare and Compare Empire are not in it.
  [2026-11-02](../DECISIONS.md#L21386)
- **DexCompare Premium is a RiftCompare Premium account (2026-11-10):** `/sister-premium/dex` signs a premium-session token the
  browser hands to Dex (fragment, 60 days); `/api/sister-premium/*` re-reads the account every call. Members get 200 alerts and
  a watch list; back-in-stock watches (`RESTOCK_TARGET_CENTS`) are free for everyone since 2026-11-18 (owner; [entry](../DECISIONS.md#2026-11-18-back-in-stock-alerts-on-the-sister-sites-are-free-for-everyone-owner)). Same Stripe, price and trial as Rift.
  [2026-11-10](../DECISIONS.md#L23131)
- **The weekly watched-cards email on Rift (2026-11-18):** opt-in only, offered on `/watching` to half the accounts (`watchDigestArm`), the other half the control; `lib/watch-digest.ts`, `WatchDigestSub`, sent after the 07:00 alert run through Brevo, no affiliate links ([entry](../DECISIONS.md#2026-11-18-the-weekly-your-watched-cards-email-opt-in-tested-by-arm-retention-lever-3)).
- **A member's sister-site collection follows them, with an opt-in weekly value email (2026-11-26):** `SisterStash` via `/api/sister-premium/stash` (premium-session token, compare-and-set on `rev`, `STASH_SITES`: TCG Prices, BrickCompare and, since [2026-12-28](../DECISIONS.md#2026-12-28--dexcompare-and-mtg-compare-collections-follow-their-members), DexCompare and MTG Compare), valued weekly from the site's feed, names and links from the feed only, inside the digest's 20 of 30 daily mails; stopping the email never deletes the list ([entry](../DECISIONS.md#2026-11-26--a-signed-in-members-collection-follows-them-and-a-weekly-stash-email)).
- **Marketing mail is back, slowly (owner, 2027-01-02; reverses 2026-12-22):** `MARKETING_ALLOWED` holds `weekly-drop`, `watch-starter` and `premium-offer`. One marketing email a week at most
  per address over all three (`lib/marketing-pace.ts`; once a month when the reader picks it), only to people who visited in the last 30 days, one last issue to those quiet 30 to 90 days, then
  nothing. `lib/marketing-health.ts` stops all three on spam reports, bounces or opt-outs. They go through Brevo; Resend carries only mail people asked for. Any other campaign needs the owner ([entry](../DECISIONS.md#2027-01-02-more-member-email-once-a-week-at-most-and-only-to-people-who-still-visit)).
- **Sister sites' alerts come from their own address (2027-01-02):** `OWN_SENDER_DOMAINS` (`lib/sister-alerts/email.ts`), only domains Resend shows Verified; a refusal falls back to RiftCompare's sender.
- **The weekly price-drop email, "TCG Price Drops" (2026-12-03):** Wednesday to Sunday from 2027-01-06 (off 22 December to then); accounts and newsletter subscribers who have not opted out (never alert-only addresses), real drops only from the card sites and Rift movers, links to our own pages tagged `utm_source=weekly-drop` (no eBay or Amazon link in email), one-click opt-out, at most 240 a day, live since 2026-12-12 (owner) unless repository variable `WEEKLY_DROP_LIVE` is set to `off` ([go-live](../DECISIONS.md#2026-12-12-the-weekly-price-drop-email-goes-live)) ([entry](../DECISIONS.md#2026-12-03-the-weekly-price-drop-email-tcg-price-drops-to-the-owned-list)).
- **"Pick one to watch" (2026-12-11):** Mondays from 2027-01-04, at most 80; ONE email per account that watches nothing on any site, three most-clicked products of its own site with signed one-tap Watch links (GET shows a button, POST adds the watch), one-click opt-out, no eBay or Amazon link, sent only through `watch-starter-send.yml` ([entry](../DECISIONS.md#2026-12-11-pick-one-to-watch-one-email-to-accounts-that-set-up-nothing)).
- **A weekly biggest-drops email for the sister sites (2026-11-08):** opt-in only (an unticked box on their alert form,
  a button on the manage page, or since 2026-11-12 the sites' own "weekly price drops" box, `kind: "weekly"`), double opt-in, one edition a week per site from its feed (8–60% drops, three or
  more), links only to the site (no eBay or Amazon), inside 20 of the service's 30 daily mails. `SisterDigest`, `SisterDigestEdition`.
  [2026-11-08](../DECISIONS.md#L22993)
- **Live names** (since 2026-11-16; `src/lib/db-chains.ts` is the source of
  truth): operational `RM11`, one variable, never a chain, because
  `resolveVar()` takes the first SET variable, not the first healthy one.
  History: `HISTORY_DATABASE_URL_4`, then `_3`, then `DATABASE_URL`
  (terminal). Never rotate onto `DATABASE_URL`.
  [2026-09-14](../DECISIONS.md#L6203), [2026-09-22](../DECISIONS.md#L10455), [2026-09-25](../DECISIONS.md#L12637), [2026-09-26](../DECISIONS.md#L14422), [2026-09-28](../DECISIONS.md#L15024), [2026-10-04](../DECISIONS.md#L16597), [2026-10-09](../DECISIONS.md#L16789), [2026-10-14](../DECISIONS.md#L16962), [2026-10-17](../DECISIONS.md#L18408), [2026-10-25](../DECISIONS.md#L19494), [2026-11-06](../DECISIONS.md#L22817), [2026-11-16](../DECISIONS.md#L23993)
- **Migrating:** verify the target live first (a recycled project must trail
  the source on every metric; a new one must be empty). Use a named
  `maintenance.yml` task: it guards SOURCE≠TARGET, dumps before truncating,
  verifies every row count, runs twice and ends with `prisma db push`
  "already in sync". Run the final pass between imports: a sealed refresh
  mid-copy fails the count. A recycled name can collide with its own old
  task; replace the legacy step, never keep two. Flip the chain only after the data verifies; the owner
  sets the variable in all three Vercel environments.
  [2026-09-12](../DECISIONS.md#L5439),
  [2026-09-14](../DECISIONS.md#L6203), [2026-09-18](../DECISIONS.md#L8523), [2026-10-17](../DECISIONS.md#L18408), [2026-10-25](../DECISIONS.md#L19494), [2026-11-06](../DECISIONS.md#L22817), [2026-11-16](../DECISIONS.md#L23993)
- **These move with the chain:** `build-db-push.sh`, the `db.ts` /
  `db-history.ts` warnings, each workflow's `DB_SOURCE_NAME`, its
  `OPERATIONAL_URL` guard and env-var names, and the probe labels; migration
  tasks' SOURCE/TARGET do not. [2026-09-18](../DECISIONS.md#L8523),
  [2026-09-23](../DECISIONS.md#L11091)
- **Workflow traps:** a duplicate YAML key makes GitHub reject the whole
  workflow (local parsers accept it), and rotating back onto an old name can
  collide step names. `maintenance.yml` must stay under GitHub's
  512,000-byte limit (a test fails at 450 KB).
  [2026-09-22](../DECISIONS.md#L10455), [2026-09-23](../DECISIONS.md#L10924)
- **Public price history is files, not Neon (2026-10-03):** the GLOBAL card
  series and the sealed series are one JSON file per Sydney day in
  `data/price-history/` (`lib/price-history-store.ts`). Every import writes or
  replaces the day's file (daily again, no weekly gate), `refresh-prices.yml`
  commits it to `main` without a deploy marker, and each release bundles the
  files (`outputFileTracingIncludes`). History-derived caches key on
  `cardHistoryVersion()`. The history project keeps only the PRIVATE click log
  (`ClickEvent`); nothing private may ever be written to the files. While the
  projects held the price history they neared or hit the cap in about five
  days (09-17, 09-22). [2026-09-11](../DECISIONS.md#L5303),
  [2026-09-17](../DECISIONS.md#L7710), [2026-09-22](../DECISIONS.md#L10455),
  [2026-10-03](../DECISIONS.md#L16553)
- **Never build or run a dev server against production;** use the local seed
  DB. [2026-09-16](../DECISIONS.md#L6598), [2026-09-23](../DECISIONS.md#L11201)

## Premium & monetisation

- **/premium is a member's dashboard (owner, 2026-12-25):** plan, today's market, watches, tools, and every plan change in place, on
  every site (`components/plans/MemberHome.tsx`); `/dashboard` sends a paying member there.
  [2026-12-25](../DECISIONS.md#2026-12-25-premium-is-a-members-dashboard-owner)
- **Four plans: Bronze (free), Silver, Gold, Diamond (owner, 2026-12-25):** Silver is the old Premium at its old price; Gold US$9.99 / 79.99 adds nine
  market tools; Diamond US$79.99 / 799.99 is for stores. Levels come from `lib/plan-level.ts`; the tools use only our own store prices and store counts.
  [2026-12-25](../DECISIONS.md#2026-12-25-bronze-silver-gold-and-diamond)
- **Silver rises 30% to US$7.79 / 64.99 for new members on 1 March 2027, 00:00 Sydney (owner, 2027-01-01):** by the clock (`RISE_AT`, `lib/plans.ts`), Month Pass
  US$8.99 with it; said on pages now, with what waiting costs and that new members' price goes up every three months (1 June, 1 September, 1 December next: keep it
  true); members keep their price. US$5.99 / 49.99 until then. [2027-01-01](../DECISIONS.md#2027-01-01-the-march-rise-is-30-and-it-is-said-now-with-what-waiting-costs-owner)
- **20% off the first year of a new Silver or Gold plan until 10 January 2027 (owner, 2027-01-01):** one Stripe coupon, ends by itself
  (`lib/premium-sale.ts`, the same file on every site). [2027-01-01](../DECISIONS.md#2027-01-01-20-off-the-first-year-of-premium-until-10-january-owner)
- **Premium looks quiet (owner, 2026-12-28: "more subtle and the same vibe as mtgstocks"):** plain text in the header, a short list of names, flat
  plan cards, one solid button; no gradients, medals or photos (`tests/premium-quiet.test.ts`). [2026-12-28](../DECISIONS.md#2026-12-28-premium-quieter-owner)

- **Traffic first (owner, 2026-12-11):** growth work goes to DexCompare, MTG Compare and RiftCompare (hooks: Rip the Box,
  TCG Prices); every other site is on autopilot (imports and fixes only) until 18 Jan 2027; Premium price and features frozen
  until May 2027 (except where the owner asks: 16 and 22 Dec, 1 Jan); at most one bold A/B test per focus site at a time. [2026-12-11](../DECISIONS.md#L27827)
- **A/B tests: cut a losing arm early (owner, 2026-12-20):** every running test, from its 2nd day: a variant 20%+ under the control on a
  money metric (first goal, guard, paid, buy) at p < 0.01 with 40+ control hits is switched off that day; the control is the answer;
  ops check `ab:cuts` emails the owner. [2026-12-20](../DECISIONS.md#2026-12-20-ab-tests-a-losing-arm-is-cut-early-every-test-every-read-owner)
- **A/B tests: the whole visit decides (owner, 2026-12-21):** a variant that wins its goal ships only when its estimated A$ per visit (TCGplayer, eBay and other paid clicks at their earnings per click) is higher and buy clicks per visit are not lower at p < 0.10; else "moved, not added" and the control stays (`wholeVisit` in lib/earnings/experiments.ts). [2026-12-21](../DECISIONS.md#2026-12-21-ab-tests-the-whole-visit-decides-owner-every-time-we-add-something-it-might-take-away-from-another-area)
- **Boxes and cases everywhere (owner, 2026-12-18):** `lib/sealed-rank.ts` orders sealed ads by popular set, then case, box,
  bundle (live paid rows only; replaces strict popularity on the rails); one 80/20 `bx` holdout 22 Dec-16 Jan (then 5%); every ad
  unit names its placement, `ad_seen` sampled 1 in 5, `buy_click` carries `sealed_tier`; Monday email "Placements" section.
  [2026-12-18](../DECISIONS.md#2026-12-18-boxes-and-cases-everywhere-one-ranking-file-one-8020-programme-holdout-placements-counted)
- **Cases first, US$600 and up (owner, 2026-12-31):** every shop ad leads with sealed items at US$600+, then cheaper cases, a box between
  each (`lib/case-first.ts`); a box's page and quick view offer the set's sealed case above the price rows (`CaseBuy`, placement `case-buy`).
  [2026-12-31](../DECISIONS.md#2026-12-31-cases-first-and-a-push-for-items-at-us600-and-up-owner)
- **Deal alerts are Premium (owner, 2026-12-16):** one saved Deal Finder filter per member, a daily digest of new matches by email
  for Premium only, sends from 27 Dec 2026; the free top 3 and every price stay. The one change to the Premium feature freeze.
  [2026-12-16](../DECISIONS.md#2026-12-16-deal-alerts-pricempires-smart-alerts-as-a-premium-feature)
- **Premium sets itself up (owner, 2026-12-22):** one tap puts a target on every watched card (Premium; free keeps its one), and
  /dashboard and /premium/welcome offer the paid alerts a member has not switched on. Opt-in only, never on by default.
  [2026-12-22](../DECISIONS.md#2026-12-22-premium-that-sets-itself-up-owner-improve-our-premium-features)
- **"Found for you" opens a Premium member's dashboard (owner, 2026-12-22):** their watched cards that got cheaper or sit under market, and binder
  moves, read live per visit; a card page offers a one-tap target right after a watch, inside each account's own limit.
  [2026-12-22](../DECISIONS.md#2026-12-22-found-for-you-and-the-one-tap-target-after-a-watch-owner-improve-our-premium-features)
- **30-day money-back guarantee on Premium subscriptions (owner, 2026-12-16):** first monthly or yearly payment, by email, once
  per account, passes excluded; one constant `MONEY_BACK_LINE`. [2026-12-16](../DECISIONS.md#2026-12-16-30-day-money-back-guarantee-instead-of-a-trial)
- **Partner programme (owner, 2026-12-17):** guide writers and creators send readers to Rift, Dex, MTG, OP and TCG Prices
  with `?via=<code>` and are paid a fixed A$ rate per shopper from our own revenue (never a share of Amazon or eBay
  commission), 30-day hold, A$25 minimum, payouts on request. [2026-12-17](../DECISIONS.md#2026-12-17-partner-programme-guide-writers-paid-per-shopper-not-a-share-of-commission)
- **Advertise with us (companies).** `/advertise` sells Bronze, Silver and Gold packages by the four weeks on the nine card
  sites (prices from the rate rule in `lib/sister-ads/packages.ts`: Bronze US$1.50 per 1,000 monthly visits, ending in 9, min
  US$19, so Dex Bronze US$49 and all nine US$99-299; single listing US$19 a week; Store spotlight US$49; shops may pay on results
  through their own affiliate programme; card held, charged on approval in `/admin/sister-ads`; no renewal). A tier decides
  placement only: an ad never enters a price table or changes store order, always carries the Ad label, and Premium members see
  it. [2026-12-07](../DECISIONS.md#L27296), cut [2026-12-18](../DECISIONS.md#2026-12-18-advertising-and-store-prices-cut-to-a-rate-rule-anchored-at-about-us50-a-month)

- **Amazon Associates rules (2026-11-02, owner):** every Amazon link is tagged,
  labelled beside it, and goes to one specific product (never a category search
  or an uninvited overlay); every page's footer carries Amazon's statement and its
  trademark notice; no Amazon colours, logo, prices in alerts or tracking, and no
  Amazon link or trademark in any email. [2026-11-02](../DECISIONS.md#L21603) Since
  2026-11-06 (owner) the visitor-opened quick view carries the page's tagged Amazon
  link, never its price. [2026-11-06](../DECISIONS.md#L22848)
- **Amazon's own price on the sealed row (2026-11-05, owner):** the sealed page's
  Amazon row asks `/api/amazon/sealed/<slug>` (one Creators API search, CDN six
  hours, classifier-matched, 60–160% of the store median) and shows the price
  with its time for 24 hours; never stored, ranked, in alerts or the quick view;
  credentials in Vercel only. Off 2026-11-19 to 2026-12-07 (owner), on since (`AMAZON_LIVE_ON`). [2026-11-05](../DECISIONS.md#L22477)
- **Network-reported clicks (2026-12-02):** the networks' own click counts (EPN and Impact from their Reports APIs, Amazon from
  the daily Chrome read) sit beside earnings on `/admin/earnings`, in the growth report and in the digest, with conversion,
  earnings per click and a reconciliation against our tracked buy clicks. Counts only; read by the earnings-refresh cron and
  watched by the ops monitor's `network-clicks` entry. [2026-12-02](../DECISIONS.md)
- **Earnings dashboard, phone first (2026-12-22):** `/admin/earnings` opens on one short overview (today, 7 and 30 days, profit, the
  next checkpoint, late or failing reads); `?view=` sites, selling, clicks, visitors and setup hold the rest, and the data entry boxes
  ("Amazon figures" too) are under Setup. Checkpoint amounts live in a private row, never in the source. The chart is stacked by site
  or by source, and ranges switch in the browser from figures sent once (`lib/earnings/board.ts`); the header is sent before any read.
  Clicks and visitors are the same graph (`SplitCard.tsx`, `lib/earnings/traffic.ts`); `/admin/analytics` redirects to the Visitors view. [2026-12-22](../DECISIONS.md)
  Since 2026-12-27 the earnings graph opens **by source**, and `?view=profit` shows each day's profit: its earnings less the average
  daily cost of the last 30 days, every bill included (`lib/earnings/daily-profit.ts`, the one place that sum is made). [2026-12-27](../DECISIONS.md)
  Since 2027-01-02 the overview lists active subscriptions and domains (`lib/earnings/subscriptions.ts`): a subscription is a running repeating cost entry, never a second
  ledger, and `site:domains` warns before a site's domain lapses. [2027-01-02](../DECISIONS.md)
- **Earnings dashboard (2026-10-24):** `/admin/earnings` shows Stripe, TCGplayer
  (Impact API), eBay Partner Network (Performance by Day report), AdSense
  (Management API) and Mediavine (entered by hand) for today / 7 / 30 / 90 days /
  all time, each and combined, at the site's reference FX rates. Each source is
  guarded alone and shows "Not connected" until its server-only keys are set; the
  ops monitor flags a connected source that fails. [2026-10-24](../DECISIONS.md#L19394)
  The Monday digest carries the money too (7/30 days by source, eBay by site,
  costs and profit), filled in by the site so no amount reaches a public log.
  [2026-10-26](../DECISIONS.md#L19640)
  Costs sit under it with a profit row: Anthropic API usage automatic (Admin
  API cost report); Vercel Pro, any Claude plan and ads are entries (once /
  monthly / yearly, stop-and-replace on a plan change; no billing API exists for
  them). Vercel and Anthropic are entered from their invoices month by month;
  only the US$200 of ads is pre-filled. [2026-10-25](../DECISIONS.md#L19446)
  Vercel is automatic too once `VERCEL_BILLING_TOKEN` + `VERCEL_TEAM_ID` are set
  (billing API, per project, last 120 days, domains still by hand), and a "By site"
  table (also in the weekly growth report) shows each site's earnings minus its own
  Vercel project, the plan and other costs on a shared row. [2026-10-30](../DECISIONS.md#L20960)
  Paid ad tests have their own panel: ad visitors' affiliate clicks carry `fbad`
  in the sub-id (`lib/paid-visit.ts`), so earned is real sales; spend, clicks and
  visits are posted daily from Meta and Vercel; a rule says when to pause.
  [2026-11-14](../DECISIONS.md#L23889)
  The table also carries each site's all-time earned and net (since
  `EARNINGS_SINCE`) beside the range, with a footer total. [2026-11-03](../DECISIONS.md#L22103)
  Visits read a stored copy of each API source (`OpsSnapshot` `earnings:*`), refreshed every three hours by
  `/api/cron/earnings-refresh` and by Refresh; never back to fetching every API per visit. [2026-11-06](../DECISIONS.md#L22796)
  
  on the dashboard (replaces its range, split by site through the tracking IDs,
  shared IDs on their own row); no schedule: the dashboard hands out a Chrome
  prompt with each store's missing date range filled in, run whenever.
  [2026-11-03](../DECISIONS.md#L21971)
  Since 2026-11-06 nothing is downloaded or uploaded: the prompt has Claude in
  Chrome read each store's Daily trends and Tracking ID summary and type them
  into the dashboard's "Amazon figures" box (`/api/admin/earnings/amazon/entry`);
  per-ID totals are spread over the days by the days' totals, the rest shared.
  [2026-11-06](../DECISIONS.md#L22539)
  A growth line sits under the columns; eBay's Today shows its latest reported
  day, dated, because EPN has no same-day data. [2026-10-28](../DECISIONS.md#L20647)
  A forecast panel shows every month since the first earning (never cut at a new
  year) and projects this quarter and the next four month by month under three stated scenarios (−4%, +2%, +6% a month on
  the last 28 days' run rate, capped at 8%, times a monthly season), with the
  store sales each implies at 4.5% commission; never a fitted curve.
  [2026-11-01](../DECISIONS.md#L21309)
- **The Stores plan (2026-10-23, owner):** US$79.99/month (`STRIPE_STORE_PRICE_ID`,
  displayed amount `NEXT_PUBLIC_STORE_PLAN_AMOUNT`) for a retailer: the repricing
  report with "what buyers are searching for", a Verified mark with the store's own
  text on `/stores/<slug>`, and Premium for the buying account (via the existing
  `stampFromSubscription`). The owner links each paid plan to its tracked store at
  `/admin/store-partners`, which emails the report link; the report locks three days
  after the plan lapses. **Nothing a store pays for changes its place in any
  comparison** — never read the plan from a comparison or ranking. Checkout refuses a
  Stripe Price dearer than the page. Pilot partners keep free reports.
  [2026-10-23](../DECISIONS.md#L19079)
- **Store partner codes (2026-10-26, owner):** one list,
  `src/lib/store-partner-deals.ts`: a store's exclusive discount code (a chip beside
  its rows and on its store page, hidden 30 days after its last checkout test) and
  its affiliate app's commission parameter (added by `affiliateUrl`, so the row is a
  "Paid link"). The offer is `/stores/partners`. A label, never a position: rows stay
  sorted by item price, the price shown is before the code, and nothing that ranks
  reads the list. [2026-10-26](../DECISIONS.md#L19910)
- **Creator codes (2026-10-16, owner):** a creator applies at `/creators/apply`,
  the owner approves in `/admin/affiliates` (an `Affiliate` plus a Stripe
  promotion code on the shared 20%-off, forever coupon). Subscribers get 20% off
  through `/r/CODE`, `/premium?code=`, the code box on /premium (all set the
  `rc_aff` cookie checkout reads) or by typing it at Stripe. Checkout stamps
  `affiliateCode` on the session and subscription; the webhook records one
  referral per subscription and one 20% `AffiliateCommission` per paid invoice,
  after entitlement and never fatal. The intro coupon, when on, keeps the one
  discount slot. Paid out by hand ("Mark paid"). All four tables private.
  [2026-10-16](../DECISIONS.md#L17655)
- **Pay-per-click creators (2026-11-20, owner):** paid only per tracked buy click (default
  A$0.04, A$25 trial cap) or a creator code, A$300 a month in all; a creator's link
  (`utm_medium=creator`) tags their visitors' sub-ids `cr<handle6>`, and the "Paid creators"
  panel on /admin/earnings sets paid ("Creators" costs naming `[id]`) against real tagged sales;
  under 1.5x on day 21 is cut. [2026-11-20](../DECISIONS.md#L24883) Since 2026-11-26 it is open to any clipper
  on the same terms; the ledger credits owed oldest first up to A$300 a month and pauses new clippers at 90%.
  [2026-11-26](../DECISIONS.md#L26163)
- **One-off Premium passes for every non-subscriber, on RiftCompare and every shared-Premium sister (owner, 2026-12-11):**
  Day US$0.99, Week US$2.99, Month US$6.99, charged once, never renew, stack extend-only, a pass's end and countdown shown, no
  billing button (`lib/premium-pass.ts`); Founder Lifetime US$99 (100 seats) stays the arm-b test, 7 to 21 Dec 2026, read 4 Jan
  2027 ([2026-12-11](../DECISIONS.md#2026-12-11-one-off-premium-passes-for-everyone-and-no-trials-anywhere);
  [2026-11-26](../DECISIONS.md#2026-11-26--a-week-pass-and-a-founder-lifetime-as-a-test-on-the-sister-sites-premium-pages)).
- **A free Premium week for half of new accounts, as a test, 2 to 16 Dec 2026 only (owner, 2026-11-26):** arm by account
  id (`lib/premium-free-week.ts`), 7 days extend-only at creation (OAuth, emailed link, sister sign-in), hard-coded dates,
  no env; a free-week member may start the 14-day card trial early; read on /admin/premium, 6 Jan 2027. Outside the
  window, still no Premium on sign-up
  ([2026-11-26](../DECISIONS.md#2026-11-26--a-free-premium-week-for-half-of-new-accounts-as-a-test)).
- **A 3-day Premium pass, emailed per site to free accounts, 27 Nov to 1 Dec 2026 only (owner, 2026-11-27):** one email per
  verified non-paying account, in the name of the site it was made on (RiftCompare or a shared-Premium sister, never
  RiftCompare on a sister), listing that site's /premium features; a send grants 3 days extend-only (Counter `gp3:<id>`),
  batches per site by the dispatch-only `premium-gift-pass-send.yml`, sends stop 1 Dec 12:00 UTC; a holder may still subscribe
  ([2026-11-27](../DECISIONS.md#2026-11-27-a-3-day-premium-pass-emailed-per-site-to-free-accounts)).
- **A free 7-day trial since 2026-12-30 (owner: "Let's give people a 7-day trial ... $0 today"):** `PREMIUM_TRIAL_DAYS` is the constant 7 (`lib/trial-config.ts`), card required, one per person, Silver and Gold, monthly and yearly, on every site this account sells for; Diamond and passes have none. It ends the 2026-12-03 and 2026-12-11 "no trials" rules ([entry](../DECISIONS.md#2026-12-30-premium-a-page-that-opens-at-once-a-dashboard-anyone-can-see-and-a-7-day-trial-owner)).
- **Premium has no dialog (owner, 2026-12-30):** every Premium button, lock and menu word goes to `/premium`. A visitor with no session cookie gets the stored copy (`app/premium/plans`, `next.config.js`), which reads no session and no database ([entry](../DECISIONS.md#2026-12-30-premium-a-page-that-opens-at-once-a-dashboard-anyone-can-see-and-a-7-day-trial-owner)). The bullet below is the 5 Nov setup.
- **RiftCompare Premium at $4.99/mo or $39.99/yr with a free 14-day trial again (owner,
  2026-11-05: "use something that we used early on which had the best
  retention"; August's setup, 7 of 7 trials paid):** the
  paid plan is called Premium again in every user-facing string (it was Pro
  from 2026-10-26; identifiers, `/premium` and tier keys unchanged); nobody is moved up in Stripe, the $6.99
  subscribers move down at renewal. Trial: free, 14 days, card-gated, on both
  plans, one per account (`PREMIUM_TRIAL_DAYS` default 14; 3 from 11-03, 0 from 10-26)
  ([2026-11-05](../DECISIONS.md#2026-11-05--premium-goes-back-to-what-worked-in-august-499-a-month-14-days-free-and-its-name),
  [2026-11-03](../DECISIONS.md#a-3-day-free-trial-on-pro-2026-11-03)). Before it: $6.99/mo or $47.88/yr, Collectr's model
  ([2026-10-26](../DECISIONS.md#pro-collectrs-model-699-or-399-a-month-yearly--2026-10-26)). `FREE_LIMITS_ON = false`: free watchlist and portfolio
  are unlimited and no copy quotes a limit; free price history is 7 days (90 until 2026-12-30).
  `/premium` keeps Collectr's plan and page order for non-members, drawn in the site's own theme since 2026-11-02 (orange button, flat panels, one Free/Pro table; no gold or mock-ups) ([2026-11-02](../DECISIONS.md#the-pro-page-in-the-sites-own-theme)). The rating drive's
  centred pop-up is gone (2026-11-03, owner: visitors lost to "too many pop ups"):
  ONE uninvited interruption per visit, never on a visit's first page. A
  rate-the-site corner card (not a modal) asks after 4 pages and 3 minutes, or
  on return from a store tab from the second page of a visit, at most twice 30
  days apart, and is the one uninvited opinion ask
  ([2026-11-03](../DECISIONS.md#one-interruption-per-visit-never-on-arrival));
  OFF since 2026-12-22: no uninvited card at all, the giveaway corner card included ([2026-12-22](../DECISIONS.md#2026-12-22-nothing-uninvited-floats-over-the-page-any-more-owner-i-want-all-the-intrusive-stuff-removed)).
  Before that, while a giveaway is open its corner card shares that one slot (from a visit's second page, at most three times two
  days apart, never on the home page, giveaway, account or Premium pages, never after an entry), and the home page
  carries a small sign at the hero's top right since 2026-12-28 ([2026-11-22](../DECISIONS.md#2026-11-22-giveaway-on-the-home-page-and-one-corner-card); entries are points, one RiftCompare account for five sites' giveaways (Rift, Dex, MTG, YGO, OP), every two months, drawn from a public drand number, the winner claiming by a private address form ([2026-11-22](../DECISIONS.md#2026-11-22-giveaways-on-five-sites-by-points-drawn-in-public)); winners are announced in a public Winners spotlight by the name they chose, claim by a private form that also confirms their email, get reminders at 7 and 2 days, and a prize unclaimed after 14 days is redrawn automatically (twice at most), and the next round opens the second the last closes ([2026-12-03](../DECISIONS.md#2026-12-03-giveaway-winners-in-the-spotlight-a-contact-and-fallback-system-and-the-next-round-straight-away)); from the rounds after December 2026 a check-in compounds (1, 2, 3 ... up to 10 a day, a missed day starts again), and one shared-account Member rewards balance (streak + contribution points, spent only on a day of Premium a week, never for payers, never touching tickets) sits on the profile page, with one slim row on the home page, no prompt ([2026-11-26](../DECISIONS.md#2026-11-26-compounding-daily-streaks-and-member-rewards));
  a tapped star counts even when the form is closed unsent ([2026-10-28](../DECISIONS.md#L20608)); one rating-and-review form everywhere (corner card,
  footer panel, a "Rate us" row at the end of every page except the home pages (2026-11-13), /feedback), reviews
  shown unless unticked, still admin-approved ([2026-10-27](../DECISIONS.md#L20240)); no floating button ([2026-10-27](../DECISIONS.md#L20201)); the Premium page shows the
  real average with its count and the approved reviews, never in JSON-LD; the home pages show neither
  ([2026-12-26](../DECISIONS.md#2026-12-26-no-star-rating-on-the-home-page-owner)).
  [2026-10-26](../DECISIONS.md#L19772)
- **Instagram post bonus (+500 giveaway points):** follow, like and tag a friend with your username on the round's post (`igPost`), once; comments read weekly,
  likes and follows looked at by eye ([2027-01-02](../DECISIONS.md#2027-01-02-500-tickets-for-the-steps-on-the-lee-sin-instagram-post)).
- **eBay purchase bonus (50 giveaway points):** built, off for members until eBay approves it in writing; on only for eBay's
  reviewer at /giveaway/review ([2026-12-22](../DECISIONS.md#2026-12-22-the-ebay-purchase-bonus-is-built-and-off-until-ebay-approves-it)). TCGplayer and Amazon purchases are never rewarded.
- **Member rewards and invites:** daily check-ins compound (1, 2, 3 … up to 10 a day; a missed Sydney day starts at 1) from the
  giveaway rounds after December 2026, which stay flat at 5 ([2026-11-26](../DECISIONS.md#2026-11-26--compounding-daily-streaks-and-member-rewards)).
  One points balance on the shared account; the only reward is 1 day of Premium for 28 points (seven check-ins in a row), one a Sydney
  week, never for a paying subscriber, and no points for buying or for pressing an eBay, Amazon or TCGplayer link
  ([2026-12-30](../DECISIONS.md#2026-12-30-a-free-day-of-premium-for-coming-back-owner)). While the day is on, and for the rest of that week, the row offers the paid plan through checkout's own rules, and a
  padlocked chart range starts the free trial in one press ([2027-01-02](../DECISIONS.md#2027-01-02-the-free-day-leads-to-a-plan-and-a-padlock-is-one-press-from-the-free-trial)). Invites: points only (since 2026-12-05: no Premium week for either side), the inviter 100 points once the friend has
  confirmed and checked in on 3 days, 10 friends a month ([2026-11-29](../DECISIONS.md#2026-11-29-member-invites-in-member-rewards-dex-compare-first); [2026-12-05](../DECISIONS.md#2026-12-05-referrals-earn-member-points-not-premium)).
- **Every sister site's ratings and reviews live here (2026-11-03):** the same
  corner card on each sister site posts to `/api/site-reviews`; stars count in
  that site's public score at once, written reviews wait for `/admin/reviews`
  (one queue, every site), and each site reads its score from
  `/api/site-reviews/<site>` (CDN six hours). `Feedback.site` keeps
  RiftCompare's own reads to its own rows.
  [2026-11-03](../DECISIONS.md#every-sites-reviews-approved-in-one-queue)
- **Store thumbs up / down, one tally for every site (2026-11-06):** every
  site's store rows carry the same tiny thumbs (`components/StoreVote.tsx`,
  one file copied to each site), keyed by the store's host without "www.";
  votes go to `/api/store-votes` here (`StoreVote` table, one per browser per
  store, three browsers per network per store, hashes only) and one public
  tally comes back (CDN six hours). "Trusted" from 3 thumbs up and 80%.
  Votes never order prices, hide a store or decide "cheapest"; Cardmarket and
  affiliate hosts get none. eBay and Amazon rows get thumbs like a
  store row, one tally per domain (`marketKey`), since [2026-11-06](../DECISIONS.md#2026-11-06--ebay-and-amazon-rows-are-full-price-rows-on-top-outlined);
  TCGplayer rows too, one tally `tcgplayer.com`, since [2026-12-03](../DECISIONS.md#2026-12-03-tcgplayer-rows-get-thumbs-too).
  [2026-11-06](../DECISIONS.md#store-thumbs-up-and-down-one-tally-for-every-site)
- **One paid plan again (2026-10-23, supersedes the trial and tier bullets
  below):** Premium $9.99/mo or $79.99/yr with a free 30-day card-gated trial;
  existing $4.99/$39.99 subscribers are grandfathered by not migrating them.
  Plus is off sale (`PLUS_ON_SALE = false`) but its Price ids stay set so Plus
  members are still recognised and billed at their Plus price; while it is off
  sale they get everything in Premium (`effectiveTier` reads billed Plus as
  Premium, read-time only; billing still resolves tier from the Price).
  Stores plan $79.99/mo for retailers.
  [2026-10-23](../DECISIONS.md#L19127), [2026-10-23](../DECISIONS.md#L19306)
- **/premium is one plan table and one comparison (2026-10-25, replaces the
  10-23 proof page):** headline, then `PremiumPlanTable` (Annual, lit and
  "Best value", and Monthly, each with its own button; the trial said once, in
  the button's small print), one terms line, a collapsed creator-code box, then
  Free vs Premium. No hero button, proof, teaser, demo, example alert, sticky bar
  or FAQ (and so no FAQPage). Every number from `lib/site.ts`.
  `PREMIUM_COPY_VERSION` `one-table-2026-10-25`. [2026-10-25](../DECISIONS.md#L19587)
- **Free 14-day trial (2026-10-12; replaces the $1 first month below):**
  `PREMIUM_TRIAL_DAYS` 14 and `PREMIUM_TRIAL_FEE_CENTS` 0 by default, card
  required, prices unchanged. Leave price, trial and pitch alone until two
  14-day cohorts have matured (late November). Since 2026-11-21 `/admin/premium-offer` is the one
  Premium email page: the showcase email (live Deal Finder snippet, feature list, Premium at its own
  prices, no trial, no affiliate links) to every non-paying account, newest first, plus the win-back console.
  [2026-11-21](../DECISIONS.md#2026-11-21-one-premium-email-page-the-showcase-email-with-a-live-deal-finder-snippet-newest-members-first)
  At most `PREMIUM_OFFER_CAP` (600) accounts ever get the December 2026 edition; which campaigns may send is the "Marketing mail is back" bullet above. [2026-11-22](../DECISIONS.md#2026-11-22-the-premium-email-is-the-one-marketing-send-turned-back-on)
  [2026-11-22](../DECISIONS.md#2026-11-22-the-watchlist-recap-is-let-through-the-owner-said-yes) `/premium/welcome` leads with
  watching a card until the account has one. [2026-10-12](../DECISIONS.md#L16934)
- **Superseded 2026-10-12, kept for its mechanics: the $1 first month, no intro (2026-09-30, owner: "Can we do $1 free trial for both
  pro and premium please? And the trial is for the first month?"):** a PAID trial on
  Stripe's own trial. A first-timer of either tier and either interval pays **$1 at
  checkout** for the first **30 days**, then the plan price (Plus $2.99/mo or
  $23.99/yr, Premium $4.99/mo or $39.99/yr) starts unless they cancel first; one per
  account and per card. New subscribers only: `trialOfferedTo` refuses anyone who
  has paid before (owner: "Lapsed payers should not be offered"); no refunds beyond the
  automatic one for a reused card (owner: "No refunds"). Checkout is the recurring line first plus an inline one-time
  fee line and `trial_period_days` (`lib/checkout-params.ts`, pure, tested); no new
  Stripe Price. `PREMIUM_TRIAL_DAYS` defaults to 30 (**`0` is the kill switch**, with a
  redeploy; a leftover value in Vercel overrides the default, so remove it) and
  `PREMIUM_TRIAL_FEE_CENTS` to 100 (`lib/trial-config.ts`; 0 = a free trial, and every
  copy helper then says "free"). **It is never called free or "$0 today" while the fee
  is above zero**: "First 30 days for $1, then $2.99/mo", "Start 30 days for $1". Shown
  only where the viewer would get it (signed out, or no `trialStartedAt`). The webhook
  recognises a trial from the SUBSCRIPTION (`trialing` / `trial_end`), never from
  `amount_total` or `payment_status` (a $1 trial is "paid", 100); `premiumUntil` runs to
  day 30, extend-only, so cancelling in the trial keeps access to day 30; a trial refused
  for a reused card refunds its $1. The reminder cron, Keep, the account card and the
  emails all read the subscription (its `trialFeeCents` metadata says what was paid) and
  never say "free" for a paid trial. The half-price intro is still off
  (`introOfferEnabled()` opt-in, `NEXT_PUBLIC_PREMIUM_INTRO_OFFER=1`) and the 3-day
  trial plus half-price months of 09-24 stay superseded. `trial-cancel-report` counts the
  cancel click, split free vs $1; `funnel-report`'s "canc" counts only ended
  subscriptions. Compare cohorts by `PREMIUM_COPY_VERSION` (`trial-2026-09-30` from
  this change, `nudges-2026-09-29` before it). Open for the owner: the refund policy for
  the $1 (none invented; /terms keeps only "non-refundable except where required by
  law"), and a lapsed payer with no `trialStartedAt` being offered it again.
  [2026-09-30](../DECISIONS.md#L15595), [2026-09-26](../DECISIONS.md#L14680),
  [2026-09-24](../DECISIONS.md#L12120), [2026-09-24](../DECISIONS.md#L12215),
  [2026-09-23](../DECISIONS.md#L10924), [2026-09-25](../DECISIONS.md#L12842)
- **Tiers (lineup of 2026-09-25, prices of 2026-09-26; a $1 first month from
  2026-09-30, above):** Plus, $2.99/mo or
  $23.99/yr, is
  has the full Deal Finder (with "Only my cards") and Rising
  Cards lists, no watchlist or portfolio limit (so a whole set fits in the set
  tracker), and target-price alerts on up to `PLUS_TARGET_ALERT_LIMIT`
  (25) cards and sealed watches on up to `SEALED_WATCH_LIMIT_PLUS` (10)
  products, checked about every six hours (2026-09-29). Premium, $4.99/mo or
  $39.99/yr, adds unlimited targets and sealed watches, the deck price watch
  (up to `DECK_WATCH_LIMIT`, 10, saved lists), unlimited Best Basket
  store-by-store plans (for a pasted list, deck, watchlist, binder or a set's
  missing cards, and behind the portfolio's replacement cost) at the minimum
  condition the member sets (below Premium, free and Plus alike:
  `FREE_PLANS_PER_MONTH`, 3, plans a UTC month, counted server-side on reveal in
  `BasketPlanUsage`, [2026-10-22](../DECISIONS.md#L18884); Best Basket is
  the first Premium row on /premium), bulk pricing past a deck (/deck prices
  `FREE_BULK_LINES`, 60, card lines below Premium and `DECK_LINE_CAP`, 200, for
  Premium; `limit:bulk`, [2026-10-25](../DECISIONS.md#L19614)), and
  **Demand Finder**
  (`/tools/demand`, `isPremium(user, "premium")`: top 25 most searched and
  most viewed, 7 or 30 days). Below Premium, Plus included, Demand Finder
  shows only the free /movers strip's top 10 most searched this week
  (`FREE_DEMAND_ROWS`, `tests/demand-finder.test.ts`); it is described as "what
  people are searching for" and sits low on /premium, never as "what to buy
  before it spikes". **The persona line (2026-09-29): Plus tells you what to
  buy and when; Premium tells you which stores to buy it from and what it
  costs delivered.** The set tracker is FREE within the 50-card portfolio (the
  tick, the missing list and the cost to finish are never metered; card 51 is
  the Plus step), so /premium's hero is "Know what you're missing. Buy it for
  less." and its "What you get" list starts with what is free. Any signed-in
  account gets its own Best Basket total and the replacement-cost total;
  in Best Basket "binder" means replacement cost, never gaps (narrowed
  2026-09-29: what a binder is missing from a set is answered by the free set
  checklist, below). Value Finder, Rising Sealed,
  the Condition Calculator and the Bulk Pricer are gone, each 301'd to the
  free page carrying its useful part (`tests/lineup-removals.test.ts`).
  The owner chose the cut knowing the 09-08 read had $4.99 converting worse
  than $9.99. Existing subscribers are moved DOWN in Stripe from their next
  renewal, and only after the new Prices and legacy ids are live. A
  subscription with an `rc-intro-*` coupon moves at the first renewal after
  the coupon ends. The intro, if re-armed, is an amount-off coupon created by
  `ensureIntroCoupon`; its display and charge share `introAmountOffCents`, and
  it is quoted only where `introEligibleFor` says checkout will give it. A
  tier switch keeps exactly the discounted renewals left
  (`introRenewalsRemaining`).
  [2026-09-11](../DECISIONS.md#L4428), [2026-09-24](../DECISIONS.md#L12120),
  [2026-09-25](../DECISIONS.md#L12322), [2026-09-25](../DECISIONS.md#L12842),
  [2026-09-25](../DECISIONS.md#L13067), [2026-09-26](../DECISIONS.md#L14680),
  [2026-09-29 personas](../DECISIONS.md#L15447), [2026-09-30](../DECISIONS.md#L15595)
- **Gates:** `isPremium(user)` defaults to the Plus minimum; ads read
  `adFree` (any paid tier). Tier comes from the Stripe price (`tierFromPriceId`):
  an unknown price is Premium, so every retired Plus Price must be listed in
  `STRIPE_PLUS_LEGACY_PRICE_IDS` (`STRIPE_PREMIUM_LEGACY_PRICE_IDS` is only
  for reporting), and the maintenance steps that read tiers get those
  secrets. A `premiumTierFloor` only raises a paid tier, never grants one.
  While `PLUS_ON_SALE` is false, `effectiveTier` reads billed Plus as Premium,
  so every Plus-only limit on this page (25 targets, 10 sealed watches, 100
  searches, no deck watch…) currently applies to nobody
  ([2026-10-23](../DECISIONS.md#L19306)). Never reuse a Price across tiers: the new Premium amounts equal the old Plus
  ones, so they are new Prices. **No tier is ad-free (owner, 2026-12-01):** `/api/me` publishes `adFree: false`, so Plus and Premium members see every ad, and the `rc_adfree` hint is cleared on load; the plumbing stays so one flag can change it. **Set
  `AD_STRATEGY=manual`, or verify anchor/vignette ads stay off on a Plus
  account, before AdSense Auto ads go on.** [2026-09-11](../DECISIONS.md#L4774),
  [2026-09-14](../DECISIONS.md#L6038), [2026-09-25](../DECISIONS.md#L12842)
- **Copy:** members see their real tier; marketing says "Premium", except
  that a Plus-level wall sells Plus (`<PremiumButton tier="plus">`) and every
  surface describing Plus names its real features (never "ad-free"); never link a member to a wall. The pitch is "Never overpay for a Riftbound card", with
  no flipper or "ahead of the market" language. No fake scarcity,
  countdowns, invented numbers, savings totals or testimonials; the one
  saving figure allowed is Best Basket's, the viewer's own list's computed
  saving, from one whole unit of its currency (`lib/basket-saving.ts`). Rising
  Cards is a screen, not a prediction. The persona pass adds: no P&L or "worth"
  in the set view, "cost to finish" is always "the cheapest listing today,
  before postage", Radiance is "N revealed" and never a denominator, sealed is
  "about every six hours" and never "instant", and the binder's since-you-bought
  panel gives no "beating the market" verdict. No "lock in before the price goes
  up": since the 09-26 cut, the lock-in banner, dialog lines and FAQ render only while a real, higher price is announced
  (`NEXT_PUBLIC_PREMIUM_NEXT_PRICE_AMOUNT`, which defaults to today's price);
  the steady state says "cancel anytime". The terms still promise a
  subscriber's price never rises while they stay subscribed: existing
  subscribers may be moved onto a lower Price, never a higher one.
  [2026-09-11](../DECISIONS.md#L4642), [2026-09-14](../DECISIONS.md#L5971),
  [2026-09-10](../DECISIONS.md#L3990), [2026-09-22](../DECISIONS.md#L10328),
  [2026-09-25](../DECISIONS.md#L12842), [2026-09-26](../DECISIONS.md#L14292), [2026-09-26](../DECISIONS.md#L14680),
  [2026-09-28](../DECISIONS.md#L14549), [2026-09-29 personas](../DECISIONS.md#L15447)
- **Free limits (2026-09-28, owner: "charge for the features people use every
  week"):** a free account watches up to 10 distinct cards and keeps up to 50
  in its portfolio (`lib/free-limits.ts`, the one source for every route and
  every quoted number); any paid tier is unlimited; price comparison (card,
  set, champion and store pages) stays free with no limit. Search no longer
  does: see the search allowance below ([2026-10-09](../DECISIONS.md#L16846)). Nobody loses anything: only a NEW card is refused while
  at or over the limit, and existing watches, portfolio cards, copies, edits
  and removals keep working, lapsed subscribers included. Every create route
  enforces it (`402 code:"free_limit"`), the anonymous email-only door
  included (counted per canonical inbox, so a `+tag` alias of an address
  that already watches ten is at the limit too), and the import adds up to
  the allowance and reports the rest.
  [2026-09-28](../DECISIONS.md#L14549)
- **Watcher prompts (2026-12-03):** in the page, signed-out only, never a popup: card page (heart, `CardConversionCta`, `inline_card`, `BuyFollowUp`), `/sets/[set]` (`inline_set`), sealed page (watch form + `SealedBuyFollowUp` after a buy click). The funnel (accounts → watched by day 7 → back) is `/admin/accounts` ([entry](../DECISIONS.md#2026-12-03-turn-visitors-into-watchers-watch-funnel-set-prompt-sealed-after-buy)).
- **Free accounts get one alert (2026-10-23, owner: "One free alert is the
  strongest hook"):** a free signed-in account (a lapsed one included) sets
  ONE target price on a card and keeps ONE sealed watch
  (`FREE_TARGET_ALERT_LIMIT`, `FREE_SEALED_WATCH_LIMIT`; `targetAlertLimit(null)`
  and `sealedWatchLimit(null)` are 1). Past it the routes answer `402
  code:"free_alert_limit"` and the field / heart show the `gate:target-limit` /
  `gate:sealed-watch` PremiumButton; never before. The oldest one is live
  (`honouredTargetIds`; the sealed run's per-owner ceiling). A free card target
  is checked by the daily "all" run, not the paid runs; the sealed run reads
  every owner's watches, capped. Signed out, a card is watched by email from
  the pop-up (since August) and, since 2026-11-06, a sealed product from the
  product page's inline "Email me" form (`SealedWatch.userId` null, one live
  watch per address, adopted at sign-in by `claimAlertsForUser`).
  [2026-10-23](../DECISIONS.md#L19200),
  [2026-11-06](../DECISIONS.md#sealed-watches-without-an-account-the-sealed-pages-email-me-form)
- **Search is unlimited for everyone (2026-10-15, owner: "completely remove the search limit"):** the meter below is dormant; it runs only with `SEARCH_CAPS=on`, and no pricing surface mentions searches. [2026-10-15](../DECISIONS.md#L17561)
  **Was — search allowance (2026-10-09, owner: "make it 10 / 30 / 100 / unlimited", now 25 / 100 / 500;
  reverses "search is unmetered"):** signed out 10 searches a UTC day, a free
  account 30, Plus 100, Premium unlimited (`lib/search-quota.ts`). A search is a
  distinct query: typing "ak" → "akali" is one, paging and filters are free,
  the store tools send `scope=tool` and crawlers are never metered. The count is
  a signed httpOnly cookie (`rc_sq`), no database write; `/api/search` counts,
  `/browse` only refuses and counts through `/api/search/quota`. At the limit,
  `SearchLimitPanel` (`limit:search`) offers the next tier. The earlier 10 / 100 /
  unlimited ladder lost pages per visitor 3.86 → 2.75 and ~40% of `buy_click` in
  a day; **`SEARCH_CAPS=off` plus a redeploy is the kill switch**, so watch those
  two numbers. `PREMIUM_COPY_VERSION` `search-caps-2026-10-09`.
  `tests/search-limits.test.ts`. [2026-10-09](../DECISIONS.md#L16846)
  **Kept after its first week:** views per session fell 4.12 → 2.76 again, but
  `buy_click` per 100 sessions rose 35.2 → 50.8 (GA4). Measure with the
  `impact-report` task. Mobile vignette ads are off in AdSense (owner, 10-14).
  [2026-10-14](../DECISIONS.md#L17002)
  **Loosened 2026-10-15 (owner: "be more generous") to 25 signed out / 100 free /
  500 Plus / unlimited Premium**; the numbers above are the first week's.
  [2026-10-15](../DECISIONS.md#L17125)
- **Paid history, graded tracking, auction alerts (2026-10-09):** free sees a
  card's last 7 days (`FREE_HISTORY_DAYS`, 1D and 7D, 7D first, since
  [2026-12-30](../DECISIONS.md#2026-12-30--price-charts-1-and-7-days-free-the-full-history-is-premium-owner); a longer range opens a Premium line in place); Plus and Premium see the whole
  series and a CSV (`/history/full`, `/history.csv`, `private, no-store`). It is
  a convenience gate: the series stays public in `data/price-history/` and the
  v1 API is uncapped. Plus also gets graded history per grade (a public day file
  in `data/price-history/graded/` from every import, no new eBay calls) and
  graded watches (`GradedWatch`, the paid route's fourth pass, material new low,
  once a day). Premium gets auction alerts: one email per sweep when a watched
  card has an auction in their market ending within 24 h, each auction once
  (`AuctionAlertSent`), matched by TITLE with the eBay pass's identity rules
  (`/api/cron/auction-alerts` after `refresh-auctions.yml`). Both share the alert
  budget and pauses. `tests/premium-features.test.ts`. [2026-10-09](../DECISIONS.md#L16846)
- **Watches that run for you (2026-09-29, owner: "make premium more
  attractive", "marketed better and highly accessible to new users"):** the
  paid tiers watch prices after every import and email when something is
  worth acting on. **Sealed watches** (free: one, since 2026-10-23, above;
  Plus up to `SEALED_WATCH_LIMIT_PLUS`, 10; Premium unlimited, ceiling `SEALED_WATCH_HARD_CAP` 200;
  `lib/sealed-watch.ts`): a restock after ≥5h sold out at every fresh real
  store (the clock starts when the member starts watching), at or under RRP
  (`lib/msrp.ts`), the member's target, or a material drop — real stores only,
  never eBay and never TCGplayer's market-price row, a restock at most once
  per 6h and the rest once per 24h per watch. **Checked about every six
  hours** (`SEALED_CHECK_CADENCE`, never "instant" or "first in line"; "a
  Discord stock bot may be faster"): the 07:00 and 19:00 paid runs read
  `getSealedGroups` directly (busted first, `?fresh=1`, when the page purge was
  skipped), and the schedule-only `sealed-refresh.yml` (01:00 and 13:00 UTC,
  every shop and TCGplayer but never eBay, then a snapshot and a release
  since 2027-01-01, NO revalidate step and no CONTENT_TAG bust) calls
  `/api/cron/price-alerts/sealed`, which runs only the sealed pass on an
  uncached read (`lib/sealed-alert-read.ts`). Every sealed email states the
  listing's checked time in bold. **Deck price watch**
  (Premium, up to `DECK_WATCH_LIMIT`, 10; `lib/deck-watch.ts`): a saved list
  re-priced delivered with Best Basket's own resolver, listing read, optimiser
  and measured postage for the saved delivery; emails at the target (news per
  the 30-day watermark, 5% further) or on a ≥5%/≥one-unit drop, only when the
  plan covers every copy; "Watch this list" is offered only for a result
  priced without "skip copies I own". Both run in the paid cron after the
  sealed import, as separate passes that fail alone, under the shared
  `ALERT_DAILY_BUDGET` (`lib/alert-budget.ts` counts all three tables) and one
  `PAID_SEND_CAP` across the card, deck and sealed passes, at most
  `WATCH_EMAILS_PER_ADDRESS` (3) emails to one address per pass; lapsed owners
  keep rows, get nothing, and can still see, snooze and stop them; one-tap
  stop/snooze tokens carry a kind (`lib/alert-actions.ts`, v1 card tokens stay
  valid) and a watch email's List-Unsubscribe stops that watch. Manage on
  /watching ("Sealed", "Decks"). A "use client" file never imports a server
  module (`lib/deck-watch-pure.ts` is the client-safe half;
  `tests/client-imports.test.ts`). [2026-09-29](../DECISIONS.md#L15178),
  [2026-09-29 review](../DECISIONS.md#L15224),
  [2026-09-29 six-hourly sealed check](../DECISIONS.md#L15423)
- **Minimum condition (2026-09-29, Premium):** Best Basket, Buy this list and
  the deck price watch may be limited to NM only or LP or better
  (`lib/basket-condition.ts`; grades are `conditionRank`, unstated = NM). The
  filter runs INSIDE `loadStoreListings` before the per-(card, store)
  reduction (`minRank`, default `any`, so every other caller is unchanged), in
  memory, on the same single read. A card with nothing at the floor is "not
  covered", never filled with a played copy. Premium only on the server; a new
  session and a new deck watch start on LP or better, the last choice is
  remembered (`User.basketPrefs`), and `DeckWatch.minCondition` null = any, so
  old watches keep their baselines; changing a floor re-baselines. Every free
  total says "Includes N played copies" when it does (an honesty line, not an
  entitlement). "Any printing" waits until after Radiance.
  [2026-09-29](../DECISIONS.md#L15513)
- **Set tracker (2026-09-29, free within the 50-card portfolio; Plus's "no
  limit" lets a whole set fit):** what a binder is missing from a set and the
  cheapest listing for each card, on `/portfolio/sets` and
  `/portfolio/sets/[set]` (noindex, per-request, no `searchParams`, no
  `notFound()`: a `loading.tsx` sits above `/portfolio`). The rules are pure in
  `lib/set-scope.ts`: "Base set" is the numbered run (no promo, alt-art,
  overnumbered, Signature or Crystal Rose), "Every printing we track" adds
  those but never promos, tokens are in neither, one copy of any finish or
  condition is owned, and counts say "printings we track", never a typed-in
  total. The price is `lib/set-checklist.ts`'s own read of real-store
  `RetailerPrice` rows (in stock, market, no `ebay*`, no fallback or derived
  rows), NEVER `Card.lowestPriceCents*`, which is stores + eBay; an eBay-only
  card is counted in neither total; the footer is "Cheapest listing per card,
  before postage. Best Basket prices delivery." Its cache key is
  `['set-checklist', code, country]`, 3600s, `CONTENT_TAG`, with no nested
  loader; owned copies are one user-scoped groupBy
  (`GET /api/collection/owned?set=CODE`, no-store). `/sets/[set]` reads neither
  cookies nor the user (nor, since 2026-11-05, the market: one CDN copy per
  URL): a released set's ticks are a client overlay portalled into the tiles
  and price guide rows, so the page's HTML is unchanged and its memo is shared. The tick is `POST /api/collection`, so card 51 opens the
  `limit:portfolio` panel inline ("Nobody loses cards they already have").
  Radiance shows "N cards revealed so far" with no denominator, percentage,
  bar or cost until it releases (its total is unsettled). The printing-aware
  CSV import (`lib/collection-csv.ts`: set, collector number, finish,
  condition, quantity; skipped lines listed with reasons) is free and stays
  free. No P&L, "worth", prediction or urgency wording in the set view. Phase
  2, after Radiance: opt-in "looking for these" on `/c/[token]`.
  [2026-09-29](../DECISIONS.md#L15366)
- **Finish this set (2026-09-29, Premium):** Best Basket's fourth source,
  `source: "set"` ("Finish a set", and "Plan the purchase" under the missing
  list on `/portfolio/sets/[set]`): the cards the account is MISSING from one
  released set, one copy each, from `getSetChecklist` (called directly, never
  wrapped) minus one user-scoped `ownedBySet` read (NOT `loadOwnedQty`, which
  reads 400 rows and would call an owned card missing); pure rule in
  `lib/set-gap.ts`. Skip-owned is locked on. **One plan is at most
  `SET_GAP_CHUNK` (the 200-line cap) cards**, cheapest first with stable
  ties; a bigger gap is a chunk with "Your 200 cheapest missing cards. N more not
  included." and a "Plan the next 200" step (a cursor, `after`, not a rank),
  never silently partial.
  A card no real store has in stock is listed apart ("not stocked in {place}",
  named for Premium, counted for everyone), never dropped; a card dearer than
  the member's own ceiling is counted; non-foil listings; the minimum condition
  applies (ranking and the ceiling use the price the plan pays: the floor, at
  the stores that post to the buyer; a card only a postage-less store or only
  a played copy has is counted apart, never chunked). The
  tier is the existing gate: any account keeps `basketPreview` and Best
  Basket's own saving on its own list plus `setGap` COUNTS (no store, line, link
  or card name; `setGapFields`), store names, lines and URLs are Premium's, no
  other saving figure anywhere. Radiance answers 400 "N revealed cards have no
  store listing yet" until it releases (no denominator). Table cell "Same 3 plans" /
  "Unlimited" since 2026-10-22 (the monthly free plans are shared with Best
  Basket).
  [2026-09-29](../DECISIONS.md#L15397)
- **Every paid feature is discoverable where it lives, inline, never a
  popup:** `DiscoveryTip` (`tip:*` surfaces) is one dismissable sentence for
  signed-in non-members only, on /sealed, a non-Premium Best Basket result and
  /watching's "What you can watch" block (the sealed quick view's watch button
  sells Plus itself, no second line in an overlay); the deck
  watch form and the sealed heart are the ordinary `PremiumButton` gates
  (`gate:deck-watch`, `gate:sealed-watch`) below the tier. /premium (2026-10-17's "70% simpler", revised
  2026-10-22): H1, a market-specific subline (US leads with alerts, elsewhere
  with Best Basket), the Annual / Monthly toggle (annual default, per-month
  equivalents, "Save 33%"), two plan cards (price, tagline, four bullets from
  `lib/premium-plan-copy.ts`, trial line, button; Premium badged "Most
  features"), a "Not ready to add a card?" line (feedback week, referral days),
  then `PremiumTicks`: sixteen rows whose cells are `TIER_COMPARISON`'s real
  limits, not ticks (`tests/premium-ticks.test.ts`), header prices following the
  toggle and the picked plan's column lit; then the creator code and the FAQ. No
  footer ad pair on /premium (`SALES_ROUTES`); `/pricing` 301s here.
  [2026-10-22](../DECISIONS.md#L18914) No "What you get",
  no missing-grid, no proof line, no second copy of the trial terms, no persona
  sections, CTA band or sticky bar (`tests/premium-plans-first.test.ts`).
  Superseded for Premium-only by the one-table page (2026-10-25, above); this
  layout renders only while Plus is on sale. [2026-10-17](../DECISIONS.md#L18460), [2026-09-29 plans first](../DECISIONS.md#L15538)
- **Upgrade intent is measured with two Vercel events, no click table:**
  `upgrade_dialog_open` (dialog opens; inline gate/limit prompts once per surface
  per tab) and `upgrade_cta_click` (click through to checkout), with feature,
  tier_required, market, signed_in (+ plan, billing_period); never personal data.
  [2026-10-22](../DECISIONS.md#L18945)
- **Upgrade prompts live where a limit is hit, and in the header (header since 10-15):**
  the at-the-limit panel (`limit:watchlist`, `limit:portfolio`), Best
  Basket's preview (`limit:basket`, leading with the list's own saving) and
  the tool walls — the header's Pricing callout (`PricingNudge`) and the
  monthly→annual corner card (`AnnualSwitchNudge`) are GONE since 11-03 (owner:
  no Pro or sign-up sliders; the rating card is the only uninvited prompt, beside an open giveaway's card since 11-22)
  ([2026-11-03](../DECISIONS.md#the-trial-on-the-pro-page-and-no-pro-or-sign-up-sliders-at-all-2026-11-03));
  the corner `PremiumSlideIn` is gone — and a tick on a set page (the same
  `limit:portfolio` panel, reworded for a set). The header carries the shiny
  `GetPremiumLink` since 2026-10-15 (see "Gold marks Premium"); the account
  menu stays a plain "Pricing" link (the rail went on 2026-11-13). [2026-10-15](../DECISIONS.md#L17561) [2026-09-28](../DECISIONS.md#L14549),
  [2026-09-29](../DECISIONS.md#L15178)
- **Sign-in (2026-11-06):** Google, Discord, or a one-time link emailed to any
  address (passwordless; no passwords, no forgot-password); a paid guest checkout
  emails that link at once. [2026-11-06](../DECISIONS.md#L22711)
- **Checkout:** every buy button goes to `/premium/start` (sign-in first when
  signed out; OAuth only). `/premium` defaults to ANNUAL (per-month equivalent
  headlined, since 2026-10-22, [2026-10-22](../DECISIONS.md#L18914); the dialog stays
  monthly) and never headlines `$0`. [2026-09-13](../DECISIONS.md#L5890),
  [2026-09-14](../DECISIONS.md#L6038)
  Stripe Checkout asks for Adaptive Pricing (the buyer pays in their own
  currency) and retries without it if Stripe refuses; the pay-button note stays
  in US dollars and says so. `payment-failures-report` (maintenance) shows why
  Stripe refused a charge. [2026-10-12](../DECISIONS.md#L16892)
- **Growth levers (2026-10-16):** Radiance posts and set pages
  lead with "Follow Radiance's chase cards" (one OAuth click = an account
  already watching 8 cards, `radiance_watch`); the pull tracker
  (`/tools/pull-tracker/<set>`, `pull_tracker`) shares results by a link that
  carries the pulls, no database row. The owner's outreach list is
  `docs/GROWTH-PLAYBOOK-2026-10.md`. [2026-10-16](../DECISIONS.md#L18158)
- **Radiance leads (2026-10-17):** `featuredSet()` (upcoming set from its
  `newFrom`, else newest released) drives eBay Picks (the homepage strip's chase tab went
  2026-11-20: "Most popular" leads). `singlesLive()` (released, or past `newFrom`) gates every card-price
  surface on `/sets/<slug>` and its gallery; sealed copy keeps
  `isPreorderSetCode()`. Signatures (`*`) are in no official feed: add them to
  `prisma/manual-cards.json` with their own `externalId`.
  [2026-10-17](../DECISIONS.md#L18273)
- **Legacy is coming soon (2026-10-25):** LGC is `comingSoon` with
  `releasedOn` 2027-01-29 and Riot's 239 numbered cards as `totalCards`. The 93 Showcase
  cards come on top (332 printings), as with every set; until 2026-12-22 our pages counted them
  inside the 239. It has no `newFrom`. Since 2026-11-01 it is
  `hubReady` (LegacyHub, facts in `lib/sets/legacy.ts`), so /sets/legacy is
  indexed with zero cards, and `previewFrom` 2026-12-13 keeps the nav and
  homepage off its empty gallery until previews start (`hasSetGallery`).
  Every legacy-tagged post carries `LegacyPreorderCta` until release, naming no store (2026-12-30); on an
  article its top block is the box's first price rows (2026-12-31), and so do the Legacy card gallery and, for
  the set being opened, the pack opener ([2027-01-01](../DECISIONS.md#2027-01-01-booster-box-rows-on-the-legacy-gallery-and-the-pack-opener-owner)). Every Legacy page also
  has the case, box, Vault Bundle and decks with eBay and TCGplayer buttons (`PreorderShelf`, [2027-01-01](../DECISIONS.md#2027-01-01-legacys-pre-orders-on-ebay-and-tcgplayer-on-every-legacy-page-owner)). Proving
  Grounds 2nd Edition files under LGC as its own type, never OGS. In a store title "legacy"
  names the set only beside "Riftbound"/"League of Legends", or as the bare code
  LGC. `/legacy-preorders` holds its pre-orders. Release alerts take the
  pre-order link from the calendar row and run for RAD and LGC.
  [2026-10-25](../DECISIONS.md#L19536) · [2026-11-01](../DECISIONS.md#L21158)
- **Legacy reveals go live without a release (2026-12-22):** the spoilers post opens with every revealed card, and it, its feed
  and `/sets/legacy` read the reveal log from `main` (`lib/reveals/legacy-live.ts`); `legacy-reveals-live.yml` purges the post
  minutes after a card is committed. Its title and count come from the log, never from the post's text. The Signature page
  (`/blog/riftbound-legacy-signature-cards`) reads the same log: a star in the number makes a card a Signature.
  [2026-12-22](../DECISIONS.md#2026-12-22-legacy-previews-the-spoilers-post-opens-with-the-cards-and-a-reveal-is-live-in-minutes) ·
  [2026-12-22](../DECISIONS.md#2026-12-22-legacy-has-its-signature-page-before-the-first-preview-and-the-page-fills-itself)
- **Riot's bans and official Legacy cards publish themselves (2027-01-01):** `fast-news-watch.yml` reads Riot all day, commits
  `src/lib/fast-news/data/` and refreshes the ban guide, the wave's own post and the Legacy gallery. Bans by hand go in `HAND_BANNED_CARDS`; runbook `docs/fast-news.md`.
  [2027-01-01](../DECISIONS.md#2027-01-01-riots-ban-posts-and-official-legacy-reveals-publish-themselves-owner)
- **Radiance is released (2026-10-22):** RAD is no longer `comingSoon` (Legacy
  is, since 10-25); RAD is `recentlyReleased`. Every release check uses `streetDateStartMs()` (midnight
  AEDT on the street date), never midnight UTC. `/radiance-preorders` stays live
  in its released state: every Radiance product's in-stock store offers,
  cheapest first, same URL, no redirect ([2026-10-24](../DECISIONS.md#L19340)). All 219 official printings plus 16
  Signatures are in the catalogue; all nine Legends are named everywhere
  (`RADIANCE_LEGENDS_CONFIRMED`). [2026-10-22](../DECISIONS.md#L18959)
- **"Last looked at" bar (owner, 2027-01-01; in place of "Suggested for you", 8 clicks in 1,349 showings):** one slim bar at the foot of the screen for
  visitors who aren't Premium: the product they just opened, with its eBay and TCGplayer price. Nothing opened, nothing shown; never on a product page, over a
  prompt or on a buy button (`lib/last-looked.ts`; [2027-01-01](../DECISIONS.md#L31453)).
- **No-click ad placements off (owner, 2026-12-03; the side rails were on 2026-12-30 to 2027-01-01, now off):** `InlineAds` and `PhoneDockAds` are
  switched off: about 1 click per 1,000 visitors, under the pop-up bar ([2026-12-03](../DECISIONS.md#2026-12-03-ad-placements-that-get-no-clicks-are-switched-off-owner)).
- **AdSense off; Mediavine on articles only (owner, 2026-11-03; on again 2027-01-01, `MEDIAVINE_ON`; no ad has run yet: Mediavine still has to launch it):**
  AdSense was switched off, back on "for now", off again the next day because
  the ads were too annoying, back on 2026-11-01, and off again 2026-11-03
  because visitors complained:
  `ADSENSE_SERVING` (`lib/adsense.ts`) is the one switch for the loader and
  every unit; the ownership meta tag and ads.txt stay. Mediavine's script loads only on `/blog/[slug]` and
  `/guides/[slug]`, for Premium members too, and links off an article do a
  full page load so it never reaches card, set, sealed or price pages.
  [2027-01-01](../DECISIONS.md#2027-01-01--mediavine-back-on-blog-and-guide-articles-owner), [2026-10-26](../DECISIONS.md#L19693), [2026-10-26](../DECISIONS.md#L20023), [2026-10-27](../DECISIONS.md#L20039), [2026-11-01](../DECISIONS.md#L21131), [2026-11-03](../DECISIONS.md#L21864)
- **Paid ads: a measured test, not a ban (2026-10-16):** AdSense pays per page,
  so a paid click is worth its page views plus any sign-up. The test (small
  fixed budget, free high-RPM pages only, `utm_source=*_ads` → entry bucket
  `ads`, stop after two weeks if a visit costs more than it earns) is in the
  growth playbook. [2026-10-16](../DECISIONS.md#L18206)
- **The Akali slider is gone (2026-10-25):** replaced by `PricingNudge`, a
  "Try our Premium features" callout with an arrow under the header's Pricing
  link, on the slider's own rules (3 s, once a session, 3-day snooze, its page
  gate, never in the sign-up session), gone after 9 s. [2026-10-25](../DECISIONS.md#L19587)
  Before it, (2026-10-17): one corner Premium card for everyone not
  Premium, signed in or out, 3 s after the page settles, once a session, a
  dismissal snoozes it 3 days. Akali art, five `PremiumTicks` rows Free vs
  Premium (since 10-17's "70% simpler": 320×384 on a phone, from 352×692; no
  scrolling table, no "Not now"), and signed out Google/Discord side by side
  straight into `/premium/start` (source `premium_slider`).
  It replaced the signed-out sign-up card and the 3rd-page/48-hour gate; off
  sign-in, checkout, the arcade, widgets, admin and Pokémon.
  [2026-10-17](../DECISIONS.md#L18317), [2026-10-17 smaller](../DECISIONS.md#L18460)
- **Sign-up prompts in the page:** the signed-out corner card (`SignupSlideIn`,
  10-15 and 10-16) was replaced on 10-17 by the Akali slider above
  [2026-10-15](../DECISIONS.md#L17561), [2026-10-16](../DECISIONS.md#L17957).
  `PREMIUM_COPY_VERSION` was `akali-slider-2026-10-17` (then `premium-simple-2026-10-17`, now `premium-limits-2026-10-22`, the /premium rebuild). `InlineSignupPrompt` is page content, one per page, below
  the first screen, signed-out only after `/api/me` answers: `/browse` (after
  the 12th tile), a priced `/deck`, `/decks/[slug]`, `/movers`,
  `/champions/[slug]`. The homepage kept `AccountStrip` until 2026-11-13 (now the header's "Sign up free" only); a released set page keeps
  its tracker line instead. Free account only: no price, gold, Premium, timer,
  modal or dismiss; numbers from `lib/free-limits.ts`; `/login?next=…&src=inline_*`;
  `signup_inline_view` (GA4 only) and `signup_inline_click` by `surface`
  (`tests/signup-inline.test.ts`). `PREMIUM_COPY_VERSION` `signup-inline-2026-09-30`
  (since 10-09 `search-caps-2026-10-09`, the search allowance above).
  [2026-09-30](../DECISIONS.md#L15871)
- **Phones (below 1024px):** no ad intents (`google-anno-skip`), no vignette
  on a tapped link (`data-google-vignette="false"` set in the capture phase
  before the loader), and no Google ads on Best Basket, `/deck` and `/sets/*`
  (`MOBILE_AD_FREE_ROUTES`). Everything else keeps its Auto ads; desktop is
  unchanged. Anchor ads and the ad load are console settings.
  [2026-10-17](../DECISIONS.md#L18428)
- **Corner nudges:** only `AnnualSwitchNudge` since 10-25 (the Premium card
  became the header callout, above). The Premium card was the Akali slider 10-17 to 10-25 (above;
  the owner chose a 3 s, every-visitor card knowing an instant card once
  measured 78% dismissed and that Google treats a pop-up over a phone's first
  page as intrusive). `AnnualSwitchNudge` keeps the 09-29 rules:
  `NUDGE_DELAY_MS` = 12 s, 2 dismissals per device, 7/14-day snoozes. Both
  cancel on a dialog, drawer, focused text field or navigation and never appear
  within 10 s of a dialog closing (`lib/nudge-gate.ts`, `lib/nudge-runtime.ts`),
  and the slider never shows in the sign-up session. [2026-09-16](../DECISIONS.md#L7031),
  [2026-09-14](../DECISIONS.md#L6134), [2026-09-24](../DECISIONS.md#L12089),
  [2026-09-27](../DECISIONS.md#L14536), [2026-09-28](../DECISIONS.md#L14549),
  [2026-09-29](../DECISIONS.md#L15178), [2026-09-29](../DECISIONS.md#L15281),
  [2026-09-29](../DECISIONS.md#L15555), [2026-09-30](../DECISIONS.md#L15871), [2026-10-01](../DECISIONS.md#L16105)
- **Signed-out visitors get nothing from Deal Finder's two Underpriced lists
  or Rising Cards**; a free account gets the top 3 of each, a paid tier the full
  list. Deal Finder's Cheapest on eBay view is free for everyone.
  [2026-09-22](../DECISIONS.md#L10538), [2026-09-25](../DECISIONS.md#L12842),
  [2026-09-30](../DECISIONS.md#L16000)
- **AdSense review mode** (`NEXT_PUBLIC_ADSENSE_REVIEW_MODE`, which lifts
  the paywall for a submission) **is off by default in code**; a value set in
  Vercel's dashboard overrides it. "The paywall now takes priority." The
  loader and meta tag are never gated. `scripts/adsense-guard.ts` still
  fails on pages under 150 unique editorial words, near-duplicate clusters
  above 90%, and pages with empty server HTML.
  [2026-09-22](../DECISIONS.md#L10538), [2026-09-17](../DECISIONS.md#L7801)
- **Measure changes:** after the freeze, bump `PREMIUM_COPY_VERSION` /
  `PROMO_VARIANT` whenever funnel wording, price or frequency changes.
  [2026-09-09](../DECISIONS.md#L3628), [2026-09-14](../DECISIONS.md#L6134)
- **After sign-in:** back to the page it started on (`?next=` on every
  contextual `/login` link; a pending watch completes). With no destination:
  `/dashboard` (`POST_SIGN_IN_FALLBACK`), never `/profile`. A new account gets
  "Welcome" and the setup checklist first there, or a one-time "Your free
  account is ready — Get set up →" toast on the page it returned to, and no
  Premium callout for the rest of that session (`lib/signup-session.ts`).
  [2026-09-29](../DECISIONS.md#L15313)
- **Sign-up attribution:** /login keeps the clicked source
  (`readSignupSource`) rather than overwriting it with "login", and every
  /login link carries `src=` or marks its source on click
  (`tests/login-links-attributed.test.ts`). By-source numbers compare only
  from 2026-09-25 on. [2026-09-25](../DECISIONS.md#L12446)
- **Affiliate clicks name their page:** outbound store and eBay links are
  `OutboundLink`s, so `buy_click` carries `page_type`, `surface` and the
  visitor's first-touch `entry` bucket (`lib/entry-source.ts`). Their URLs
  come from `lib/affiliate.ts` (`affiliateUrl` with the page's path,
  `ebaySearchUrl` with a source), never a local eBay host map, so EPN's
  customid names the page and all six markets reach their own eBay.
  Every eBay unit sends its own `surface` and a distinct EPN source, and every
  eBay query goes through `riftboundEbayQuery` ("Riftbound" exactly once);
  the Pokémon section's go through `pokemonEbayQuery` ("Pokemon" once).
  By-surface numbers compare only from 2026-09-26 on (the eBay-only surfaces
  from 09-27). [2026-09-26](../DECISIONS.md#L13640),
  [2026-09-26](../DECISIONS.md#L13751)
- **Product pages: stores first, marketplaces below** (owner's UX review, [2026-11-24](../DECISIONS.md#2026-11-24-the-owners-ux-review-on-riftcompare-p0-p1-p2)):
  the card page and the sealed product page draw the stores in price order, then TCGplayer, eBay and Amazon under a labelled
  "Marketplaces · Ad" block. The quick views keep the pinned order below.
  Every quick view (cards, sealed, Pokémon) puts the listings first (owner, 2026-12-28): photo, name, cheapest price and TCGplayer's listings on
  the left, eBay's listings on the right above the history and the price rows; one column on a phone (`QuickLayout`, `QuickAds`,
  `tests/quick-view-layout.test.ts`). A block with nothing to show is not drawn. [2026-12-28](../DECISIONS.md#L31028)
- The card, sealed and Pokémon pages have the same order, with no best-price box (owner, 2026-12-30). [2026-12-30](../DECISIONS.md#L31150)
- No page names one store as the cheapest or the place to buy: "From $X · N stores" and the rows (owner, 2026-12-30). [2026-12-30](../DECISIONS.md#L31243)
- **TCGplayer leads every price list, then eBay, then Amazon** (owner, [2027-01-02](../DECISIONS.md#2027-01-02-tcgplayer-first-ebay-second-amazon-third-owner)):
  strips, ads, case offers and listing blocks the same; replaces every "eBay first" below. The QuickView draws the cheapest TCGplayer row and
  the cheapest eBay row (no coloured outline since [2026-11-12](../DECISIONS.md#2026-11-12--a-calmer-price-table-owner)),
  then the stores by price (`pinMarketplaces`); with no eBay row, eBay's search
  leads; outside the US TCGplayer's US market price is a
  labelled reference row. A "Paid link" tag (no "Shown first" chip since [2026-10-30](../DECISIONS.md#L20903)), the price rank in
  the number column, "+N% vs cheapest", and "Cheapest" on the real cheapest.
  The headline, `CardTopBuy`, the sticky bar and JSON-LD still read the price
  ranking. Policy pages name it as the one labelled exception; this replaces
  the "never inside the ranking" rule below. [2026-10-27](../DECISIONS.md#L20143),
  [2026-10-27](../DECISIONS.md#L20462)
- **Affiliate links off-site (2026-10-27):** eBay links in our emails go out
  without EPN tracking (`plainEbayUrl`) until EPN approves messaging; the eBay
  deals RSS feed and the Telegram channel link our card pages, never eBay.
  `/graded` (graded price guide) and the deck pricer's lot checker carry tagged
  eBay links on the site. [2026-10-27](../DECISIONS.md#L20493)
- **eBay beside every comparison, never inside the ranking** (owner, 09-26:
  push eBay clicks even where stores are cheaper) — **with ONE exception since
  10-15 (owner):** the pre-order table (`PreorderPriceTable`, on
  `/radiance-preorders` and `/sets/radiance`) pins every OPEN TCGplayer, then eBay row first in
  each product (`orderPreorderRows`; stale or sold-out eBay rows are not
  pinned), each tagged "Paid link" (no "Shown first" chip since 2026-10-30), the table's top line
  saying so. The headline stays the cheapest open offer from anyone and the
  "+N%" stays on the eBay row. "eBay may have a lower price" is on the
  per-product Search eBay line only — never on a listing, which is already the
  cheapest valid one the importer found. The headline reads the UNPINNED
  ranking, so a price tie never goes to eBay. A product is one line that opens
  to these rows, the first one open ([2026-12-23](../DECISIONS.md#L30345)). `/editorial-policy`, `/about`,
  `/privacy`, `/terms`, `/methodology`, the homepage and the region homes' FAQ
  name the exception; nothing describes that table as
  "cheapest first". [2026-10-15](../DECISIONS.md#L17284). Elsewhere
  no comparison is re-ranked
  and no true figure (the "+N%" on a dearer eBay row) is hidden; eBay rows keep
  their price position and wear the stores' own button, so they blend in
  ([2026-11-01](../DECISIONS.md#L21269)). Everything else is a labelled "Search …" beside the
  list (`EbaySearchPanel`, Paid link tag + EPN disclosure) that claims no price,
  stock or listing; cross-sells (`promo`) hide for ad-free members and carry
  `data-ad-placement`. `/editorial-policy`, `/about` and `/privacy` disclose
  this. Never claim eBay guarantees ("money back", "buyer protection" fail a
  test). The free "Cheapest on eBay" view (Deal Finder's `?view=ebay` since 09-30, the whole
  ranking, paged) lists only cards where eBay
  beats every source the card page ranks (EU: CardTrader too; US: TCGplayer's
  listing too; Canada too since its eBay rows became eBay Canada listings,
  [2026-11-10](../DECISIONS.md#L23342)). Its free status beside the trial measurement is
  the owner's call. Hot 40 snapshots mark picks "Cheapest on eBay" by the same
  rule (`getCheapestOnEbayFor`), in each pick's basis market, frozen at mint,
  with a Paid link tag and the disclosure above the table
  [2026-09-28](../DECISIONS.md#L15039). The region homes' price table has an eBay button on every row,
  last, after our own figures: the tracked listing's item price in the page's
  own market (filled only when it is the row's cheapest), a "Search" of the
  visitor's own eBay otherwise; stacked rows below 768px so it is never cut
  off. [2026-09-26](../DECISIONS.md#L13751),
  [2026-09-26](../DECISIONS.md#L14190), [2026-09-30](../DECISIONS.md#L16000)
- **The phone Cheapest block names the paid marketplace:** when a store that
  pays nothing is cheapest, `CardTopBuy` adds "or US$X on TCGplayer/eBay (+N%)",
  the cheapest paid row within 20%, with the Paid link tag; the Buy button and
  the comparison's order are unchanged (`lib/paid-alternative.ts`, surface
  `card_top_alt`). [2026-10-27](../DECISIONS.md#L20078)

## Navigation & chrome

- **Header dropdowns (2026-11-09, owner):** Singles, Sealed, Deals & market from 1440px, picked by href from `NAV_GROUPS`
  (`HEADER_MENUS`), links in server HTML; the plain Sealed link below that. [2026-11-09](../DECISIONS.md#L23088)
- **One navigation (owner, 2026-11-13):** no desktop rail (`SideNav.tsx`, `--sidenav-w` and every reservation for it are
  deleted). The header is the navigation, and its menu button, at every width, opens the full index (`CinematicNavMenu`,
  every `NAV_GROUPS` link, searchable). Every link is also in each page's server HTML through the footer's site map. The
  content column is 1200px, centred. `tests/one-navigation.test.ts`. [2026-11-13](../DECISIONS.md#L23574)
- **Menu order (2026-11-09; the rail had the same order until 2026-11-13):** Prices leads with the singles dimensions (set, domain, champion, type and rarity), then sealed, then market; seasonal sale pages live in Deals & value; no one-link groups. [2026-11-09](../DECISIONS.md)
- **Header (2026-11-13):** one row: brand (the word from xl), "Database" (→ `/browse`, every width), the ONE card search
  (inline from lg; below it a button that lays the box over the row, owner 2026-12-26: never a second row), the three menus from 1440px (the plain Sealed link from lg to 1439px), Pricing,
  theme (from lg), market, account, cart, and the menu button last. Blog, Tools and the Discord icon left the row (menu
  and footer row); the watchlist heart shows only once a card is watched. [2026-11-13](../DECISIONS.md#L23574),
  [2026-09-21](../DECISIONS.md#L9368), [2026-09-23](../DECISIONS.md#L11201)
- **Footer:** the always-visible row is Home, Blog, Guides, Tools, About us,
  Editorial policy, Methodology, Who writes this, Contact & feedback, Privacy
  policy, Terms of service (the site map stays collapsed on `/`). Privacy and
  Terms are also in the menu's Help group (`hideInFooter`). The footer's share band is gone (2026-11-13). Since 2027-01-02 no ad block sits under a page's content: each page has the strip under its title, or is on the
  no-ad list in `tests/phone-tcg-ads.test.ts` ([2027-01-02](../DECISIONS.md#2027-01-02-no-page-draws-its-tcgplayer-and-ebay-strip-at-the-bottom-any-more)). The site map is the short `FOOTER_KEEP` list. The layout
  renders no ad block on /about, /authors(/*), /contact, /editorial-policy,
  /methodology, /privacy, /support and /terms, nor on `/pokemon` (another game:
  `OFF_TOPIC_ROUTES`). The arcade (/games/*, /riftle) is ad-free for everyone:
  no footer pair, no in-page pair, no AdSlot (`AD_FREE_GAME_ROUTES`), and
  Auto ads' requests paused there by the boot script and on every client
  navigation (`syncAdPause`, [2026-10-16](../DECISIONS.md#L17845)).
  No side rails (owner, 2027-01-01; `GUTTER_ADS_ON` false): one eBay and TCGplayer strip sits under the page's title at every width.
  [2027-01-01](../DECISIONS.md#2027-01-01-the-side-ads-are-off-the-listings-lead-from-under-the-title-owner)
  [2026-09-26](../DECISIONS.md#L14680), [2026-10-01](../DECISIONS.md#L16105), [2026-10-02](../DECISIONS.md#L16478)
- **Phones get fewer Google ads (2026-10-16, owner: "reduce the impact of ads
  on a mobile phone"):** below 1024px, no ad intents on any page
  (`google-anno-skip` on `<body>`, `MOBILE_AD_INTENTS_SCRIPT`: no tap-to-open
  ad words, no bottom intent bar), and Auto ads paused on Best Basket and the
  deck builder (`MOBILE_AD_FREE_ROUTES`, the arcade's mechanism). The
  homepages keep their Auto ads (owner, same day: "bring back the ads on the
  home page", [2026-10-16](../DECISIONS.md#L17983)). Desktop and the site's own
  affiliate units are unchanged. A Google slot that will not fill never leaves a
  blank hole: `ins.adsbygoogle[data-ad-status="unfilled"]` (Google's documented
  rule) and any not-filled slot under `data-ads-paused` are `display: none`; a
  slot still waiting to fill, or filled, is never hidden
  ([2026-10-16](../DECISIONS.md#L18131)). Real anchor ads and the in-page ad cap are
  AdSense console settings (anchor "Top only" or off keeps a card page's Buy
  bar clear). [2026-10-16](../DECISIONS.md#L17916)
- **RiftCompare Coins are switched off** (`COINS_ENABLED = false`): `/coins` 404s,
  no task pays, and they are out of the nav and the Pro tables. The coin tables
  and rows are kept so they could come back. [2026-10-29](../DECISIONS.md#L20831)
- **The arcade's line-up is chosen by data:** `games-report.yml` (dispatch-only)
  gives each game's search clicks and players; the two weakest (Card Rain,
  Pairs) were replaced by Seraphine's Piano, a Radiance rhythm game timed on
  the Web Audio clock and drawn on one rAF canvas. Retired game routes 301 to
  it. [2026-10-16](../DECISIONS.md#L17753)
- **Two sides of the network (2026-11-17):** card-game and wargame sites never list, tile or link a perfume, K-beauty, car-parts, camera, figure, sports-card or tech site, and the reverse (`sameSide` in `lib/family-network.ts`); one footer link to /our-sites, which lists same-side sites only ([2026-11-17](../DECISIONS.md#L24040)).
- **Sister sites:** the footer links no sister site: two internal links, /tcg-price-comparison and
  /our-sites, which lists every family site once by name ([2026-11-08](../DECISIONS.md#L22955); was the
  card sites by name, [2026-11-02](../DECISIONS.md#L21572); the whole family, [2026-10-27](../DECISIONS.md#L20126)). The deals,
  pre-order and set pages carry one "Other card games on sale" block with the sisters' real prices
  from their daily feeds (`lib/family-network.ts`, `lib/family.ts`, six-hour cache; a day on
  /market/report). The cross-game guides and the
  where-to-buy / price-comparison articles end with a sister-site block
  (`sisterSitesFor`; at most a third of articles). Plain followed links
  (`rel="noopener"`); a deep link is added only once it is live there. The
  Pokémon section's DexCompare data links are the exception: nofollow, on
  every Pokémon product page ([2026-10-15](../DECISIONS.md#L17162)).
  [2026-10-14](../DECISIONS.md#L17018)
- **1024–1279 is its own band** (~704px of content beside the rail until 2026-11-13, ~976px since; the rules below were left as they are): the filter sidebar
  waits for xl, card art is 160px (320 from xl), and stickies use
  `lg:top-36 xl:top-20`. [2026-09-23](../DECISIONS.md#L11201)
- **The filter panels open with a search box** (`FilterSearch`, on /browse,
  set pages, /sealed and /pokemon/sealed; not /price-guide, whose toolbar
  searches). It writes the page's own `q` with every filter kept, on Enter or
  its button only. On /browse that is the same metered search as the header's.
  `q` is the search, not a facet: no chip, no count, and "Clear" keeps it and
  the sort (`clearedFilters`). [2026-10-19](../DECISIONS.md#L18619)
- **The phone bottom nav is back, without position arithmetic** (owner, 2026-11-18: `BottomNav.tsx`, `BOTTOM_NAV` in
  `lib/site.ts` is the rollback, `?bn=0`/`?bn=1` per visitor): `fixed; bottom: 0`, transform only, hides on scroll down, zoom,
  keyboard, any dialog, the buy bar and over an Add to cart. Never compute where the browser's chrome is (the 2026-09-18 bar
  died of that). Its last tab is Collection (`/portfolio`, owner 2026-11-19), not Menu; `HeaderMenuButton` stays the one menu opener. [2026-11-18](../DECISIONS.md#L24186)
- **No notification bell** (build a `/notifications` page rather than
  restore it). One control opens `CinematicNavMenu` below lg.
  The one fixed-bottom exception is the card page's owner-requested sticky
  buy bar (`CardStickyBuyBar`, below lg, hidden over the comparison); if it
  rides up like the tab bar did, delete it — `CardTopBuy` under the name
  carries the same action. [2026-09-26](../DECISIONS.md#L14021)
  [2026-09-18](../DECISIONS.md#L8260), [2026-09-19](../DECISIONS.md#L8590)
- **Watchlist:** a heart on all five surfaces and its own header control
  from sm, opening a right-side drawer; `/watching` stays. The drawer renders
  rows (`layout="list"`), never the page's grid: its breakpoints read the
  viewport and gave a 448px drawer four 90px columns. On a tile the heart
  stacks above the badges, which stop short of it.
  [2026-09-18](../DECISIONS.md#L8349), [2026-09-22](../DECISIONS.md#L10260),
  [2026-09-24](../DECISIONS.md#L11719)
- **Gold marks Premium**, so a non-Premium action never wears it. The HEADER
  sells it again since 2026-10-15 (owner: "get premium … shiny"): `GetPremiumLink`,
  `.premium-cta`: glowing, shimmering gold TEXT and nothing else: no fill, no
  outline, no box glow (owner, same day: "I only want the font to be glowing";
  [2026-10-15](../DECISIONS.md#L17636)); brighter on hover, still under reduced motion. Its label is "Pricing" at every width since 2026-10-24
  (plain gold text for a member; the homepage hero has no Premium link since 2026-11-13). [2026-10-15](../DECISIONS.md#L17561), [2026-10-24](../DECISIONS.md#L19322)
  The account menu keeps a plain "Pricing" link. No menu spotlight. Signed-out visitors see "Log in" and a primary
  "Sign up free" at every width. The market switcher (flag only below sm) is
  in the header from 360px, and in the menu's top bar below that; on phones
  its panel opens full width under the header. [2026-09-24](../DECISIONS.md#L11756),
  [2026-09-30](../DECISIONS.md#L15905)
  [2026-09-16](../DECISIONS.md#L7031), [2026-09-18](../DECISIONS.md#L8417),
  [2026-09-28](../DECISIONS.md#L14549)
- **The look (owner, 2026-12-25):** a full-screen hero whose five real cards fall in blurred and settle sharp (2026-12-28), CSS scroll motion that never hides the page, and
  card, box and set pages lit by their own picture. One block in globals.css, `show:start`
  ([2026-12-25](../DECISIONS.md#L30577)).
- **Homepage order (all six homes, owner 2026-12-28, [entry](../DECISIONS.md#2026-12-28--ads-right-under-the-hero-falling-cards-a-small-giveaway-sign-and-suggested-for-you-for-everyone-owner)):** the hero (words, the search, the market switch, falling cards, six ways in, one
  line of numbers, the giveaway's small sign, a TCGplayer and an eBay display case; no chips, creators badge or Premium link), TCGplayer and eBay side by side (`HomeAds`), the sister sites, "See what's moving before you buy" (one section of six boards that shift as the page scrolls: movers, vanishing stock, price gaps, biggest savings, price drops, rising cards; it took the place of the boxes shelf, the Premium block and Today's Top Deals, [entry](../DECISIONS.md#2026-12-28--one-moving-section-on-the-home-page-movers-vanishing-stock-price-gaps-savings-drops-rising-owner)), guides, the tabbed popular-cards shelf, Most popular first since 2026-11-20 (it
  carries the ItemList on `/`), the one ad block, the set grid with the next set's one-line countdown, then the reference text and FAQ folded in `<details>`. One guides section, `HomeReads`, high on the page (the bottom
  one went 2026-12-25, owner). Off the homes since 2026-11-13: the
  Pokémon line, the return-visit cards (Riftle, pack simulator, watch a card), the free-account strip, the partners
  strip and the "Rate us" row; each is in the menu or the footer. No price table, no Recently viewed, no reviews section,
  no sealed shelf, no Welcome back. [2026-11-13](../DECISIONS.md#L23574),
  [2026-09-17](../DECISIONS.md#L7959), [2026-09-21](../DECISIONS.md#L9500),
  [2026-09-26](../DECISIONS.md#L13751), [2026-09-26](../DECISIONS.md#L14190),
  [2026-09-26](../DECISIONS.md#L14680), [2026-09-28](../DECISIONS.md#L15131),
  [2026-09-30](../DECISIONS.md#L15971), [2026-10-01](../DECISIONS.md#L16105),
  [2026-10-02](../DECISIONS.md#L16505), [2026-10-06](../DECISIONS.md#L16699)
- **Overlays:** `ui/Dialog` portals to body; Escape closes only the top
  layer and focus returns to the opener. Corner nudges share one corner
  string. [2026-09-23](../DECISIONS.md#L11348)

## Content & SEO

- **Every guide and blog post shows a real card or product photo (owner, 2026-12-18):** its hero is its own photo hero or the
  first entry of `src/content/article-photos.ts` (`scripts/article-photos.ts`; `lib/article-photo.ts`), and the link preview draws
  it beside the title. Never a drawn text cover, generic illustration or AI art. `tests/article-photos.test.ts`.
  [2026-12-18](../DECISIONS.md#2026-12-18-every-guide-and-blog-post-shows-a-real-card-or-product-photo)
- **Bing URL submission for the small sites:** `bing-submit.yml` sends each sister site Bing
  indexes under 60% of the sitemap of (2026-12-07; it was 25 pages flat, which had switched the job off for every
  site) its home, hubs and top sitemap URLs (by Google impressions) daily, within Bing's allowance and at most 100 a site; never Dex or Compare Empire, never
  Google. The Monday report and the `seo:bing-submit` check read `data/hq/bing-submit.json`.
  [2026-11-10](../DECISIONS.md#L23298), [2026-12-07](../DECISIONS.md#L27334)
- **Black Friday and Cyber Monday pages:** `/black-friday` and `/cyber-monday` are one
  component (`HolidaySalePage`), each kept all year, with the sealed deals table and
  the price watch (sealed boxes, biggest price drops, graded slabs, chase auctions, each
  row ending in a live eBay listing; `lib/price-watch.ts`). The US is the default market.
  Never a "was" price or a countdown. [2026-11-06](../DECISIONS.md#L22606)
- **Pre-order pages:** every coming-soon set in `SETS` without a hand-built
  page gets `/preorders/<slug>` automatically, from data only; a calendar
  row's `preordersHref` wins and links go through `preorderRouteForSet`.
  The next announced set goes into `SETS` as soon as Riot dates it (The
  Reckoning since 2026-11-05), and the ops monitor's `data:new-set` check
  emails the owner when TCGplayer lists a set `SETS` lacks.
  [2026-11-02](../DECISIONS.md#L21479), [2026-11-05](../DECISIONS.md#L22259)
- **One page, one phrase:** add the `docs/seo-keyword-map.md` row before
  publishing, and publish fewer pages than feels natural (13 of ~24 Vendetta
  posts were 301'd, 7 after an AdSense low-value rejection).
  [2026-09-10](../DECISIONS.md#L4094), [2026-09-12](../DECISIONS.md#L5648),
  [2026-09-17](../DECISIONS.md#L7894)
- **Owners:** the six market homepages' titles and H1s lead with "Riftbound
  Card Prices", and their titles quote a LIVE count of stores with an
  in-stock listing (`homeTitle` / `regionHomeTitle`, dropped when unknown);
  each has a "Riftbound card prices today" table right after the editorial
  band under the hero ([2026-09-28](../DECISIONS.md#L15131)). Their
  DESCRIPTIONS lead with "Compare Riftbound card prices", and the share
  previews, JSON-LD (`WebApplication` at `/#app`) and `/llms.txt` say
  "Riftbound price comparison engine". Shipping is never called "live":
  comparison pages say "cheapest first, postage shown where known", and only
  Best Basket claims shipping "measured at each store's checkout". `/browse`
  owns "riftbound card list"; `/price-guide` owns the UNSCOPED "riftbound price
  guide / price list" (set-scoped ones stay on `/sets/<slug>`) and never leads
  with "Riftbound Card Prices" ([2026-10-02](../DECISIONS.md#L16383)); the
  Radiance spoiler tracker is the only title
  with "radiance" + "spoiler". No store count in any OTHER page title
  (Singapore's "11 Stores" excepted). Bare hreflang `en` is the US page; the
  EU pages carry one en-XX per EU country served.
  [2026-09-24](../DECISIONS.md#L11756), [2026-09-27](../DECISIONS.md#L14908)
  [2026-09-17](../DECISIONS.md#L7894), [2026-09-21](../DECISIONS.md#L9560),
  [2026-09-21](../DECISIONS.md#L9222), [2026-09-22](../DECISIONS.md#L10403)
- **Thin keyword pages are noindexed:** a `/keywords/<slug>` page listing fewer
  than `KEYWORD_THIN_THRESHOLD` (5) cards renders `noindex, follow` and is left
  out of `sitemaps/keywords.xml`; its guide is the indexed page. Facets use
  `FACET_THIN_THRESHOLD`, champions `CHAMPION_THIN_THRESHOLD`.
  [2026-10-23](../DECISIONS.md#L19025)
- **Card pages are always indexable** (09-17 reversed Phase 7a); only
  `getCanonicalTwin` duplicates are noindexed (a metal Prize Wall / Best Of
  reprint is never a duplicate of its promo). Since 2026-12-31 a frozen list of 295
  second copies Google never showed is kept from Google by name only
  (`src/lib/google-quiet-cards.ts`). Card titles aim for 60
  characters, but uniqueness beats length.
  [2026-09-17](../DECISIONS.md#L7393), [2026-09-17](../DECISIONS.md#L7801), [2026-11-18](../DECISIONS.md#L24209)
- **Set-agnostic code:** nothing names the current set; a new set is a data
  row. [2026-08-27](../DECISIONS.md#L3501), [2026-09-21](../DECISIONS.md#L9560)
- **"New" is a badge, not a release (2026-10-12):** `SetInfo.newFrom` plus
  `showsAsNew()` shows an unreleased set as new (homepage tile, sets index, share
  image) once its list is out; Radiance from 12 Oct. Everything behavioural
  (pre-orders, release alerts, countdown, `newestReleasedSet`, eBay priority)
  still reads `comingSoon` and `releasedOn` and changes on the street date. A
  preview set's count past the announced total reads "N Cards So Far", never
  "N of 180" and never "All". [2026-10-12](../DECISIONS.md#L16908)
- **Share images (the picture Reddit, Discord and X draw for a link):** every page
  has one, and it shows real cards or the product: `siteOpenGraph()`, or an
  `opengraph-image` beside the page drawn with `lib/og/kit-og.tsx`. No price in it
  except in a dated list. The site-wide one (`src/app/opengraph-image.jpg`) is two
  photos of the live site; `.github/workflows/og-shots.yml` draws it again, by hand
  on a `claude/` branch. `/price-guide` keeps its own. Every one is a fixed file,
  prerendered, or CDN-cached for at least a day (owner, 2026-10-14); a data-backed
  image route is a function on Vercel, so its response header is its cache, not
  `revalidate`. [2026-10-07](../DECISIONS.md#L16760),
  [2026-10-14](../DECISIONS.md#L17035), [2026-12-22](../DECISIONS.md#L30023).
  A file such a picture reads from disk is listed in `next.config.js`
  (`outputFileTracingIncludes`): the build does not find it by itself.
  [2026-12-23](../DECISIONS.md#L30212)
  A picture with card art goes out as a JPEG through `ogImage` (`lib/og/jpeg.ts`),
  never as the PNG `next/og` writes: WhatsApp asks for under 600 KB. One drawn on
  request falls back to the home page's picture (`orHomePicture`); one Next stores
  has no fallback. [2026-12-23](../DECISIONS.md#L30273)
- **Ultimate Rare is an explicit list:** `ULTIMATE_PRINTS` in `lib/constants.ts`
  (Unleashed 238, Radiance 184, Packed Amphitheater), because an Ultimate
  print's number is an ordinary over-number. Its stored rarity stays Showcase.
  A set's own reported pull rate goes in `ULTIMATE_PER_PACK_BY_SET`, not in the
  global Signature rate. [2026-10-07](../DECISIONS.md#L16743)
- **Accuracy:** never invent TCG facts, numbers or testimonials, and never
  predict prices. Quote leaks only from photographed cards; half-known cards
  stay out of `manual-cards.json`. [2026-09-18](../DECISIONS.md#L8476),
  [2026-09-22](../DECISIONS.md#L10683)
- **What the site says about itself is true** (`tests/site-claims.test.ts`,
  every page, component and published article): comparisons are "cheapest
  first by item price, with the delivered total shown where the store
  publishes its postage" — never "ranked by delivered cost", "shipping
  included" or "no hidden fees"; six markets, never five; two imports a day,
  never "real-time"; listings, never sold/completed sales. Only Best Basket
  prices whole orders with measured postage. Store counts come from
  `RETAILER_LIST`, never typed. A correction bumps the article's `updated`.
  [2026-09-26](../DECISIONS.md#L14680)
- **Authorship is the owner's statement:** the site is built and run by one
  person, Bill (Person author `/authors/bill`, the Organization's founder).
  Articles are "drafted with AI assistance, then edited and fact-checked by
  Bill" with figures from our own database (`ARTICLE_PROCESS`,
  lib/content/authors.ts). Add nothing about him he has not confirmed; every
  byline must resolve in the registry. [2026-09-26](../DECISIONS.md#L14680)
- **Blog ↔ tools:** `lib/content/tool-guides.ts` maps each tool/data route to
  at most three guides, read both ways — `RelatedGuides` after the page's data
  and before any affiliate block (outside paywalls; /movers and the signed-out
  Deal Finder keep their pinned eBay CTAs first), and an article's "Related tools" row. Data pages carry a
  visible, page-specific intro under the H1 (`HubIntro`, `[label](/path)`
  links; since 2026-11-13 its first paragraph shows, three lines of it on a phone, and the rest opens with "Read more":
  all of it stays in the server HTML, and the first paragraph must say on its own what the page is); /deck, set pages and, since 2026-12-22, /movers keep theirs under the tool, grid or lists. The 09-26
  "Mobile first" entry covers the homepage, card page, thumbnails and
  /browse's sort only. Every published article links a tool (ratchet test).
  [2026-09-26](../DECISIONS.md#L14680), [2026-11-13](../DECISIONS.md#L23625)
- **List pages show their products first (owner, 2026-11-13):** the words above a list are short. A hub intro is its first
  paragraph (three lines on a phone) with the rest behind "Read more"; /browse's "How to read these prices" is one closed
  line; on /sets the longer paragraphs, and on /price-guide "Prices by set", sit under the list. Nothing is deleted to do it:
  every word and link stays in the server HTML (native `<details>`, or moved under the list). `tests/products-first.test.ts`.
  [2026-11-13](../DECISIONS.md#L23625)
- **A set in preview:** its `/sets/<slug>` and `/sets/<slug>/gallery` pages
  count what is shown ("N of 180 So Far" / "(N So Far)") and date the prices
  while `isPreorderSetCode()` holds, and return to the released-set titles on
  release day by themselves. The gallery owns "<set> card gallery", never
  "spoiler", "revealed" or "card list". A comingSoon + hubReady set's gallery
  is in the nav (derived from `SETS`), on `/gallery` as "Upcoming" (kept out
  of the hub's all-sets count), and is the homepage set tile's link. [2026-09-30](../DECISIONS.md#L15834)
- **One page per set in Google:** `/sets/<slug>/gallery` canonicalises to
  `/sets/<slug>` and is out of the sitemap; the gallery stays for visitors.
  **One exception, `/sets/legacy/gallery` (owner, 2026-12-30):** its own canonical and sitemap entry, every reveal AND public leak in large
  pictures, leaks labelled and only from `lib/reveals/legacy-leaks.ts`. Read about 28 February 2027; fold it back if it splits.
  [2026-12-30](../DECISIONS.md#2026-12-30-legacys-card-gallery-is-a-page-of-its-own-with-the-leaks-in-it-owner)
  Six competing posts were folded into one page each the same day. Before
  splitting an intent across two pages, check "Pages competing in Google" on
  `/admin/growth` (or `gsc-queries`' SPLIT QUERIES); a pair there gets folded. [2026-10-27](../DECISIONS.md#L20384)
- **Growth target (every site):** Google clicks, week against week, on
  `/admin/growth`: sister sites +15% a week, RiftCompare holds until the
  Legacy previews, every site +5%. Every Search Console property is read
  (one series per site). [2026-11-02](../DECISIONS.md#L21362)
- **FAQ:** one `faq` field feeds the visible Q&A and the JSON-LD. Every
  article needs an editorial inbound link. [2026-09-21](../DECISIONS.md#L9560),
  [2026-09-21](../DECISIONS.md#L9273)
- **Posts shared on Reddit put their buy paths early:** every Radiance news
  post (`category: "blog"`, tagged `radiance`) carries the pre-order CTA by
  rule (`carriesRadiancePreorderCta`); guides never do. A high-traffic post
  places its eBay strip mid-article with its own `[[shop]]` line, ahead of
  60% of the body (`tests/reddit-landing-conversion.test.ts`). Links posted
  to Reddit should carry `?utm_source=reddit`: the apps often send no
  referrer. [2026-09-26](../DECISIONS.md#L13640)
- **Snapshot pages and /movers sell:** a "Shop the top risers" strip (top three, today's cheapest in the visitor's
  market, Buy into the quick view) in the first screen, and a Buy link or pill on every row; nothing new read, caches
  unchanged. [2026-11-20](../DECISIONS.md#L25011) The strip is drawn from 640 px up only (2026-12-22, next bullet).
- **The pages our Reddit posts land on open on their cards on a phone (2026-12-22):** no paragraph, strip or sign-up box above
  the first card of a Hot 40 snapshot, `/movers` or a set gallery, and nothing off the right edge at 390 px. Galleries are in the set's own
  order (`lib/collector-order.ts`), newest day first while a set is in preview. `/hot-100` and `/rising` redirect.
  `tests/reddit-landing-phones.test.ts`. [2026-12-22](../DECISIONS.md#L29743)
- **A Hot 40 link is made every Sunday (2026-12-22):** `hot-40.yml` calls `/api/cron/hot-40` and leaves the title, the link and a post's
  rows in `latest.json` on the `hot-40` branch, before Monday's posts are written. The admin button makes the same page at any time
  (`lib/mint-rising-snapshot.ts`). Frozen and noindex; the live list stays Premium. A global chart quotes US$ first.
  [2026-12-22](../DECISIONS.md#L29779)
- **What counts as a weekly rise or drop (2026-12-22):** `lib/weekly-move.ts`, read by `/movers`, the Hot 40 snapshots, the home strip and the
  movers email: a change made in steps, or in one jump that TCGplayer's market price backs. One copy selling out or turning up is not a move, and
  the card sits out of the lists; its own page is untouched. `tests/weekly-move.test.ts`. [2026-12-22](../DECISIONS.md#L29914)
- **RiftboundStocks per-page links:** card, champion and set pages link to
  the same page on RiftboundStocks.com through the map it publishes
  (`lib/riftboundstocks.ts`); no link when there is no match. Copy describes
  the other page and makes no appreciation claim. [2026-09-28](../DECISIONS.md#L15160)

- **Social posts are made from the committed price data and posted by the
  owner (2026-10-26):** `social/` films a vertical video, an Instagram carousel
  and captions per pack; `social-packs.yml` publishes Mon/Wed/Fri packs to the
  `social-packs` branch. Same price basis and wording rules as the site; Claude
  never posts. [2026-10-26](../DECISIONS.md#L19772)

## Prices & data

- **Click mix (2026-11-17):** every outbound click adds one Counter row keyed by market, paid or not, page, item-price position and gap
  vs the cheapest (`lib/click-mix.ts`, read on `/admin/growth`); never a ClickEvent row per click. The phone paid line prefers eBay within
  8%; no landed-cost sort (item-price order stands). [2026-11-17](../DECISIONS.md#L24040)
- **In-stock Shopify store rows open the store's checkout** (cart permalink with the
  priced variant, `lib/checkout-link.ts`), except stores on Awin or a partner
  programme, emails and the public API. eBay, TCGplayer and Amazon keep product
  pages. Clicks are tagged `link_type` checkout/product. [2026-11-06](../DECISIONS.md#L22649)
- **Only English prints are priced.** `FOREIGN_LANG` (`lib/scrape-http.ts`) is
  the one non-English list every source reads (singles, store sealed, eBay,
  Cardmarket, TCGplayer): CJK in any script or word, and French (`french`,
  `FR`, `VF`, Origines, Déchaînés). Add a language there, never per source.
  A sealed listing's web address is read with the same list (`isForeignLanguageAddress`).
  [2026-10-12](../DECISIONS.md#L16892)
  **The one exception is `lib/regional-printings.ts`:** four cards that exist only
  in Korean or Chinese (Jinx and Yasuo KR promos, Ahri 303a KR, Seraphine 174a* CN)
  are priced from eBay listings in their language that name that printing.
  Add a card there, never loosen `FOREIGN_LANG`. [2026-10-15](../DECISIONS.md#L17148)
- **TCGplayer is a buyable comparison row in every market but Australia**
  (US `tcgplayer`; UK/SG/CA/EU the same price converted): the cheapest English
  NM listing of the card's printing (Foil for Rare, Epic and Showcase, from
  TCGplayer's rarity, since `foilOnly` is never set), else TCGplayer's market
  (last-sold) price, in stock either way.
  It is shown in US$, the currency TCGplayer charges, in every market, as are its ads; the converted figure only ranks the
  row and sits small under it (`lib/native-price.ts`). [2026-12-25](../DECISIONS.md#L30537)
  In Australia it is a row too since 2026-12-28 (owner), right after eBay, in US$ with "ships to Australia, check shipping at checkout", on the
  card page, the sealed page and every quick view: display only, never the best price, a ranking, a saving, an alert, a basket, history or
  JSON-LD (`tcgReferenceRows`, `sealedTcgUsd`, `board.tcgUsd`). [2026-12-28](../DECISIONS.md#L31028) Other references (Cardmarket;
  `tcgplayer_market`) still sit below the comparison, never in it. Its search is read by product id, never in TCGplayer's own shifting
  order, and again until every id has come back; a product under a wrong number is pinned in `PROMO_PRODUCT_OVERRIDES` ([2026-12-22](../DECISIONS.md#L29953)).
  [2026-09-18](../DECISIONS.md#L8181), [2026-09-19](../DECISIONS.md#L8747),
  [2026-09-23](../DECISIONS.md#L10975), [2026-10-02](../DECISIONS.md#L16522),
  [2026-10-26](../DECISIONS.md#L19970)
- **Deal Finder has three views, as tabs under its intro:** "Underpriced vs
  TCGplayer" (the default; the store picker, no Buy-from presets), "Cheapest on
  eBay" (`?view=ebay`, free) and "Underpriced vs eBay" (`?view=vs-ebay`, gated
  like the first): a store on the default list (+ CardTrader in the EU) below
  the cheapest eBay listing, an asking price; store prices are item prices,
  postage extra, and the copy says the gap is smaller by it; % is of the eBay
  price; ties excluded; Canada has both eBay views since 2026-11-10 (its own
  eBay Canada search, [2026-11-10](../DECISIONS.md#L23342)). The store picker is on the
  first view only. `Card.marketPriceCents` is synthetic; never show it.
  [2026-09-21](../DECISIONS.md#L9681), [2026-09-17](../DECISIONS.md#L7801),
  [2026-09-30](../DECISIONS.md#L16000)
- **Stores:** check the match rate before adding one. If a read fails, keep
  yesterday's rows; rows expire after 72h of empty returns, and
  `DECOMMISSIONED_RETAILERS` purges removed stores. Only the keys listed there:
  a store dropped from the registry without its key added keeps its rows
  indefinitely (the 105 such ghost stores were purged on 2026-10-16). A store
  moved to sealed-only goes in `SINGLES_RETIRED_RETAILERS` instead, which drops
  its card rows and keeps its sealed ones. Vet a store by its live match rate
  and where it ships from (`/meta.json`): Canadian stores sat in the US
  and SG markets until 2026-10-16 (two of them). A store's
  `currency` must match its market or its prices are refused
  (`lib/offer-currency.ts`), and every Shopify `?country=` goes through
  `isoCountry` (GB, ES), never our market code.
  Sealed-only stores go in `lib/sealed-stores.ts`, never `RETAILERS` (Shopify,
  product pages, or a store's own JSON feed: `FEED_STORES`, [2026-10-15](../DECISIONS.md#L17542)).
  [2026-09-23](../DECISIONS.md#L11091), [2026-09-23](../DECISIONS.md#L11034),
  [2026-09-24](../DECISIONS.md#L11971), [2026-10-15](../DECISIONS.md#L17453),
  [2026-10-16](../DECISIONS.md#L18060)
- **Sealed offers have three states** (open / sold out / unknown past 72h,
  `lib/sealed-offers.ts`); only open offers set a headline price or a store
  count. [2026-09-24](../DECISIONS.md#L11971). A product page's stock comes
  from the platform's live inventory before schema.org: BigCommerce's BCData
  (`instock` or a live backorder allowance; `purchasable: false` vetoes, `true`
  is never stock) overrides a JSON-LD `PreOrder`, which states the purchase
  mode, not the stock; an unreadable BCData is not evidence of stock. "Checked
  X ago" (`lastSeen`) means the page was read, not that its stock was judged
  right. [2026-10-15](../DECISIONS.md#L17216) A store whose theme locks products to in-store
  purchase invisibly to its feed opts in with `purchaseLockPages` (Thistle
  Tavern): its in-stock sealed rows' pages are re-read and a
  `data-purchase-locked`/`data-instore-only` main block is stored as not in
  stock — one-way, never marking anything in stock. [2026-10-15](../DECISIONS.md#L17382)
- **Deck lines resolve to the STANDARD printing** (`isStandardPrinting` in
  `lib/deck.ts`): not a promo, alt-art, Signature or overnumbered copy, unless
  no standard one exists or the line pins it (`(VEN-197*)`). Every resolver
  caller selects `variant` and `isPromo`. A card slug that changes goes in
  `lib/card-slug-renames.ts`, which keeps the old URL resolving, never in a
  config redirect. Legend names come from `lib/legend-name.ts` in every
  importer. [2026-09-27](../DECISIONS.md#L14955)
- **Matching:** one `FOREIGN_LANG` pattern and one promo-set regex; a sealed
  listing's own title can veto its group. A plain store title (no chase
  signal) drops overnumbered/signature candidates before the cross-set
  check, so a chase reprint in a new set never strands the original's
  name-only listings. [2026-09-10](../DECISIONS.md#L4284),
  [2026-09-20](../DECISIONS.md#L8969), [2026-09-26](../DECISIONS.md#L14021)
  A promo title has to leave exactly one promo of that name (`pickPromo`: metal or not, number and total, set, label), and a Korea-only or
  China-only printing answers only to its own number. Database order must never decide a match: tests run both orders.
  [2026-12-22](../DECISIONS.md#L29934)
- **Card art** comes from the `/card-art` mirror via `cardImageSrc`; OG
  images need PNG (`cardImageForOg`). Grids, lists and thumbnails use the committed
  320w/480w renditions via `cardImageSrcSet`/`cardThumbProps`; only the
  card-detail hero loads the 744px file. `/browse` defaults to "Most popular". [2026-09-13](../DECISIONS.md#L5750),
  [2026-09-22](../DECISIONS.md#L10857)
- **Last known price (2026-10-18, owner):** where the card page's headline
  would read "—" (no live price, no "Last seen" listing) and no market has the
  card in stock, it shows the newest day of the card's own history series (the
  chart's, `getPriceHistory`) in the secondary text colour under "No live
  price", with "Last known price · 15 Oct 2026" as text; the quick view does the
  same. A card stocked in another market keeps "—": the shared series' newest
  point would be that market's live price. Display only (`lib/last-known-price.ts`):
  never a sort, filter, index, mover, deal, alert, basket, value, eBay
  comparison, "cheapest"/"from" claim, JSON-LD, title, description, share image,
  sitemap or export field (`tests/last-known-price.test.ts`). Tiles and lists
  still say "No price yet"; that needs a column the import writes forward.
  [2026-10-18](../DECISIONS.md#L18543)
- **Portfolio value never includes shipping.** Price-drop emails: at most one
  digest per address per week, except Plus/Premium target, below-market and
  restock alerts (and a free account's one target, which rides the daily
  "all" run), which run after both daily imports (refresh-prices.yml's
  `/price-alerts/paid` step). The free `all` run is a refresh-prices.yml step
  straight after the 07:00 import (no vercel.json cron), or a manual run with
  `free_alerts` ticked. Both are gated `!cancelled() && steps.import.outcome ==
  'success'` and never run on push; a push re-import runs the no-email
  `/price-alerts/baseline` pass instead. Every alert email names up to three
  stores with postage and a delivered total only where postage is known
  ("item price, postage extra" otherwise), is fluid (max-width 520px), and
  sends a plain-text part plus List-Unsubscribe one-click headers. Items past
  the 40 a digest renders are held for the next email, never recorded as told.
  [2026-09-15](../DECISIONS.md#L6531),
  [2026-09-21](../DECISIONS.md#L9752), [2026-09-25](../DECISIONS.md#L12842),
  [2026-09-25](../DECISIONS.md#L13128), [2026-09-25](../DECISIONS.md#L13258),
  [2026-09-25](../DECISIONS.md#L13394)
- **Alert emails pause, never delete, by default:** the footer, the inbox
  one-click and /watching write `AlertMute` (per address; the run skips it,
  baselines advance); deleting every watch is a separate explicit button.
  Per-card one-tap links (stop, snooze 30 days, Plus/Premium one target 10%
  under the lower of target and price) are HMAC-signed
  (`lib/alert-actions.ts`, key derived from `AUTH_SECRET`) and act only on a
  POST from the `/alerts/action` confirmation page, never on GET. A one-tap
  target at or above the current alert price is stored already fired there.
  `sanitizeNextPath` rejects backslashes and control characters, and
  `/api/market` re-checks the redirect's origin.
  [2026-09-25](../DECISIONS.md#L13258), [2026-09-25](../DECISIONS.md#L13394)
- **Alerts read the alert price, never Card.lowestPriceCents\*:** the
  cheapest in-stock Near Mint (or unstated) copy seen within 36h at a store,
  CardTrader or TCGplayer US's listing (`lib/alert-price.ts`). No eBay (a
  much cheaper eBay copy is a separate labelled notice since 2026-12-28,
  `lib/cheaper-watch.ts`, and never a baseline), no reference or `derived` rows. `unknown`, never sold out, when
  only stale rows claim stock, when a stale store is cheaper than every fresh
  copy, or when an in-stock row up to 14 days old survives a failing feed. A
  drop must be ≥5% and ≥50 minor units of the reference: the price last
  emailed while under 30 days old, else the drop anchor (`dropAnchorCents`,
  the price before the slide), else the last price. No reminders. A low >40%
  under the last price is held one run and confirmed only within ±5%.
  Targets re-arm above the line or on sell-out and re-fire only 10% further
  down; paid triggers have a 20h per-card cooldown; below-market needs ≥15%
  under TCGplayer market (`tcgMarketFor`, direct, never a `derived` row).
  `ALERT_DAILY_BUDGET` 500 addresses per 20h window (env-overridable; 50 until 2027-01-02), the
  free run at most 400. New watches are seeded from the alert price
  (`alertBaselineSeed`, null when not priced), never `pickPrice`.
  [2026-09-25](../DECISIONS.md#L13128), [2026-09-25](../DECISIONS.md#L13394)
- **Methodology breaks:** `METHODOLOGY_BREAKS` and `dropBreakWindow` live in
  `lib/price-history.ts`; every per-card price-history reader uses them
  (`tests/methodology-breaks.test.ts`), and the Index and portfolio are
  chain-linked across a break. Rising Cards is the exception: it keeps its
  pre-09-23 signals by the owner's call until cards have five weekly points
  on the new basis. /movers is never blank through a break: until any card
  has a week on the new basis (and only within the grace window) it shows the
  last week BEFORE the switch, labelled — opt-in, so no other surface shows a
  stale price as today's. [2026-09-25](../DECISIONS.md#L12842), [2026-09-25](../DECISIONS.md#L13043),
  [2026-09-27](../DECISIONS.md#L14850)
- **Rules text:** `Card.description` comes from Riot's gallery for every set.
  Origins, Proving Grounds, Spiritforged and Unleashed are filled by
  `scripts/backfill-card-text.ts` (maintenance task `backfill-card-text`,
  report-only unless `apply`): fill-only, matched on externalId + name +
  collector number, refused unless it reproduces the stored Vendetta format.
  Never run set-pipeline for those sets (it would duplicate ~950 cards);
  sync-cards never writes the column. Core bracket-marker keywords are
  unscoped; Empower/Flow/Burn and the plain-word predicates stay on Vendetta.
  [2026-09-25](../DECISIONS.md#L12375)
- **Hand-catalogued reveals:** a card Riot's gallery doesn't carry yet goes
  in `manual-cards.json` only when its number, rarity gem and text all read
  off a finished card image. Radiance matches Riot's card gallery, all 177
  printings (8 October; 164 on 7 October, 130 on 5 October, 84 on 30 September): image, name, number, rarity and rules text from the gallery
  (text in the importer's [S]/[T]/[N]/[A]/[C] token format), and domain,
  type and stats from the printed card, because the gallery's metadata
  fields are wrong for many Radiance cards. So the scheduled Radiance import
  runs as a dry run. A printing no Riot source shows is retired through
  `RETIRED` in `add-manual-cards.ts`. A retired card that user data points at
  is merged into the printing it really was (`mergeInto`: every user row
  moves, then the card goes, in one transaction; any unique-key clash keeps
  it) or, with no `mergeInto`, kept. A slug moves only through
  `CARD_SLUG_RENAMES`. The gallery import
  skips a printing already catalogued by hand (same set + number). A card a preview partner shows before Riot's gallery does goes in from that partner's finished English image, self-hosted until Riot's asset exists; a non-English printing alone is not enough. Read the image Riot serves for a number, not only the number: RAD 169, 171 and 174 are each an unsigned overnumber (Riot's image) plus a signed \* twin (so are 168 and 170), and nothing is in `RETIRED` now. A gallery's own Might and domain are not trusted either (a gear with Might 3, Entrenched Boar "Colorless"): Might is stored for Units only and each new row is checked against the printed card. A watermarked or low-resolution partner image is held back, not hosted. Article
  markdown writes a Signature number as `169\*/167`.
  [2026-09-29](../DECISIONS.md#L15513), [2026-09-30](../DECISIONS.md#L15766), [2026-09-30](../DECISIONS.md#L15794), [2026-09-30](../DECISIONS.md#L15921), [2026-09-30](../DECISIONS.md#L15941), [2026-10-02](../DECISIONS.md#L16445), [2026-10-05](../DECISIONS.md#L16646), [2026-10-07](../DECISIONS.md#L16713), [2026-10-08](../DECISIONS.md#L16772)
- **First-listing and restock alerts:** a watch with a null baseline (no
  price in that market when it was created) gets one "now listed" email when
  the card lists — "open for pre-order" while its set is unreleased, which
  never becomes the drop reference. A watch that sold out (`soldOutAt`) for
  20h+ and was seen sold out by two runs (`soldOutRuns`) gets "back in
  stock"; a pre-2026-09-25 Card-price baseline that reads sold out is reset
  to no price instead. Both sit inside the weekly per-address cap and at
  most 25 new digests a run. Offering an alert on a card with no price
  names that notice ("pre-order alert", "in-stock alert"), never a drop,
  in QuickView and its email modal too. [2026-09-25](../DECISIONS.md#L12574),
  [2026-09-25](../DECISIONS.md#L13128), [2026-09-25](../DECISIONS.md#L13394),
  [2026-09-26](../DECISIONS.md#L13640)
- **Release alerts are their own type** (`SetReleaseAlert`, Radiance first):
  at most two emails per address and set — singles get a store price in its
  market (a card-page signup waits for that card), a sold-out pre-order
  restocks — capped per run, POST-only unsubscribe, no affiliate links. Blog
  and guide card mentions link to the card with a viewer-market price chip,
  resolved at ISR time; single-word card names are never auto-linked.
  [2026-09-26](../DECISIONS.md#L14074)
- **Postage is measured, never guessed:** Best Basket, portfolio
  replacement cost and store pages price delivery with `shippingFor()`
  (lib/shipping.ts) from `src/lib/shipping-rates.json`, built by
  `scripts/build-shipping-rates.ts` from the checkout probe (never edit it by
  hand). A letter applies only within the value and card count it was seen
  on; free postage only from a measured threshold; an unknown region is
  priced at the highest regional rate, a US region between two measured
  cities at the dearer, US/CA "Elsewhere" as a floor ("from"). An unmeasured
  store is charged at least its market's highest measured one-card rate and
  labelled "est.". `shipping-rates.yml` re-measures monthly and never
  commits. [2026-09-25](../DECISIONS.md#L12689),
  [2026-09-25](../DECISIONS.md#L12803), [2026-09-25](../DECISIONS.md#L12831)
- **Auto-renew is on by default** with no in-site off button; switching off
  stays in the Stripe portal. The paid-renewal reminder is built on
  `feedback/auto-renew` and held for Stripe test-mode testing.
  [2026-09-25](../DECISIONS.md#L12831)

## Pokémon section (beta)

- **Back since 2026-11-01 (owner), with no database:** its data is committed JSON in
  `data/pokemon/` (`lib/pokemon/store.ts`), written by `pokemon-import.yml` and committed
  to main without the deploy marker (`scripts/pokemon/publish-data.sh`); traced into the
  `/pokemon` functions only. On when the build carries `data/pokemon/products.json`
  (`POKEMON_DATA_BUILT`, `next.config.js`) unless `NEXT_PUBLIC_POKEMON_SECTION=0`. The
  2026-10-30 pause and its DexCompare 301s are gone; the import is in the ops monitor's jobs.
  [2026-10-30](../DECISIONS.md#L20873), [2026-11-01](../DECISIONS.md#L21224)
- **Self-contained, removable, off by default (2026-10-01, owner: "if there is
  an issue, I can just completely remove all the Pokemon"):** `/pokemon` prices
  English Pokémon sealed (Sword & Shield onward) in all six markets from its own
  files (`data/pokemon/`, above; its own Neon project until 2026-10-23) — never
  RM5 or history. Off, every route 404s and the nav link, homepage
  promo, sitemap section, robots.txt and llms.txt entries vanish. Six Riftbound
  files know it exists, pinned by `tests/pokemon-isolation.test.ts`; the
  removal table is in `docs/pokemon/README.md`. Daily import
  (`pokemon-import.yml`, schedule only) from TCGCSV; eBay is Riftbound's first:
  Pokémon searches only at 21:47 UTC, after both Riftbound runs, and spends
  `min(60, remaining − 2500)` (nothing when unknown) on the last 12 months' sets
  [2026-10-01](../DECISIONS.md#L16335);
  Cardmarket is built but off (`POKEMON_CARDMARKET`) pending the owner's
  permission question; product pages noindex until `POKEMON_INDEX_PRODUCTS=1`.
  eBay queries go through `pokemonEbayQuery` ("Pokemon" once), never
  `riftboundEbayQuery`; affiliate sub-ids carry `pkmn`. The site's price rules
  apply unchanged. [2026-10-01](../DECISIONS.md#L16105)
- **Home, hubs, blog and distribution (2026-10-01):** `/pokemon` is the
  section's home; three kind hubs and `/pokemon/price-per-pack` own the head
  terms; product pages index only through the stage-1 gate
  (`lib/pokemon/index-gate.ts`: box, ETB, PC ETB, bundle with a known pack
  count) and only once `POKEMON_INDEX_PRODUCTS=1`, which waits on an audit with
  no `pokemon-product` cluster (never padding). The blog is its own registry
  (`lib/pokemon/blog/`, never `ARTICLES`); posts land as drafts that 404 in
  production until Bill approves. Shared figures come from `lib/pokemon/value.ts`
  only; per-pack comparisons pick by price per pack. No MSRP/RRP, no "deal",
  dates "TCGplayer lists", "as of" not "today" (`tests/pokemon-copy.test.ts`).
  Titles absolute ≤60 via `pokemonMeta` with an explicit share image. Reaching
  communities that ban links: price share cards and copy-as-text buttons, never
  promo posts; the Pokémon Discord app was built and then removed by the owner.
  [2026-10-01](../DECISIONS.md#L16219)
- **Connected to DexCompare (2026-10-15, owner: "connect it to Dex Compare …
  seamless"):** keep both sites, joined exactly by TCGplayer productId (DexCompare's
  TCGplayer images), never by name. `getDexMarket` (self-cached, no database)
  reads DexCompare's public browse index; product boards, the quick view, the
  every-market table, tiles, kind hubs, set pages, the home band and the subnav
  show its store figures and link it. It is never an offer row, never ranked in
  the comparison, and never feeds per-pack rankings or prose. A price is quoted
  only as a store's (`storePriceCents`): never when TCGplayer is in DexCompare's
  figure. A sold-out or set-only block goes after the eBay search. The fetch
  never passes `cache: "no-store"` (it breaks ISR inside `unstable_cache`). Every DexCompare link opens
  a new tab, `rel="nofollow noopener"`, `pokemon_dexcompare_click`, except the visible "store prices" lists on the indexable pages (set pages,
  kind hubs, `/pokemon/sealed` page 1, price per pack: one followed link per product with 2+ stores on DexCompare, US/AU/UK/CA only,
  [2026-11-16](../DECISIONS.md)). DexCompare
  links back through `/pokemon/tcgplayer/<id>`. The ops monitor watches the index
  (`partner:dexcompare`). [2026-10-15](../DECISIONS.md#L17162)

## Removed, declined, kept

- **Card scanner (2026-11-19):** `/scan`, open to everyone signed in (5 a day free, 100 Premium, admins unlimited;
  `SCAN_PUBLIC=0` closes it); a live viewfinder that finds, outlines and captures the card on its own (`camera=(self)` on `/scan` only); one Haiku 5.5
  read of name + set + number, our pure matcher picks the printing, the quick view shows prices; never eBay, photo never
  stored, `SCAN_DAILY_CAP` 1,000 a day. [2026-11-19](../DECISIONS.md#L24530), [2026-11-19 v2](../DECISIONS.md#L24786)
- **iPhone card scanner apps (2027-01-02):** three native apps in `scanner-ios/` (Rift, Dex, MTG) that read cards on the phone, free, no account;
  only an unsure card's picture goes to `/api/scan/app`, if the person said yes, 1,000 a day; card lists from `scanner-packs.yml`. [2027-01-02](../DECISIONS.md#2027-01-02-iphone-card-scanner-apps-read-on-the-phone)
- **Community pull rates (2026-11-26):** members add packs and every Epic-and-up pull from the pull tracker (tapped or
  scanned) to `/api/pulls`; two private tables, 10 logs a day, 480 packs a set per member, three hits a pack at most.
  `/pull-rates` pages show only per-set totals beside Riot's odds, and nothing per tier until 3 members and 24 packs; a set
  page is noindex until then. Legacy logging opens at Pre-Rift, 22 Jan 2027. [2026-11-26](../DECISIONS.md#2026-11-26--community-pull-rates)
- **Sister scanner read (2026-11-20):** `POST /api/scan/read` serves TCG Singles DB only (exact origin), one Haiku read, 5 a
  visitor a day by salted IP hash, 500 a day per sister; the sister matches. [2026-11-20](../DECISIONS.md#L25037)
- **Meta decks:** never from a hand copy; rebuild a meta/tier list only from
  a licensed source. `/decks` is live again (2026-09-26) as the PLAYER-published
  library only — signed-in publishes and owner imports, nothing seeded, no
  redirect. [2026-09-12](../DECISIONS.md#L5565), [2026-09-26](../DECISIONS.md#L14127)
- **Also removed:** Market Pulse and the domain chips; the card page's
  "Embed this live price" (`/embed` still offers the widgets); the per-card
  eBay auction pass. [2026-09-17](../DECISIONS.md#L7959),
  [2026-09-21](../DECISIONS.md#L9560), [2026-09-16](../DECISIONS.md#L6683)
- **Ten features deleted (2026-10-16):** the Discord price bot (back
  2026-10-27, below) and daily Discord post, marketplace leftovers, the Shopify cart API, the MCP server,
  store consulting, Sealed Bid, Card Smash, Zoomed In, Price Check and
  `/community`. Their tables stay (no drops); every page 301s
  (`tests/feature-cleanup.test.ts`). The Pokémon section stays (owner).
- **Discord price bot back (owner, 2026-10-27):** `/price`, `/deck` (one-tap
  TCGplayer cart) and `/pricebot` for all seven games, HTTP interactions only,
  no database; every reply opens with `#ad`; the owner switches it on, and it is
  removed again if it is not near 30 clicks a day a month after promotion.
  [2026-10-27](../DECISIONS.md#L20462) Since 2026-11-03 also `/daily` (the
  site's daily puzzle, posted publicly) and Cyberpunk; the daily
  `discord-commands.yml` finishes the set-up itself once the key is live, so
  the owner's part is one short sitting. [2026-11-03](../DECISIONS.md#L21792)
- **No AI calls, no Speed Insights (2026-10-16):** Trade Roast (and its
  Gremlin box) and the unrendered AI card insight are gone with the Anthropic
  SDK; the site makes no model call. Speed Insights is removed (billed, unread).
  Web Analytics stays; the keep-warm went on 2026-11-07. [2026-10-16](../DECISIONS.md#L18248)
  [2026-10-16](../DECISIONS.md#L18206)
- **Declined:** a locked popup ✕; guest checkout (deferred); a Radiance post blitz; open-ended paid ads (a measured test is allowed, 2026-10-16); a static rule-2
  egress test; a static landscape header or
  a 44px desktop switcher; re-ranking eBay above a cheaper store (declined
  09-26; adopted for the pre-order table only on 10-15, [2026-10-15](../DECISIONS.md#L17284)), an eBay
  "Money Back Guarantee" claim, a card-page "#N of M" eBay module, affiliate
  links in emails. [2026-09-26](../DECISIONS.md#L13751),
  [2026-09-14](../DECISIONS.md#L6134),
  [2026-09-13](../DECISIONS.md#L5890), [2026-09-16](../DECISIONS.md#L6598),
  [2026-09-21](../DECISIONS.md#L9560), [2026-09-14](../DECISIONS.md#L6263),
  [2026-09-23](../DECISIONS.md#L11201). (A minimum "real drop" threshold, once
  declined, was set on [2026-09-25](../DECISIONS.md#L13128).)
- **Kept on purpose:** the client-only `ssr: false` overlays. Premium's nav
  prominence, kept on purpose until then, was reversed on 2026-09-28 (plain
  "Pricing" links). [2026-09-16](../DECISIONS.md#L6834),
  [2026-09-22](../DECISIONS.md#L10328), [2026-09-28](../DECISIONS.md#L14549)

## UI conventions

- **Tap targets:** `.btn`, `.input` and `min-h-11` are 44px. `.tap-icon` is
  44px below sm and 36px from sm with a mouse. All are 48px on a coarse
  pointer at any width, and `.tap-link` extends that to text links. Shrink an
  icon inside an unchanged tap box. [2026-08-17](../DECISIONS.md#L2030),
  [2026-09-16](../DECISIONS.md#L7242), [2026-09-23](../DECISIONS.md#L11201)
- **Desktop-only compact resets use `sm:[@media(pointer:fine)]:…`**; a bare
  `sm:min-h-0` cancels the touch floor on tablets.
  [2026-09-18](../DECISIONS.md#L8417), [2026-09-23](../DECISIONS.md#L11348)
- **Layout:** every grid gets a base `grid-cols-1`; rows of controls wrap;
  `body{overflow-x:clip}` is only a backstop. Audit phones at DPR 2.
  [2026-09-22](../DECISIONS.md#L10643), [2026-09-23](../DECISIONS.md#L11201)
- **A client component prints the same words on the server and in every browser (2026-11-13):** a date or a number it
  draws into the server HTML is formatted with a fixed locale (`formatDayUtc` for a day, `toLocaleString("en-US")` for a
  count), never the visitor's own (`toLocaleString()`, `toLocaleDateString(undefined, …)`): one differing text node makes
  React 18 throw the server's HTML away and render the whole document again, which the card page did for every visitor west
  of UTC. `tests/hydration-locale.test.ts` scans every public client component; a value that only exists in the browser is
  listed there with its reason. [2026-11-13](../DECISIONS.md#L23625)
- **Theme:** dark by default, no `prefers-color-scheme`. Light is a `theme`
  cookie stamped before paint; the root layout never reads cookies.
  [2026-09-12](../DECISIONS.md#L5530)
- **Brand (2026-10-16, green again 2026-11-20):** Riftbound's teal-navy ink,
  Cinzel headings (the Beaufort stand-in), Inter body, and RiftCompare GREEN as
  the one accent (`brand-*`, `#1ea65c`; `#34d17e` as text on dark, `#157a45` in
  light): the owner disliked the rebrand's orange logo and text. The logo is the
  R mark (`public/brand/r-mark.svg`, a CSS mask over the `--rc-flame` green
  gradient) beside "Rift" + "Compare" as live mixed-case text, "Compare" in the
  same gradient (owner: not all caps). The gradient is decoration only (the
  logo, the H1's "Riftbound"). Purchases use `buy` / `.btn-buy` (the same
  green): every store's buy button, Premium's checkout, the Cheapest and
  savings chips. eBay stays blue, the header's Premium link gold. The homepage
  hero moves (RiftEmbers, `.rb-vortex`, `.rb-flame-live`, `.rb-search-aura`),
  stilled by reduced motion. Mask classes live in `@layer components`, or they
  beat `hidden`. `lib/brand.ts` holds the hexes for OG images and email.
  [2026-10-16](../DECISIONS.md#L17677), [2026-10-16](../DECISIONS.md#L17713), [2026-11-20](../DECISIONS.md#L24935)
- **Seasons and scroll motion (2026-10-16):** a season is a local-date window
  (`lib/season.ts`; Halloween 16-31 Oct, Christmas 1 Nov to 23 Dec, then Boxing Day sales: DECISIONS.md 2026-12-23) stamped
  as `data-season` on `<html>` before paint, so it starts and ends with no
  deploy; `?season=halloween|christmas|off` previews it. Anything a boot script stamps outside React's props needs an
  observer to survive a failed hydration, which resets `<html>`/`<body>`
  attributes ([2026-10-16](../DECISIONS.md#L17916)). Season markup lives in
  its own components (`NocturneComing`, `HalloweenDecor`, `ChristmasGifts`),
  so a season comes out by deleting them. Christmas is a few tasteful accents
  in the site's own colours (a gift-guide banner, a 3px cranberry/pine
  hairline, the two colours as tokens on the gifts pill and sale strip; one off
  switch, `CHRISTMAS_FESTIVE_LAYER`), plus, since the owner asked on 2026-11-20,
  a Santa hat on the header's logo (the `xmas-logo` block, CSS only; its
  string of lights under the header was removed on 2026-11-26, the owner
  disliked it): no snow, art, stripes or palette swap, on
  any sister site; the theme must match the domain
  ([2026-11-08](../DECISIONS.md#L22966), [2026-11-12](../DECISIONS.md#L23420), [2026-11-20](../DECISIONS.md#L24952), [2026-11-26](../DECISIONS.md#L25743)).
  Scroll motion is scroll-driven CSS (scroll/view timelines; transform and
  opacity only) under `@supports` and no-preference; `Reveal` steps aside where
  it runs. No scroll-jacking library. Riftbound 2048 is retired
  (`/games/twenty48` → `/games`). [2026-10-16](../DECISIONS.md#L17797)
- **Details:** `.scroll-mt-header` goes on the element carrying the id.
  Fields are 16px on phones. Every `outline-none` has a `focus-visible:`
  ring. Motion uses `usePresence()`, no library. `SearchBar` must not use
  `useSearchParams()`. Route files export only Next's names. Analytics go
  through one `trackEvent()`. [2026-09-23](../DECISIONS.md#L11201),
  [2026-09-21](../DECISIONS.md#L10095), [2026-09-16](../DECISIONS.md#L6598),
  [2026-09-22](../DECISIONS.md#L10285), [2026-09-21](../DECISIONS.md#L9351),
  [2026-08-17](../DECISIONS.md#L3358)
- **Verification:** measure in a real browser; a deploy is not a
  verification. ESLint skips dot-directories. Checker agents return strings
  and never edit files. [2026-09-18](../DECISIONS.md#L8349),
  [2026-09-21](../DECISIONS.md#L9908), [2026-09-23](../DECISIONS.md#L11201)
