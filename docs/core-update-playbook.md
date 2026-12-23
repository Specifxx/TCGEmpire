# Core update playbook

Owner, 7 Dec 2026: "we need to be well prepared for the next core update". Google pre-announced a December 2026 core update on
24 Nov (no start date; "longer and more complex questions", personalised results). This is the one page to follow before, during
and after any core update. The numbers behind it are in `/mnt/project-files/seo/core-update-readiness-2026-12-07/`.

## What November taught us (10 to 24 Nov 2026)

| Held or grew | Erased or demoted |
|---|---|
| Rift and OP card pages: 8,000 to 10,000 characters of their own data (prices by store, history, printings) | Gundam, YGO, Cyberpunk card pages: 1,000 to 2,500 characters |
| MTG and Dex sealed pages and guides: 10,000 to 24,000 characters, written to help a buyer decide | TCG Prices: 84% of its sitemap never shown, fell site-wide on 25 Nov |
| Rift set page: 27,000 characters, position 10 | Set and list pages that only list (YGO 1,100 to 2,000 characters) |
| Sites people search for by name | Sites with no outside links and no brand searches |

A drop is a quality verdict on the whole site, not an indexing bug. Indexing requests do not fix it, and recovery usually waits
for the next core update. So December is a risk for the sites still standing (Rift, MTG, Dex, Lorcana, Cyberpunk) and the first
real chance of recovery for the rest.

## Before the update: the checklist every site is held to

1. **No thin page is indexable.** A product, card or set page needs its own data text (aim for 5,000+ visible characters on a page
   we want ranked; under 2,500 is the erased profile). A page that cannot reach it is noindex,follow and out of the sitemap.
   Its URL never 404s (URL freeze).
2. **The sitemap lists only pages worth showing.** Read `gsc-trend`'s zero-impression share: over half of a sitemap unseen for 90
   days is the TCG Prices profile. Stop adding before pruning.
3. **Decision-first.** Titles and h1/h2 are about the choice (best price, where to buy now, is it worth it, cheapest in stock);
   the page answers the buyer's next question.
4. **Two of our hosts never compete for one product.**
5. **Ads sit below the content**, never above a price or the first screen; one prompt a visit.
6. **Speed is clean**: no layout shift, no heavy script above the fold (`probe-deploy.yml` `speed` input).
7. **Trust basics**: about page naming Bill and George, contact, how prices are sourced, "Published by" on guides, no invented
   price, date, pack count or stock state.
8. **Links**: every page reachable from a hub; one footer link to our other sites; outside links earned, never bought.
9. **No new page type** on a demoted site (OP, YGO, TCG Prices, Lorcana) until it recovers.
10. **Freeze**: once Google's dashboard shows the rollout has started, nothing structural ships on any site (below).

## The watch

`core-update-watch.yml` runs daily at 08:41 UTC (`scripts/core-update-watch.ts`, judged by `src/lib/seo/core-watch.ts`):

- **Baseline**: 21 Nov to 4 Dec 2026, frozen (median impressions and clicks a day, position). Change it only with the repository
  variable `CORE_WATCH_BASELINE` after an update has settled.
- **Judged on** the newest three settled days (Search Console's last two days are provisional).
- **RED** (logged in the run and its summary; since 23 Dec the run never fails, because a failed run emails the owner, who asked for no watch emails): every one of those three days under 60% of the baseline
  impressions, or clicks under half on a site with 10+ clicks a day.
- **WATCH** (in the log only): three-day mean under 80%.
- **QUIET**: a site under 30 impressions a day in the baseline has nothing to lose; the watch calls out its recovery ("UP") instead.
- **MOVED** (23 Dec): a site whose every page redirects to another of ours (`MOVED_SITES`: BandaiCompare, merged into TCG Prices on
  26 Nov, and dexcompare.app) is listed and never judged: Google dropping its old addresses is the redirects working. BandaiCompare
  had turned the run red on 21 and 22 Dec, the only red site both days. Add a site there on the day it is merged or moved.
- It prints Google's Search Status Dashboard ranking entries, so the log says whether an update is open.
- **Day-0 alarm** (10 Dec): the first two days after an open core-update entry stops reading as the preannouncement
  (`coreRollout`), the log says `ROLLOUT OPEN ... FREEZE` (logged only since 23 Dec; no email).
  Every later run only logs `ROLLOUT OPEN` until Google marks the update complete.
- `CORE_WATCH_MUTE_UNTIL` keeps the run green for a confirmed drop that is being handled.

## When the rollout starts: the first two weeks

**Day 0 (Google's dashboard shows the update open)**
- Note the start time in the SEO thread and add a Search Console annotation on Rift, MTG and Dex.
- Freeze: no template, URL, title-pattern, sitemap-rule, robots or internal-link change on any site until the dashboard shows the
  update finished. Guides, price data, bug fixes and store additions carry on as normal.

**Days 1 to 14 (rollout)**
- Read the watch each morning. One bad day is noise; the watch needs three settled days.
- A site turns RED: run `gsc-diagnose` for that property (device, country, page type, brand against non-brand) and `gsc-pagetypes`.
  Write down which templates lost and which held. Change nothing on that site yet.
- A site turns UP: write down which templates came back. Do not "double down" mid-rollout.

**After the dashboard shows the update finished**
- Wait seven full days, then compare that week with 21 Nov to 4 Dec (Google's own guidance).
- Only then ship from the recovery kit, one site and one change at a time, and set `CORE_WATCH_BASELINE` to the new settled weeks.

### What NOT to do

- No panic changes during the rollout: rankings move for the whole two weeks and a change makes the read impossible.
- No mass indexing requests, no sitemap resubmits to "wake Google up": a quality verdict is not an indexing fault.
- No URL changes, host changes or redirects of dropped pages (URL freeze). No deleting pages: noindex,follow, URL stays.
- No reverting the November fixes (thin-page gates, `SET_INDEX_MIN`, sister noindex) because a number dipped.
- No new page types, no doorway pages, no bulk AI text to pad thin pages: padding is what the update demotes.
- No moving ads above content to "make up" lost earnings.
- Do not judge by position alone: new deep queries drag the average while clicks hold (Rift, 28 Nov).
- Do not treat a brand-search dip (Reddit hype ending) as an update hit: split brand from non-brand first.

## The recovery kit: what ships the day a drop is confirmed (after the rollout ends)

Ordered. Each is small, reversible and already scoped.

1. **MTG**: DONE BEFORE THE ROLLOUT (owner, 10 Dec; mtgcompare #432): every card page is out of Google (`CARD_PAGES_IN_GOOGLE =
   false`, noindex,follow, card sitemaps empty; pages live and linked). After the update settles, decide with the owner whether any
   card pages go back in; `INDEX_HOLD_UNTIL` (15 Jan 2027) still holds the back-catalogue release.
2. **Rift**: noindex,follow the thinnest hubs that lost (keyword and champion hubs under 4,500 characters, store pages with no
   offers); card pages stay (10,000 characters).
3. **Dex**: content is rich; if it drops, the cause is the young .io domain. No template change: guides and outside links only.
4. **Lorcana, Cyberpunk** (card pages 2,300 to 3,000 characters): gate card pages to those with 2+ stores or an impression in
   90 days; port the "buyer's read" block (`buyer-read.ts`, master copy in ygocompare).
5. **Any site**: per lost template, run the thin-page audit (own words per page), add data text or noindex; re-read after 14 days.
6. **Earnings side**: when Google clicks fall, lean on the owned channels the same week (Discord drops, email, Reddit cadence);
   they do not depend on the update.
7. Record what was shipped and when in DECISIONS.md and the SEO thread, then re-baseline the watch.
