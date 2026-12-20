import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGiveawayEmail, giveawayAudience, giveawayCounterKey, openRows } from "../src/lib/giveaway-email";

const row = (id: string, email: string, isAdmin = false) => ({ id, email, displayName: "Sam Lee", isAdmin });

test("audience: dedupes, skips opted out, already sent and admins, every market", () => {
  const a = giveawayAudience([row("1", "a@x.com"), row("2", "A@x.com"), row("3", "out@x.com"), row("4", "sent@x.com"), row("5", "admin@x.com", true), row("6", "sg@x.com")], new Set([giveawayCounterKey("4")]), new Set(["out@x.com"]));
  assert.deepEqual(a.pending.map((u) => u.id), ["1", "6"]);
  assert.equal(a.optedOut, 1);
  assert.equal(a.alreadySent, 1);
});

test("the email names the three open prizes, says no purchase is needed, names no winner and promises nothing", () => {
  assert.equal(openRows().length, 3);
  const c = buildGiveawayEmail("Sam Lee");
  assert.match(c.text, /^Hi Sam,/);
  assert.match(c.text, /Lee Sin/);
  assert.match(c.text, /Charizard/);
  assert.match(c.text, /Birds of Paradise/);
  assert.match(c.text, /you never need it/);
  assert.match(c.text, /public random number/);
  assert.match(c.text, /every winner who has claimed/);
  assert.match(c.inner, /utm_campaign=giveaway-open/);
  assert.match(c.text, /discord\.gg\/CJXwV4xqaw/);
  assert.match(c.inner, /discord\.gg\/CJXwV4xqaw/);
  assert.doesNotMatch(c.text, /guarantee|you will win|Jade|Xiangyu|Amian|Magnus/i);
  assert.match(buildGiveawayEmail("a@b.com").text, /^Hi there,/);
});
