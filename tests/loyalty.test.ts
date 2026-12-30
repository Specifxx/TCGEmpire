import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { currentStreak, streakDayPoints, streakOutlook, streakPoints, streakRuns, STREAK_CAP } from "../src/lib/streak";
import { canRedeem, INVITE, invitePoints, levelFor, LEVELS, loyaltyState, PREMIUM_DAY_POINTS, premiumDayGoal, redemptionSlot, REWARDS, rewardByKey, validRef, weekStart } from "../src/lib/loyalty";
import { checkinOutlook, checkinPointsFor, checkinRuleOf, entryPoints, GIVEAWAYS, CHECKIN_POINTS } from "../src/lib/giveaway";

// Compounding daily streaks and member rewards (owner, 2026-11-26). DECISIONS.md.

test("streak: day 1 is 1, each day in a row one more, capped, a gap starts again", () => {
  assert.equal(streakDayPoints(1), 1);
  assert.equal(streakDayPoints(3), 3);
  assert.equal(streakDayPoints(STREAK_CAP + 5), STREAK_CAP);
  assert.equal(streakDayPoints(0), 0);
  assert.equal(streakPoints(["2026-12-01", "2026-12-02", "2026-12-03"]), 6);
  assert.equal(streakPoints(["2026-12-01", "2026-12-02", "2026-12-04"]), 1 + 2 + 1, "a missed day starts again at 1");
  assert.equal(streakPoints(["2026-12-03", "2026-12-01", "2026-12-02", "2026-12-02"]), 6, "order and duplicates don't matter");
  assert.deepEqual(streakRuns(["2026-12-31", "2027-01-01"]).map((r) => r.n), [1, 2], "across a month and a year");
  const sixty = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 11, 15 + i)).toISOString().slice(0, 10));
  assert.equal(streakPoints(sixty), 555, "a perfect 60-day round: 1+...+10 then 10 a day");
});

test("streak: today's and tomorrow's value", () => {
  assert.equal(currentStreak(["2026-12-01", "2026-12-02"], "2026-12-03"), 2, "yesterday's streak still stands before today's tap");
  assert.equal(currentStreak(["2026-12-01"], "2026-12-03"), 0);
  assert.deepEqual(streakOutlook(["2026-12-01", "2026-12-02"], "2026-12-03"), { streak: 2, checkedInToday: false, today: 3, tomorrow: 4 });
  assert.deepEqual(streakOutlook(["2026-12-01", "2026-12-02", "2026-12-03"], "2026-12-03"), { streak: 3, checkedInToday: true, today: 3, tomorrow: 4 });
  assert.deepEqual(streakOutlook([], "2026-12-03"), { streak: 0, checkedInToday: false, today: 1, tomorrow: 2 });
});

test("giveaways: the December rounds keep the flat rule they opened with; later rounds default to streaks", () => {
  for (const g of GIVEAWAYS.filter((x) => x.closesAt <= "2026-12-15")) assert.equal(checkinRuleOf(g), "flat", g.key);
  assert.equal(checkinRuleOf({}), "streak");
  const days = ["2026-12-01", "2026-12-02", "2026-12-03"];
  assert.equal(checkinPointsFor("flat", days), 3 * CHECKIN_POINTS);
  assert.equal(checkinPointsFor("streak", days), 6);
  assert.equal(checkinOutlook("flat", days, "2026-12-04").today, CHECKIN_POINTS);
  assert.equal(checkinOutlook("streak", days, "2026-12-04").today, 4);
  const p = entryPoints({ premium: false, watches: 0, bonusClaimed: false, checkins: 3, checkinPoints: 6 });
  assert.equal(p.checkin, 6);
  assert.equal(entryPoints({ premium: false, watches: 0, bonusClaimed: false, checkins: 3 }).checkin, 3 * CHECKIN_POINTS, "old callers unchanged");
});

test("giveaways: paying never scores check-ins differently (no purchase necessary)", () => {
  const free = entryPoints({ premium: false, watches: 1, bonusClaimed: false, checkins: 5, checkinPoints: 15 });
  const paid = entryPoints({ premium: true, watches: 0, bonusClaimed: false, checkins: 5, checkinPoints: 15 });
  assert.equal(free.points, paid.points);
});

test("rewards: balance, levels and what can be taken", () => {
  const s = loyaltyState({ days: ["2026-12-01", "2026-12-02"], contributionPoints: 120, spent: 0 }, "2026-12-03");
  assert.equal(s.lifetime, 123);
  assert.equal(s.balance, 123);
  assert.equal(s.level.key, "regular");
  assert.equal(s.today, 3);
  assert.equal(loyaltyState({ days: [], contributionPoints: 50, spent: 80 }, "2026-12-03").balance, 0, "never negative");
  assert.equal(levelFor(0).level.key, "member");
  assert.equal(levelFor(LEVELS[LEVELS.length - 1].min).next, null);
  assert.equal(rewardByKey("premium-7"), null, "the old week for 300 points stays gone");
});

// The day of Premium (owner, 2026-12-30), which replaced the 6 December purchase-only rule for this one reward.
test("the Premium day: one day for seven check-ins in a row, once a Sydney week", () => {
  assert.deepEqual(REWARDS.map((r) => [r.key, r.premiumDays, r.points]), [["premium-1", 1, PREMIUM_DAY_POINTS]]);
  const week = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"];
  assert.equal(streakPoints(week), PREMIUM_DAY_POINTS);
  assert.ok(streakPoints(week.slice(0, 6)) < PREMIUM_DAY_POINTS);
  const r = REWARDS[0];
  assert.equal(weekStart("2026-12-30"), "2026-12-28");
  assert.equal(weekStart("2026-12-28"), "2026-12-28");
  assert.equal(weekStart("2027-01-03"), "2026-12-28", "a Sunday belongs to the week before it, across the new year");
  assert.equal(redemptionSlot(r, "2027-01-03"), redemptionSlot(r, "2026-12-28"));
  assert.notEqual(redemptionSlot(r, "2027-01-04"), redemptionSlot(r, "2027-01-03"));
  assert.equal(canRedeem(r, { balance: 28, paying: false, slotTaken: false }).ok, true);
  assert.equal(canRedeem(r, { balance: 27, paying: false, slotTaken: false }).ok, false);
  assert.equal(canRedeem(r, { balance: 500, paying: true, slotTaken: false }).ok, false, "never for a member whose plan has it");
  assert.equal(canRedeem(r, { balance: 500, paying: false, slotTaken: true }).ok, false, "one a week, however many points");
});

test("the progress bar: how far, how many check-ins, when it opens again", () => {
  const goal = (balance: number, streak: number, checkedInToday = false, taken = false) => premiumDayGoal({ balance, streak, checkedInToday }, "2026-12-30", taken);
  assert.deepEqual(goal(0, 0), { reward: "premium-1", points: 28, have: 0, left: 28, visits: 7, ready: false, opens: null });
  assert.equal(goal(6, 3).visits, 4, "4 + 5 + 6 + 7 = 22");
  assert.equal(goal(21, 6, true).visits, 1);
  assert.equal(goal(20, 0).visits, 4, "1 + 2 + 3 + 4 covers 8");
  assert.deepEqual([goal(90, 9).have, goal(90, 9).ready], [28, true]);
  assert.deepEqual([goal(90, 9, true, true).ready, goal(90, 9, true, true).opens], [false, "2027-01-04"]);
});

test("the bar never rewards a paid link, and never checks in by itself", () => {
  const bar = readFileSync("src/components/plans/DayBar.tsx", "utf8");
  assert.ok(!/act\("checkin"\)/.test(bar.slice(bar.indexOf("useEffect"), bar.indexOf("const act ="))), "no check-in from an effect");
  const server = readFileSync("src/lib/loyalty-server.ts", "utf8");
  assert.ok(!/clickEvent|buyClick/i.test(server), "points never read buy clicks");
  assert.match(server, /grantEarnedDays/, "kept as a pass, so the member can still buy");
});

test("rewards: nothing that costs cash until the owner approves a budget", () => {
  for (const r of REWARDS) assert.equal(r.cashCost, 0, r.key);
});

test("rewards: the loyalty files never touch payments, and pages never import the server half", () => {
  for (const f of ["src/lib/loyalty.ts", "src/lib/streak.ts", "src/components/MemberRewardsCard.tsx"]) {
    const src = readFileSync(f, "utf8");
    assert.ok(!/checkout|stripe\.|createCheckout/i.test(src), f);
  }
  assert.ok(!readFileSync("src/components/MemberRewardsCard.tsx", "utf8").includes("loyalty-server"));
  assert.ok(!readFileSync("src/app/profile/page.tsx", "utf8").includes("loyalty-server"));
});

test("invites: a friend counts only confirmed, after three check-in days, ten a month", () => {
  const f = (at: string, confirmed = true, checkinDays = 3) => ({ at, confirmed, checkinDays });
  assert.deepEqual(invitePoints([]), { joined: 0, counted: 0, points: 0 });
  assert.deepEqual(invitePoints([f("2026-12-01T00:00:00Z"), f("2026-12-02T00:00:00Z", false), f("2026-12-03T00:00:00Z", true, 2)]), {
    joined: 3,
    counted: 1,
    points: INVITE.points,
  });
  const many = Array.from({ length: 12 }, (_, i) => f(`2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z`));
  assert.equal(invitePoints(many).counted, INVITE.monthlyCap);
  assert.equal(invitePoints([...many, f("2027-01-02T00:00:00Z")]).counted, INVITE.monthlyCap + 1);
  // Invite points count toward the balance and the level, like any other points.
  const s = loyaltyState({ days: [], contributionPoints: 0, spent: 0, invitePoints: 300 }, "2026-12-10");
  assert.equal(s.balance, 300);
  assert.equal(s.invitePoints, 300);
  assert.equal(INVITE.friendPremiumDays, 0); // points only (Bill, 5 Dec 2026)
  assert.ok(validRef("cmabc123xyz") && !validRef("x") && !validRef("a b c d e f") && !validRef(42));
});
