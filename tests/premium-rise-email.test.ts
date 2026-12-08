import test from "node:test";
import assert from "node:assert/strict";
import { riseAudience, riseCounterKey, type RiseUserRow } from "../src/lib/premium-rise-email";
import { buildPremiumRiseEmail } from "../src/lib/email";

const NOW = Date.UTC(2026, 11, 8, 0, 0);
const base = (over: Partial<RiseUserRow>): RiseUserRow => ({
  id: "u",
  email: "a@example.com",
  displayName: "Ada",
  isAdmin: false,
  premiumUntil: null,
  createdAt: new Date(NOW - 86_400_000),
  ...over,
});

test("the audience is registered, non-Premium members only", () => {
  const users: RiseUserRow[] = [
    base({ id: "free", email: "free@example.com" }),
    base({ id: "paid", email: "paid@example.com", premiumUntil: new Date(NOW + 86_400_000) }),
    base({ id: "lapsed", email: "lapsed@example.com", premiumUntil: new Date(NOW - 86_400_000) }),
    base({ id: "admin", email: "admin@example.com", isAdmin: true }),
    base({ id: "seed", email: "seed@tcgempire.au" }),
    base({ id: "optout", email: "optout@example.com" }),
    base({ id: "dupe", email: "FREE@example.com" }),
    base({ id: "sent", email: "sent@example.com" }),
  ];
  const r = riseAudience(users, new Set([riseCounterKey("sent")]), new Set(["optout@example.com"]), NOW);
  assert.deepEqual(r.pending.map((u) => u.id).sort(), ["free", "lapsed"]);
  assert.equal(r.pending.length, 2, "free and lapsed are pending");
  assert.equal(r.premium, 1);
  assert.equal(r.optedOut, 1);
  assert.equal(r.alreadySent, 1);
  assert.ok(!r.pending.some((u) => u.id === "paid" || u.id === "admin" || u.id === "seed" || u.id === "dupe"));
});

test("the 'already sent' marker is one Counter key per user, prise:<id>", () => {
  assert.equal(riseCounterKey("abc"), "prise:abc");
});

test("the note names the real date and both prices, and never invents urgency", () => {
  const { subject, html, text } = buildPremiumRiseEmail({
    displayName: "Ada Lovelace",
    premiumUrl: "https://riftcompare.com/premium",
    unsubUrl: "https://riftcompare.com/unsub",
  });
  assert.equal(subject, "Premium's price rises on 1 January 2027");
  assert.match(text, /1 January 2027/);
  assert.match(text, /US\$5\.99 a month or US\$49\.99 a year/);
  assert.match(text, /Existing subscribers are never re-priced/);
  assert.match(html, /https:\/\/riftcompare\.com\/unsub/, "the unsubscribe link is in the footer");
  for (const bad of [/hurry/i, /last chance/i, /ends (soon|tonight)/i, /only \d+ (left|days)/i, /act now/i]) {
    assert.doesNotMatch(text, bad);
  }
});
