import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { groupedCounts, pairs, DEMAND_ROUTES, isDemandSite } from "../src/lib/analytics/item-demand";

test("grouped rows read as key → count, whatever the value field is called", () => {
  const v = groupedCounts({ data: [{ requestPath: "/card/a", pageviews: 12, visitors: 9 }, { requestPath: "Others", pageviews: 400 }, { requestPath: "/card/a", pageviews: 3 }] }, "requestPath", "pageviews");
  assert.deepEqual([...v], [["/card/a", 15]]);
  const e = groupedCounts({ data: [{ eventData: "surging-sparks-booster-box", count: 4 }] }, "eventData", "count");
  assert.equal(e.get("surging-sparks-booster-box"), 4);
  assert.equal(groupedCounts(null, "requestPath", "pageviews").size, 0);
});

test("28 and 7 day windows join into pairs", () => {
  assert.deepEqual(pairs(new Map([["a", 10]]), new Map([["a", 3], ["b", 2]])), { a: [10, 3], b: [2, 2] });
});

test("only known sites answer, and the route is public counts with a six-hour CDN copy", () => {
  assert.ok(isDemandSite("dex") && isDemandSite("rc") && !isDemandSite("__proto__") && !isDemandSite("x"));
  for (const routes of Object.values(DEMAND_ROUTES)) assert.ok(routes.length > 0);
  const route = readFileSync("src/app/api/demand/[site]/route.ts", "utf8");
  assert.match(route, /s-maxage=21600/);
  assert.match(route, /s-maxage=60/);
});

test("buy_click fallback: product route fragments, asked once each", async () => {
  const { routeFragments } = await import("../src/lib/analytics/item-demand");
  assert.deepEqual(routeFragments(["/[region]/p/[slug]"]), ["/p/"]);
  assert.deepEqual(routeFragments(["/card/[slug]", "/kit/[slug]"]), ["/card/", "/kit/"]);
  assert.deepEqual(routeFragments(["/cameras/[slug]", "/[market]/cameras/[slug]"]), ["/cameras/"], "shared fragment counted once");
  assert.deepEqual(routeFragments(["/[category]/[slug]"]), [], "no static segment: no fallback");
});

test("buy_click fallback: clicks keyed by the page's slug, every region summed", async () => {
  const { slugCounts } = await import("../src/lib/analytics/item-demand");
  const m = slugCounts(new Map([["/us/p/star-trek-play-booster-box", 85], ["/ca/p/star-trek-play-booster-box", 5], ["/us/p/x/extra", 9], ["/us/sealed", 4], ["/us/p/", 2]]), "/p/");
  assert.deepEqual([...m], [["star-trek-play-booster-box", 90]]);
});

test("tech clicks combine regional product paths without counting categories or brands", async () => {
  const { techClicks } = await import("../src/lib/analytics/item-demand");
  assert.deepEqual([...techClicks(new Map([
    ["/graphics-cards/card-a", 3], ["/uk/graphics-cards/card-a/", 2], ["/us/graphics-cards", 99],
    ["/ca/brands/apple", 4], ["/phones/a/reviews", 8], ["/sg/phones/b", 1],
  ]))], [["card-a", 5], ["b", 1]]);
});

test("Rift and Wargame product routes yield their homepage keys", async () => {
  const { slugCounts, routeFragments } = await import("../src/lib/analytics/item-demand");
  const rows = new Map([["/us/p/42", 1], ["/card/name-id", 3], ["/sealed/legacy", 4], ["/browse", 9]]);
  const keys = (site: string) => routeFragments(DEMAND_ROUTES[site]).flatMap(f => [...slugCounts(rows, f)]);
  assert.deepEqual(keys("rc"), [["name-id", 3], ["legacy", 4]]);
  assert.deepEqual(keys("wgc"), [["42", 1]]);
});

test("FabCompare and SWUCompare answer with their own demand (2027-01-01)", () => {
  // Both asked for it from their first day, got a 404 and kept ranking by another site's shoppers.
  for (const key of ["fab", "swu"]) {
    assert.ok(isDemandSite(key), key);
    assert.deepEqual(DEMAND_ROUTES[key], ["/card/[slug]"]);
  }
});
