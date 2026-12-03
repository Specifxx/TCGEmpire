import { test } from "node:test";
import assert from "node:assert/strict";
import { bySource, missing, SOURCES } from "../src/lib/discord/deals-invites";

test("every source gets its own invite, and uses add up by source", () => {
  assert.equal(missing({}).length, SOURCES.length);
  assert.equal(new Set(SOURCES).size, SOURCES.length);
  const out = bySource({ setup: "a", x: "b" }, [{ code: "a", uses: 3 }, { code: "b", uses: 5 }, { code: "z", uses: 1 }]);
  assert.deepEqual(out, [{ source: "x", uses: 5 }, { source: "setup", uses: 3 }, { source: "other", uses: 1 }]);
});
