/**
 * SEARCH CONSOLE SIX-MONTH TREND REVIEW — read-only.
 *
 * Why a site is falling in Google, over a long enough window to see past one week's noise.
 * For each property (DIAG = comma list; empty = every domain property GSC_SA_KEY reads):
 *  1. 26 settled weeks: clicks, impressions, impression-weighted position, non-brand share,
 *     pages with impressions.
 *  2. Window A (the six weeks before the 10 Nov 2026 core update) vs window B (the last three
 *     settled weeks), per page template: pages earning, impressions and clicks a day, position.
 *  3. Thin-page exposure: per template, sitemap URLs vs those that earned ANY impression in 90 days,
 *     with the live text size of one earning and one zero page.
 *  4. The non-brand queries and the pages that lost the most impressions a day, A vs B, with
 *     their positions; and the country split.
 * Counts, paths and search terms only.
 *
 * Usage: GSC_SA_KEY=... [DIAG=sc-domain:example.com,...] npx tsx scripts/gsc-trend.ts
 */
import { createSign } from "node:crypto";
import { template } from "./gsc-pagetypes";

const DAY = 86_400_000;
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const UPDATE = Date.parse("2026-11-10");

async function token(): Promise<string> {
  const sa = JSON.parse(process.env.GSC_SA_KEY ?? "") as { client_email: string; private_key: string };
  const b64 = (b: string | Buffer) => Buffer.from(b).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const h = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const c = b64(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const s = createSign("RSA-SHA256");
  s.update(`${h}.${c}`);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${h}.${c}.${b64(s.sign(sa.private_key))}` }),
  });
  const t = ((await r.json()) as { access_token?: string }).access_token;
  if (!t) throw new Error(`token request failed (${r.status})`);
  return t;
}

type Row = { keys: string[]; clicks: number; impressions: number; position: number };
let tok = "";
async function qAll(property: string, start: string, end: string, dimensions: string[], max = 100_000): Promise<Row[]> {
  const out: Row[] = [];
  for (let startRow = 0; startRow < max; startRow += 25000) {
    const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
      body: JSON.stringify({ startDate: start, endDate: end, dimensions, rowLimit: 25000, startRow }),
    });
    if (!r.ok) throw new Error(`searchAnalytics ${r.status}`);
    const rows = ((await r.json()) as { rows?: Row[] }).rows ?? [];
    out.push(...rows);
    if (rows.length < 25000) break;
  }
  return out;
}

const fetchText = async (url: string, ms = 20000): Promise<string | null> => {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; CompareEmpireAudit/1.0)" }, signal: AbortSignal.timeout(ms) });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
};

async function sitemapUrls(host: string): Promise<string[]> {
  const seen = new Set<string>();
  const urls: string[] = [];
  const queue = [`https://${host}/sitemap.xml`];
  const robots = await fetchText(`https://${host}/robots.txt`);
  for (const m of robots?.matchAll(/^sitemap:\s*(\S+)/gim) ?? []) queue.push(m[1]);
  let n = 0;
  while (queue.length && n < 120) {
    const sm = queue.shift()!;
    if (seen.has(sm)) continue;
    seen.add(sm);
    n++;
    const xml = await fetchText(sm, 30000);
    if (!xml) continue;
    const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
    if (/<sitemapindex/i.test(xml)) queue.push(...locs);
    else urls.push(...locs);
  }
  return [...new Set(urls)];
}

function chars(html: string) {
  const noindex = /<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html);
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(nav|header|footer)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${text.length}ch${noindex ? " NOINDEX" : ""}`;
}

/** Brand words per host: the site's own name, so non-brand demand is read on its own. */
function brandRe(host: string): RegExp {
  const base = host.replace(/^www\./, "").split(".")[0];
  const m = base.match(/^(.*?)(compare|prices)$/);
  const words = [base];
  if (m && m[1]) words.push(`${m[1]} ?${m[2]}`);
  if (base === "tcgprices") words.push("tcg ?prices\\.app", "tcgprices");
  return new RegExp(`\\b(${words.join("|")})\\b`);
}

const f = (n: number, d = 0) => n.toFixed(d);
const pad = (s: string | number, w: number) => String(s).padStart(w);

async function review(property: string) {
  const host = property.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  const brand = brandRe(host);
  const end = Date.now() - 3 * DAY; // last settled day
  const weeks = 26;
  const start = end - (weeks * 7 - 1) * DAY;
  console.log(`\n================ ${property}  ${ymd(start)}..${ymd(end)}`);

  // 1. weekly series
  const daily = await qAll(property, ymd(start), ymd(end), ["date"], 1000);
  const dq = await qAll(property, ymd(start), ymd(end), ["date", "query"], 400_000);
  const dp = await qAll(property, ymd(start), ymd(end), ["date", "page"], 400_000);
  if (!daily.length) return console.log("  no search data");
  type W = { c: number; i: number; pw: number; nb: number; qi: number; pages: Set<string> };
  const W: W[] = Array.from({ length: weeks }, () => ({ c: 0, i: 0, pw: 0, nb: 0, qi: 0, pages: new Set() }));
  const wi = (d: string) => Math.floor((Date.parse(d) - start) / (7 * DAY));
  for (const r of daily) {
    const w = W[wi(r.keys[0])];
    if (!w) continue;
    w.c += r.clicks;
    w.i += r.impressions;
    w.pw += r.position * r.impressions;
  }
  for (const r of dq) {
    const w = W[wi(r.keys[0])];
    if (!w) continue;
    w.qi += r.impressions;
    if (!brand.test(r.keys[1].toLowerCase())) w.nb += r.impressions;
  }
  for (const r of dp) W[wi(r.keys[0])]?.pages.add(r.keys[1]);
  console.log(`  -- weekly (week starting / clicks / impressions / pos / non-brand % of query impr / pages with impr)`);
  W.forEach((w, k) => {
    console.log(`  ${ymd(start + k * 7 * DAY)} ${pad(w.c, 6)} ${pad(w.i, 8)} ${pad(f(w.i ? w.pw / w.i : 0, 1), 5)} ${pad(w.qi ? f((100 * w.nb) / w.qi) : "-", 4)}% ${pad(w.pages.size, 6)}`);
  });

  // 2. windows
  const aS = UPDATE - 42 * DAY, aE = UPDATE - DAY;
  const bE = end, bS = end - 20 * DAY;
  const aDays = 42, bDays = 21;
  const inA = (d: string) => Date.parse(d) >= aS && Date.parse(d) <= aE;
  const inB = (d: string) => Date.parse(d) >= bS && Date.parse(d) <= bE;
  type Agg = { aI: number; bI: number; aC: number; bC: number; aP: number; bP: number; aPages: Set<string>; bPages: Set<string> };
  const mk = (): Agg => ({ aI: 0, bI: 0, aC: 0, bC: 0, aP: 0, bP: 0, aPages: new Set(), bPages: new Set() });
  const T = new Map<string, Agg>();
  const P = new Map<string, Agg>();
  const pages90 = new Set<string>();
  for (const r of dp) {
    const [d, page] = r.keys;
    if (Date.parse(d) >= end - 89 * DAY) pages90.add(page);
    for (const [map, key] of [[T, template(page)], [P, page]] as const) {
      let a = map.get(key);
      if (!a) map.set(key, (a = mk()));
      if (inA(d)) { a.aI += r.impressions; a.aC += r.clicks; a.aP += r.position * r.impressions; a.aPages.add(page); }
      if (inB(d)) { a.bI += r.impressions; a.bC += r.clicks; a.bP += r.position * r.impressions; a.bPages.add(page); }
    }
  }
  const sm = await sitemapUrls(host);
  const smT = new Map<string, string[]>();
  for (const u of sm) {
    const k = template(u);
    if (!smT.has(k)) smT.set(k, []);
    smT.get(k)!.push(u);
  }
  console.log(`  -- templates, A = ${ymd(aS)}..${ymd(aE)} vs B = ${ymd(bS)}..${ymd(bE)} (per day)`);
  console.log(`  ${"template".padEnd(28)} ${pad("smap", 6)} ${pad("earn90", 6)} ${pad("pgA", 5)} ${pad("pgB", 5)} ${pad("imA/d", 7)} ${pad("imB/d", 7)} ${pad("clA/d", 6)} ${pad("clB/d", 6)} ${pad("posA", 5)} ${pad("posB", 5)}`);
  const keys = new Set([...T.keys(), ...[...smT.entries()].filter(([, v]) => v.length >= 20).map(([k]) => k)]);
  const rowsT = [...keys].map((k) => [k, T.get(k) ?? mk()] as const).sort((x, y) => y[1].aI + y[1].bI - (x[1].aI + x[1].bI)).slice(0, 20);
  for (const [k, a] of rowsT) {
    const smap = smT.get(k) ?? [];
    const earn = smap.filter((u) => pages90.has(u)).length;
    console.log(`  ${k.slice(0, 28).padEnd(28)} ${pad(smap.length, 6)} ${pad(smap.length ? `${Math.round((100 * earn) / smap.length)}%` : "-", 6)} ${pad(a.aPages.size, 5)} ${pad(a.bPages.size, 5)} ${pad(f(a.aI / aDays), 7)} ${pad(f(a.bI / bDays), 7)} ${pad(f(a.aC / aDays, 1), 6)} ${pad(f(a.bC / bDays, 1), 6)} ${pad(a.aI ? f(a.aP / a.aI, 1) : "-", 5)} ${pad(a.bI ? f(a.bP / a.bI, 1) : "-", 5)}`);
  }
  const zeroTotal = sm.filter((u) => !pages90.has(u)).length;
  console.log(`  sitemap ${sm.length} URLs; ${zeroTotal} (${sm.length ? Math.round((100 * zeroTotal) / sm.length) : 0}%) earned NO impression in 90 days`);

  // 3. thin-page samples
  console.log(`  -- samples (visible text of an earning page / a zero page in the sitemap)`);
  for (const [k] of rowsT.slice(0, 8)) {
    const smap = smT.get(k) ?? [];
    if (smap.length < 5) continue;
    const earn = smap.find((u) => pages90.has(u));
    const zero = smap.find((u) => !pages90.has(u));
    const out: string[] = [];
    for (const u of [earn, zero]) {
      if (!u) { out.push("-"); continue; }
      const h = await fetchText(u);
      out.push(`${h ? chars(h) : "fetch failed"} ${u.replace(/^https?:\/\/[^/]+/, "").slice(0, 50)}`);
    }
    console.log(`  ${k.slice(0, 26).padEnd(26)} earn ${out[0]}  |  zero ${out[1]}`);
  }

  // 4. losers
  const qa = await qAll(property, ymd(aS), ymd(aE), ["query"], 50_000);
  const qb = await qAll(property, ymd(bS), ymd(bE), ["query"], 50_000);
  const Q = new Map<string, { a?: Row; b?: Row }>();
  for (const r of qa) Q.set(r.keys[0], { a: r });
  for (const r of qb) Q.set(r.keys[0], { ...(Q.get(r.keys[0]) ?? {}), b: r });
  const ql = [...Q.entries()]
    .filter(([q]) => !brand.test(q))
    .map(([q, v]) => ({ q, d: (v.b?.impressions ?? 0) / bDays - (v.a?.impressions ?? 0) / aDays, v }))
    .sort((x, y) => x.d - y.d);
  const show = (x: (typeof ql)[number]) =>
    `  ${x.q.slice(0, 44).padEnd(44)} imA/d ${pad(f((x.v.a?.impressions ?? 0) / aDays, 1), 6)} imB/d ${pad(f((x.v.b?.impressions ?? 0) / bDays, 1), 6)} posA ${pad(x.v.a ? f(x.v.a.position, 1) : "-", 5)} posB ${pad(x.v.b ? f(x.v.b.position, 1) : "-", 5)} clA ${pad(x.v.a?.clicks ?? 0, 4)} clB ${pad(x.v.b?.clicks ?? 0, 4)}`;
  console.log(`  -- non-brand queries that LOST most (impressions a day)`);
  ql.slice(0, 20).forEach((x) => console.log(show(x)));
  console.log(`  -- non-brand queries that GAINED most`);
  ql.slice(-8).reverse().forEach((x) => console.log(show(x)));
  // non-brand position on queries seen in both windows (mix-free)
  let wA = 0, wB = 0, iA = 0, iB = 0;
  for (const [q, v] of Q) {
    if (brand.test(q) || !v.a || !v.b) continue;
    const w = Math.min(v.a.impressions, v.b.impressions);
    wA += v.a.position * w; wB += v.b.position * w; iA += w; iB += w;
  }
  console.log(`  same-query non-brand position A ${iA ? f(wA / iA, 1) : "-"} -> B ${iB ? f(wB / iB, 1) : "-"} (${[...Q.values()].filter((v) => v.a && v.b).length} queries in both)`);
  console.log(`  -- pages that LOST most (impressions a day)`);
  [...P.entries()]
    .map(([p, a]) => ({ p, a, d: a.bI / bDays - a.aI / aDays }))
    .sort((x, y) => x.d - y.d)
    .slice(0, 15)
    .forEach(({ p, a }) => console.log(`  ${p.replace(/^https?:\/\/[^/]+/, "").slice(0, 52).padEnd(52)} imA/d ${pad(f(a.aI / aDays, 1), 6)} imB/d ${pad(f(a.bI / bDays, 1), 6)} posA ${pad(a.aI ? f(a.aP / a.aI, 1) : "-", 5)} posB ${pad(a.bI ? f(a.bP / a.bI, 1) : "-", 5)}`));

  // country split
  const ca = await qAll(property, ymd(aS), ymd(aE), ["country"], 300);
  const cb = await qAll(property, ymd(bS), ymd(bE), ["country"], 300);
  const C = new Map<string, [number, number, number, number]>();
  for (const r of ca) C.set(r.keys[0], [r.impressions / aDays, 0, r.clicks / aDays, 0]);
  for (const r of cb) { const v = C.get(r.keys[0]) ?? [0, 0, 0, 0]; v[1] = r.impressions / bDays; v[3] = r.clicks / bDays; C.set(r.keys[0], v); }
  console.log(`  -- countries (impr/d A -> B, clicks/d A -> B)`);
  [...C.entries()].sort((x, y) => y[1][0] + y[1][1] - (x[1][0] + x[1][1])).slice(0, 6).forEach(([c, v]) => console.log(`  ${c} ${f(v[0])} -> ${f(v[1])}   ${f(v[2], 1)} -> ${f(v[3], 1)}`));
}

async function main() {
  if (!process.env.GSC_SA_KEY) return console.log("GSC_SA_KEY is not set.");
  tok = await token();
  let props = (process.env.DIAG ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!props.length) {
    const sites = ((await (await fetch("https://www.googleapis.com/webmasters/v3/sites", { headers: { Authorization: `Bearer ${tok}` } })).json()) as { siteEntry?: { siteUrl: string }[] }).siteEntry ?? [];
    props = sites.map((s) => s.siteUrl).filter((s) => s.startsWith("sc-domain:")).sort();
  }
  for (const p of props) {
    try {
      await review(p);
    } catch (e) {
      console.log(`== ${p}: unavailable (${(e as Error).message})`);
    }
  }
}

main().catch((e) => {
  console.log(`failed: ${(e as Error).message}`);
  process.exit(1);
});
