// PEAK STUDY READ (read-only, branch only, never merged): real visitors and buy clickers by source, week by week, five flagships.
import { credentials, get, listProjects } from "../src/lib/analytics/vercel";
import { budgetLeft } from "../src/lib/analytics/vercel-budget";
import { siteForProject } from "../src/lib/earnings/sites";

const KEYS = ["rc", "dex", "mtg", "oc", "tcgprices"];
const any = (hosts: string[]) => `(${hosts.map((h) => `referrerHostname eq '${h}'`).join(" or ")})`;
const SRC: Record<string, string> = {
  reddit: any(["reddit.com", "out.reddit.com", "old.reddit.com", "com.reddit.frontpage", "www.reddit.com"]),
  google: any(["google.com", "www.google.com", "com.google.android.googlequicksearchbox", "google.co.uk", "google.ca", "google.com.au"]),
  search: any(["bing.com", "duckduckgo.com", "search.brave.com", "ecosia.org", "search.yahoo.com", "startpage.com", "qwant.com", "kagi.com"]),
  ai: any(["chatgpt.com", "perplexity.ai", "gemini.google.com", "l.meta.ai", "claude.ai", "copilot.microsoft.com", "duck.ai"]),
  social: any(["instagram.com", "l.instagram.com", "facebook.com", "m.facebook.com", "l.facebook.com", "lm.facebook.com", "youtube.com", "discord.com", "t.co", "tiktok.com", "bsky.app", "linktr.ee"]),
};
const MOB = "deviceType eq 'mobile'";
const BUY = "eventName eq 'buy_click'";
const part = process.env.PART || "weeks";
let calls = 0;

async function main() {
  const cred = credentials();
  if (!cred) throw new Error("no vercel credentials");
  const left = await budgetLeft();
  console.log(`BUDGET left ${left}`);
  const need = Number(process.env.NEED || 100);
  if (left < need) return console.log(`SKIP needs ${need}`);
  const projects = (await listProjects(cred.token, cred.team)).map((p) => ({ ...p, site: siteForProject(p.name) })).filter((p) => KEYS.includes(p.site));
  console.log("PROJECTS " + projects.map((p) => `${p.site}=${p.name}`).join(" "));
  const ask = async (tag: string, pid: string, kind: "visits" | "events", q: Record<string, string>) => {
    calls++;
    const r = (await get(`/v1/query/web-analytics/${kind}/aggregate`, { teamId: cred.team, projectId: pid, limit: "100", ...q }, cred.token).catch((e) => ({ err: String(e).slice(0, 200) }))) as { data?: Record<string, unknown>[]; err?: string };
    if (!r.data) { console.log(`ERR ${tag} ${r.err}`); if (/429/.test(r.err ?? "")) throw new Error("429, stopping"); return; }
    const key = q.by;
    const rows = r.data.map((d) => [String(d[key] ?? d.timestamp ?? d.date ?? d.time ?? Object.values(d)[0] ?? "").slice(0, key === "day" || key === "week" ? 10 : key === "hour" ? 13 : 90), d.visitors, d.count ?? d.pageviews]);
    console.log(`R ${tag} ${JSON.stringify(rows)}`);
  };
  if (part === "source") {
    // Who the no-referrer phones are: day by day since launch, on iPhones, by landing page, and by hour in one country.
    const id = (k: string) => projects.find((p) => p.site === k)!.id;
    const NOREF = `${MOB} and referrerHostname eq ''`;
    const TWO: [string, string][] = [["2026-09-28", "2026-11-15"], ["2026-11-16", "2026-12-21"]];
    for (const [since, until] of TWO) {
      for (const k of ["dex", "mtg", "tcgprices", "rc", "oc"]) await ask(`${k} s noref-day`, id(k), "visits", { since, until, by: "day", filter: NOREF });
      for (const k of ["dex", "mtg", "tcgprices"]) await ask(`${k} s norefios-day`, id(k), "visits", { since, until, by: "day", filter: `${NOREF} and osName eq 'iOS'` });
      await ask("dex s buynoref-day", id("dex"), "events", { since, until, by: "day", filter: `${BUY} and referrerHostname eq ''` });
    }
    for (const k of ["tcgprices", "rc"]) await ask(`${k} s ai-day`, id(k), "events", { since: "2026-11-18", until: "2026-12-21", by: "day", filter: "eventName eq 'ai_referral'" });
    const WK: [string, string, string][] = [["w0928", "2026-09-28", "2026-10-04"], ["w1005", "2026-10-05", "2026-10-11"], ["w1012", "2026-10-12", "2026-10-18"], ["w1019", "2026-10-19", "2026-10-25"],
      ["w1026", "2026-10-26", "2026-11-01"], ["w1102", "2026-11-02", "2026-11-08"], ["w1109", "2026-11-09", "2026-11-15"], ["w1116", "2026-11-16", "2026-11-22"]];
    for (const [n, since, until] of WK) await ask(`dex s ${n}-paths`, id("dex"), "visits", { since, until, by: "requestPath", filter: NOREF });
    for (const [k, n, since, until] of [["mtg", "w1102", "2026-11-02", "2026-11-08"], ["mtg", "w1207", "2026-12-07", "2026-12-13"], ["tcgprices", "nov2", "2026-11-16", "2026-11-30"], ["tcgprices", "w1207", "2026-12-07", "2026-12-13"]])
      await ask(`${k} s ${n}-paths`, id(k), "visits", { since, until, by: "requestPath", filter: NOREF });
    await ask("tcgprices s w1207-aipages", id("tcgprices"), "events", { since: "2026-12-07", until: "2026-12-13", by: "eventData/page", filter: "eventName eq 'ai_referral'" });
    for (const c of ["US", "GB"]) await ask(`dex s hour-${c}`, id("dex"), "visits", { since: "2026-11-03", until: "2026-11-05", by: "hour", filter: `${NOREF} and country eq '${c}'` });
    return;
  }
  for (const p of projects) {
    if (part === "weeks") {
      const w = { since: "2026-09-28", until: "2026-12-21", by: "week" };
      await ask(`${p.site} w visits all`, p.id, "visits", w);
      await ask(`${p.site} w visits-m all`, p.id, "visits", { ...w, filter: MOB });
      for (const [k, f] of Object.entries(SRC)) await ask(`${p.site} w visits-m ${k}`, p.id, "visits", { ...w, filter: `${MOB} and ${f}` });
      await ask(`${p.site} w buy all`, p.id, "events", { ...w, filter: BUY });
      await ask(`${p.site} w buy-m all`, p.id, "events", { ...w, filter: `${BUY} and ${MOB}` });
      for (const [k, f] of Object.entries(SRC)) if (k !== "social") await ask(`${p.site} w buy ${k}`, p.id, "events", { ...w, filter: `${BUY} and ${f}` });
      await ask(`${p.site} w return all`, p.id, "events", { ...w, filter: "eventName eq 'return_visit'" });
      for (const [since, until] of [["2026-09-28", "2026-11-15"], ["2026-11-16", "2026-12-21"]]) {
        await ask(`${p.site} d visits-m all`, p.id, "visits", { since, until, by: "day", filter: MOB });
        await ask(`${p.site} d buy all`, p.id, "events", { since, until, by: "day", filter: BUY });
      }
    } else {
      const v = (tag: string, since: string, until: string, by: string, filter: string) => ask(`${p.site} p ${tag}`, p.id, "visits", { since, until, by, filter });
      const e = (tag: string, since: string, until: string, by: string, filter: string) => ask(`${p.site} p ${tag}`, p.id, "events", { since, until, by, filter });
      const W: [string, string, string][] = p.site === "tcgprices"
        ? [["nov2", "2026-11-16", "2026-11-30"], ["dec", "2026-12-01", "2026-12-18"]]
        : [["oct", "2026-10-01", "2026-10-31"], ["nov1", "2026-11-01", "2026-11-15"], ["nov2", "2026-11-16", "2026-11-30"], ["dec", "2026-12-01", "2026-12-18"]];
      for (const [n, since, until] of W) {
        await v(`${n} hosts-m`, since, until, "referrerHostname", MOB);
        await v(`${n} reddit-m`, since, until, "requestPath", `${MOB} and ${SRC.reddit}`);
        await v(`${n} google-m`, since, until, "requestPath", `${MOB} and ${SRC.google}`);
      }
      // Were the phones people? The same week shapes, by country, system, browser and page, at the peak and before the 18 Dec filter.
      const H: [string, string, string][] = p.site === "dex" ? [["w1102", "2026-11-02", "2026-11-08"], ["w1123", "2026-11-23", "2026-11-29"], ["w1207", "2026-12-07", "2026-12-13"]]
        : p.site === "mtg" ? [["w1102", "2026-11-02", "2026-11-08"], ["w1116", "2026-11-16", "2026-11-22"], ["w1123", "2026-11-23", "2026-11-29"], ["w1207", "2026-12-07", "2026-12-13"]]
        : p.site === "rc" ? [["w1102", "2026-11-02", "2026-11-08"], ["w1207", "2026-12-07", "2026-12-13"]] : [];
      for (const [n, since, until] of H) {
        for (const by of ["country", "osName", "browserName"]) await v(`${n} ${by}`, since, until, by, MOB);
        if (p.site !== "rc") for (const by of ["country", "osName", "requestPath"]) await e(`${n} buy-${by}`, since, until, by, `${BUY} and ${MOB}`);
        if (p.site === "dex") {
          await v(`${n} requestPath`, since, until, "requestPath", MOB);
          await v(`${n} utmSource`, since, until, "utmSource", MOB);
          for (const by of ["eventData/retailer", "eventData/placement"]) await e(`${n} buy-${by.slice(10)}`, since, until, by, `${BUY} and ${MOB}`);
        }
      }
    }
  }
}
main().then(() => { console.log(`CALLS ${calls}`); process.exit(0); }).catch((e) => { console.log(`CALLS ${calls}`); console.error(e instanceof Error ? e.message : e); process.exit(1); });
