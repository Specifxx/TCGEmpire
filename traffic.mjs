// For each kind of page in a site's public sitemap: what part Google has shown at all in 90 days, in tenths. No click or impression figures.
import { createSign, createHash } from "node:crypto";
const sa = JSON.parse(process.env.GSC_SA_KEY);
const b64 = (b) => Buffer.from(b).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const head = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }))}`;
const s = createSign("RSA-SHA256"); s.update(head);
const tok = (await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${b64(s.sign(sa.private_key))}` }) })).json()).access_token;
const H = { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" };
const T = () => ({ signal: AbortSignal.timeout(25000) });
const API = "https://www.googleapis.com/webmasters/v3/sites";
const pool = async (xs, n, f) => { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < xs.length) { const k = i++; try { out[k] = await f(xs[k]); } catch (e) { out[k] = { err: String(e).slice(0, 80), u: xs[k] }; } } })); return out; };
const locsOf = (x) => [...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
const shape = (u) => { const p = new URL(u).pathname.split("/").filter(Boolean); return "/" + (p.length > 1 ? p.slice(0, -1).join("/") + "/*" : p.join("/")); };
const count = (xs) => { const c = {}; for (const x of xs) c[x] = (c[x] ?? 0) + 1; return JSON.stringify(c); };
const props = ((await (await fetch(API, { headers: H, ...T() })).json()).siteEntry ?? []).map((x) => x.siteUrl);
await Promise.all(process.env.SITES.split(",").map(async (host) => {
  const o = [];
  const mine = props.filter((p) => p.replace(/^sc-domain:|^https:\/\/|\/$/g, "").replace(/^www\./, "") === host);
  const prop = mine.find((p) => p.startsWith("sc-domain:")) ?? mine[0];
  const top = await fetch(`https://${host}/sitemap.xml`, T()); const xml = await top.text();
  const kind = xml.includes("<sitemapindex") ? "index" : xml.includes("<urlset") ? "flat" : "other";
  let urls = locsOf(xml); o.push(`##### ${host} ${kind} HTTP ${top.status} ${top.url} prop ${prop}`);
  if (kind === "index") { const kids = await pool(urls, 4, async (u) => { const q = await fetch(u, T()); const l = locsOf(await q.text()); o.push(`file ${u} ${q.status} ${l.length}`); return l; }); urls = kids.flat().filter((x) => typeof x === "string"); }
  const by = {}; for (const u of urls) (by[shape(u)] ??= []).push(u);
  o.push(`total ${urls.length} unique ${new Set(urls).size}`, `shapes ${Object.entries(by).sort((a, b) => b[1].length - a[1].length).slice(0, 45).map(([k, v]) => `${k}:${v.length}`).join(" ")}`);
  if (prop) for (const m of (await (await fetch(`${API}/${encodeURIComponent(prop)}/sitemaps`, { headers: H, ...T() })).json()).sitemap ?? []) o.push(`gsc ${m.path} pending=${m.isPending} read=${m.lastDownloaded} errors=${m.errors} warnings=${m.warnings} submitted=${m.contents?.[0]?.submitted}`);
  const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const seen = new Set(), clicked = new Set();
  for (let start = 0; prop && start < 100000; start += 25000) {
    const j = await (await fetch(`${API}/${encodeURIComponent(prop)}/searchAnalytics/query`, { method: "POST", headers: H, body: JSON.stringify({ startDate: day(90), endDate: day(1), dimensions: ["page"], rowLimit: 25000, startRow: start }), signal: AbortSignal.timeout(60000) })).json();
    for (const r of j.rows ?? []) { const u = r.keys[0].split("#")[0]; seen.add(u); if (r.clicks) clicked.add(u); }
    if ((j.rows ?? []).length < 25000) break;
  }
  const tenth = (n, d) => Math.round((10 * n) / d);
  for (const [k, v] of Object.entries(by).filter(([, v]) => v.length > 2).sort((a, b) => b[1].length - a[1].length)) o.push(`kind ${k} n=${v.length} shown=${tenth(v.filter((u) => seen.has(u)).length, v.length)}/10 visited=${v.some((u) => clicked.has(u)) ? "some" : "none"}`);
  const rest = Object.values(by).filter((v) => v.length <= 2).flat();
  o.push(`single pages never shown: ${rest.filter((u) => !seen.has(u)).map((u) => new URL(u).pathname).join(" ")}`, `single pages shown, never visited: ${rest.filter((u) => seen.has(u) && !clicked.has(u)).map((u) => new URL(u).pathname).join(" ")}`);
  console.log(o.join("\n"));
}));
