import { test } from "node:test";
import assert from "node:assert/strict";
import { applyFilter, DEFAULT_FILTER, priceSteps, countLabel, serialise } from "../src/lib/row-filter";

const rows = Array.from({length: 18}, (_, i) => ({
  name: "Store " + i, host: "test", cents: i < 12 ? 100 : 200, price: i < 12 ? "$1" : "$2",
  currency: "USD", open: true, ship: {max: i % 2}
}));
test("price steps use distinct available store prices, only in one currency", () => {
  assert.equal(priceSteps([...rows, {...rows[0],currency:"CAD"}]).length, 0);
  assert.equal(priceSteps(rows.slice(0,10)).length, 0);
  assert.deepEqual(priceSteps([...rows, {...rows[0],open:false,cents:1}]).map(x=>x.count),[12,6]);
});
test("a price ceiling keeps ranking, supports free shipping and clears between products", () => {
  const f = {...DEFAULT_FILTER, maxCents:100};
  const view = applyFilter(rows,f,false);
  assert.deepEqual(view.shown,rows.slice(0,12));
  assert.equal(countLabel(view,false,null),"12 matches");
  assert.equal(applyFilter(rows,{...f,free:true},false).matches,6);
  assert.equal(applyFilter(rows,{...f,q:"Store 17"},false).matches,0);
  assert.equal(applyFilter(rows,{...f,maxCents:5},false).shown.length,10);
  assert.equal(serialise(f),serialise(DEFAULT_FILTER));
});
