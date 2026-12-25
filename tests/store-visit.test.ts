import test from "node:test";
import assert from "node:assert/strict";
import { RETAILERS, RETAILER_LIST } from "../src/lib/retailers";
import { storeVisitLink } from "../src/lib/store-visit";

const PAID = "nofollow sponsored noopener noreferrer";

test("Quack Opens' profile has one ordinary link to its singles page", () => {
  assert.deepEqual(storeVisitLink(RETAILERS.quackopens, false), {
    href: "https://www.quackopens.com.au/collections/riftbound-singles",
    rel: "noopener",
  });
});

test("a store that pays us, or that we earn from, keeps a sponsored link even with a page of its own", () => {
  assert.equal(storeVisitLink(RETAILERS.quackopens, true).rel, PAID);
  assert.equal(storeVisitLink({ base: "https://cardboardhero.com", visitPath: "/x" }, false).rel, PAID);
});

test("every other store's button is unchanged", () => {
  for (const s of RETAILER_LIST.filter((r) => !r.visitPath)) {
    assert.deepEqual(storeVisitLink(s, false), { href: s.base, rel: PAID }, s.key);
  }
});
