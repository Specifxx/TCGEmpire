import { test } from "node:test";
import assert from "node:assert/strict";
import { bonusLines, bonusNeedsTyping, impactBonuses, impactBonusDays, monthEndOf, manualBonusDays, invoiceFailureNote, otherEarningsBonuses, keepBonusMonths, KNOWN_IMPACT_BONUSES } from "../src/lib/earnings/core";

// Impact performance bonuses come from invoice lines whose Description is "BONUS"
// (owner, 2026-11-23), never from Actions; MEDIA_PAYOUT lines are the commissions
// the Actions already count, so they must be left out.
const invoices = {
  Invoices: [
    {
      Id: "INV-1",
      CreatedDate: "2026-12-05T03:00:00Z",
      Currency: "USD",
      LineItems: [
        { CampaignId: "1", CampaignName: "TCGplayer", Description: "MEDIA_PAYOUT", EventMonthYear: "2026-11", NetItemAmount: "900.00", Status: "PENDING" },
        { CampaignId: "1", CampaignName: "TCGplayer", Description: "BONUS", EventMonthYear: "2026-11", NetItemAmount: "123.45", Status: "PENDING" },
      ],
    },
    {
      Id: "INV-0",
      CreatedDate: "2026-11-05T03:00:00Z",
      Currency: "USD",
      LineItems: [{ CampaignId: "1", Description: "Bonus", EventMonthYear: "10/2026", TotalItemAmount: 50, Status: "PAID" }],
    },
  ],
};

test("only BONUS lines count, dated to the end of the month they reward", () => {
  const b = impactBonuses(invoices, "2026-12-10");
  assert.equal(b.length, 2);
  assert.deepEqual(
    impactBonusDays(b),
    [
      { day: "2026-10-31", currency: "USD", cents: 5000, pendingCents: 0 },
      { day: "2026-11-30", currency: "USD", cents: 12345, pendingCents: 12345 },
    ].sort((x, y) => x.day.localeCompare(y.day)),
  );
});

test("an invoice read in two overlapping windows counts its bonus once", () => {
  const b = impactBonuses(invoices, "2026-12-10");
  const days = impactBonusDays([...b, ...b]);
  assert.equal(days.reduce((s, d) => s + d.cents, 0), 17345);
});

test("a bonus never lands after today, and bad input is empty", () => {
  const b = impactBonuses({ Invoices: [{ Id: "X", Currency: "usd", LineItems: [{ Description: "BONUS", EventMonthYear: "2026-11", NetItemAmount: 10 }] }] }, "2026-11-23");
  assert.equal(b[0].day, "2026-11-23");
  assert.equal(b[0].currency, "USD");
  assert.deepEqual(impactBonuses(null, "2026-11-23"), []);
  assert.deepEqual(impactBonuses({ Invoices: [{ LineItems: "nope" }] }, "2026-11-23"), []);
});

test("month formats", () => {
  assert.equal(monthEndOf("2026-02"), "2026-02-28");
  assert.equal(monthEndOf("11/2026"), "2026-11-30");
  assert.equal(monthEndOf("2026-11-01T00:00:00Z"), "2026-11-30");
  assert.equal(monthEndOf("November 2026"), "2026-11-30");
  assert.equal(monthEndOf("garbage"), null);
});

test("Impact's own EventMonthYear example (month then year, no separator)", () => {
  assert.equal(monthEndOf("42021"), "2021-04-30");
  assert.equal(monthEndOf("112026"), "2026-11-30");
});

test("hand-entered bonuses count only for months the invoices don't show", () => {
  const invoice = [{ day: "2026-11-30", currency: "USD", cents: 12345, pendingCents: 12345 }];
  const typed = [
    { day: "2026-10-31", currency: "USD", cents: 5000 },
    { day: "2026-11-30", currency: "USD", cents: 99999 },
  ];
  assert.deepEqual(manualBonusDays(typed, invoice).map((d) => [d.day, d.cents]), [["2026-10-31", 5000]]);
  assert.equal(manualBonusDays(typed, []).reduce((n, d) => n + d.cents, 0), 104999);
});

test("a refused invoice read says why, without the key", () => {
  assert.match(invoiceFailureNote('403 {"status":403,"title":"Access Denied"}'), /refuses invoice reads.*403/);
  assert.match(invoiceFailureNote("500 oops"), /could not be read this time \(500 oops\)/);
});

test("otherEarningsBonuses reads Impact's Other Earnings report (portal rows, 17 Dec 2026)", () => {
  const json = {
    Records: [
      { Date: "2026-12-01 19:00:00", Brand: "TCGplayer", Type: "Performance Bonus", Amount: "319.55", Expected_Payment_Date: "2027-01-15" },
      { Date: "2026-11-01 18:00:00", Brand: "TCGplayer", Type: "Performance Bonus", Amount: "125.72", Expected_Payment_Date: "2026-12-15" },
      { Date: "2026-11-20 10:00:00", Brand: "TCGplayer", Type: "Adjustment", Amount: "5.00" },
    ],
  };
  const out = otherEarningsBonuses(json, "2026-12-17");
  assert.deepEqual(
    out.map((b) => [b.day, b.cents, b.currency, b.paid]),
    [
      ["2026-11-30", 31955, "USD", false],
      ["2026-10-31", 12572, "USD", true],
    ],
  );
  assert.equal(new Set(out.map((b) => b.key)).size, 2);
});

test("otherEarningsBonuses tolerates spaced column names and empty reports", () => {
  assert.deepEqual(otherEarningsBonuses({ Records: [] }, "2026-12-17"), []);
  const out = otherEarningsBonuses([{ "Event Date": "2026-10-15", "Earning Type": "Bonus", Earnings: "10", Currency: "aud" }], "2026-12-17");
  assert.deepEqual(out.map((b) => [b.day, b.cents, b.currency]), [["2026-10-15", 1000, "AUD"]]);
});

test("keepBonusMonths: a bonus month never drops off; a fresh read of the same month wins", () => {
  const known = [
    { day: "2026-10-31", currency: "USD", cents: 12572, pendingCents: 0 },
    { day: "2026-11-30", currency: "USD", cents: 31955, pendingCents: 31955 },
  ];
  // The latest read shows nothing: both months stay.
  assert.deepEqual(keepBonusMonths([], known).map((d) => [d.day, d.cents]), [["2026-10-31", 12572], ["2026-11-30", 31955]]);
  // The latest read shows November paid and a new December bonus: November takes the fresh figure, October stays.
  const fresh = [
    { day: "2026-11-30", currency: "USD", cents: 31955, pendingCents: 0 },
    { day: "2026-12-31", currency: "USD", cents: 40000, pendingCents: 40000 },
  ];
  assert.deepEqual(keepBonusMonths(fresh, known).map((d) => [d.day, d.cents, d.pendingCents]), [
    ["2026-10-31", 12572, 0],
    ["2026-11-30", 31955, 0],
    ["2026-12-31", 40000, 40000],
  ]);
  // The seed holds the two bonuses read off the portal on 17 Dec 2026.
  assert.equal(KNOWN_IMPACT_BONUSES.reduce((a, d) => a + d.cents, 0), 44527);
});

test("the overview names each month's bonus once, newest first, from counted checks only", () => {
  const days = [
    { day: "2026-11-30", currency: "USD", cents: 31955, pendingCents: 0 },
    { day: "2026-12-31", currency: "USD", cents: 22293, pendingCents: 22293 },
  ];
  const source = {
    checks: [
      { label: "Approved (3 actions)", counted: true, days: [{ day: "2026-12-30", currency: "USD", cents: 999 }] },
      { label: "Performance bonus (last known)", counted: true, days },
      { label: "Impact bonuses entered by hand (0 entries)", counted: true, days: [] },
    ],
  };
  assert.deepEqual(bonusLines(source, "USD").map((b) => [b.month, b.cents, b.native.USD, b.pending]), [["2026-12", 22293, 22293, true], ["2026-11", 31955, 31955, false]]);
  assert.deepEqual(bonusLines(undefined, "USD"), []);

  // A refused read warns only when last month's bonus is really missing, and not before Impact has had time to post it.
  const refused = { ...source, detail: "x" + invoiceFailureNote("403 Access Denied") };
  assert.equal(bonusNeedsTyping(refused, "2027-01-10"), false);
  assert.equal(bonusNeedsTyping(refused, "2027-02-02"), false);
  assert.equal(bonusNeedsTyping(refused, "2027-02-05"), true);
  assert.equal(bonusNeedsTyping({ ...source, detail: "all read" }, "2027-02-05"), false);
});
