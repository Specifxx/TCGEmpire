import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Owner, 2026-12-30: "we should not have like an area saying like just specifically spotlighting the best price, like buy from, like
// cheapest at this site ... It should be like a non-biased price row where you have all the price rows, and we still just have eBay and
// TCG Play at the very top ... I think it should be like global standard." So no page puts a price beside ONE store's name as the place to
// buy, and no button says "Buy at <store>". A summary says "From $X · N stores" and opens the rows. The rows name their stores.
const ROOT = "src";
// Screens that are about the store itself or the visitor's own list: carts, basket plans, a store's own page, paid store spots, admin.
const SKIP = /\/(admin|api|cart|stores|advertise|basket|premium|plans|content|guides|blog|learn)\/|BestBasket|Basket\.tsx|MemberBrief|StoreSpotlight|opengraph-image|TradeCalculator|hot100-card/;

const NAME = String.raw`(?:[\w.!?]*(?:retailerName|storeName|\.store|\.where)\b|(?:sourceName|sourceNameServer|shortStore|storeName)\()`;
const BANNED: [string, RegExp][] = [
  ["a button that says buy at one store", new RegExp(String.raw`(?:Buy|Pre-order|Shop|View deal|Get it) (?:at|from|on) (?:\$)?\{${NAME}`)],
  ["a price beside one store's name", new RegExp(String.raw`</(?:strong|b|span)>(?:\{" "\})?\s*(?:<span[^>]*>)?\s*at(?:\{" "\})?\s*\{${NAME}`)],
  ["the cheapest store by name", new RegExp(String.raw`(?:cheapest|lowest|best price)[^\n<>{}]{0,40}(?:at|store|·|from)\s*(?:<[^>]*>)?\$?\{${NAME}`, "i")],
];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : []));
}

test("no page spotlights one store as the place to buy", () => {
  const hits: string[] = [];
  for (const f of files(ROOT)) {
    if (SKIP.test(f)) continue;
    const src = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
    for (const [what, re] of BANNED) {
      const m = src.match(re);
      if (m) hits.push(`${f}: ${what}: ${m[0].replace(/\s+/g, " ")}`);
    }
  }
  assert.deepEqual(hits, []);
});
