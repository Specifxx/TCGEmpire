// The Instagram post's +500 tickets (lib/giveaway-ig.ts): one entrant for sure, or nobody.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { entryPoints, sharePoints, followed, ROUND_WEIGHTS } from "../src/lib/giveaway";
import { IG_REFUSED, IG_STEPS_KIND, IG_STEPS_POINTS, igCommentFor, igStepsUrl, igStepsUser, igVerdict, readIgComments, type IgEntrant } from "../src/lib/giveaway-ig";

const E = (userId: string, displayName: string, handle: string | null = null, instagram: string | null = null): IgEntrant => ({ userId, displayName, handle, instagram });
const entrants = [E("u1", "Bill Yang", "bill_y"), E("u2", "Sam Lee", null, "sammy.tcg"), E("u3", "Ana", "ana_rift"), E("u4", "Chris"), E("u5", "Chris"), E("u6", "José Núñez")];
const read = (...c: [string, string][]) => readIgComments(c.map(([username, text], i) => ({ username, text, at: `2027-01-0${i + 3}T00:00:00.000Z` })), entrants);
const who = (...c: [string, string][]) => read(...c).matched.map((m) => m.userId);
const why = (...c: [string, string][]) => read(...c).waiting.map((w) => w.why);

test("the username beside the tag finds the entrant, however it is typed", () => {
  for (const t of [
    "@friend bill_y",
    "@friend Bill_Y 🔥",
    "@friend RiftCompare: bill_y",
    "@friend riftcompare username is bill_y good luck all",
    "@friend, my riff compare name - Bill_Y",
    "bill_y @friend",
    "@friend @bill_y",
    "@friend Bill Yang",
    "@friend\nUsername: Bill Yang",
    igCommentFor("bill_y"),
  ])
    assert.deepEqual(who(["anyone", t]), ["u1"], t);
  assert.deepEqual(who(["jose", "@friend José Núñez"]), ["u6"]);
});

test("an Instagram username added on /giveaway is enough with a tag; the steps can be spread over comments", () => {
  assert.deepEqual(who(["Sammy.TCG", "@friend good luck!"]), ["u2"]);
  assert.deepEqual(who(["x1", "@friend"], ["x1", "ana_rift"]), ["u3"]);
});

test("no friend tagged, no known username, or two people it could be: nobody is credited", () => {
  assert.deepEqual(why(["x1", "bill_y"]), ["no-tag"]);
  assert.deepEqual(why(["x1", "@riftcompare bill_y"]), ["no-tag"]);
  assert.deepEqual(why(["x1", "@x1 bill_y"]), ["no-tag"]);
  assert.deepEqual(why(["x1", "@friend love this card"]), ["no-username"]);
  assert.deepEqual(why(["x1", "@friend Chris"]), ["unclear"]);
  assert.deepEqual(why(["x1", "@friend bill_y ana_rift"]), ["unclear"]);
  assert.deepEqual(read(["riftcompare", "@friend bill_y"]), { matched: [], waiting: [] }, "our own comments are never an entry");
});

test("500 tickets once, on top of the rest, and never read as a share or a follow", () => {
  const none = { premium: false, watches: 0, bonusClaimed: false, checkins: 0, weights: ROUND_WEIGHTS };
  assert.equal(IG_STEPS_POINTS, 500);
  assert.equal(entryPoints({ ...none, igSteps: IG_STEPS_POINTS }).points, 510);
  assert.equal(entryPoints({ ...none, igSteps: IG_STEPS_POINTS, igFollow: true }).points, 530);
  const row = [{ kind: IG_STEPS_KIND, host: "instagram.com", status: "ok" }];
  assert.equal(sharePoints(row, ROUND_WEIGHTS), 0);
  assert.equal(followed(row), false);
});

test("a missing follow or like takes it back, and both keep it", () => {
  assert.deepEqual(igVerdict({ follows: true, liked: true }), { status: "ok", reason: null });
  assert.equal(igVerdict({ follows: false, liked: true }).reason, IG_REFUSED.follow);
  assert.equal(igVerdict({ follows: true, liked: false }).reason, IG_REFUSED.like);
  assert.equal(igStepsUser(igStepsUrl("Some.Name_1")), "some.name_1");
});

test("the public job log never prints a name, a comment or the token", () => {
  const src = readFileSync("scripts/giveaway-instagram.mjs", "utf8");
  for (const line of src.split("\n").filter((l) => /console\.|die\(/.test(l))) assert.doesNotMatch(line, /\$\{[^}]*(TOKEN|username|text|error\.message|comments\b)/, line);
  const route = readFileSync("src/app/api/cron/giveaway-instagram/route.ts", "utf8");
  assert.match(route, /Bearer \$\{process\.env\.CRON_SECRET\}/);
});
