import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adWatchRows } from "../src/lib/earnings/ad-watch";

test("ad watch splits tagged sales by watched site, day and network; GSC by host", () => {
  const sources = [
    { key: "ebay" as const, tags: [
      { day: "2026-12-10", tag: "mtg-us-popup", currency: "AUD", cents: 500, pendingCents: 0, sales: 1 },
      { day: "2026-12-10", tag: "rc-au-ebay", currency: "AUD", cents: 200, pendingCents: 0, sales: 2 },
      { day: "2026-12-09", tag: "scent-us-x", currency: "AUD", cents: 999, pendingCents: 0, sales: 1 },
      { day: "2026-12-01", tag: "mtg-us-x", currency: "AUD", cents: 999, pendingCents: 0, sales: 1 },
    ] },
    { key: "tcgplayer" as const, tags: [
      { day: "2026-12-11", tag: "tcgplayer-card-x", currency: "AUD", cents: 300, pendingCents: 0, sales: 1 },
      { day: "2026-12-11", tag: "oc-us-tcg", currency: "AUD", cents: 100, pendingCents: 0, sales: 1 },
    ] },
    { key: "stripe" as const, tags: [{ day: "2026-12-10", tag: "rc-x", currency: "AUD", cents: 5000, pendingCents: 0, sales: 1 }] },
  ];
  const gsc = { "mtgcompare.com": { days: [{ d: "2026-12-10", clicks: 12, impr: 900, pos: 9 }] } };
  const r = adWatchRows(sources, gsc, "2026-12-10", "2026-12-11");
  assert.equal(r.mtg.length, 2);
  assert.equal(r.mtg[0].cents.ebay, 500);
  assert.equal(r.mtg[0].orders.ebay, 1);
  assert.equal(r.mtg[0].gscClicks, 12);
  assert.equal(r.mtg[1].gscClicks, null);
  assert.equal(r.rift[0].cents.ebay, 200);
  assert.equal(r.rift[1].cents.tcgplayer, 300, "Rift's tcgplayer- sub-ids are Rift's");
  assert.equal(r.rift[0].cents.tcgplayer, 0, "Stripe is never counted");
  assert.equal(r.op[1].cents.tcgplayer, 100);
  assert.equal(r.dex[0].cents.ebay, 0);
});

test("the ad watch route is admin-only and never cached", () => {
  const route = readFileSync(new URL("../src/app/api/admin/earnings/ad-test-watch/route.ts", import.meta.url), "utf8");
  assert.match(route, /isAdmin/);
  assert.match(route, /ADMIN_TOKEN/);
  assert.match(route, /status: 403/);
  assert.match(route, /private, no-store/);
});
