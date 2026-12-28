import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  checkShareUrl,
  crowdBonus,
  DEC_WEIGHTS,
  entryPoints,
  followed,
  giveawayByKey,
  GIVEAWAYS,
  igHandle,
  ROUND_WEIGHTS,
  sharePoints,
  taskPoints,
  TASK_POINTS,
  weightsOf,
} from "../src/lib/giveaway";

// Owner, 2026-12-15: tickets as multiples of being a member. Member 1x, daily check-in up to 1x a day, Instagram follow 2x, Discord 3x,
// friend 5x, Instagram share 6x, Premium 20x (the free bonus matches it: no purchase necessary).

const none = { premium: false, watches: 0, bonusClaimed: false, checkins: 0 };

test("the ladder: 1x, 2x, 3x, 10x, 10x, 20x of the member's 10", () => {
  const w = ROUND_WEIGHTS;
  assert.equal(w.entry, 10);
  assert.equal(w.checkinMax / w.entry, 1);
  assert.equal(w.igFollow / w.entry, 2);
  assert.equal(w.discord / w.entry, 3);
  assert.equal(w.referral / w.entry, 10);
  assert.equal(w.igShare / w.entry, 10);
  assert.equal((w.entry + w.bonus) / w.entry, 20);
});

test("points add up with the round's weights; Premium never beats the free bonus", () => {
  const lee = giveawayByKey("lee-sin-centered-2027-02")!;
  const w = weightsOf(lee);
  assert.deepEqual(w, ROUND_WEIGHTS);
  assert.equal(entryPoints({ ...none, weights: w }).points, 10);
  assert.equal(entryPoints({ ...none, premium: true, weights: w }).points, 200);
  assert.equal(entryPoints({ ...none, bonusClaimed: true, weights: w }).points, 200);
  assert.equal(entryPoints({ ...none, igFollow: true, weights: w }).points, 30);
  assert.equal(entryPoints({ ...none, discord: true, weights: w }).points, 40);
  assert.equal(entryPoints({ ...none, referrals: 2, weights: w }).points, 210);
});

test("December's rounds keep the numbers they were drawn with", () => {
  for (const g of GIVEAWAYS.filter((x) => x.key.endsWith("2026-12"))) {
    const w = weightsOf(g);
    assert.equal(w.referral, 25, g.key);
    assert.equal(w.discord, 25, g.key);
    assert.equal(w.igFollow, 0, g.key);
    assert.equal(w.bonus, 40, g.key);
    assert.equal(entryPoints({ ...none, referrals: 1, discord: true, igFollow: true, weights: w, bonusPoints: w.bonus }).points, 10 + 25 + 25);
  }
  assert.equal(DEC_WEIGHTS.igShare, 20);
});

test("an Instagram post is worth 100, other platforms 30, three platforms at most, Instagram kept first", () => {
  const s = (host: string, kind = "social", status = "trust") => ({ host, kind, status });
  assert.equal(sharePoints([s("instagram.com")], ROUND_WEIGHTS), 100);
  assert.equal(sharePoints([s("x.com"), s("tiktok.com"), s("bsky.app"), s("instagram.com")], ROUND_WEIGHTS), 100 + 30 + 30);
  assert.equal(sharePoints([s("instagram.com")], DEC_WEIGHTS), 20);
  assert.equal(sharePoints([s("instagram.com", "follow")], ROUND_WEIGHTS), 0, "a follow is not a share");
  assert.equal(followed([s("instagram.com", "follow")]), true);
  assert.equal(followed([s("instagram.com", "follow", "refused")]), false);
});

test("Instagram: only post or reel links (a story can't be checked), and handles are cleaned", () => {
  assert.equal(checkShareUrl("https://www.instagram.com/p/Cabc123/").ok, true);
  assert.equal(checkShareUrl("https://www.instagram.com/reel/Cabc123/").ok, true);
  assert.equal(checkShareUrl("https://www.instagram.com/someone/").ok, false);
  assert.equal(checkShareUrl("https://www.instagram.com/stories/someone/123/").ok, false);
  assert.equal(igHandle("@Some.Name"), "some.name");
  assert.equal(igHandle("https://www.instagram.com/some_name/"), "some_name");
  assert.equal(igHandle("riftcompare"), null, "not our own account");
  assert.equal(igHandle("bad name!"), null);
  assert.equal(igHandle(""), null);
});

test("the giveaway is one small sign in the hero of every home, never a band again (owner, 2026-12-28)", () => {
  assert.match(readFileSync("src/components/home/CinematicHero.tsx", "utf8"), /<GiveawaySign \/>/);
  for (const f of ["src/components/home/RegionHome.tsx", "src/app/page.tsx"]) assert.match(readFileSync(f, "utf8"), /<CinematicHero/);
  const sign = readFileSync("src/components/giveaway/GiveawaySign.tsx", "utf8");
  assert.match(sign, /"\/giveaway#winners" : "\/giveaway"/);
  assert.match(sign, /WINNER_WINDOW_MS/);
});

test("winners are named only once they claim and say yes", () => {
  const server = readFileSync("src/lib/giveaway-server.ts", "utf8");
  assert.match(server, /!c \? UNNAMED_WINNER/);
  assert.match(readFileSync("src/app/api/giveaway/claim/route.ts", "utf8"), /b\?\.showName !== true/);
});

test("crowd unlocks: every entrant gets the steps reached, December rounds keep their own caps", () => {
  assert.equal(crowdBonus(99), 0);
  assert.equal(crowdBonus(100), 20);
  assert.equal(crowdBonus(250), 50);
  assert.equal(crowdBonus(1000), 200);
  assert.equal(entryPoints({ ...none, crowd: 20, weights: ROUND_WEIGHTS }).points, 30);
  assert.equal(entryPoints({ ...none, referrals: 15, weights: ROUND_WEIGHTS }).points, 10 + 15 * 100);
  assert.equal(entryPoints({ ...none, referrals: 15, weights: DEC_WEIGHTS }).points, 10 + 10 * 25);
});

test("one-time tasks: a finished profile and a 5-card collection are 20 each", () => {
  assert.equal(taskPoints({ profileDone: false, collectionCards: 4 }), 0);
  assert.equal(taskPoints({ profileDone: true, collectionCards: 4 }), TASK_POINTS);
  assert.equal(taskPoints({ profileDone: true, collectionCards: 5 }), TASK_POINTS * 2);
});
