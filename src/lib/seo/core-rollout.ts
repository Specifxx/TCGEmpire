/**
 * CORE UPDATE ROLLOUT STATE — pure (scripts/core-update-rollout.ts, tests/core-update-rollout.test.ts).
 *
 * Reads Google's Search Status Dashboard incidents (status.search.google.com/incidents.json) and says whether a core
 * update is only pre-announced, rolling out, or finished. Owner, 2026-12-10: "when it happens we need to do whatever is
 * req" — this is the switch the playbook's day 0 (freeze) and "finished" (wait seven days, then judge) hang on.
 *
 * Google pre-announced the December 2026 core update on 24 Nov as an incident of its own, open, with one update
 * ("scheduled to be released in December"). So an open incident is NOT a rollout: an incident is pre-announced while its
 * every update reads as a promise, and rolling once any update says it was released or is rolling out, or once it holds
 * a second update (Google adds one the day the rollout starts). A new incident opened for the release itself is rolling
 * on its first update, as every earlier update was.
 */

export type Incident = {
  id?: string;
  begin?: string;
  end?: string | null;
  external_desc?: string;
  service_name?: string;
  most_recent_update?: { when?: string; text?: string };
  updates?: { when?: string; text?: string }[];
};

export type RolloutState = "none" | "preannounced" | "rolling" | "finished";

export type Rollout = {
  state: RolloutState;
  /** The incident's own name, e.g. "December 2026 core update". */
  name: string;
  id: string;
  /** When the rollout began: the first update that is not a promise (or the incident's begin for a plain release). */
  startedAt: string | null;
  endedAt: string | null;
  latest: string;
};

const PROMISE = /pre-?announc|scheduled to (be )?releas|will (be )?(releas|roll|begin|start)|coming (weeks|days)|later this month/i;
const RELEASED = /\breleased\b|rolling out|roll-?out (has )?(begun|started)|began rolling|started rolling|is now live/i;

/** An update text that says the rollout happened, not that it will. */
export function saysReleased(text: string | undefined): boolean {
  const t = (text ?? "").replace(/\s+/g, " ");
  if (!t) return false;
  if (PROMISE.test(t) && !/\bwe (have )?released|\bhas been released|rolling out now|began rolling|started rolling/i.test(t)) return false;
  return RELEASED.test(t);
}

function updatesOf(i: Incident): { when: string; text: string }[] {
  const list = (i.updates?.length ? i.updates : i.most_recent_update ? [i.most_recent_update] : []).map((u) => ({ when: u.when ?? i.begin ?? "", text: u.text ?? "" }));
  return list.sort((a, b) => a.when.localeCompare(b.when));
}

export function isCoreUpdate(i: Incident): boolean {
  return /core update/i.test(`${i.external_desc ?? ""}`) && !/spam/i.test(i.external_desc ?? "");
}

/** The state of one core update incident. */
export function incidentState(i: Incident): Omit<Rollout, "name" | "id" | "latest"> {
  const ups = updatesOf(i);
  if (i.end) {
    const first = ups.find((u) => !PROMISE.test(u.text) || saysReleased(u.text));
    return { state: "finished", startedAt: first?.when ?? i.begin ?? null, endedAt: i.end };
  }
  const released = ups.find((u) => saysReleased(u.text));
  if (released) return { state: "rolling", startedAt: released.when, endedAt: null };
  if (ups.length >= 2) return { state: "rolling", startedAt: ups[1].when, endedAt: null };
  if (ups.length === 1 && !PROMISE.test(ups[0].text)) return { state: "rolling", startedAt: ups[0].when || i.begin || null, endedAt: null };
  return { state: "preannounced", startedAt: null, endedAt: null };
}

/**
 * The core update that matters now: a rolling one first, then the newest pre-announced one, then the newest finished one
 * since `since` (ISO day). "none" when there is no core update entry since then.
 */
export function currentRollout(incidents: Incident[], since: string): Rollout {
  const core = incidents.filter((i) => isCoreUpdate(i) && (i.begin ?? "") >= since).sort((a, b) => (b.begin ?? "").localeCompare(a.begin ?? ""));
  const judged = core.map((i) => ({ i, s: incidentState(i) }));
  const pick = judged.find((x) => x.s.state === "rolling") ?? judged.find((x) => x.s.state === "preannounced") ?? judged[0];
  if (!pick) return { state: "none", name: "", id: "", startedAt: null, endedAt: null, latest: "" };
  const ups = updatesOf(pick.i);
  return {
    ...pick.s,
    name: /([A-Z][a-z]+ \d{4} core update)/.exec(pick.i.external_desc ?? "")?.[1] ?? "core update",
    id: pick.i.id ?? pick.i.begin ?? "",
    latest: (ups[ups.length - 1]?.text ?? "").replace(/\s+/g, " ").slice(0, 300),
  };
}

/** The first day the post-update judgement may be made: seven full days after the rollout ended (Google's own advice). */
export function judgeFrom(endedAt: string): string {
  const d = new Date(Date.parse(endedAt));
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + 8);
  return d.toISOString().slice(0, 10);
}
