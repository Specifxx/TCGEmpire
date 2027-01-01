import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CLICK_GROUPS, clickGroup } from "../src/lib/click-counter";
import { isRegular } from "../src/components/plans/DayBar";
import { knownSignedIn } from "../src/lib/use-me";

// The members plan (owner, 2027-01-01: "Go with all of this"): one tap after sign-up, a yes-or-no member count on buy clicks, and a
// question for the regulars. DECISIONS.md.
const read = (f: string) => readFileSync(`src/${f}`, "utf8");

test("a member's click is one more count for the day: never who, never a session read, never a network of its own", () => {
  assert.ok((CLICK_GROUPS as readonly string[]).includes("member"));
  assert.equal(clickGroup("member"), "store", "a forged retailer cannot become the member count");
  assert.equal(knownSignedIn(), false, "not known yet: not counted");
  assert.match(read("components/OutboundLink.tsx"), /if \(knownSignedIn\(\)\) q\.set\("m", "1"\)/);
  const route = read("app/api/click/route.ts");
  assert.match(route, /q\.get\("m"\) === "1"\) await countClick\("member"\)/);
  assert.ok(route.indexOf('countClick("member")') < route.indexOf("await getCurrentUser()"));
});

test("a new account is offered the card it was just looking at, in one tap", () => {
  const toast = read("components/SignupWelcome.tsx");
  assert.match(toast, /readRecentCards\(\)\[0\]/);
  assert.match(toast, /Watch this price/);
  const list = read("components/WelcomeChecklist.tsx");
  assert.match(list, /seen\.length > 0 \? seen : picks/);
  assert.match(list, /verb="I own"/);
});

test("only a regular who has checked in today is asked, and the answer is marked", () => {
  assert.equal(isRegular({ checkedInToday: true, streak: 5, lifetime: 10 }), true);
  assert.equal(isRegular({ checkedInToday: true, streak: 1, lifetime: 50 }), true);
  assert.equal(isRegular({ checkedInToday: false, streak: 9, lifetime: 90 }), false);
  assert.equal(isRegular({ checkedInToday: true, streak: 2, lifetime: 12 }), false);
  assert.match(read("components/FeedbackForm.tsx"), /\/feedback\/regular/);
});
