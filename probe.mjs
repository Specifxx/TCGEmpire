import { createSign } from "node:crypto";
const sa = JSON.parse(process.env.GSC_SA_KEY);
const b64 = (b) => Buffer.from(b).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const head = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }))}`;
const s = createSign("RSA-SHA256"); s.update(head);
const tok = (await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${b64(s.sign(sa.private_key))}` }) })).json()).access_token;
const H = { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" };
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const q = async (site, body) => { const rows = []; for (let st = 0; st < 100000; st += 25000) { const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, { method: "POST", headers: H, body: JSON.stringify({ rowLimit: 25000, startRow: st, dataState: "all", ...body }) }); const j = await r.json(); if (j.error) { console.log(site, j.error.message); return rows; } rows.push(...(j.rows ?? [])); if ((j.rows ?? []).length < 25000) break; } return rows; };
if (process.env.PART === "analytics") {
const sites = (await (await fetch("https://www.googleapis.com/webmasters/v3/sites", { headers: H })).json()).siteEntry ?? [];
console.log("## PROPERTIES", sites.map((x) => x.siteUrl + ":" + x.permissionLevel).join(" "));
const BUY = new Set(["usa", "can", "gbr", "aus", "nzl", "sgp", "irl"]);
const tot = (rows) => rows.reduce((a, r) => { a.c += r.clicks; a.i += r.impressions; a.p += r.position * r.impressions; return a; }, { c: 0, i: 0, p: 0 });
console.log("## WEEKS (buying countries only): clicks/impr/pos, newest first");
await Promise.all(sites.map(async (x) => {
  const rows = await q(x.siteUrl, { startDate: day(70), endDate: day(1), dimensions: ["date", "country"] });
  if (!rows.length) return; const w = [];
  for (let k = 0; k < 9; k++) { const a = tot(rows.filter((r) => BUY.has(r.keys[1]) && r.keys[0] <= day(1 + 7 * k) && r.keys[0] > day(8 + 7 * k))); w.push(`${a.c}/${a.i}/${a.i ? (a.p / a.i).toFixed(0) : "-"}`); }
  console.log(x.siteUrl, w.join("  "));
}));
const tpl = (u) => { const p = new URL(u).pathname.split("/").filter(Boolean); const reg = /^(us|uk|au|ca|nz|eu|sg|ae)$/.test(p[0]) ? p.shift() : "-"; return [reg, p.length === 0 ? "home" : p.length === 1 ? "/" + p[0] : "/" + p[0] + "/*"]; };
for (const h of ["dexcompare.io", "mtgcompare.app", "riftcompare.com", "tcgprices.app", "opcompare.app"]) {
  const site = "sc-domain:" + h;
  const rows = await q(site, { startDate: day(29), endDate: day(1), dimensions: ["page"] });
  const m = {}, reg = {};
  for (const r of rows) { const [g, t] = tpl(r.keys[0]); for (const [o, k] of [[m, t], [reg, g]]) { const e = (o[k] ??= { c: 0, i: 0, p: 0, n: 0 }); e.c += r.clicks; e.i += r.impressions; e.p += r.position * r.impressions; e.n++; } }
  const show = (o, n) => Object.entries(o).sort((a, b) => b[1].c - a[1].c || b[1].i - a[1].i).slice(0, n).map(([k, e]) => `${k} pages=${e.n} clicks=${e.c} impr=${e.i} pos=${(e.p / e.i).toFixed(1)}`).join("\n  ");
  console.log(`## ${h} 28d by template\n  ${show(m, 22)}\n by region\n  ${show(reg, 9)}`);
  console.log(" top pages\n  " + rows.sort((a, b) => b.clicks - a.clicks).slice(0, 25).map((r) => `${new URL(r.keys[0]).pathname} ${r.clicks}/${r.impressions}/${r.position.toFixed(0)}`).join("\n  "));
  const qs = await q(site, { startDate: day(29), endDate: day(1), dimensions: ["query"] });
  console.log(" top queries by impressions\n  " + qs.sort((a, b) => b.impressions - a.impressions).slice(0, 45).map((r) => `${r.keys[0]} ${r.clicks}/${r.impressions}/${r.position.toFixed(0)}`).join("\n  "));
  const sm = (await (await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/sitemaps`, { headers: H })).json()).sitemap ?? [];
  console.log(" sitemaps\n  " + sm.map((x) => `${x.path} read=${x.lastDownloaded} pending=${x.isPending} err=${x.errors} n=${x.contents?.[0]?.submitted}`).join("\n  "));
}

process.exit(0);
}
const tpl = (u) => { const p = new URL(u).pathname.split("/").filter(Boolean); const reg = /^(us|uk|au|ca|nz|eu|sg|ae)$/.test(p[0]) ? p.shift() : "-"; return [reg, p.length === 0 ? "home" : p.length === 1 ? "/" + p[0] : "/" + p[0] + "/*"]; };
const ins = async (h, p) => { for (let t = 0; t < 3; t++) { const r = await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { method: "POST", headers: H, body: JSON.stringify({ inspectionUrl: `https://${h}${p}`, siteUrl: "sc-domain:" + h }), signal: AbortSignal.timeout(25000) }).catch(() => null); if (r?.ok) return (await r.json()).inspectionResult?.indexStatusResult ?? {}; await new Promise((f) => setTimeout(f, 2000)); } return { coverageState: "ERR" }; };
for (const h of [process.env.PART]) {
  const idx = await (await fetch(`https://${h}/sitemap.xml`)).text(); const urls = [];
  const locs = (t) => [...t.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (idx.includes("<sitemapindex")) for (const c of locs(idx)) urls.push(...locs(await (await fetch(c)).text())); else urls.push(...locs(idx));
  const paths = [...new Set(urls.map((u) => new URL(u).pathname))]; console.log(`## ${h} sitemap URLs ${paths.length}`);
  const by = {}; for (const p of paths) { const k = tpl("https://x" + p).join(" "); by[k] = (by[k] ?? 0) + 1; } console.log(Object.entries(by).sort((a, b) => b[1] - a[1]).map((e) => e.join("=")).join("; "));
  const set = new Set(paths); const prods = paths.filter((p) => p.startsWith("/us/p/")).map((p) => p.slice(3)).filter((r) => ["au", "uk", "ca"].every((g) => set.has(`/${g}${r}`)));
  const sample = prods.filter((_, i) => i % Math.max(1, Math.floor(prods.length / 40)) === 0).slice(0, 40);
  const jobs = sample.flatMap((r) => ["us", "au", "uk", "ca"].map((g) => [g, r])); const out = {};
  await Promise.all(Array.from({ length: 40 }, async () => { while (jobs.length) { const [g, r] = jobs.shift(); (out[r] ??= {})[g] = await ins(h, `/${g}${r}`); } }));
  const st = {}; let canonOther = 0;
  for (const r of sample) { const line = ["us", "au", "uk", "ca"].map((g) => { const o = out[r][g]; (st[g] ??= {})[o.coverageState] = (st[g][o.coverageState] ?? 0) + 1; const gc = o.googleCanonical ? new URL(o.googleCanonical).pathname : ""; const other = gc && gc !== `/${g}${r}`; if (other) canonOther++; return `${g}:${(o.coverageState ?? "?").slice(0, 14)}${other ? "->" + gc : ""}@${(o.lastCrawlTime ?? "never").slice(0, 10)}`; }); console.log(r, line.join(" | ")); }
  console.log("STATE", JSON.stringify(st), "canonical elsewhere", canonOther);
  const hub = paths.filter((p) => !p.includes("/p/")); const hs = hub.filter((_, i) => i % Math.max(1, Math.floor(hub.length / 100)) === 0).slice(0, 100); const hst = {}; const hj = [...hs];
  await Promise.all(Array.from({ length: 40 }, async () => { while (hj.length) { const p = hj.shift(); const o = await ins(h, p); const k = tpl("https://x" + p).join(" "); (hst[k] ??= {})[o.coverageState] = (hst[k][o.coverageState] ?? 0) + 1; } }));
  console.log("NON-PRODUCT", Object.entries(hst).map(([k, v]) => k + " " + JSON.stringify(v)).join("\n  "));
}
