import test from "node:test";
import assert from "node:assert/strict";
import { restoreTradeValues, setTradeValue, tradeCents } from "../src/lib/trade-values";

test("changing markets isolates values, including zero, and reset restores automatic pricing", () => {
  const uk = setTradeValue({}, "UK", "card", 125);
  const both = setTradeValue(uk, "US", "card", 0);
  assert.deepEqual(uk, { UK: { card: 125 } });
  assert.deepEqual(both, { UK: { card: 125 }, US: { card: 0 } });
  assert.deepEqual(setTradeValue(both, "UK", "card", null), { UK: {}, US: { card: 0 } });
});
test("a confirmed currency migration keeps newer edits and leaves other markets alone", () => {
  const restored = restoreTradeValues({ AU: { a: 20 }, CA: { b: 90 } }, "AU", { a: 40, b: 50 });
  assert.deepEqual(restored, { AU: { a: 20, b: 50 }, CA: { b: 90 } });
  assert.deepEqual(setTradeValue(restored, "AU", "a", NaN), restored);
});

test("price edits accept cents and comma decimals but never turn an invalid entry into zero", () => {
  assert.deepEqual(["0", "2.5", "2,75", "15300.01"].map(tradeCents), [0, 250, 275, 1530001]);
  for (const s of ["", "1.", "2,345", "-1", "1e3", "£12"]) assert.equal(tradeCents(s), null);
});
