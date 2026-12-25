import { createSign } from "node:crypto";
const sa = JSON.parse(process.env.GSC_SA_KEY);
const b64 = (b) => Buffer.from(b).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const head = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }))}`;
const s = createSign("RSA-SHA256"); s.update(head);
const tok = (await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${b64(s.sign(sa.private_key))}` }) })).json()).access_token;
const H = { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" };
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const T = () => ({ signal: AbortSignal.timeout(25000) });
const UA = "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const h = process.env.PART, site = "sc-domain:" + h;
const G = "https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(site);
for (const u of ["sitemap.xml", "sitemap/0.xml", "sitemap/2.xml"]) console.log("GSC", u, JSON.stringify(await (await fetch(`${G}/sitemaps/${encodeURIComponent(`https://${h}/${u}`)}`, { headers: H, ...T() })).json()));
for (const p of ["/sitemap.xml", "/sitemap/0.xml", "/sitemap/1.xml", "/sitemap/2.xml", "/sitemap/3.xml", "/sitemap/4.xml", "/sitemap/8.xml", "/robots.txt", "/us"]) {
  for (const ua of [UA, "curl/8"]) { const t = Date.now(); const r = await fetch(`https://${h}${p}`, { headers: { "user-agent": ua, "accept-encoding": "gzip" }, ...T() }).catch((e) => ({ status: String(e), headers: new Headers(), text: async () => "" })); const b = await r.text();
    console.log("FETCH", p, ua.slice(0, 6), r.status, Date.now() - t + "ms", b.length, ["content-type", "cache-control", "x-vercel-cache", "x-matched-path", "x-robots-tag", "vary", "x-vercel-mitigated", "age"].map((k) => k + "=" + r.headers.get(k)).join(" "), p.includes("sitemap") ? "urls=" + (b.match(/<loc>/g) ?? []).length + " first=" + b.slice(0, 160).replace(/\n/g, "") : "dpl=" + (b.match(/\?dpl=/g) ?? []).length); }
}
const rows = []; for (let st = 0; ; st += 25000) { const j = await (await fetch(`${G}/searchAnalytics/query`, { method: "POST", headers: H, body: JSON.stringify({ rowLimit: 25000, startRow: st, dataState: "all", startDate: day(90), endDate: day(1), dimensions: ["page"] }) })).json(); rows.push(...(j.rows ?? [])); if ((j.rows ?? []).length < 25000) break; }
const m = {};
for (const r of rows) { const [, g, k, slug] = new URL(r.keys[0]).pathname.match(/^\/(us|uk|au|ca|nz|eu|sg)\/(p|guides|type|sets|pokemon)\/([^/]+)$/) ?? []; if (!g) continue; ((m[k] ??= {})[slug] ??= {})[g] = [r.clicks, r.impressions, Math.round(r.position)]; }
for (const k of Object.keys(m)) { const by = {}; for (const v of Object.values(m[k])) for (const [g, a] of Object.entries(v)) { const e = (by[g] ??= [0, 0, 0, 0]); e[0]++; e[1] += a[0]; e[2] += a[1]; if (a[0]) e[3]++; } console.log("KIND", k, JSON.stringify(by), "(pages, clicks, impr, pages with a click)"); }
for (const k of Object.keys(m)) for (const [slug, v] of Object.entries(m[k])) { const c = Object.values(v).reduce((a, x) => a + x[0], 0); const i = Object.values(v).reduce((a, x) => a + x[1], 0); if (k === "guides" || c > 0 || i >= 150) console.log("ROW", k, slug, Object.entries(v).map(([g, a]) => g + ":" + a.join("/")).join(" ")); }
let n = 0; for (const p of (process.env.INS ?? "").split(",").filter(Boolean)) { const j = await (await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { method: "POST", headers: H, body: JSON.stringify({ inspectionUrl: `https://${h}${p}`, siteUrl: site }), ...T() })).json(); const o = j.inspectionResult?.indexStatusResult ?? {}; console.log("INS", p, o.coverageState, o.lastCrawlTime, o.crawledAs, "sitemap=" + JSON.stringify(o.sitemap ?? null), "ref=" + JSON.stringify((o.referringUrls ?? []).slice(0, 3))); }
