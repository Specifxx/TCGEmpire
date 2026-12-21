import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPopupsOffEmail, popupsOffAudience, popupsOffCounterKey } from "../src/lib/popups-off-email";

const row = (id: string, email: string, isAdmin = false) => ({ id, email, displayName: "Sam Lee", isAdmin });

test("audience: dedupes across sites by address, skips opted out, already sent and admins, every market", () => {
  const a = popupsOffAudience([row("1", "a@x.com"), row("2", "A@x.com"), row("3", "out@x.com"), row("4", "sent@x.com"), row("5", "admin@x.com", true), row("6", "sg@x.com")], new Set([popupsOffCounterKey("4")]), new Set(["out@x.com"]));
  assert.deepEqual(a.pending.map((u) => u.id), ["1", "6"]);
  assert.equal(a.optedOut, 1);
  assert.equal(a.alreadySent, 1);
});

test("the email is honest and plain: a test, it did not help much, off everywhere, no offer, no discount", () => {
  const c = buildPopupsOffEmail("Sam Lee");
  assert.match(c.text, /^Hi Sam,/);
  assert.match(c.text, /That was a test/);
  assert.match(c.text, /didn't help much/);
  assert.match(c.text, /switched the pop-ups off on every site/);
  assert.match(c.inner, /utm_campaign=popups-off/);
  assert.doesNotMatch(c.text, /premium|discount|% off|win|giveaway|sale/i);
  assert.match(buildPopupsOffEmail("a@b.com").text, /^Hi there,/);
});
