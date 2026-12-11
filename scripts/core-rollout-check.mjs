// Core rollout check (owner, 2026-12-11: "switch it off only for the core update"). Reads Google's Search Status Dashboard and prints
// one line per recent core update entry, then one VERDICT line. Read-only; never throws on what it finds. A scheduled Claude task reads
// the log and flips CORE_QUIET (src/lib/core-quiet.ts in 11 repos). Run by .github/workflows/core-rollout-check.yml.
//
// Google's own wording, from the dashboard's history (checked 2026-12-11): a rollout STARTS with a note that begins
// "Released the <Month> <Year> core update." and says "the rollout may take up to two weeks"; it ENDS with "The rollout was complete as
// of <date>." and the entry gets an `end`; a coming update is "Preannounced the <Month> <Year> core update …". The first version of this
// check looked for "began / started / rolling out" and would have read a real start as NOT_ROLLING (review, 2026-12-11).

const PREANNOUNCED = /pre-?announc|will (be )?(released|roll|begin|start)|scheduled (to|for)|coming (weeks|days)/i;
const STARTED = /rollout (may|might|will|could|can) take|is (now )?rolling out|(has|have) (begun|started)|(began|started) rolling|rollout (began|started|is under ?way)/i;

/** One entry's state: COMPLETE, ROLLOUT_OPEN, NOT_ROLLING, or UNCLEAR (an open entry whose newest note is neither wording: a human or the task reads it). Pure. */
export function rolloutState(i) {
  const latest = `${i?.most_recent_update?.text ?? i?.updates?.[0]?.text ?? ""}`.trim();
  if (i?.end || /rollout (was|is) complete/i.test(latest)) return "COMPLETE";
  if (/^released\b/i.test(latest)) return "ROLLOUT_OPEN";
  if (/^pre-?announc/i.test(latest)) return "NOT_ROLLING";
  if (STARTED.test(latest)) return "ROLLOUT_OPEN";
  if (PREANNOUNCED.test(latest)) return "NOT_ROLLING";
  return "UNCLEAR";
}

/** The core update entries, newest first, and the verdict the task acts on: ROLLOUT_OPEN if any open entry is rolling, else UNCLEAR if any open one is, else the newest entry's state. Pure. */
export function verdict(all) {
  const core = (Array.isArray(all) ? all : [])
    .filter((i) => /core update/i.test(`${i?.external_desc ?? ""} ${i?.most_recent_update?.text ?? ""}`))
    .sort((a, b) => `${b.begin ?? ""}`.localeCompare(`${a.begin ?? ""}`))
    .slice(0, 3)
    .map((i) => ({ state: rolloutState(i), name: `${i.external_desc ?? "core update"}`.replace(/\s+/g, " ").trim(), begin: i.begin ?? "", end: i.end ?? "", when: i.most_recent_update?.when ?? "", latest: `${i.most_recent_update?.text ?? ""}`.replace(/\s+/g, " ").trim() }));
  const pick = core.find((c) => c.state === "ROLLOUT_OPEN") ?? core.find((c) => c.state === "UNCLEAR") ?? core[0];
  return { core, pick };
}

async function main() {
  const now = new Date().toISOString();
  let all;
  try {
    const r = await fetch("https://status.search.google.com/incidents.json", { signal: AbortSignal.timeout(20000) });
    if (!r.ok) return console.log(`VERDICT DASHBOARD_UNREADABLE ${r.status} | checked ${now}`);
    all = await r.json();
  } catch (e) {
    return console.log(`VERDICT DASHBOARD_UNREADABLE ${e.message} | checked ${now}`);
  }
  const { core, pick } = verdict(all);
  for (const c of core) console.log(`${c.state} | ${c.name} | begin ${c.begin} | end ${c.end || "open"} | note ${c.when} | latest: ${c.latest.slice(0, 400)}`);
  if (!pick) return console.log(`VERDICT DASHBOARD_UNREADABLE no core update entry among ${Array.isArray(all) ? all.length : 0} | checked ${now}`);
  console.log(`VERDICT ${pick.state} | ${pick.name} | end ${pick.end || "open"} | checked ${now}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
