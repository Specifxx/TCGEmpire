import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Owner, 2026-12-04: a price data commit always builds, even inside the 12-hour gap.
// A static guard: the gate must keep its data-release exemption, or the daily price
// release is skipped again (the 7 Dec Camcompare incident).
test("the build gate keeps the price data-release exemption", () => {
  const src = readFileSync("scripts/vercel-ignore-build.sh", "utf8");
  assert.match(src, /DATA_RELEASE_RE='\^\(data: /);
  assert.match(src, /grep -qE -- "\$DATA_RELEASE_RE"/);
});

// 10 Dec: the daily release commit's subject was "release: manual production deploy [deploy]", which the gap skipped.
test("the daily price release commit carries a data-release subject", () => {
  const wf = readFileSync(".github/workflows/production-deploy.yml", "utf8");
  const sh = readFileSync("scripts/vercel-ignore-build.sh", "utf8");
  const m = wf.match(/subject="(data: daily prices release \[deploy\])"/);
  assert.ok(m, "production-deploy.yml names the daily price release subject");
  const re = new RegExp(sh.match(/DATA_RELEASE_RE='([^']+)'/)![1]);
  assert.match(m![1], re);
});

// The stale-price re-release (price-freshness.yml -> export-public-data.yml -> production-deploy.yml) is a price release too:
// with a "manual production deploy" subject the 12-hour code gap skipped it exactly when prices were already stale.
test("the stale-price re-release also lands as a data release, a plain manual release does not", () => {
  const wf = readFileSync(".github/workflows/production-deploy.yml", "utf8");
  const fresh = readFileSync(".github/workflows/price-freshness.yml", "utf8");
  const exp = readFileSync(".github/workflows/export-public-data.yml", "utf8");
  const m = wf.match(/grep -qiE -- "([^"]+)"; then\n[\s\S]*?subject="data: daily prices release \[deploy\]"/);
  assert.ok(m, "production-deploy.yml picks the data subject from the dispatch reason");
  const re = new RegExp(m![1], "i");
  const reason = fresh.match(/-f reason="(price-freshness: [^"]+)"/);
  assert.ok(reason, "price-freshness.yml names its reason");
  assert.match(exp, /-f reason="\$REASON \(export run/, "export-public-data.yml passes the reason on, first");
  assert.match(`${reason![1]} (export run 1)`, re);
  assert.match("today's public data snapshot (refresh-prices run 1)", re);
  assert.doesNotMatch("ship the new header", re);
  assert.doesNotMatch("export-public-data.yml (export run 1)", re);
});
