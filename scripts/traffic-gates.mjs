// TRAFFIC GATES (owner, 19 Dec 2026): "tone it down, the pop-up ads and ads in general on our growing websites, until it
// reaches ... consistently 100 visitors a day ... the usual ads. And then pop-ups should be like 200 visitors a day
// consistently. Whereas our flagship sites ... can have those pop-up ads."
//
// Once a day this reads each growing site's daily visitors from Vercel Web Analytics (which counts browsers that run the
// page's script, so plain crawlers are already out) and decides two switches per site:
//   ads    = the site's ordinary ad blocks (strips, rails, in-content blocks, docks, promo tiles). Paid price rows are
//            not ads here and are never switched.
//   popups = takeovers, corner pop-ups and any other overlay ad.
// "Consistently" = the median of the last 7 full UTC days is at or above the line (100 for ads, 200 for pop-ups). Once on,
// a switch stays on until the median of the last 14 full days falls under 80% of the line, so one quiet week or one spike
// never flips a site back and forth. China (CN) is left out of the count: it is where the network's script-running bot
// traffic comes from (ScentCompare audit, Dec 2026) and no site sells there.
//
// It writes ONE public file, traffic-gates.json, force-pushed to the `traffic-gates` branch: per site only on/off and the
// date it last changed, never a visitor count. Each site reads it at build (scripts/fetch-traffic-gate.mjs there) and
// falls back to its committed copy, so a failed run changes nothing. Flagships are not in it: they keep every ad.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const token = process.env.VERCEL_API_TOKEN;
const team = process.env.VERCEL_TEAM_ID;
const OUT = process.env.OUT || "traffic-gates.json";
const PREV = process.env.PREV || "";
export const ADS_LINE = 100;
export const POPUP_LINE = 200;
export const OFF_SHARE = 0.8;

// Growing sites: key → Vercel project name pattern. Flagships (RiftCompare, DexCompare, MTG Compare, TCG Prices) are
// deliberately absent. Merged or paused sites (Bandai, Motor, SportsCardCompare) are left out: they serve redirects or
// nothing. YGO Compare was one of them until 18 Dec 2026; it is its own site again.
export const GROWING = {
  op: /^opcompare$|^op-compare$/,
  gundam: /gundam/,
  lorcana: /lorcana/,
  cyberpunk: /cyberpunk/,
  ygo: /^ygocompare$/,
  fab: /fabcompare/,
  swu: /swucompare/,
  trd: /tcgreleasedates/,
  rtb: /ripthebox/,
  scent: /scent/,
  ky: /kaeyoung/,
  brick: /brickcompare/,
  cam: /camcompare/,
  figure: /figurecompare/,
  wargame: /wargame/,
  ce: /^compareempiretake2$/,
};

export const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return 0;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** One switch: on from the 7-day median, kept on until the 14-day median drops under OFF_SHARE of the line. Pure. */
export function decide(days, line, wasOn) {
  const last7 = days.slice(-7), last14 = days.slice(-14);
  if (last7.length < 7) return false; // a site younger than a week has not shown anything consistently
  if (median(last7) >= line) return true;
  return Boolean(wasOn) && median(last14) >= line * OFF_SHARE;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path, tries = 4, teamId = team) {
  const u = `https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${teamId}`;
  const r = await fetch(u, { headers: { authorization: `Bearer ${token}` } });
  if ((r.status === 429 || r.status >= 500) && tries > 0) {
    await sleep(15000);
    return get(path, tries - 1, teamId);
  }
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 160)}`);
  return r.json();
}

/** Daily visitors (UTC days) for the last `n` full days, CN left out. */
async function dailyVisitors(projectId, n, teamId) {
  const end = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
  const start = new Date(end.getTime() - n * 86400e3);
  const out = new Map();
  for (let i = 0; i < n; i++) out.set(new Date(start.getTime() + i * 86400e3).toISOString().slice(0, 10), 0);
  const q = (extra) =>
    `/v1/query/web-analytics/visits/aggregate?projectId=${projectId}&environment=production&since=${start.toISOString()}&until=${end.toISOString()}&by=day&limit=100${extra}`;
  const all = await get(q(""), 4, teamId);
  const cn = await get(q(`&filter=${encodeURIComponent("country eq 'CN'")}`), 4, teamId).catch(() => ({ data: [] }));
  const val = (r) => Number(r.visitors ?? r.devices ?? 0) || 0;
  const key = (r) => String(r.day ?? r.date ?? r.timestamp ?? "").slice(0, 10);
  for (const r of all.data ?? []) if (out.has(key(r))) out.set(key(r), out.get(key(r)) + val(r));
  const cnDays = [];
  for (const r of cn.data ?? []) if (out.has(key(r))) { cnDays.push(val(r)); out.set(key(r), Math.max(0, out.get(key(r)) - val(r))); }
  if (process.env.DEBUG) console.log(`  days ${JSON.stringify([...out.values()])} cn ${JSON.stringify(cnDays)} raw ${JSON.stringify((all.data ?? []).slice(-3))}`);
  return [...out.values()];
}

async function main() {
  if (!token || !team) {
    console.log("VERCEL_API_TOKEN / VERCEL_TEAM_ID not set: nothing written");
    return;
  }
  const prev = PREV && existsSync(PREV) ? JSON.parse(readFileSync(PREV, "utf8")) : { sites: {} };
  // Every team the token reaches (CamCompare lives in a second team, On Devil), the main team first.
  const teams = [team];
  try {
    const t = await fetch("https://api.vercel.com/v2/teams?limit=50", { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json());
    for (const x of t.teams ?? []) if (x.id && !teams.includes(x.id)) teams.push(x.id);
  } catch {}
  const projects = [];
  for (const id of teams) {
    try {
      for (const p of (await get("/v9/projects?limit=100", 4, id)).projects ?? []) projects.push({ ...p, teamId: id });
    } catch (e) {
      console.log(`team ${teams.indexOf(id)}: projects not readable (${String(e.message).slice(0, 60)})`);
    }
  }
  if (process.env.DEBUG) console.log("projects " + projects.map((p) => p.name).join(" "));
  const today = new Date().toISOString().slice(0, 10);
  const sites = {};
  let failed = 0;
  for (const [key, re] of Object.entries(GROWING)) {
    const p = projects.find((x) => re.test(x.name.toLowerCase()));
    const was = prev.sites?.[key];
    if (!p) {
      console.log(`${key}: no Vercel project; kept as it was`);
      if (was) sites[key] = was;
      continue;
    }
    try {
      const days = await dailyVisitors(p.id, 14, p.teamId);
      const ads = decide(days, ADS_LINE, was?.ads);
      const popups = ads && decide(days, POPUP_LINE, was?.popups);
      const changed = !was || was.ads !== ads || was.popups !== popups;
      sites[key] = { ads, popups, since: changed ? today : was.since };
      console.log(`${key} (${p.name}): median7 ${median(days.slice(-7))}, median14 ${median(days)} -> ads ${ads ? "on" : "off"}, pop-ups ${popups ? "on" : "off"}${changed ? " (changed)" : ""}`);
    } catch (e) {
      failed++;
      console.log(`${key}: read failed (${String(e.message).slice(0, 120)}); kept as it was`);
      if (was) sites[key] = was;
    }
    await sleep(300);
  }
  if (failed === Object.keys(GROWING).length) throw new Error("every read failed; not publishing");
  const doc = { v: 1, updated: new Date().toISOString(), rule: { adsLine: ADS_LINE, popupLine: POPUP_LINE, measure: "median of the last 7 full UTC days of Vercel Web Analytics visitors, CN excluded; off again under 80% of the line over 14 days" }, sites };
  writeFileSync(OUT, JSON.stringify(doc, null, 2) + "\n");
  console.log(`wrote ${OUT}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
