#!/usr/bin/env bash
# Pushes the current Prisma schema to the operational (and history) database before
# `next build` runs, so a deploy can never ship code that expects a column the live
# database doesn't have yet. Invoked from package.json's `build` script.
#
# EXTRACTED FROM AN INLINE ONE-LINER on purpose. This used to be a single JSON-escaped
# bash command in package.json, dense enough that a misplaced quote would be invisible
# until it broke a build. A real .sh file can be syntax-checked (`bash -n`) and diffed
# sanely.
#
# WHY THE DIAGNOSTIC LINE MATTERS: this repo has hit the same shape of bug twice
# before — a P1001 "can't reach database server" that turned out to be a workflow
# silently resolving to an old, exhausted fallback database because the current one
# (RM3, then RH5) wasn't actually set in that specific environment (see the RM3/RH5
# history in lib/db.ts and lib/db-history.ts). Every time, root-causing it took
# several round trips because nothing in the failing log said WHICH database it had
# resolved to. This script names the winning variable, in the SAME log stream a P1001
# appears in, so that question never has to be asked again.
set -uo pipefail

# The CURRENT project for each database. Declared once, here, because the "you
# resolved to a dead fallback" warnings below used to hard-code the name in the
# condition AND in the message text — three places per database, and a cutover
# updated the chain but not the warnings. That is not hypothetical: after the
# RM3->RM4 and RH6->RH7 cutovers on 2026-08-04, every production deploy printed
# a ::warning:: naming the CURRENT database as the "exhausted/dead fallback". A
# warning that cries wolf on every green build is worse than no warning,
# because it teaches you to scroll past the one line that was supposed to
# answer "which database did this build actually write to?".
#
# tests/db-chain.test.ts asserts these two values still match the head of each
# chain, so the next cutover fails a test instead of quietly lying in a log.
#
# CUT OVER TO RM3 ON 2026-09-22 (RM12 was approaching its 5 GB monthly
# transfer allowance four days into service): RM3 is the ONLY operational
# variable now (see the long note on OPERATIONAL_VARS in src/lib/db-chains.ts
# for why the chain stays a single name, not a fallback chain, and for why the
# target is RM3 rather than the DATABASE_URL secret this was first asked to be).
# RM3 is a RECYCLED project (the third this site ever used, live until
# ~2026-08-04), not a fresh one — a 2026-09-22 probe-databases run found it
# holding a stale early-August snapshot far behind RM12 on every metric, and
# migrate-main-db-rm12-to-rm3 then wiped and replaced it with a
# row-count-verified copy of RM12 (User 379, every table matching).
#
# CUT OVER TO RM7 ON 2026-10-09 (RM6 was nearly at its 5 GB monthly transfer
# allowance five days into service); migrate-main-db-rm6-to-rm7 copied RM6 onto
# the recycled RM7 and verified every table. See OPERATIONAL_VARS.
#
# CUT OVER TO RM8 ON 2026-10-14 (RM7 reached its 5 GB monthly transfer allowance
# five days into service); migrate-main-db-rm7-to-rm8 copied RM7 onto the
# recycled RM8 and verified every table (49 tables; User 476, RetailerPrice
# 138,798). See OPERATIONAL_VARS.
#
# CUT OVER TO RM9 ON 2026-10-17 (RM8 reached its 5 GB monthly transfer allowance
# three days into service); migrate-main-db-rm8-to-rm9 copied RM8 onto the
# recycled RM9 and verified every table (57 tables; User 483, RetailerPrice 183,510). See OPERATIONAL_VARS.
#
# CUT OVER TO RM10 ON 2026-10-25 (RM9 reached its 5 GB monthly transfer allowance
# eight days into service); migrate-main-db-rm9-to-rm10 copied RM9 onto the
# recycled RM10 and verified every table (User 525, RetailerPrice 196,583).
#
# CUT OVER TO RM11 ON 2026-11-06 (RM10 reached its 5 GB monthly transfer allowance
# twelve days into service); migrate-main-db-rm10-to-rm11 copied RM10 onto the
# recycled RM11 and verified every table.
#
# CUT OVER TO RM12 ON 2026-11-16 (RM11 was on course for its 5 GB monthly transfer
# allowance around 2026-11-21); migrate-main-db-rm11-to-rm12 copied RM11 onto the
# recycled RM12 and verified every table.
#
# CUT OVER TO RM9 ON 2026-11-22 (RM12 was on course for its 5 GB monthly transfer
# allowance around 2026-11-27); migrate-main-db-rm12-to-rm9 copied RM12 onto the
# recycled RM9 and verified every table.
#
# CUT OVER TO RM12 ON 2026-12-15 (RM6 had used 80 of its 100 free compute hours a
# week in); migrate-main-db-rm6-to-rm12 copied RM6 onto the recycled RM12 and
# verified every table.
#
# CUT OVER TO RM11 ON 2026-12-22 (RM12 had used 83 of its 100 free compute hours a
# week in); migrate-main-db-rm12-to-rm11 copied RM12 onto the recycled RM11 and
# verified every table.
CURRENT_OP="RM11"
# CUT OVER TO HISTORY_DATABASE_URL_4 ON 2026-09-26 (HISTORY_DATABASE_URL_3
# reached its 5 GB monthly transfer allowance four days into service).
# HISTORY_DATABASE_URL_4 is a RECYCLED project — retired since 2026-08-21 — not
# a fresh one — migrate-history-db-to-hdu4 (a full pg_dump/restore, row-count
# verified: Card 1,447, ClickEvent 698, PriceHistory 425,410) moved history
# onto it, re-run once immediately before this cutover. See the long note on
# HISTORY_URL in src/lib/db-history.ts and on HISTORY_VARS in
# src/lib/db-chains.ts for the full account, including why RH5 (tried first)
# was refused. The chains are CURRENT-first, not newest-first.
CURRENT_HIST="HISTORY_DATABASE_URL_4"

# Only push schema for a real Vercel production/preview build with a database
# configured. A local `next build` (no database vars) must not try to reach anything.
#
# GATES ON RM3, not bare DATABASE_URL. The original check was
# `['production','preview'].includes(VERCEL_ENV) && DATABASE_URL`, written when
# DATABASE_URL was the only operational variable, then widened as the chain grew
# and narrowed back down here on 2026-08-23 when the chain was replaced by a
# single name. See the long note on OPERATIONAL_VARS in src/lib/db-chains.ts for
# why a fallback chain was replaced rather than just rotated this time.
# A PRODUCTION build WITHOUT the operational variable fails here (2026-10-04,
# the RM5 -> RM6 cutover). The gate below used to skip quietly in that case, and
# the app then deployed resolving no database at all ("operational database
# resolved from NONE"): every DB-backed page broken behind a green build. Failing
# keeps the previous deployment serving until the variable is set in Vercel.
if [ "${VERCEL_ENV:-}" = "production" ] && [ -z "${RM11:-}" ]; then
  echo "::error::[build-db-push] RM11 is not set for this Vercel PRODUCTION build, so the app would deploy with no operational database. Set RM11 in Vercel (Production, Preview and Development) and redeploy. Failing the build so the current deployment keeps serving."
  exit 1
fi

if ! { [ "${VERCEL_ENV:-}" = "production" ] || [ "${VERCEL_ENV:-}" = "preview" ]; } \
   || [ -z "${RM11:-}" ]; then
  echo "[build-db-push] not a Vercel production/preview build with an operational database set (RM11) — skipping schema push."
  exit 0
fi

# EXPORT, because DATABASE_URL is the only name `prisma db push` reads — RM3
# must be copied into it or `prisma db push` would migrate whatever DATABASE_URL
# happens to hold while the app (src/lib/db-chains.ts) reads RM3. A green deploy
# against an un-migrated database is exactly the failure this script exists to
# prevent.
export DATABASE_URL="$RM11"
SOURCE="RM11"
# Name the winner, never the value (it's a credential). There is only one
# possible value now (the gate above already required RM3 to be set), but this
# stays as the one line that answers "which database did this build actually
# write to?" without anyone having to guess from a bare P1001 host.
echo "[build-db-push] operational DB source for this build: $SOURCE"

# A failed push doesn't fail the build — see the block comment at the bottom for why.
if ! prisma db push --skip-generate --accept-data-loss; then
  echo "::error::[build-db-push] prisma db push FAILED against ${SOURCE} — deployed code and the live database are now out of sync; run the maintenance.yml db-push job ASAP"
fi

# History database (PriceHistory/ClickEvent) — same optional, best-effort push.
#
# BUG FIXED 2026-07-31 (this chain used to read the two OLDEST, long-dead
# projects, reversed): fixed again 2026-08-19 for the _2 -> _3 rotation, and
# again 2026-08-21 for the _3 -> _4 rotation, and again 2026-09-22 for the
# _2 -> _3 rotation. This chain MIRRORS
# src/lib/db-history.ts exactly, CURRENT-first. Keep the two in sync — if you
# rotate there, rotate here into the same position.
# tests/db-chain.test.ts compares the two lists and fails if they drift.
if [ -n "${HISTORY_DATABASE_URL_4:-}" ]; then
  HIST="$HISTORY_DATABASE_URL_4"; HIST_SOURCE="HISTORY_DATABASE_URL_4"
elif [ -n "${HISTORY_DATABASE_URL_3:-}" ]; then
  # Rollback: it is what HISTORY_DATABASE_URL_4 was restored FROM, so it holds
  # the same GLOBAL series — a genuinely safe fallback.
  HIST="$HISTORY_DATABASE_URL_3"; HIST_SOURCE="HISTORY_DATABASE_URL_3"
else
  # No separate history project — history shares the operational database, which
  # the push above already covered. RH10/RH9/RH8/RH7/RH6/RH11 are retired or
  # unset; HISTORY_DATABASE_URL and _2 were superseded earlier. RH5 is
  # NOT a history project at all — it holds 85 User rows (see db-chains.ts).
  HIST=""; HIST_SOURCE=""
fi

if [ -n "$HIST" ]; then
  # Same rule as the operational push above: name the winning variable, never its
  # value. If this says anything other than $CURRENT_HIST, that variable is missing
  # from THIS Vercel environment/scope — which means the schema is being pushed to
  # an exhausted project while the app reads a brand-new, TABLE-LESS one.
  echo "[build-db-push] history DB source for this build: $HIST_SOURCE"
  if [ "$HIST_SOURCE" != "$CURRENT_HIST" ]; then
    echo "::warning::[build-db-push] ${CURRENT_HIST} is not visible in this build (VERCEL_ENV=${VERCEL_ENV:-unset}) — falling back to ${HIST_SOURCE}, which db-history.ts documents as an exhausted/dead fallback."
  fi
  DATABASE_URL="$HIST" prisma db push --skip-generate --accept-data-loss || true
else
  echo "[build-db-push] no history-database variable set — history tables share the operational DB, nothing extra to push."
fi

# DELIBERATE CHANGE from the original inline script: the maintenance scripts here
# used to run chained with `&&` (one failure skipped the rest). They're unrelated
# maintenance tasks, not a dependent pipeline, and none of them can affect whether
# `next build` runs either way (see the trailing `exit 0` below) — so each runs
# independently, which is strictly more robust than letting an early one's
# failure silently skip the others.
#
# marketplace-seed.ts and grant-early-premium.ts used to run here too. Both files
# were deleted long ago and the `|| true` swallowed the resulting "cannot find
# module" on every deploy — removed 2026-09-11 (see DECISIONS.md, "Network
# transfer: the deploy cadence was the burn").
tsx scripts/fix-altart-rarity.ts || true

# IndexNow: submit every blog/guide URL on every deploy, not just once a day.
# See the script's own header for why this exists — a real content change
# (a new or edited post) used to wait on the next scheduled batch (up to 24h)
# before anything told Bing/Yandex/Seznam/Naver it existed. `|| true` for the
# same reason as the script above: best-effort, never blocks the build.
# No-ops outside production (pingIndexNow's own isProduction() gate).
tsx scripts/indexnow-ping-deploy.ts || true

# MANUAL CARDS — the backstop catalogue for printings our automated sources
# genuinely cannot see (Organized-Play promos, the drawing-only T1 Worlds
# Champion Collection, alt-art rune cycles). See prisma/manual-cards.json.
#
# WHY THIS IS HERE NOW. This script was the only automated writer to the card
# table, and add-manual-cards.ts was NOT in it — its single caller was a
# `workflow_dispatch`-gated step in maintenance.yml (task: cards-manual). So
# adding an entry to manual-cards.json, committing it and deploying did exactly
# nothing: the JSON claimed to be the source of truth while the live database
# never heard about it until someone remembered to fire a workflow by hand. Six
# T1 printings shipped in the repo, were referenced by two published articles and
# 404'd in production for that reason alone.
#
# Safe to run every deploy, for the same reasons as the scripts above:
# it UPSERTS by externalId (never wipes, never touches a card not listed), skips
# any entry with a FILL_ME placeholder, and is idempotent — a second run reports
# UPDATEs and changes nothing. `|| true` because a catalogue backstop must never
# be the reason a deploy fails; the dispatchable maintenance job stays as the
# manual escape hatch for running it out-of-band.
tsx scripts/add-manual-cards.ts || true

# Never exit non-zero: everything above is best-effort maintenance that must not
# block `next build` from running — this preserves the original inline script's
# trailing `|| true` around the whole block exactly.
exit 0
