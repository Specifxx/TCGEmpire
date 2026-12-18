import { test } from "node:test";
import assert from "node:assert/strict";
import { wrapBreakdown, wrapSurfaceOfTag } from "../src/lib/earnings/shared-links";

test("the surface is read only from a trailing w<surface> part of the tag", () => {
  assert.equal(wrapSurfaceOfTag("tcgprices-us-card-593355-wdiscord"), "discord");
  assert.equal(wrapSurfaceOfTag("tcgprices-us-card-1-wig"), "ig");
  assert.equal(wrapSurfaceOfTag("rc-us-wishlist"), null);
  assert.equal(wrapSurfaceOfTag("dex-us-wdiscord-123"), null);
  assert.equal(wrapSurfaceOfTag(""), null);
});

test("orders and earnings add up per surface across networks, in range only", () => {
  const rows = wrapBreakdown(
    [
      { key: "tcgplayer", tags: [{ day: "2026-12-18", tag: "tcgprices-us-card-1-wdiscord", currency: "AUD", cents: 300, pendingCents: 300, sales: 2 }] },
      { key: "ebay", tags: [
        { day: "2026-12-18", tag: "tcgprices-us-card-2-wdiscord", currency: "AUD", cents: 100, pendingCents: 0, sales: 1 },
        { day: "2026-12-18", tag: "tcgprices-us-card-2", currency: "AUD", cents: 999, pendingCents: 0, sales: 1 },
        { day: "2025-01-01", tag: "tcgprices-us-card-3-wig", currency: "AUD", cents: 500, pendingCents: 0, sales: 1 },
      ] },
    ],
    "30d",
    "2026-12-18",
    "AUD",
  );
  assert.equal(rows.length, 1);
  assert.deepEqual({ s: rows[0].surface, n: rows[0].sales, c: rows[0].cents, b: rows[0].byNetwork }, { s: "discord", n: 3, c: 400, b: { tcgplayer: 2, ebay: 1 } });
});
