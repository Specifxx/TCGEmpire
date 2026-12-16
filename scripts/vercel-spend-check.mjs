// Daily Vercel spend check (owner, 2026-11-08: keep Vercel under US$5-6 a day).
// Runs in GitHub Actions (.github/workflows/vercel-spend-check.yml), so it needs no PC and no project mount.
// Reads the FOCUS billing export for the main team and sums EffectiveCost per day (BilledCost reads about $0
// since the plan credit reset on 10 Nov). Exits 1 when the last three billed days average over the cap or any
// single day is over the spike line, so the Actions run goes red and GitHub emails the owner.
//
// Usage: node scripts/vercel-spend-check.mjs [--from YYYY-MM-DD --to YYYY-MM-DD] [--days 10]
// Env:   VERCEL_API_TOKEN (read-only billing token), VERCEL_TEAM_ID

const CAP_PER_DAY = 6.0;   // US$ a day, average over the last billed days
const SPIKE_PER_DAY = 9.0; // US$ a single day

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const token = process.env.VERCEL_API_TOKEN;
const teamId = process.env.VERCEL_TEAM_ID;
if (!token || !teamId) {
  console.error("VERCEL_API_TOKEN and VERCEL_TEAM_ID must be set.");
  process.exit(2);
}

const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");
const addDays = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const today = new Date().toISOString().slice(0, 10);
const days = Number(arg("--days") ?? 10);
const from = arg("--from") ?? addDays(today, -(days - 1));
const to = arg("--to") ?? today;
if (!isDay(from) || !isDay(to) || from > to) {
  console.error("Bad --from/--to.");
  process.exit(2);
}

// The API takes at most a year per request; one request covers this window.
const q = new URLSearchParams({ teamId, from: `${from}T00:00:00Z`, to: `${addDays(to, 1)}T00:00:00Z` });
const res = await fetch(`https://api.vercel.com/v1/billing/charges?${q}`, {
  headers: { Authorization: `Bearer ${token}`, "Accept-Encoding": "gzip" },
  signal: AbortSignal.timeout(60_000),
});
const text = await res.text();
if (!res.ok) {
  console.error(`Vercel billing API ${res.status}: ${text.slice(0, 200).replace(/\s+/g, " ")}`);
  process.exit(1);
}

// One row per day; EffectiveCost includes the plan credit, BilledCost is the invoice line.
const byDay = new Map();
const byProject = new Map();
const byLine = new Map(); // project | line item, last 4 days of the window
const lineFrom = addDays(to, -3);
for (const line of text.split("\n")) {
  const s = line.trim();
  if (!s) continue;
  let r;
  try {
    r = JSON.parse(s);
  } catch {
    continue;
  }
  const service = `${r.ServiceName ?? ""} ${r.SkuId ?? ""}`;
  if (/domain/i.test(service)) continue;
  const day = String(r.ChargePeriodStart ?? "").slice(0, 10);
  if (!isDay(day)) continue;
  const cost = Number(r.EffectiveCost ?? r.BilledCost ?? 0);
  if (!Number.isFinite(cost) || cost === 0) continue;
  const project = String((r.Tags && r.Tags.ProjectName) || "(unassigned)");
  byDay.set(day, (byDay.get(day) ?? 0) + cost);
  byProject.set(project, (byProject.get(project) ?? 0) + cost);
  if (day >= lineFrom) {
    const k = `${project} | ${r.ServiceName ?? ""} | ${r.ChargeDescription ?? r.SkuId ?? ""}`;
    const v = byLine.get(k) ?? { c: 0, q: 0, u: "" };
    v.c += cost;
    v.q += Number(r.ConsumedQuantity ?? 0) || 0;
    v.u = String(r.ConsumedUnit ?? v.u);
    byLine.set(k, v);
  }
}

const rows = [];
for (let d = from; d <= to; d = addDays(d, 1)) rows.push([d, byDay.get(d) ?? 0]);
const billed = rows.filter(([, c]) => c > 0);

const lines = [];
lines.push(`Vercel spend (EffectiveCost, main team), ${from} to ${to}`);
lines.push("");
lines.push("| Day (UTC) | US$ |");
lines.push("|---|---|");
for (const [d, c] of rows) lines.push(`| ${d} | ${c > 0 ? c.toFixed(2) : "no data yet"} |`);
lines.push("");
const topProjects = [...byProject.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
lines.push("Top projects in this window: " + topProjects.map(([p, c]) => `${p} $${c.toFixed(2)}`).join(", "));

lines.push("");
lines.push(`Top cost lines, ${lineFrom} to ${to} (project | service | description):`);
for (const [k, v] of [...byLine.entries()].sort((a, b) => b[1].c - a[1].c).slice(0, 40)) {
  lines.push(`- $${v.c.toFixed(2)} ${k} (${Math.round(v.q)} ${v.u})`);
}

let failed = false;
if (billed.length === 0) {
  lines.push("No billed days in this window (billing lags 1 to 2 days).");
} else {
  const last3 = billed.slice(-3);
  const avg = last3.reduce((s, [, c]) => s + c, 0) / last3.length;
  const spike = billed.find(([, c]) => c > SPIKE_PER_DAY);
  lines.push(`Average of the last ${last3.length} billed days: $${avg.toFixed(2)} a day (cap $${CAP_PER_DAY.toFixed(2)}).`);
  if (avg > CAP_PER_DAY) {
    failed = true;
    lines.push("OVER CAP: the average is above the daily cap.");
  }
  if (spike) {
    failed = true;
    lines.push(`SPIKE: ${spike[0]} was $${spike[1].toFixed(2)} (line $${SPIKE_PER_DAY.toFixed(2)}).`);
  }
  if (!failed) lines.push("Within cap.");
}

const out = lines.join("\n");
console.log(out);
if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFileSync } = await import("node:fs");
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, out + "\n");
}
process.exit(failed ? 1 : 0);
