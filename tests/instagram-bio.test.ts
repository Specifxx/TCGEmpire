// The Instagram link-in-bio page (src/app/ig): every link tagged, the season's deals page first, the giveaway gone after it closes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dealsLink, igItems, tagged } from "../src/lib/instagram-bio";

test("every link is tagged instagram / social / bio with its own slot", () => {
  const links = igItems("2026-11-29").map((l) => tagged(l.href, l.slot));
  for (const l of links) assert.match(l, /\?utm_source=instagram&utm_medium=social&utm_campaign=bio&utm_content=[a-z]+$/);
  assert.equal(new Set(links).size, links.length);
});

test("the deals link follows the season", () => {
  assert.equal(dealsLink("2026-11-29").href, "/black-friday");
  assert.equal(dealsLink("2026-12-10").title, "Christmas gift deals");
  assert.equal(dealsLink("2026-12-26").href, "/boxing-day");
  assert.equal(dealsLink("2026-12-27").href, "/sealed"); // back to the everyday look the day after (owner, 2026-12-27)
  assert.equal(dealsLink("2027-01-12").href, "/january-sales");
  assert.equal(dealsLink("2027-03-01").href, "/sealed");
});

test("the giveaway link goes when the giveaway closes", () => {
  assert.ok(igItems("2026-12-14").some((l) => l.slot === "giveaway"));
  assert.match(igItems("2026-12-15").find((l) => l.slot === "giveaway")!.title, /Lee Sin/);
  assert.ok(igItems("2027-02-14").some((l) => l.slot === "giveaway"));
  assert.ok(!igItems("2027-02-15").some((l) => l.slot === "giveaway"));
});
