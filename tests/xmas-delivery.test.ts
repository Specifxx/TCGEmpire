import { test } from "node:test";
import assert from "node:assert/strict";
import { XMAS_SEND_DATES, latestSend, shortDay, xmasDeliveryLive, xmasLastMinute } from "../src/lib/xmas-delivery";

test("every carrier date is a real December 2026 date before Christmas", () => {
  for (const c of XMAS_SEND_DATES)
    for (const d of c.dates) {
      assert.match(d.date, /^2026-12-(0[1-9]|1\d|2[0-4])$/);
      assert.ok(c.source.startsWith("https://"));
    }
});

test("weekday labels match the carriers' own wording", () => {
  assert.equal(shortDay("2026-12-17"), "Thu 17 Dec"); // USPS: Thursday, Dec. 17
  assert.equal(shortDay("2026-12-19"), "Sat 19 Dec"); // Royal Mail Tracked 48: Saturday 19 December
  assert.equal(shortDay("2026-12-23"), "Wed 23 Dec"); // Australia Post Express: Wed 23 December
});

test("latest send date per market is its fastest service", () => {
  assert.equal(latestSend("US"), "2026-12-19");
  assert.equal(latestSend("AU"), "2026-12-23");
  assert.equal(latestSend("NZ"), "2026-12-22");
});

test("shown 1-24 December only; last-minute from 14 December", () => {
  assert.equal(xmasDeliveryLive(Date.UTC(2026, 10, 30)), false);
  assert.equal(xmasDeliveryLive(Date.UTC(2026, 11, 20)), true);
  assert.equal(xmasDeliveryLive(Date.UTC(2026, 11, 26)), false);
  assert.equal(xmasLastMinute(Date.UTC(2026, 11, 10)), false);
  assert.equal(xmasLastMinute(Date.UTC(2026, 11, 14)), true);
  assert.equal(xmasLastMinute(Date.UTC(2026, 11, 25, 13)), false);
});
