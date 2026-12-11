import { test } from "node:test";
import assert from "node:assert/strict";
import { rolloutState, verdict } from "../scripts/core-rollout-check.mjs";

// Google's own entries as the Search Status Dashboard's incidents.json held them on 2026-12-10 (texts shortened after their first sentence).
const NOV_DONE = { external_desc: "November 2026 core update", begin: "2026-11-10T18:06:00+00:00", end: "2026-11-24T14:03:00+00:00", most_recent_update: { when: "2026-11-24T14:03:26+00:00", text: "The rollout was complete as of November 24, 2026." } };
const NOV_START = { external_desc: "November 2026 core update", begin: "2026-11-10T18:06:00+00:00", most_recent_update: { when: "2026-11-10T18:07:10+00:00", text: "Released the November 2026 core update. This update applies globally and to all languages. The rollout may take up to two weeks to complete." } };
const DEC_PRE = { external_desc: "December 2026 core update", begin: "2026-11-24T15:02:00+00:00", most_recent_update: { when: "2026-11-24T15:03:11+00:00", text: "Preannounced the December 2026 core update, which focuses on multiple improvements to how our systems understand and rank relevant content. The release is scheduled for December 2026." } };
const SPAM = { external_desc: "December 2026 spam update", begin: "2026-12-08T08:29:00+00:00", end: "2026-12-09T12:45:00+00:00", most_recent_update: { when: "2026-12-09T12:43:06+00:00", text: "The rollout was complete as of December 9, 2026." } };

test("today's dashboard: the December update is preannounced, so nothing flips", () => {
  assert.equal(rolloutState(DEC_PRE), "NOT_ROLLING");
  assert.equal(rolloutState(NOV_DONE), "COMPLETE");
  const v = verdict([SPAM, DEC_PRE, NOV_DONE]);
  assert.equal(v.pick.state, "NOT_ROLLING");
  assert.equal(v.pick.name, "December 2026 core update");
  assert.equal(v.core.length, 2, "a spam update is not a core update");
});

test("Google's real start wording (\"Released the … core update\") reads as a rollout, in the same entry or a new one", () => {
  assert.equal(rolloutState(NOV_START), "ROLLOUT_OPEN");
  const same = { ...DEC_PRE, most_recent_update: { when: "2026-12-14T16:00:00+00:00", text: "Released the December 2026 core update. The rollout may take up to three weeks to complete." } };
  assert.equal(verdict([same, NOV_DONE]).pick.state, "ROLLOUT_OPEN");
  const fresh = { external_desc: "December 2026 core update", begin: "2026-12-14T16:00:00+00:00", most_recent_update: same.most_recent_update };
  assert.equal(verdict([DEC_PRE, fresh, NOV_DONE]).pick.state, "ROLLOUT_OPEN", "the old preannouncement left open does not hide it");
  assert.equal(rolloutState({ most_recent_update: { text: "Released the December 2026 core update, as preannounced in November." } }), "ROLLOUT_OPEN");
  assert.equal(rolloutState({ most_recent_update: { text: "The December 2026 core update is now rolling out." } }), "ROLLOUT_OPEN");
});

test("a preannouncement that mentions how long the rollout will take is still not a rollout", () => {
  assert.equal(rolloutState({ most_recent_update: { text: "Preannounced the December 2026 core update. Once released, the rollout may take up to two weeks." } }), "NOT_ROLLING");
  assert.equal(rolloutState({ most_recent_update: { text: "The update will be released in the coming weeks." } }), "NOT_ROLLING");
});

test("an open entry with wording we do not know is UNCLEAR, never a silent NOT_ROLLING; a finished one is COMPLETE with its end", () => {
  assert.equal(rolloutState({ most_recent_update: { text: "An update on the December 2026 core update." } }), "UNCLEAR");
  assert.equal(verdict([{ ...DEC_PRE, most_recent_update: { text: "An update on timing." } }, NOV_DONE]).pick.state, "UNCLEAR");
  const done = { ...DEC_PRE, end: "2026-12-28T10:00:00+00:00", most_recent_update: { text: "The rollout was complete as of December 28, 2026." } };
  const v = verdict([done, NOV_DONE]);
  assert.equal(v.pick.state, "COMPLETE");
  assert.equal(v.pick.end, "2026-12-28T10:00:00+00:00");
  assert.equal(rolloutState({ most_recent_update: { text: "The rollout was complete as of December 28, 2026." } }), "COMPLETE", "even before the entry gets its end");
  assert.equal(verdict("not json").pick, undefined);
});
