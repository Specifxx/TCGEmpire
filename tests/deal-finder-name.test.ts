import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { DFN1_BOOT_SCRIPT, DFN1_END, DFN1_KEY, DFN1_NAMES, DFN1_START } from "../src/lib/deal-finder-name-boot";
import { dfn1PathStage } from "../src/lib/deal-finder-name";
import { EXPERIMENTS } from "../src/lib/earnings/experiments";

// dfn1, the Deal Finder name A/B (owner, 2026-12-17).
function boot(now: number, stored: string | null = null, ua = "Mozilla/5.0", rand = 0.5) {
  const ls = new Map<string, string>(stored ? [[DFN1_KEY, stored]] : []);
  const attrs: Record<string, string> = {};
  runInNewContext(DFN1_BOOT_SCRIPT, {
    Date: { now: () => now },
    Math: { random: () => rand },
    navigator: { userAgent: ua, webdriver: false },
    localStorage: { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v) },
    document: { documentElement: { setAttribute: (k: string, v: string) => void (attrs[k] = v) } },
  });
  return { arm: ls.get(DFN1_KEY) ?? null, attr: attrs["data-dfn"] ?? null };
}
const during = Date.parse(DFN1_START) + 3600_000;

test("dfn1 boot: a third each, inside the dates, never for crawlers, sticky", () => {
  assert.deepEqual(boot(during, null, "Mozilla/5.0", 0.1), { arm: "deal", attr: "deal" });
  assert.deepEqual(boot(during, null, "Mozilla/5.0", 0.5), { arm: "flip", attr: "flip" });
  assert.deepEqual(boot(during, null, "Mozilla/5.0", 0.9), { arm: "arb", attr: "arb" });
  assert.deepEqual(boot(during, null, "Googlebot/2.1"), { arm: null, attr: null });
  assert.deepEqual(boot(Date.parse(DFN1_START) - 1), { arm: null, attr: null });
  assert.deepEqual(boot(Date.parse(DFN1_END), "arb"), { arm: "arb", attr: null });
  assert.deepEqual(boot(during, "arb", "Mozilla/5.0", 0.1), { arm: "arb", attr: "arb" });
});

test("dfn1 stages: the Deal Finder and the Premium page", () => {
  assert.equal(dfn1PathStage("/tools/deal-finder"), "open");
  assert.equal(dfn1PathStage("/premium"), "prem");
  assert.equal(dfn1PathStage("/premium/welcome"), "prem");
  assert.equal(dfn1PathStage("/tools/deal-finders"), null);
  assert.equal(dfn1PathStage("/card/x"), null);
});

test("dfn1 CSS draws each variant's name, and the server text stays Deal Finder", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  for (const arm of ["flip", "arb"] as const) assert.ok(css.includes(`html[data-dfn="${arm}"] .dfn::before {\n  content: "${DFN1_NAMES[arm]}";`), arm);
  const page = readFileSync("src/app/tools/deal-finder/page.tsx", "utf8");
  assert.ok(page.includes('title: { absolute: "Riftbound Deal Finder'), "SEO title unchanged");
});

test("dfn1 is in the reader: two lines against deal, Bonferroni for two, sequential, guard buy", () => {
  const lines = EXPERIMENTS.filter((x) => x.event === "dfn");
  assert.deepEqual(lines.map((x) => x.arms), [["deal", "flip"], ["deal", "arb"]]);
  for (const x of lines) {
    assert.equal(x.compares, 2);
    assert.equal(x.sequential, true);
    assert.equal(x.guard, "buy");
    assert.equal(x.from, DFN1_START.slice(0, 10));
    assert.deepEqual(x.sites, ["rc", "oc"]);
  }
});
