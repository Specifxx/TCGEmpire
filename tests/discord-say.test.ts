import { test } from "node:test";
import assert from "node:assert/strict";
import { checkText, ROOMS } from "../scripts/discord-say";

test("discord-say: text only, no pings, short, game rooms published", () => {
  assert.deepEqual(checkText("New Legacy reveal\\nhttps://riftcompare.com/sets/legacy"), { ok: true, text: "New Legacy reveal\nhttps://riftcompare.com/sets/legacy" });
  assert.equal(checkText("hi @everyone").ok, false);
  // hub quality bar (2026-12-08): a tracked link is a named link, never a raw two-line URL
  assert.equal(checkText("Enter: https://riftcompare.com/giveaway?utm_source=discord&utm_medium=social").ok, false);
  assert.equal(checkText("Enter: [the Riftbound giveaway](<https://riftcompare.com/giveaway?utm_source=discord&utm_medium=social>)").ok, true);
  assert.equal(checkText("hi <@&123>").ok, false);
  assert.equal(checkText(" ").ok, false);
  assert.equal(checkText("x".repeat(1801)).ok, false);
  assert.equal(ROOMS.riftbound.publish, true);
  assert.equal(ROOMS.announcements.publish, false);
  assert.equal(ROOMS.giveaways.publish, false);
  assert.equal(ROOMS.general.publish, false);
});
