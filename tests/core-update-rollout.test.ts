import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { currentRollout, incidentState, judgeFrom, saysReleased, type Incident } from "../src/lib/seo/core-rollout";
import { JOBS } from "../src/lib/ops/checks";

// The rollout switch (owner, 2026-12-10: "when it happens we need to do whatever is req"). Google pre-announced the
// December 2026 core update as an OPEN incident on 24 Nov, so "open" must never read as "rolling out".

const PRE: Incident = {
  id: "dec26",
  begin: "2026-11-24T15:02:00+00:00",
  end: null,
  external_desc: "Preannounced the December 2026 core update, which focuses on multiple improvements to how our systems understand and rank relevant content",
  updates: [{ when: "2026-11-24T15:02:00+00:00", text: "We're preannouncing the December 2026 core update, which is scheduled to be released in December 2026. We'll update this page when the rollout begins." }],
};
const NOV: Incident = {
  id: "nov26",
  begin: "2026-11-10T18:06:00+00:00",
  end: "2026-11-24T14:03:00+00:00",
  external_desc: "Released the November 2026 core update",
  updates: [
    { when: "2026-11-10T18:06:00+00:00", text: "Released the November 2026 core update. The rollout may take up to 2 weeks to complete." },
    { when: "2026-11-24T14:03:00+00:00", text: "The rollout was complete as of November 24, 2026." },
  ],
};
const SPAM: Incident = { id: "spam", begin: "2026-12-08T08:29:00+00:00", end: null, external_desc: "December 2026 spam update", updates: [{ when: "2026-12-08T08:29:00+00:00", text: "Released the December 2026 spam update." }] };

test("a pre-announced core update is not a rollout, however long it stays open", () => {
  assert.equal(incidentState(PRE).state, "preannounced");
  const r = currentRollout([NOV, PRE, SPAM], "2026-11-20");
  assert.equal(r.state, "preannounced");
  assert.equal(r.name, "December 2026 core update");
});

test("the pre-announced incident turns rolling when Google adds the release line", () => {
  const live = { ...PRE, updates: [...PRE.updates!, { when: "2026-12-14T17:10:00+00:00", text: "Released the December 2026 core update. The rollout may take up to 2 weeks to complete." }] };
  const r = currentRollout([NOV, live], "2026-11-20");
  assert.equal(r.state, "rolling");
  assert.equal(r.startedAt, "2026-12-14T17:10:00+00:00");
});

test("a second update on the pre-announced incident counts as the start even in unfamiliar words", () => {
  const live = { ...PRE, updates: [...PRE.updates!, { when: "2026-12-15T16:00:00+00:00", text: "The update is now underway." }] };
  assert.equal(incidentState(live).state, "rolling");
});

test("a new incident opened for the release is rolling on its first line, and wins over the open pre-announcement", () => {
  const rel: Incident = { id: "dec26rel", begin: "2026-12-14T17:10:00+00:00", end: null, external_desc: "Released the December 2026 core update", updates: [{ when: "2026-12-14T17:10:00+00:00", text: "Released the December 2026 core update. The rollout may take up to 2 weeks to complete." }] };
  const r = currentRollout([PRE, rel, NOV], "2026-11-20");
  assert.equal(r.state, "rolling");
  assert.equal(r.id, "dec26rel");
});

test("an incident with an end is finished, and judgement waits seven full days", () => {
  const done = { ...PRE, end: "2026-12-28T12:00:00+00:00", updates: [...PRE.updates!, { when: "2026-12-14T17:10:00+00:00", text: "Released the December 2026 core update." }, { when: "2026-12-28T12:00:00+00:00", text: "The rollout was complete as of December 28, 2026." }] };
  const s = incidentState(done);
  assert.equal(s.state, "finished");
  assert.equal(s.startedAt, "2026-12-14T17:10:00+00:00");
  assert.equal(judgeFrom("2026-12-28T12:00:00+00:00"), "2027-01-05");
  assert.equal(currentRollout([done], "2026-11-20").state, "finished");
});

test("spam updates and older core updates never flip the switch", () => {
  assert.equal(currentRollout([SPAM], "2026-11-20").state, "none");
  assert.equal(currentRollout([NOV], "2026-11-20").state, "none");
});

test("promises are not releases", () => {
  assert.equal(saysReleased("scheduled to be released in December 2026"), false);
  assert.equal(saysReleased("We'll update this page when the rollout begins."), false);
  assert.equal(saysReleased("Released the December 2026 core update."), true);
  assert.equal(saysReleased("The December 2026 core update is rolling out now."), true);
});

test("the switch is a scheduled job the ops monitor watches, and it only opens issues", () => {
  assert.ok(JOBS.some((j) => j.file === "core-update-rollout.yml"));
  const wf = readFileSync(".github/workflows/core-update-rollout.yml", "utf8");
  assert.match(wf, /issues: write/);
  assert.match(wf, /contents: read/);
  assert.doesNotMatch(wf, /secrets\./);
});
