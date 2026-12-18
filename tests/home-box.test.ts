import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { HB1_BOOT_SCRIPT, HB1_END, HB1_KEY, HB1_START } from "../src/lib/home-box-boot";
import { SHELF_MAX, pickShelf, type ShelfGroup } from "../src/lib/home-box-pick";

// hb1, the box-first home A/B (owner, 2026-12-17).
function boot(now: number, path: string, stored: string | null = null) {
  const ls = new Map<string, string>(stored ? [[HB1_KEY, stored]] : []);
  const attrs: Record<string, string> = {};
  runInNewContext(HB1_BOOT_SCRIPT, {
    Date: { now: () => now },
    Math,
    location: { pathname: path },
    localStorage: { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v) },
    document: { documentElement: { setAttribute: (k: string, v: string) => void (attrs[k] = v) } },
  });
  return { arm: ls.get(HB1_KEY) ?? null, attr: attrs["data-hb"] ?? null };
}

const during = Date.parse(HB1_START) + 3600_000;

test("hb1 boot: no coin since 18 Dec, every home visitor gets the shelf (arm all), inside the dates", () => {
  for (let i = 0; i < 20; i++) assert.deepEqual(boot(during, "/"), { arm: "all", attr: "box" });
  assert.deepEqual(boot(during, "/card/x"), { arm: null, attr: null });
  // Every region home too (owner, 2026-12-18: the AU home never had it).
  for (const r of ["/au", "/uk", "/ca", "/eu", "/sg", "/au/"]) assert.deepEqual(boot(during, r), { arm: "all", attr: "box" }, r);
  assert.deepEqual(boot(during, "/aus"), { arm: null, attr: null });
  assert.deepEqual(boot(Date.parse(HB1_START) - 1, "/"), { arm: null, attr: null });
  assert.deepEqual(boot(Date.parse(HB1_END), "/", "all"), { arm: "all", attr: null });
  // A browser from the 50/50 days moves to "all" on any page, the "off" ones too.
  assert.deepEqual(boot(during, "/card/x", "off"), { arm: "all", attr: "box" });
  assert.deepEqual(boot(during, "/", "box"), { arm: "all", attr: "box" });
  assert.ok(!/Math\.random/.test(HB1_BOOT_SCRIPT));
});

const fresh = new Date(Date.now() - 3600_000).toISOString();
const row = (retailer: string, priceCents: number, inStock = true) => ({ retailer, retailerName: retailer, priceCents, url: `https://${retailer}.example/p`, inStock, lastSeen: fresh });
const g = (setCode: string, productType: string, listings = [row("shop", 10000)]): ShelfGroup => ({
  groupKey: `${setCode}|${productType}`,
  name: `${setCode} ${productType}`,
  productType,
  setCode,
  imageUrl: null,
  listings,
});
const paid = (r: string) => r === "tcgplayer";

test("shelf: pre-orders first, then newest set first; a set's case before its box; never packs", () => {
  const released = [
    g("OGN", "Booster Box"),
    g("OGN", "Booster Case"),
    g("OGN", "Booster Pack"),
    g("RAD", "Booster Box"),
    g("RAD", "Bundle"),
    g("RAD", "Booster Pack"),
    g("VEN", "Booster Box"),
    g("VEN", "Bundle"),
  ];
  const pre = [g("LGC", "Booster Box"), g("LGC", "Bundle")];
  const tiles = pickShelf(released, pre, ["OGN", "VEN", "RAD", "LGC"], "LGC", "RAD", paid);
  assert.deepEqual(
    tiles.map((t) => `${t.slug}${t.preorder ? "*" : ""}`),
    ["lgc-booster-box*", "rad-booster-box", "rad-bundle", "ven-booster-box", "ogn-booster-case", "ogn-booster-box"],
  );
  assert.ok(tiles.every((t) => !/pack/i.test(t.kind)));
});

test("shelf: a product with no open offer is left out; at most SHELF_MAX tiles", () => {
  const sold = g("RAD", "Booster Box", [row("shop", 10000, false)]);
  assert.equal(pickShelf([sold], [], ["RAD"], undefined, "RAD", paid).length, 0);
  const codes = Array.from({ length: 12 }, (_, i) => `S${i}`);
  const many = codes.flatMap((c) => [g(c, "Booster Box"), g(c, "Booster Case")]);
  assert.equal(pickShelf(many, [], codes, undefined, "S11", paid).length, SHELF_MAX);
});

test("shelf: the paid row is shown beside a cheaper store, never instead of it", () => {
  const grp = g("RAD", "Booster Box", [row("shop", 10000), row("tcgplayer", 11000)]);
  const [t] = pickShelf([grp], [], ["RAD"], undefined, "RAD", paid);
  assert.equal(t.retailer, "shop");
  assert.equal(t.priceCents, 10000);
  assert.equal(t.paid?.retailer, "tcgplayer");
  const cheapPaid = g("RAD", "Booster Box", [row("shop", 12000), row("tcgplayer", 11000)]);
  const [u] = pickShelf([cheapPaid], [], ["RAD"], undefined, "RAD", paid);
  assert.equal(u.retailer, "tcgplayer");
  assert.equal(u.paid, null);
});

test("hb1: the home mounts the shelf, the layout carries the boot script, the reader knows the test", () => {
  assert.match(readFileSync("src/app/page.tsx", "utf8"), /<HomeBoxShelf shelves=\{homeShelves\} \/>/);
  assert.match(readFileSync("src/components/home/RegionHome.tsx", "utf8"), /<HomeBoxShelf shelves=\{homeShelves\} market=\{region\} \/>/);
  assert.match(readFileSync("src/app/layout.tsx", "utf8"), /HB1_BOOT_SCRIPT/);
  assert.match(readFileSync("src/lib/earnings/experiments.ts", "utf8"), /id: "hb1"/);
  assert.match(readFileSync("src/components/OutboundLink.tsx", "utf8"), /hb1Click\(isPaidLink\(href\)\)/);
});
