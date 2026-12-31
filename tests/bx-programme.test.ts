import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BX_BOOT_SCRIPT, BX_CSS, BX_END, BX_START } from "../src/lib/bx-boot";
import { placementLines, placementRows, type PlacementsData } from "../src/lib/earnings/placements";
import { EXPERIMENTS } from "../src/lib/earnings/experiments";

// The boxes and cases programme (lib/bx-boot.ts, 2026-12-18): one 20% holdout, CSS-hidden placements, one event.
test("bx: boot script tosses 80/20 from the start date, 5% after the end, and marks <html data-bx>", () => {
  assert.ok(Date.parse(BX_START) === Date.parse("2026-12-22T00:00:00Z"), "starts Tue 22 Dec (weekend rhythm)");
  assert.ok(BX_BOOT_SCRIPT.includes(String(Date.parse(BX_START))) && BX_BOOT_SCRIPT.includes(String(Date.parse(BX_END))));
  assert.match(BX_BOOT_SCRIPT, /0\.2\?"hold":"on"|<\(late\?0\.05:0\.2\)/);
  assert.match(BX_BOOT_SCRIPT, /setAttribute\("data-bx",v\)/);
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.ok(css.replace(/\s+/g, "").includes(BX_CSS.replace(/\s+/g, "")), "globals.css hides .bx-only outside the on arm");
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  assert.match(layout, /BX_BOOT_SCRIPT/);
  assert.match(layout, /<BxTracker \/>/);
});

test("bx: reader lines decide on sealed paid clickers, guard buy, sequential, end 15 Jan", () => {
  for (const id of ["bx-all", "bx-rc", "bx-dex", "bx-mtg"]) {
    const x = EXPERIMENTS.find((e) => e.id === id)!;
    assert.ok(x, id);
    assert.deepEqual(x.arms, ["hold", "on"]);
    assert.equal(x.goals[0], "sealed");
    assert.equal(x.guard, "buy");
    assert.equal(x.sequential, true);
    assert.equal(x.to, "2027-01-15");
  }
  // cm1, the half-of-visitors case line, was replaced for everyone on 31 Dec 2026 (components/CaseBuy.tsx) before it started.
  assert.equal(EXPERIMENTS.some((e) => e.id === "cm1"), false);
});

test("buy_click carries sealed_tier and placement first (kept under Vercel's 16-property cap)", () => {
  const s = readFileSync("src/components/OutboundLink.tsx", "utf8");
  assert.match(s, /trackEvent\("buy_click", \{ sealed_tier: sealedTier, placement,/);
  assert.match(s, /bxClick\(trackEvent/);
});

const data: PlacementsData = {
  status: "ok",
  fetchedAt: 0,
  since: "2027-01-02",
  until: "2027-01-16",
  views: { rc: { rail: 5000, "guide-box": 400 }, oc: { rail: 900 } },
  clicks: { rc: { rail: 30, "guide-box": 50 }, oc: { rail: 2 } },
  tiers: { rc: { case: 12, box: 40, single: 100 } },
};

test("placement table: rate, per week, and the remove rule after a full window", () => {
  const rows = placementRows(data, "2027-01-16");
  const rail = rows.find((r) => r.site === "rc" && r.placement === "rail")!;
  assert.equal(rail.rate, 30 / 5000);
  assert.equal(rail.perWeek, 15);
  assert.equal(rail.red, true, "flagship under 20 clicks a week");
  assert.equal(rows.find((r) => r.placement === "guide-box")!.red, false);
  assert.equal(rows.find((r) => r.site === "oc")!.red, true, "small site under 5 a week");
  assert.equal(placementRows(data, "2026-12-25").some((r) => r.red), false, "no flag before 14 days of impressions");
  const lines = placementLines(data, "2027-01-16");
  assert.ok(lines.some((l) => l.startsWith("RED rc · rail")));
  assert.ok(lines.some((l) => l.includes("rc buy clicks by tier: case 12, box 40, single 100")));
  assert.deepEqual(placementLines(null, "2027-01-16"), []);
});
