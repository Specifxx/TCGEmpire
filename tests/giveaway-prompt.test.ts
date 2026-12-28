import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GIVEAWAYS } from "../src/lib/giveaway";
// Pin both the clock and the giveaway so rollover cannot change this fixture.
const G = GIVEAWAYS[0];
import {
  GIVEAWAY_PROMPT_GAP_MS,
  GIVEAWAY_PROMPT_MAX_SHOWS,
  freshPromptState,
  markDone,
  markShown,
  parsePromptState,
  shouldShowGiveawayPrompt,
} from "../src/lib/giveaway-prompt";

const open = Date.parse(G.opensAt) + 86_400_000;
const visit = { pages: 2, otherPromptShown: false };

test("giveaway card: never on the first page of a visit, never in a visit another prompt took", () => {
  const s = freshPromptState(G);
  assert.equal(shouldShowGiveawayPrompt(s, open, "/card/x", { pages: 1, otherPromptShown: false }, G), false);
  assert.equal(shouldShowGiveawayPrompt(s, open, "/card/x", { pages: 3, otherPromptShown: true }, G), false);
  assert.equal(shouldShowGiveawayPrompt(s, open, "/card/x", visit, G), true);
});

test("giveaway card: not on the home page (its banner), the giveaway, account, Premium or admin pages", () => {
  const s = freshPromptState(G);
  for (const p of ["/", "/giveaway", "/account", "/premium", "/sign-in", "/admin/giveaway"]) {
    assert.equal(shouldShowGiveawayPrompt(s, open, p, visit, G), false, p);
  }
});

test("giveaway card: at most three times, a week apart, and never after Don't show again or an entry", () => {
  let s = markShown(freshPromptState(G), open);
  assert.equal(shouldShowGiveawayPrompt(s, open + 3_600_000, "/sets", visit, G), false);
  assert.equal(shouldShowGiveawayPrompt(s, open + GIVEAWAY_PROMPT_GAP_MS, "/sets", visit, G), true);
  for (let i = 1; i < GIVEAWAY_PROMPT_MAX_SHOWS; i++) s = markShown(s, open);
  assert.equal(shouldShowGiveawayPrompt(s, open + 10 * GIVEAWAY_PROMPT_GAP_MS, "/sets", visit, G), false);
  assert.equal(shouldShowGiveawayPrompt(markDone(freshPromptState(G)), open, "/sets", visit, G), false);
});

test("giveaway card: only while the giveaway is open; a new giveaway starts fresh", () => {
  const s = freshPromptState(G);
  assert.equal(shouldShowGiveawayPrompt(s, Date.parse(G.closesAt) + 1000, "/sets", visit, G), false);
  assert.equal(shouldShowGiveawayPrompt(s, Date.parse(G.opensAt) - 1000, "/sets", visit, G), false);
  assert.deepEqual(parsePromptState(JSON.stringify({ key: "old", shows: 3, lastShownAt: 1, done: true }), G), freshPromptState(G));
  assert.deepEqual(parsePromptState("not json", G), freshPromptState(G));
});

test("the rating card stands down in a visit the giveaway card took, and the home page carries the sign", () => {
  assert.match(readFileSync("src/components/RateUsPrompt.tsx", "utf8"), /GIVEAWAY_PROMPT_SESSION_KEY/);
  assert.match(readFileSync("src/components/home/CinematicHero.tsx", "utf8"), /<GiveawaySign \/>/);
  assert.match(readFileSync("src/app/layout.tsx", "utf8"), /<GiveawayPrompt \/>/);
});
