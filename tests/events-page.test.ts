// /events (owner, 2027-01-02): local events from shops' own tickets, and Riot's big ones.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { groupEvents, isStale, majorsJsonLd, priceLabel, toIcs, upcomingMajors, type EventsFile } from "../src/lib/events/kit";
import { MAJOR_EVENTS } from "../src/content/major-events";
import { localEventsCheck } from "../src/lib/ops/checks";

const shop = { name: "Trade Shop", base: "https://shop.example", market: "US", city: "Austin", province: "Texas", country: "US", currency: "USD", read: "2027-01-02" };
const ev = (d: string, k = "play") => ({ s: "a", d, t: "18:00", n: "Riftbound Nexus Night", k, p: 10, open: true, h: "nexus" });
const file = (events: object[], updated = "2027-01-02T05:00:00Z") => ({ game: "riftbound", updated, shops: { a: shop }, events }) as unknown as EventsFile;

test("a weekly night is one row with its next days, and yesterday's is gone", () => {
  const g = groupEvents(file([ev("2027-01-01"), ev("2027-01-08"), ev("2027-01-15")]), "2027-01-02");
  assert.equal(g.length, 1);
  assert.equal(JSON.stringify(g).includes("2027-01-01"), false);
  assert.equal(JSON.stringify(g).includes("2027-01-15"), true);
});

test("a list nobody has refreshed for a week is not shown", () => {
  assert.equal(isStale(file([]), new Date("2027-01-05T00:00:00Z")), false);
  assert.equal(isStale(file([]), new Date("2027-01-10T00:00:00Z")), true);
});

test("prices stay in the shop's own currency", () => {
  assert.match(priceLabel({ p: 10, from: false }, "CAD"), /CA?\$?.*10/);
  assert.match(priceLabel({ p: 12.5, from: false }, "GBP"), /£12\.50/);
});

test("big events: real pages, in order, gone the day after, and structured data only for those", () => {
  for (const m of MAJOR_EVENTS) {
    assert.match(m.url, /^https:\/\//, m.name);
    assert.ok(m.start <= m.end && /^\d{4}-\d\d-\d\d$/.test(m.start), m.name);
  }
  assert.equal(upcomingMajors(MAJOR_EVENTS, "2027-02-07")[0].city, "Madrid");
  assert.notEqual(upcomingMajors(MAJOR_EVENTS, "2027-02-08")[0].city, "Madrid");
  assert.match(JSON.stringify(majorsJsonLd(MAJOR_EVENTS, "Riftbound")), /"Event"/);
});

test("a calendar file is valid and escapes what a shop typed", () => {
  const ics = toIcs({ uid: "x", title: "Nexus Night; 1v1, Best of 3", start: "2027-01-08", time: "18:00", place: "Austin", url: "https://shop.example" }, new Date("2027-01-02T00:00:00Z"));
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /Nexus Night\\; 1v1\\, Best of 3/);
});

test("the page is in the menu, the sitemap and the daily price run, and its source is watched", async () => {
  const src = (f: string) => fs.readFileSync(f, "utf8");
  assert.match(src("src/components/nav-groups.ts"), /href: "\/events"/);
  assert.match(src("src/lib/sitemap-sections.ts"), /SITE_URL\}\/events`/);
  assert.match(src(".github/workflows/refresh-prices.yml"), /events-sync\.ts riftbound/);
  assert.match(src("scripts/publish-public-data.sh"), /data\/events\.json/);
  const deps = (updated: string, counts: Record<string, number>) => ({ now: new Date("2027-01-10T00:00:00Z"), fetch: async () => new Response(JSON.stringify({ updated, counts })) }) as unknown as Parameters<typeof localEventsCheck>[0];
  const counts = { riftbound: 700, lorcana: 250, magic: 1400, pokemon: 500, onepiece: 500 };
  assert.equal((await localEventsCheck(deps("2027-01-09T05:00:00Z", counts))).severity, "ok");
  assert.equal((await localEventsCheck(deps("2027-01-07T05:00:00Z", counts))).severity, "warn");
  assert.equal((await localEventsCheck(deps("2027-01-03T05:00:00Z", counts))).severity, "crit");
  assert.equal((await localEventsCheck(deps("2027-01-09T05:00:00Z", { ...counts, lorcana: 0 }))).severity, "warn");
});
