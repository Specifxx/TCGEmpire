import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { backDue, drawPb1 } from "../src/lib/pb1";

test("pb1 (Rift): half and half, and a return within 14 days counts once", () => {
  assert.equal(drawPb1(0.1), "popup");
  assert.equal(drawPb1(0.9), "bubble");
  assert.equal(backDue(null, "2026-12-22"), false);
  assert.equal(backDue("2026-12-20", "2026-12-20"), false, "same day is not a return");
  assert.equal(backDue("2026-12-20", "2026-12-21"), true);
  assert.equal(backDue("2026-12-20|1", "2026-12-22"), false, "counted once");
  assert.equal(backDue("2026-12-01", "2026-12-20"), false, "past 14 days");
});

test("pb1 (Rift): bubble replaces the pop-up only on an eligible phone; never Premium; buy clicks counted", () => {
  const site = readFileSync(new URL("../src/components/SiteTakeover.tsx", import.meta.url), "utf8");
  assert.match(site, /kitArm\(RIFT_STORES, TAKEOVER_HOLDOUT\) === "hold"/, "the holdout keeps neither, same stores as the kit");
  assert.match(site, /stores: RIFT_STORES,/);
  assert.match(site, /isPhoneWidth\(window\.innerWidth\)/);
  assert.match(site, /<NoPopupsForPremium>/);
  const out = readFileSync(new URL("../src/components/OutboundLink.tsx", import.meta.url), "utf8");
  assert.match(out, /pb1Click\(isPaidLink\(href\), isTcgHref\(href\)\)/);
  const reader = readFileSync(new URL("../src/lib/earnings/experiments.ts", import.meta.url), "utf8");
  assert.match(reader, /id: "rc-pb1"/);
  assert.match(reader, /id: "pb1"/);
});
