import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readPrinting, setNamed } from "../src/lib/search-query";

// Owner, 2027-01-02: "if you search a set or a card number, the search bar should also still work".
test("a set named alone is that set, by its code, its name or with the usual words round it", () => {
  for (const q of ["OGN", "origins", "Origins set", "origins card list", "riftbound origins"]) assert.equal(setNamed(q)?.code, "OGN", q);
  for (const q of ["ahri", "origins ahri", "", "og", "set"]) assert.equal(setNamed(q), null, q);
});

test("a number is read with or without the gap after its set, and after a hash", () => {
  const spaced = readPrinting("ogn 123");
  assert.equal(spaced?.setCode, "OGN");
  assert.deepEqual(readPrinting("ogn123"), spaced);
  assert.deepEqual(readPrinting("#123")?.numbers, readPrinting("ahri #123")?.numbers);
  assert.ok(readPrinting("#123")?.numbers.length);
});

test("the route sends the set and the box links it above the list", () => {
  assert.match(readFileSync("src/app/api/search/route.ts", "utf8"), /setNamed\(/);
  assert.match(readFileSync("src/components/SearchBar.tsx", "utf8"), /data-place="search-set"/);
});
