import test from "node:test";
import assert from "node:assert/strict";
import { expandCost, type CostEntry } from "../src/lib/earnings/core";
import { domainRows } from "../src/lib/earnings/domains";
import { domainsRunningOut, subscriptions } from "../src/lib/earnings/subscriptions";

// Every figure here is made up: the repository is public.
const today = "2030-06-30";
const line = (label: string, over: Partial<CostEntry>, drop = false) => {
  const entry = { id: label, label, category: "Software", amountCents: 1200, currency: "AUD", startDay: "2030-01-15", recurrence: "monthly" as const, endDay: null, note: null, ...over };
  return { key: `entry:${label}`, label, entry, days: drop ? [] : expandCost(entry, today) };
};
const run = (costs: Parameters<typeof subscriptions>[0]["costs"], domains: Parameters<typeof subscriptions>[0]["domains"] = []) => subscriptions({ costs, domains, today, display: "AUD" });

test("running repeating costs are subscriptions, with the next charge and a monthly share", () => {
  const s = run([
    line("Mail (receipt 1)", {}),
    line("Developer plan", { recurrence: "yearly", amountCents: 12000, startDay: "2030-06-30" }),
    line("Starts later", { startDay: "2030-07-21", amountCents: 5000 }),
    line("One advert", { recurrence: "once" }),
    line("Old plan", { endDay: "2030-06-01" }),
  ]);
  assert.deepEqual(s.services.map((x) => [x.name, x.perMonth, x.next]), [
    ["Starts later", 5000, "2030-07-21"],
    ["Mail", 1200, "2030-07-15"],
    ["Developer plan", 1000, "2031-06-30"],
  ]);
  assert.equal(s.perMonth, 7200);
});

test("Vercel is one line: an invoice entry its billing API already covers is left out", () => {
  const usage = { key: "vercel", label: "Vercel (per project)", days: [{ day: "2030-06-20", currency: "AUD", cents: 900 }, { day: "2030-05-01", currency: "AUD", cents: 9999 }] };
  const s = run([usage, line("Vercel invoice main", {}, true), line("Vercel invoice Other team (Pro)", {})]);
  assert.deepEqual(s.services.map((x) => [x.name, x.perMonth, x.next]), [["Vercel Other team", 1200, "2030-07-15"], ["Vercel", 900, "2030-07-11"]]);
});

test("domains come from the registrar, and from their purchase when it was not read", () => {
  const at = (d: string) => Date.parse(`${d}T12:00:00Z`);
  const rows = domainRows(
    [
      { name: "b.com", renew: true, boughtAt: 1, expiresAt: at("2030-12-01") },
      { name: "a.app", renew: false, boughtAt: 1, expiresAt: at("2030-08-01") },
      { name: "elsewhere.com", renew: false, boughtAt: null, expiresAt: null },
    ],
    { com: 10 },
  );
  assert.deepEqual(rows.map((r) => [r.name, r.renew, r.renewCents]), [["b.com", true, 1000], ["a.app", false, null]]);
  const bought = (name: string, startDay: string) => line(`Domain ${name} (purchase)`, { recurrence: "once", startDay, currency: "USD" });
  const s = run([bought("b.com", "2030-01-01"), bought("c.now", "2029-09-09"), bought("gone.com", "2029-01-01"), line("Card fee, plan + d.com domain", { recurrence: "once" })], rows);
  assert.deepEqual(s.domains.map((d) => [d.name, d.expires, d.renew]), [["a.app", "2030-08-01", false], ["c.now", "2030-09-09", null], ["b.com", "2030-12-01", true]]);
  assert.equal(s.autoRenewing, 1);
  assert.deepEqual(s.services, [], "a domain is not a monthly subscription");
});

test("the public monitor names only our sites' domains that will lapse soon", () => {
  const d = (name: string, expires: string, renew: boolean | null = false) => ({ name, expires, renew, renewCents: null });
  assert.deepEqual(domainsRunningOut([d("mtgcompare.app", "2030-07-20"), d("private-project.com", "2030-07-10"), d("riftcompare.com", "2030-07-10", true), d("dexcompare.io", "2030-12-01")], today), [{ name: "mtgcompare.app", daysLeft: 20 }]);
});
