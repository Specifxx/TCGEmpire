import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { auditRows, auditTotal, AUDIT_DIMS } from "../src/lib/analytics/traffic-audit";

test("traffic audit rows: value → [visitors, pageviews], an empty value is (none)", () => {
  const json = { data: [{ referrer: "google.com", visitors: 5, pageviews: 9 }, { referrer: "", visitors: 2, pageviews: 2 }, { referrer: null, visitors: 1, pageviews: 1 }] };
  assert.deepEqual(auditRows(json, "referrer"), { "google.com": [5, 9], "(none)": [3, 3] });
  assert.deepEqual(auditRows(null, "referrer"), {});
  assert.deepEqual(auditTotal({ data: [{ visitors: 3, pageviews: 4 }, { visitors: 1, count: 2 }] }), [4, 6]);
  assert.deepEqual(auditTotal({ data: { visitors: 7, pageviews: 8 } }), [7, 8]);
});

test("the audit is counts only: no path or query-string dimension", () => {
  for (const d of AUDIT_DIMS) assert.ok(!/path|query|url/i.test(d), d);
  const route = readFileSync("src/app/api/demand/[site]/route.ts", "utf8");
  assert.ok(route.includes(`get("audit") === "1"`));
});

test("loyalty shares: no-referrer and return_visit visitors over all visitors", async () => {
  const { loyaltyShares, LOYALTY_EVENTS, UTM_SOURCE_NAMES } = await import("../src/lib/analytics/traffic-audit");
  assert.deepEqual(loyaltyShares([1000, 3000], { "(none)": [250, 600], "google.com": [500, 900] }, { return_visit: [140, 120] }), { direct: 0.25, returning: 0.12 });
  assert.deepEqual(loyaltyShares([0, 0], undefined, {}), { direct: 0, returning: 0 });
  assert.deepEqual(loyaltyShares([10, 10], { "(none)": [40, 40] }, {}), { direct: 1, returning: 0 }, "never above 1");
  assert.ok(LOYALTY_EVENTS.includes("return_visit") && LOYALTY_EVENTS.includes("alert_created"));
  assert.ok(UTM_SOURCE_NAMES.length >= 2);
});
