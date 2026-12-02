import { test } from "node:test";
import assert from "node:assert/strict";
import { foldAlertFunnel } from "../src/lib/admin-alert-funnel";

test("the funnel is zero-filled, newest first, and joins the three counts by UTC day", () => {
  const now = new Date("2026-12-02T10:00:00Z");
  const rows = foldAlertFunnel(now, 3, [{ d: "2026-12-02", n: 5, e: 4 }, { d: "2026-11-30", n: 1, e: 1 }], [{ d: "2026-12-01", n: 7 }], [{ d: "2026-12-02", n: 2 }]);
  assert.deepEqual(rows.map((r) => r.day), ["2026-12-02", "2026-12-01", "2026-11-30"]);
  assert.deepEqual(rows[0], { day: "2026-12-02", set: 5, addresses: 4, emailed: 0, checkouts: 2 });
  assert.deepEqual(rows[1], { day: "2026-12-01", set: 0, addresses: 0, emailed: 7, checkouts: 0 });
  assert.equal(rows[2]!.set, 1);
});
