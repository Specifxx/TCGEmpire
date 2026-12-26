import { createSign } from "node:crypto";
const sa = JSON.parse(process.env.GSC_SA_KEY);
const b64 = (b) => Buffer.from(b).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const head = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }))}`;
const s = createSign("RSA-SHA256"); s.update(head);
const tok = (await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${b64(s.sign(sa.private_key))}` }) })).json()).access_token;
const H = { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" };
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const T = () => ({ signal: AbortSignal.timeout(25000) });
const UA = "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

// Resubmit every live site's own sitemap. DexCompare and MTG Compare only once their flat list is live; then the numbered files, which
// Google never read, leave Search Console too (they stay on the sites).
const API = "https://www.googleapis.com/webmasters/v3/sites";
const PAUSED = ["kaeyoung.com", "motorcompare.app", "sportscardcompare.com", "tcgsinglesdb.com", "bandaicompare.com", "dexcompare.app"];
const WAITING = ["dexcompare.io", "mtgcompare.app"];
const sites = ((await (await fetch(API, { headers: H, ...T() })).json()).siteEntry ?? []).map((x) => x.siteUrl);
await Promise.all(sites.map(async (prop) => {
  const host = prop.replace(/^sc-domain:|^https:\/\/|\/$/g, "");
  if (PAUSED.includes(host.replace(/^www\./, ""))) return;
  if (process.env.ONLY && !process.env.ONLY.split(",").includes(host)) return;
  const base = `${API}/${encodeURIComponent(prop)}/sitemaps`;
  const list = (await (await fetch(base, { headers: H, ...T() })).json()).sitemap ?? [];
  const out = [`SITE ${prop}`, ...list.map((m) => `  listed ${m.path}`)];
  for (const m of list.filter((m) => /\/sitemap(-index)?\.xml$/.test(m.path) && new URL(m.path).host.endsWith(host))) {
    const r = await fetch(m.path, { redirect: "manual", ...T() }); const xml = await r.text();
    const flat = xml.includes("<urlset");
    out.push(`  live ${m.path}: HTTP ${r.status}, ${flat ? "flat" : "index"}, ${xml.split("<loc>").length - 1} entries; Google last read ${m.lastDownloaded ?? "never"}, errors ${m.errors ?? 0}`);
    if (r.status === 200) {
      const files = flat ? [xml] : await Promise.all([...xml.matchAll(/<loc>([^<]+)</g)].map(async (x) => (await fetch(x[1], T())).text()));
      const all = files.join(""); const days = [...all.matchAll(/<lastmod>(\d{4}-\d\d-\d\d)/g)].map((x) => x[1]); const by = {}; for (const d of days) by[d] = (by[d] ?? 0) + 1;
      const urls = [...all.matchAll(/<loc>([^<]+)</g)].map((x) => x[1]);
      const pick = urls.filter((_, i) => i % Math.max(1, Math.floor(urls.length / 6)) === 0).slice(0, 6);
      const got = await Promise.all(pick.map(async (u) => { const p = await fetch(u, { redirect: "manual", headers: { "User-Agent": UA }, ...T() }); const h = await p.text(); return `${p.status}${/<meta name="(robots|googlebot)" content="[^"]*noindex/i.test(h) ? " NOINDEX" : ""}`; }));
      out.push(`  pages ${urls.length} (unique ${new Set(urls).size}), dated ${days.length} on ${Object.keys(by).length} days, busiest ${Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x.join("=")).join(" ")}; service pages ${urls.filter((u) => /\/(privacy|terms|contact|stores\/[^/]+)\/?$/.test(u)).length}; sample ${got.join(",")}`);
    }
    if (r.status !== 200 || (WAITING.includes(host) && !flat)) { out.push("  left alone"); continue; }
    out.push(`  resubmit: HTTP ${(await fetch(`${base}/${encodeURIComponent(m.path)}`, { method: "PUT", headers: H, ...T() })).status}`);
    if (WAITING.includes(host)) for (const c of list.filter((c) => /\/sitemap\/\d+\.xml$/.test(c.path))) out.push(`  drop ${c.path}: HTTP ${(await fetch(`${base}/${encodeURIComponent(c.path)}`, { method: "DELETE", headers: H, ...T() })).status}`);
  }
  console.log(out.join("\n"));
}));
