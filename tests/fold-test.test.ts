import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { F1_BOOT_SCRIPT, F1_END, F1_KEY, F1_START } from "../src/lib/fold-test-boot";

// f1, the store fold A/B (owner, 2026-12-17: ~80% of buy clicks to eBay, TCGplayer and Amazon).
function boot(now: number, stored: string | null = null) {
  const ls = new Map<string, string>(stored ? [[F1_KEY, stored]] : []);
  const attrs: Record<string, string> = {};
  runInNewContext(F1_BOOT_SCRIPT, {
    Date: { now: () => now },
    Math,
    localStorage: { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v) },
    document: { documentElement: { setAttribute: (k: string, v: string) => void (attrs[k] = v) } },
  });
  return { arm: ls.get(F1_KEY), attr: attrs["data-f1"] };
}

test("f1 boot script: a fair, sticky 50/50 coin inside the dates, marked on <html>; nothing outside them", () => {
  const inside = Date.parse(F1_START) + 3600e3;
  let fold = 0;
  for (let i = 0; i < 2000; i++) {
    const { arm, attr } = boot(inside);
    assert.ok(arm === "off" || arm === "fold");
    assert.equal(attr, arm);
    if (arm === "fold") fold++;
  }
  assert.ok(fold > 880 && fold < 1120, `split ${fold}/2000`);
  assert.equal(boot(inside, "fold").attr, "fold");
  assert.deepEqual(boot(Date.parse(F1_START) - 1), { arm: undefined, attr: undefined });
  assert.deepEqual(boot(Date.parse(F1_END)), { arm: undefined, attr: undefined });
  assert.ok((Date.parse(F1_END) - Date.parse(F1_START)) / 864e5 <= 14);
});

test("f1: the root layout runs the boot script, buy clicks carry the arm, CSS folds only in the fold arm", () => {
  assert.match(readFileSync("src/app/layout.tsx", "utf8"), /__html: F1_BOOT_SCRIPT/);
  assert.match(readFileSync("src/components/OutboundLink.tsx", "utf8"), /f1_arm: f1ArmNow\(\)/);
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.match(css, /html\[data-f1="fold"\] \.f1-rest:not\(\[data-open\]\)/);
  assert.match(css, /\.f1-more \{\s*display: none;/);
});

test("f1: the lead store (the first you can buy from) is never folded, in the sealed list and the card quick view", () => {
  const sealed = readFileSync("src/components/SealedQuickView.tsx", "utf8");
  assert.match(sealed, /const f1LeadAt = storeRows\.findIndex\(\(l\) => offerStock\(l\) === "open"\)/);
  assert.match(sealed, /if \(i < f1LeadEnd\) return row;/);
  const qv = readFileSync("src/components/QuickView.tsx", "utf8");
  assert.match(qv, /const qvFirstStore = qvList\.findIndex\(\(x\) => "fetch" in x \|\| !x\.pinned\)/);
  assert.match(qv, /<F1FoldRows rows=\{qvNodes\} keep=\{qvKeep\}/);
  const fold = readFileSync("src/components/F1Fold.tsx", "utf8");
  assert.match(fold, /rows\.slice\(0, keep\)/);
});
