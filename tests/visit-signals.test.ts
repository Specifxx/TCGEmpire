import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLS_EDGES, INP_EDGES, LCP_EDGES, STEPS, bucket, missWords, pageClass, parseVisit } from "../src/lib/visit-signals";

const PRODUCTS = ["card", "sealed"];

test("a path is one of five kinds of page, whatever the region prefix", () => {
  assert.equal(pageClass("/", PRODUCTS), "home");
  assert.equal(pageClass("/us", PRODUCTS), "home");
  for (const p of PRODUCTS) {
    assert.equal(pageClass(`/${p}/some-product`, PRODUCTS), "product");
    assert.equal(pageClass(`/uk/${p}/some-product`, PRODUCTS), "product");
  }
  assert.equal(pageClass("/sets/some-set", PRODUCTS), "list");
  assert.equal(pageClass("/sealed", PRODUCTS), "list");
  assert.equal(pageClass("/blog/some-post", PRODUCTS), "guide");
  assert.equal(pageClass("/us/guides/some-guide", PRODUCTS), "guide");
  assert.equal(pageClass("/privacy", PRODUCTS), "other");
});

test("every key fits in one 100-group read", () => {
  assert.ok(2 * 5 * STEPS.length <= 100);
  for (const e of [LCP_EDGES, INP_EDGES, CLS_EDGES]) assert.ok(2 * 5 * (e.length + 1) <= 100);
});

test("buckets are upper edges, with a + past the last", () => {
  assert.equal(bucket(900, LCP_EDGES), "1000");
  assert.equal(bucket(2500, LCP_EDGES), "2500");
  assert.equal(bucket(2501, LCP_EDGES), "3000");
  assert.equal(bucket(9000, LCP_EDGES), "6000+");
  assert.equal(bucket(0, CLS_EDGES), "0.05");
});

test("searches that may name a person are never sent", () => {
  assert.equal(missWords("Some.One@example.com"), "");
  assert.equal(missWords("0412 345 678"), "");
  assert.equal(missWords("  Play-Booster  BOX! "), "play booster box");
  assert.equal(missWords("op 09 case"), "op 09 case");
  assert.ok(missWords("x".repeat(90)).length <= 80);
  assert.equal(missWords("30th Celebration Ultra-Premium Collection (Day and Night)"), "30th celebration ultra premium collection day and night", "the last words of a long name are kept");
});

test("a broken record is no record", () => {
  assert.equal(parseVisit("{"), null);
  assert.equal(parseVisit('{"c":2,"l":"home","s":[]}'), null);
  assert.deepEqual(parseVisit('{"c":1,"l":"home","s":["land"]}'), { c: 1, l: "home", s: ["land"] });
});

test("the signals are mounted, and send no address, words or id", () => {
  assert.match(readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8"), /<VisitSignals products=/);
  const src = readFileSync(new URL("../src/components/VisitSignals.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /localStorage|fetch\(|sendBeacon|location\.href|location\.search/);
});
