import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isTikTokAdLanding, pixelAllowed, startTikTokPixel, TIKTOK_PIXEL_ID, tiktokEventFor } from "../src/lib/tiktok-pixel";

// TikTok's tracking code runs for TikTok's own paid visitors and nobody else (lib/tiktok-pixel.ts).

test("only a paid TikTok landing starts it", () => {
  assert.equal(isTikTokAdLanding("?utm_source=tiktok&utm_medium=paid&utm_campaign=dex"), true);
  assert.equal(isTikTokAdLanding("?ttclid=E.C.P.abc"), true);
  for (const s of ["", "?utm_source=tiktok", "?utm_source=tiktok&utm_medium=social", "?utm_source=facebook&utm_medium=paid", "?q=tiktok"]) assert.equal(isTikTokAdLanding(s), false, s);
  assert.equal(startTikTokPixel("ABCDEFGHIJKLMNOP"), false, "never on the server");
});

test("never with Global Privacy Control, nor in Europe", () => {
  assert.equal(pixelAllowed({ gpc: undefined, timeZone: "America/New_York" }), true);
  assert.equal(pixelAllowed({ gpc: true, timeZone: "America/New_York" }), false);
  assert.equal(pixelAllowed({ timeZone: "Europe/London" }), false);
});

test("a buy button and an opened product are told apart", () => {
  assert.equal(tiktokEventFor("buy"), "InitiateCheckout");
  assert.equal(tiktokEventFor("qv"), "ViewContent");
  assert.equal(tiktokEventFor("product"), "ViewContent");
  assert.equal(tiktokEventFor("paid"), null, "a paid link sends buy as well: one event a click");
  assert.equal(tiktokEventFor("land"), null);
});

test("the privacy page says so whenever it is on, and no layout loads the script for everyone", () => {
  assert.match(TIKTOK_PIXEL_ID, /^$|^[A-Z0-9]{12,30}$/);
  assert.match(readFileSync("src/app/privacy/page.tsx", "utf8"), /TIKTOK_PIXEL_ID && \(/);
  assert.doesNotMatch(readFileSync("src/app/layout.tsx", "utf8"), /analytics\.tiktok\.com/);
});
