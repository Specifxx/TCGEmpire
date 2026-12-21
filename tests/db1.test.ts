import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { backDue, drawDb1 } from "../src/lib/db1";

test("db1 (Rift): half and half, and a return within 14 days counts once", () => {
  assert.equal(drawDb1(0.1), "hold");
  assert.equal(drawDb1(0.9), "bubble");
  assert.equal(backDue("2026-12-21", "2026-12-21"), false);
  assert.equal(backDue("2026-12-21", "2026-12-22"), true);
  assert.equal(backDue("2026-12-21|1", "2026-12-23"), false);
});

test("db1 (Rift): only while no takeover runs, a coin per device, never Premium, buy clicks counted, read per device", () => {
  const site = readFileSync(new URL("../src/components/SiteTakeover.tsx", import.meta.url), "utf8");
  assert.match(site, /if \(!kitLive\(now, SITE_TAKEOVER_ON, CORE_QUIET, process\.env\.NEXT_PUBLIC_TAKEOVER\)\) \{\n\s+if \(!db1Live\(now\)/, "either the pop-up or the bubble");
  assert.match(site, /db1Id\(window\.innerWidth\)/);
  assert.match(site, /db1\?\.arm !== "bubble"/, "hold gets nothing");
  assert.match(site, /<NoPopupsForPremium>/);
  const out = readFileSync(new URL("../src/components/OutboundLink.tsx", import.meta.url), "utf8");
  assert.match(out, /db1Click\(isPaidLink\(href\), isTcgHref\(href\)\)/);
  const reader = readFileSync(new URL("../src/lib/earnings/experiments.ts", import.meta.url), "utf8");
  for (const id of ["db1p", "db1d", "rc-db1p", "rc-db1d"]) assert.match(reader, new RegExp(`id: "${id}"`));
});
