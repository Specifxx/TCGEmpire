// Reads each live site's public sitemap and a sample of its pages, and how Google lists them. Prints page facts and counts only, no click figures.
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
  const pick = (n) => { const out = []; for (const g of Object.values(by)) { const k = Math.max(1, Math.round((n * g.length) / urls.length)); for (let i = 0; i < k; i++) out.push(g[Math.floor(((i + 0.5) * g.length) / k)]); } return [...new Set(out)].slice(0, n * 2); };
  const crawl = await pool(pick(90), 3, async (u) => {
    const q = await fetch(u, { redirect: "manual", headers: { "user-agent": "CompareEmpire-SEO-check/1.0" }, ...T() }); const h = await q.text();
    const g = (re) => (h.match(re) ?? [])[1];
    const main = (h.match(/<main[\s\S]*<\/main>/) ?? [h])[0].replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const canon = g(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/);
    return { u, s: q.status, c: canon, robots: g(/<meta name="robots" content="([^"]+)"/) ?? "", xr: q.headers.get("x-robots-tag") ?? "", t: g(/<title>([^<]*)</), d: /<meta name="description" content="[^"]/.test(h), alt: (h.match(/hreflang=/gi) ?? []).length, words: main.split(" ").length, h1: (h.match(/<h1/g) ?? []).length, ld: (h.match(/application\/ld\+json/g) ?? []).length, kb: Math.round(h.length / 1024), hash: createHash("sha1").update(main.replace(/[^a-z ]+/gi, "")).digest("hex").slice(0, 8) };
  });
  const ok = crawl.filter((x) => !x.err);
  o.push(`crawl ${crawl.length} status ${count(crawl.map((x) => x.s ?? "error"))} median words ${ok.map((x) => x.words).sort((a, b) => a - b)[ok.length >> 1]} median kb ${ok.map((x) => x.kb).sort((a, b) => a - b)[ok.length >> 1]} max kb ${Math.max(...ok.map((x) => x.kb))}`);
  const same = (a, b) => a?.replace(/\/$/, "") === b.replace(/\/$/, "");
  for (const x of crawl) { const why = [x.err, x.s !== 200 && `HTTP ${x.s}`, !same(x.c, x.u) && `canonical ${x.c}`, /noindex/.test(x.robots + x.xr) && "NOINDEX", !x.t && "no title", !x.d && "no description", x.h1 !== 1 && `h1 ${x.h1}`, !x.ld && "no structured data", x.words < 150 && `${x.words} words`, x.kb > 1500 && `${x.kb} KB`].filter(Boolean); if (why.length) o.push(`  bad ${x.u} | ${why.join(" | ")}`); }
  for (const [k, f] of [["title", (x) => x.t], ["words", (x) => x.hash]]) { const m = {}; for (const x of ok) (m[f(x)] ??= []).push(x.u); for (const v of Object.values(m).filter((v) => v.length > 1).slice(0, 8)) o.push(`  same ${k} x${v.length}: ${v.slice(0, 4).join(" ")}`); }
  if (prop) {
    const ins = await pool(pick(45), 4, async (u) => { const j = await (await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { method: "POST", headers: H, body: JSON.stringify({ inspectionUrl: u, siteUrl: prop }), ...T() })).json(); const x = j.inspectionResult?.indexStatusResult ?? {}; return { u, k: shape(u), st: x.coverageState ?? j.error?.message?.slice(0, 80) ?? "none", g: x.googleCanonical, at: x.lastCrawlTime?.slice(0, 10) }; });
    o.push(`google ${count(ins.map((x) => x.st))}`);
    for (const x of ins.filter((x) => !/^Submitted and indexed/.test(x.st)).slice(0, 40)) o.push(`  ${x.st} | ${x.u} | read ${x.at ?? "never"}${x.g && x.g !== x.u ? ` | google picked ${x.g}` : ""}`);
  }
  console.log(o.join("\n"));
}));
