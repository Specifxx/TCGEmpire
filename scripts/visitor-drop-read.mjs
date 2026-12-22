// READ ONLY, counts only. Owner, 22 Dec 2026: why did Dex and MTG visitors drop? One small read, stops at the first 429.
import { createSign } from "node:crypto";
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
let calls = 0;
const get = async (path) => {
  calls++;
  const r = await fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${team}`, { headers: { authorization: `Bearer ${token}` } });
  if (r.status === 429) { console.log("429, stopping vercel after", calls); throw new Error("429"); }
  return r.ok ? r.json() : { err: r.status, msg: (await r.text()).slice(0, 160) };
};
const out = (k, o) => console.log(k + " " + JSON.stringify(o));
const agg = async (pid, by, filter, since, until) => {
  const r = await get(`/v1/query/web-analytics/events/aggregate?projectId=${pid}&since=${since}&until=${until}&by=${by}&limit=100${filter ? "&filter=" + encodeURIComponent(filter) : ""}`);
  if (r.err) return r;
  const o = {}; for (const x of r.data || []) o[x[by] ?? ""] = [x.visitors, x.count]; return o;
};
const KEEP = ["buy_click", "return_visit", "xp", "quick_view", "search", "ai_referral"];
const keep = (o) => o.err ? o : Object.fromEntries(Object.entries(o).filter(([k]) => KEEP.includes(k)));
const D = (d) => new Date(d).toISOString();
const vercel = async () => {
  const ps = (await get("/v9/projects?limit=100")).projects ?? [];
  for (const name of ["dexcompare", "mtgcompare"]) {
    const p = ps.find((x) => x.name === name);
    const cfg = await get(`/v1/security/firewall/config/active?projectId=${p.id}`);
    out("FW " + name, { managed: cfg.managedRules, rules: (cfg.rules ?? []).map((r) => [r.name, r.active, r.action?.mitigate?.action]) });
    const dep = await get(`/v6/deployments?projectId=${p.id}&target=production&limit=25`);
    out("DEP " + name, (dep.deployments ?? []).map((d) => [D(d.ready ?? d.created), d.state, d.meta?.githubCommitSha?.slice(0, 7)]));
    for (let t = Date.parse("2026-12-10"); t <= Date.parse("2026-12-22"); t += 864e5) {
      const f = D(t), u = D(Math.min(t + 864e5, Date.now()));
      const q = `projectId=${p.id}&environment=production&from=${f}&to=${u}`;
      const [dev, all, mob] = await Promise.all([get(`/web-analytics/v2/stats?${q}&type=device_type&limit=5`), agg(p.id, "eventName", "", f, u), agg(p.id, "eventName", "deviceType eq 'mobile'", f, u)]);
      out(`DAY ${name} ${f.slice(0, 10)}`, { dev: dev.data ?? dev, all: keep(all), mob: keep(mob) });
    }
    for (const [n, f, u] of [["wk8-14", "2026-12-08", "2026-12-15"], ["15-18", "2026-12-15", "2026-12-19"], ["20.06Z-22", "2026-12-20T06:00Z", new Date()]]) {
      const q = `projectId=${p.id}&environment=production&from=${D(f)}&to=${D(u)}`;
      const [ref, cty, bc] = await Promise.all([get(`/web-analytics/v2/stats?${q}&type=referrer&limit=20`), get(`/web-analytics/v2/stats?${q}&type=country&limit=12`), agg(p.id, "country", "eventName eq 'buy_click'", D(f), D(u))]);
      out(`SPLIT ${name} ${n}`, { ref: ref.data ?? ref, cty: cty.data ?? cty, buyCountry: Object.fromEntries(Object.entries(bc).slice(0, 12)) });
    }
    // Same clock window (12:10Z to 01:10Z next day) around the 21 Dec 12:04Z bot challenge.
    for (let d = 14; d <= 21; d++) out(`WIN ${name} ${d}`, keep(await agg(p.id, "eventName", "", D(`2026-12-${d}T12:10Z`), D(`2026-12-${d + 1}T01:10Z`))));
  }
  const r = ps.find((x) => x.name === "riftcompare");
  for (let d = 14; d <= 21; d++) out(`WIN rift ${d}`, keep(await agg(r.id, "eventName", "", D(`2026-12-${d}T12:10Z`), D(`2026-12-${d + 1}T01:10Z`))));
};
const gsc = async () => {
  const sa = JSON.parse(process.env.GSC_SA_KEY), b = (x) => Buffer.from(x).toString("base64url"), now = Math.floor(Date.now() / 1000);
  const m = `${b(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }))}`;
  const s = createSign("RSA-SHA256"); s.update(m);
  const at = (await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${m}.${b(s.sign(sa.private_key))}` }) })).json()).access_token;
  const H = { Authorization: `Bearer ${at}`, "Content-Type": "application/json" };
  const sites = (await (await fetch("https://www.googleapis.com/webmasters/v3/sites", { headers: H })).json()).siteEntry ?? [];
  for (const { siteUrl } of sites.filter((x) => /dexcompare\.io|mtgcompare/.test(x.siteUrl))) {
    const q = async (body) => (await (await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, { method: "POST", headers: H, body: JSON.stringify(body) })).json());
    for (const extra of [{ dimensions: ["date"] }, { dimensions: ["date"], dimensionFilterGroups: [{ filters: [{ dimension: "device", expression: "MOBILE" }] }] }]) {
      const r = await q({ startDate: "2026-12-04", endDate: "2026-12-22", dataState: "all", ...extra });
      out(`GSC ${siteUrl} ${extra.dimensionFilterGroups ? "mobile" : "all"}`, r.rows?.map((x) => [x.keys[0].slice(5), x.clicks, x.impressions, +x.position.toFixed(1)]) ?? r);
    }
  }
};
const live = async () => {
  const UA = { phone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", fakeGooglebot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" };
  for (const h of ["https://dexcompare.io", "https://mtgcompare.app"]) for (const p of ["/", "/us", "/robots.txt", "/sitemap.xml"]) for (const [n, ua] of Object.entries(UA)) {
    const r = await fetch(h + p, { headers: { "user-agent": ua }, redirect: "manual" }); const t = await r.text();
    out(`LIVE ${h}${p} ${n}`, { s: r.status, loc: r.headers.get("location"), mit: r.headers.get("x-vercel-mitigated"), xr: r.headers.get("x-robots-tag"), metaNoindex: /<meta[^>]+robots[^>]+noindex/i.test(t), len: t.length });
  }
};
for (const [n, f] of Object.entries({ live, gsc, vercel })) try { await f(); } catch (e) { console.log("FAIL", n, e.message); }
console.log("CALLS", calls);
