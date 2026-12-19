import { test } from "node:test";
import assert from "node:assert/strict";
import { KIT, closeBucket, drawArm, kitDue, kitLive, kitPathAllowed } from "../src/lib/takeover-kit";

test("takeover kit: live only in its window, and every off switch stops it", () => {
  const mid = Date.parse("2026-12-20T00:00:00Z");
  assert.equal(kitLive(mid, true, false), true);
  assert.equal(kitLive(mid, false, false), false);
  assert.equal(kitLive(mid, true, true), false, "CORE_QUIET stops it");
  assert.equal(kitLive(mid, true, false, "off"), false);
  assert.equal(kitLive(KIT.end, true, false), false, "ends by itself");
  assert.equal(KIT.CLOSE_LOCK_S, 2, "owner 19 Dec: under 5 s; toned down to 2 s");
  assert.equal(KIT.REOPENS_PER_PAGE, 0, "a close stays closed on that page");
  assert.ok(KIT.MAX_PER_VISIT <= 2, "toned down: at most 2 a visit");
});

test("takeover kit: arms split evenly, holdout first, eBay alone where the site has only eBay", () => {
  assert.equal(drawArm(["tcgplayer", "ebay"], 0, 0.1), "tcgplayer");
  assert.equal(drawArm(["tcgplayer", "ebay"], 0, 0.9), "ebay");
  assert.equal(drawArm(["tcgplayer", "ebay"], 0.1, 0.05), "hold");
  assert.equal(drawArm(["tcgplayer", "ebay"], 0.1, 0.5), "tcgplayer");
  assert.equal(drawArm(["tcgplayer", "ebay"], 0.1, 0.56), "ebay");
  assert.equal(drawArm(["ebay"], 0, 0.01), "ebay");
  assert.equal(drawArm(["ebay"], 0, 0.999), "ebay");
  let hold = 0;
  for (let i = 0; i < 1000; i++) if (drawArm(["tcgplayer", "ebay"], 0.1, i / 1000) === "hold") hold++;
  assert.equal(hold, 100);
});

test("takeover kit: never on the landing page, then pages 2 and 4 up to the visit's ceiling; never on paying, sign-in or contact pages", () => {
  assert.equal(kitDue(1, 0), false, "never the landing page");
  assert.equal(kitDue(2, 0), true);
  assert.equal(kitDue(3, 1), false);
  assert.equal(kitDue(4, 1), true);
  assert.equal(kitDue(6, KIT.MAX_PER_VISIT), false);
  for (const p of ["/premium", "/account/x", "/au/premium", "/cart", "/contact", "/api/x", "/go/abc", "/admin"]) assert.equal(kitPathAllowed(p), false, p);
  for (const p of ["/", "/card/luffy", "/sealed", "/au/p/x", "/sets/op01"]) assert.equal(kitPathAllowed(p), true, p);
  assert.equal(closeBucket(5200), "5s");
});
