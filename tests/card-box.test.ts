import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { CB1_BOOT_SCRIPT, CB1_END, CB1_KEY, CB1_START } from "../src/lib/card-box-boot";
import { pickSetBox } from "../src/lib/card-box-pick";
import type { ShelfGroup } from "../src/lib/home-box-pick";

// cb1, "open the set" on card pages (owner, 2026-12-17: TCGplayer earnings).
function boot(now: number, path: string, stored: string | null = null) {
  const ls = new Map<string, string>(stored ? [[CB1_KEY, stored]] : []);
  const attrs: Record<string, string> = {};
  runInNewContext(CB1_BOOT_SCRIPT, {
    Date: { now: () => now },
    Math,
    location: { pathname: path },
    localStorage: { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v) },
    document: { documentElement: { setAttribute: (k: string, v: string) => void (attrs[k] = v) } },
  });
  return { arm: ls.get(CB1_KEY) ?? null, attr: attrs["data-cb"] ?? null };
}

const during = Date.parse(CB1_START) + 3600_000;

test("cb1 boot: tosses a coin only on a card page, inside the dates", () => {
  const card = boot(during, "/card/vayne-hunter-sfd-223-221");
  assert.ok(card.arm === "off" || card.arm === "box");
  assert.equal(card.attr, card.arm);
  assert.deepEqual(boot(during, "/"), { arm: null, attr: null });
  assert.deepEqual(boot(during, "/sealed"), { arm: null, attr: null });
  assert.deepEqual(boot(Date.parse(CB1_START) - 1, "/card/x"), { arm: null, attr: null });
  assert.deepEqual(boot(Date.parse(CB1_END), "/card/x", "box"), { arm: "box", attr: null });
  assert.deepEqual(boot(during, "/", "off"), { arm: "off", attr: "off" });
});

test("cb1 boot: about half of new card visitors get each arm", () => {
  let box = 0;
  for (let i = 0; i < 2000; i++) if (boot(during, "/card/x").arm === "box") box++;
  assert.ok(box > 850 && box < 1150, String(box));
});

const fresh = new Date(Date.now() - 3600_000).toISOString();
const old = new Date(Date.now() - 30 * 86400_000).toISOString();
const row = (retailer: string, priceCents: number, inStock = true, lastSeen = fresh) => ({ retailer, retailerName: retailer, priceCents, url: `https://${retailer}.example/p`, inStock, lastSeen });
const g = (setCode: string, productType: string, listings: ReturnType<typeof row>[]): ShelfGroup => ({
  groupKey: `${setCode}|${productType}`,
  name: `${setCode} ${productType}`,
  productType,
  setCode,
  imageUrl: null,
  listings,
});
const paid = (r: string) => r === "tcgplayer" || r === "ebay";

test("pickSetBox: the paid row is the button, the cheapest store is still named", () => {
  const b = pickSetBox([g("SFD", "Booster Box", [row("shop", 13999), row("tcgplayer", 14942), row("dear", 16000)])], "SFD", false, paid);
  assert.ok(b);
  assert.equal(b.button.retailer, "tcgplayer");
  assert.equal(b.cheapest.retailer, "shop");
  assert.equal(b.storeCount, 3);
  assert.equal(b.caseLink, null);
});

test("pickSetBox: no open paid row = the cheapest store is the button", () => {
  const b = pickSetBox([g("SFD", "Booster Box", [row("shop", 13999), row("tcgplayer", 12000, false)])], "SFD", false, paid);
  assert.equal(b?.button.retailer, "shop");
});

test("pickSetBox: only the card's own set, only an open box; the case when it is open", () => {
  const groups = [
    g("OGN", "Booster Box", [row("shop", 9000)]),
    g("UNL", "Booster Box", [row("shop", 9000, true, old)]),
    g("SFD", "Booster Box", [row("tcgplayer", 14942)]),
    g("SFD", "Booster Case", [row("shop", 92400), row("tcgplayer", 99000)]),
  ];
  assert.equal(pickSetBox(groups, "RAD", false, paid), null);
  assert.equal(pickSetBox(groups, "UNL", false, paid), null); // stale row: never advertised
  const b = pickSetBox(groups, "SFD", true, paid);
  assert.equal(b?.preorder, true);
  assert.deepEqual(b?.caseLink, { slug: b?.caseLink?.slug, name: "SFD Booster Case", priceCents: 92400 });
  assert.equal(pickSetBox(groups, "OGN", false, paid)?.caseLink, null);
});

test("cb1 wiring: card page mounts it, OutboundLink counts it, reader has the line, CSS reserves the slot", () => {
  const page = readFileSync("src/app/card/[id]/page.tsx", "utf8");
  assert.match(page, /<CardSetBox boxes=\{setBoxes\}/);
  assert.match(page, /getSetBoxes\(card\.setCode\)/);
  const out = readFileSync("src/components/OutboundLink.tsx", "utf8");
  assert.match(out, /cb1Click\(isPaidLink\(href\)\)/);
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  assert.match(layout, /CB1_BOOT_SCRIPT/);
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.match(css, /html\[data-cb="box"\] \.cb-slot/);
  const xp = readFileSync("src/lib/earnings/experiments.ts", "utf8");
  assert.match(xp, /id: "cb1".*event: "card_box"/);
  // The block never reads a cookie or header (the card page is one CDN copy).
  for (const f of ["src/lib/card-box-load.ts", "src/lib/card-box-pick.ts", "src/components/card/CardSetBox.tsx"]) {
    assert.doesNotMatch(readFileSync(f, "utf8"), /next\/headers|cookies\(|headers\(/, f);
  }
});
