import test from "node:test";
import assert from "node:assert/strict";
import { parsePortalText, portalDelta, portalView, validPortalRead, markerNote } from "../src/lib/earnings/fetchtcg-portal";
import { fetchtcgWeek } from "../src/lib/hq/view";

// The portal's own text on 17 Dec 2026 (document.body.innerText, trimmed).
const PAGE = "BCOMPARE\n\nfetchtcg.com/c/BCOMPARE\n\nCopy\nShare\n\n24\n\nreferrals\n\nA$30.87 earned\n\nA$30.87 not paid yet\n\n1\n5\n10\n25\n50\n100\n\nNext milestone at 25";

test("the portal's text gives referrals, earned and unpaid in A$", () => {
  assert.deepEqual(parsePortalText(PAGE), { referrals: 24, earnedCents: 3087, unpaidCents: 3087, currency: "AUD" });
  assert.deepEqual(parsePortalText("1,204 referrals A$1,030.50 earned"), { referrals: 1204, earnedCents: 103050, unpaidCents: 0, currency: "AUD" });
  assert.equal(parsePortalText("Sign in to continue"), null);
});

test("a read books only the growth since what is already booked", () => {
  assert.equal(portalDelta(3087, 0), 3087);
  assert.equal(portalDelta(3087, 3087), 0);
  assert.equal(portalDelta(4500, 3087), 1413);
});

test("a nonsense read is refused", () => {
  assert.equal(validPortalRead({ referrals: 24, earnedCents: 3087, unpaidCents: 5000, currency: "AUD" }), false);
  assert.equal(validPortalRead({ referrals: NaN, earnedCents: 3087, unpaidCents: 0, currency: "AUD" }), false);
  assert.equal(validPortalRead(parsePortalText(PAGE)), true);
});

test("HQ shows the newest read and each week's growth", () => {
  const read = parsePortalText(PAGE)!;
  const view = portalView([
    { day: "2026-12-16", amountCents: 1000, units: 20, currency: "AUD", note: "earned:1000" },
    { day: "2026-12-17", amountCents: read.unpaidCents, units: read.referrals, currency: "AUD", note: markerNote(read) },
  ]);
  assert.deepEqual(view, { readDay: "2026-12-17", referrals: 24, unpaidCents: 3087, earnedCents: 3087, currency: "AUD" });
  const src = { key: "fetchtcg" as const, status: "ok" as const, fetchedAt: 0, days: [{ day: "2026-12-17", currency: "AUD", cents: 3087 }] };
  const w = fetchtcgWeek([src], view, ["2026-12-11", "2026-12-17"], ["2026-12-04", "2026-12-10"]);
  assert.equal(w?.earned.last7, 3087);
  assert.equal(w?.earned.prev7, 0);
  assert.equal(fetchtcgWeek([], null, ["2026-12-11", "2026-12-17"], ["2026-12-04", "2026-12-10"]), null);
});
