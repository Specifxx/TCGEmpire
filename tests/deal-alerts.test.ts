import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEAL_ALERT_EMAIL_ROWS,
  DEAL_ALERT_SENT_CAP,
  dealAlertSendsOpen,
  matchDeals,
  nextSentIds,
  parseDealAlertInput,
  parseSentIds,
  sentTooRecently,
} from "../src/lib/deal-alerts";

const MARKETS = ["US", "AU", "UK"];

test("parse: market and percent must be known, ceiling optional and sane", () => {
  assert.deepEqual(parseDealAlertInput({ market: "au", minPct: 30 }, MARKETS), { ok: true, value: { market: "AU", minPct: 30, maxCents: null } });
  assert.equal(parseDealAlertInput({ market: "XX", minPct: 20 }, MARKETS).ok, false);
  assert.equal(parseDealAlertInput({ market: "US", minPct: 15 }, MARKETS).ok, false);
  assert.equal(parseDealAlertInput({ market: "US", minPct: 20, maxCents: -5 }, MARKETS).ok, false);
  assert.equal(parseDealAlertInput({ market: "US", minPct: 20, maxCents: 1e12 }, MARKETS).ok, false);
  const r = parseDealAlertInput({ market: "US", minPct: 20, maxCents: "5000" }, MARKETS);
  assert.ok(r.ok && r.value.maxCents === 5000);
});

test("match: filter by gap and ceiling, skip sent, best gap first, capped", () => {
  const deals = Array.from({ length: 30 }, (_, i) => ({ cardId: `c${i}`, buyCents: 100 * i, belowPct: i }));
  const got = matchDeals(deals, { market: "US", minPct: 10, maxCents: 2500 }, new Set(["c25"]));
  assert.equal(got.length, DEAL_ALERT_EMAIL_ROWS);
  assert.equal(got[0].cardId, "c24");
  assert.ok(got.every((d) => d.belowPct >= 10 && d.buyCents <= 2500 && d.cardId !== "c25"));
});

test("sent list: dedupes, appends, caps from the oldest end", () => {
  assert.equal(nextSentIds("a,b", ["b", "c"]), "a,b,c");
  const big = Array.from({ length: DEAL_ALERT_SENT_CAP }, (_, i) => `x${i}`).join(",");
  const next = parseSentIds(nextSentIds(big, ["new"]));
  assert.equal(next.size, DEAL_ALERT_SENT_CAP);
  assert.ok(next.has("new") && !next.has("x0"));
});

test("at most one digest a day, and no sends before 27 Dec 2026 (Christmas email window)", () => {
  const now = Date.UTC(2026, 11, 28, 12);
  assert.equal(sentTooRecently(new Date(now - 5 * 3600_000), now), true);
  assert.equal(sentTooRecently(new Date(now - 21 * 3600_000), now), false);
  assert.equal(sentTooRecently(null, now), false);
  assert.equal(dealAlertSendsOpen(Date.UTC(2026, 11, 26, 23)), false);
  assert.equal(dealAlertSendsOpen(Date.UTC(2026, 11, 27, 0)), true);
});

test("the free top 3 stays; the alert box never hides a price", () => {
  const page = readFileSync("src/app/tools/deal-finder/page.tsx", "utf8");
  assert.match(page, /FREE_PREVIEW_ROWS\s*=\s*3/);
  assert.match(page, /DealAlertBox/);
});

test("DealAlert is private: never in the public export", () => {
  assert.doesNotMatch(readFileSync("src/lib/public-data/models.ts", "utf8"), /dealAlert|DealAlert/);
});
