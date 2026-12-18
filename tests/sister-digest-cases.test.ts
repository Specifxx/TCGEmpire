import test from "node:test";
import assert from "node:assert/strict";
import { buildDigestEmail, computeCases, readCases, readDrops, CASES_KEY, MAX_CASES } from "../src/lib/sister-alerts/digest";

const feed = {
  items: {
    box1: { n: "Set A Booster Box", u: "/us/p/set-a-box", p: { US: 10000 }, c: "case1" },
    case1: { n: "Set A Booster Box Case (6 Boxes)", u: "/us/p/set-a-case", p: { US: 54000, AU: 90000 } },
    box2: { n: "Set B Booster Box", u: "/us/p/set-b-box", p: { US: 9000 }, c: "case2" },
    case2: { n: "Set B Booster Box Case", u: "/us/p/set-b-case", p: { US: 50000 } },
    lone: { n: "Set C Booster Box Case", u: "/us/p/set-c-case", p: { US: 40000 } },
  },
};

test("cases come only from boxes that name one, biggest fall first, three at most", () => {
  const c = computeCases({ case1: { US: 60000 }, case2: { US: 50000 } }, feed);
  assert.deepEqual(c.US!.map((r) => r.id), ["case1", "case2"]); // "lone" is no box's case
  assert.equal(c.US![0]!.was, 60000);
  assert.deepEqual(c.AU!.map((r) => r.id), ["case1"]);
  assert.ok(MAX_CASES === 3);
});

test("stored beside the drops without becoming a drop region", () => {
  const stored = { US: [], [CASES_KEY]: computeCases(null, feed) };
  assert.deepEqual(Object.keys(readDrops(stored)), ["US"]);
  assert.equal(readCases(stored, "US").length, 2);
  assert.equal(readCases({ [CASES_KEY]: { US: [{ id: "x", n: "x", u: "https://evil", now: 100, was: null }] } }, "US").length, 0);
});

test("the email's block: own pages, email-case placement, per box only from the title", () => {
  const drops = [1, 2, 3, 4].map((i) => ({ id: `d${i}`, n: `Box ${i}`, u: `/us/p/b${i}`, was: 10000, now: 8000 }));
  const cases = computeCases({ case1: { US: 60000 } }, feed).US!;
  const m = buildDigestEmail("mtg", "US", drops, "tok", null, new Date("2026-12-27T15:00:00Z"), cases);
  assert.match(m.html, /Boxes and cases this week/);
  assert.match(m.html, /email-case/);
  assert.match(m.text, /a box, 6 boxes/);
  assert.match(m.text, /down 10% this week/);
  assert.doesNotMatch(m.html, /ebay\./i);
  const none = buildDigestEmail("mtg", "US", drops, "tok");
  assert.doesNotMatch(none.html, /Boxes and cases this week/);
});
