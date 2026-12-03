import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The pop-up advertiser test (owner, 2026-12-03; lib/popup-ab.ts): TCGplayer's corner card vs live eBay listings, 50/50, sticky.
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
};

test("the arm is 50/50, sticky per visitor, and TCGplayer's card outside the window", async () => {
  const { popupArm, POPUP_TEST, POPUP_ARM_KEY } = await import("../src/lib/popup-arm");
  const inside = POPUP_TEST.start + 3600e3;
  let ebay = 0;
  for (let i = 0; i < 2000; i++) {
    store.clear();
    if (popupArm(inside) === "ebay") ebay++;
  }
  assert.ok(ebay > 850 && ebay < 1150, `split ${ebay}/2000`);
  store.clear();
  const first = popupArm(inside);
  for (let i = 0; i < 20; i++) assert.equal(popupArm(inside + i * 1000), first);
  assert.equal(store.get(POPUP_ARM_KEY), first);
  store.clear();
  assert.equal(popupArm(POPUP_TEST.start - 1), "tcg");
  assert.equal(popupArm(POPUP_TEST.end), "tcg");
  assert.equal(store.size, 0, "nobody is bucketed outside the window");
});

test("the eBay arm is labelled, sponsored, never Amazon, and never opens while typing or past the one prompt", () => {
  const code = (f: string) => readFileSync(f, "utf8").split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
  const popup = code("src/components/TcgSalePopup.tsx");
  const ab = code("src/lib/popup-ab.ts");
  assert.match(popup, /Ad · eBay/);
  assert.match(popup, /rel="sponsored nofollow noopener"/);
  assert.match(popup, /typingTarget\(document\.activeElement\)/);
  assert.match(popup, /claimSlot\(slotKey, sale, isLast\)/);
  assert.doesNotMatch(popup, /amazon/i);
  assert.doesNotMatch(ab, /amazon/i);
  assert.doesNotMatch(popup, /window\.open|location\.(href|assign|replace)\s*=/);
  // The final-day sale card is TCGplayer's and never in the test.
  assert.match(popup, /isLast \? "tcg"/);
  // Tagged as its own placement so EPN's Custom ID report splits the arms.
  assert.match(ab, /popup_/);
  assert.match(ab, /fetch\(["`]\/api\//, "reads the site's existing eBay answer, no new eBay call");
});

test("the events stay under Vercel's 16 properties", () => {
  const ab = readFileSync("src/lib/popup-ab.ts", "utf8");
  for (const m of ab.matchAll(/trackEvent\("(popup_shown|popup_click)", \{([^}]*)\}/g)) assert.ok(m[2].split(",").length <= 4, m[1]);
});
