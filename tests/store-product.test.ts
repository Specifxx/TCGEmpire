import test from "node:test";
import assert from "node:assert/strict";
import { storeProduct } from "../src/lib/store-product";

const base = "https://shop.test";
test("preserves a store product with a selected variant", () => {
  assert.ok(storeProduct("https://www.shop.test/products/luffy?variant=1", base, 100));
});
test("no shop action for home, search, cart, invalid, or unrelated destinations", () => {
  for (const url of [base, base + "/search?q=x", base + "/cart/1", base + "/checkout", "#", "javascript:void(0)", "https://shop.test.fake.test/products/x"]) {
    assert.equal(storeProduct(url, base, 100), false, url);
  }
  assert.equal(storeProduct(base + "/products/x", base, 0), false);
});
