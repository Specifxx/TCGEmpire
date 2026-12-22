// PEAK STUDY SEARCH CONSOLE READ (read-only, branch only, never merged): Google clicks by week, page and search, Oct vs now.
import { createSign } from "node:crypto";
const SITES: [string, string][] = [
  ["rc", "https://riftcompare.com/"], ["dex", "sc-domain:dexcompare.app"], ["dexio", "sc-domain:dexcompare.io"], ["mtg", "sc-domain:mtgcompare.app"],
  ["oc", "sc-domain:opcompare.app"], ["tcgprices", "sc-domain:tcgprices.app"], ["lorcana", "sc-domain:lorcanacompare.com"], ["gundam", "sc-domain:gundamcompare.com"],
];
type Row = { keys: string[]; clicks: number; impressions: number; position: number };
let tok = "";
async function token(): Promise<string> {
  const sa = JSON.parse(process.env.GSC_SA_KEY ?? "") as { client_email: string; private_key: string };
  const b64 = (b: string | Buffer) => Buffer.from(b).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const h = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const c = b64(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const s = createSign("RSA-SHA256");
  s.update(`${h}.${c}`);
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${h}.${c}.${b64(s.sign(sa.private_key))}` }) });
  const t = ((await r.json()) as { access_token?: string }).access_token;
  if (!t) throw new Error(`token request failed (${r.status})`);
  return t;
}
async function q(property: string, startDate: string, endDate: string, dimensions: string[], rowLimit = 5000): Promise<Row[]> {
  const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`, {
    method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" }, body: JSON.stringify({ startDate, endDate, dimensions, rowLimit, dataState: "all" }),
  });
  if (!r.ok) throw new Error(`searchAnalytics ${r.status}`);
  return ((await r.json()) as { rows?: Row[] }).rows ?? [];
}
const r1 = (x: number) => Math.round(x * 10) / 10;
const path = (u: string) => u.replace(/^https?:\/\/[^/]+/, "") || "/";
async function inspect(site: string, url: string) {
  const r = await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" }, body: JSON.stringify({ inspectionUrl: url, siteUrl: site }) });
  const j = (await r.json()) as { inspectionResult?: { indexStatusResult?: Record<string, unknown> }; error?: { message?: string } };
  const i = j.inspectionResult?.indexStatusResult ?? {};
  return [url.replace(/^https?:\/\//, ""), i.verdict ?? j.error?.message?.slice(0, 80), i.coverageState, i.robotsTxtState, i.indexingState, i.pageFetchState, String(i.lastCrawlTime ?? "").slice(0, 10), i.googleCanonical, i.crawledAs];
}
async function main() {
  tok = await token();
  const lor = await q("sc-domain:lorcanacompare.com", "2026-12-14", "2026-12-20", ["query", "country"], 40);
  console.log(`G lorcana qc ${JSON.stringify(lor.map((r) => [r.keys[0].slice(0, 50), r.keys[1], r.clicks, r.impressions, r1(r.position)]))}`);
  const lorp = await q("sc-domain:lorcanacompare.com", "2026-12-14", "2026-12-20", ["page", "country", "device"], 15);
  console.log(`G lorcana pc ${JSON.stringify(lorp.map((r) => [path(r.keys[0]), r.keys[1], r.keys[2], r.clicks, r.impressions]))}`);
  for (const [s, p] of SITES.filter((x) => ["rc", "dexio", "mtg"].includes(x[0]))) {
    const all = await q(p, "2026-11-23", "2026-12-20", ["query"], 5000);
    console.log(`G ${s} allq ${JSON.stringify(all.sort((a, b) => b.impressions - a.impressions).slice(0, 150).map((r) => [r.keys[0].slice(0, 60), r.clicks, r.impressions, r1(r.position)]))}`);
    const pg = await q(p, "2026-12-07", "2026-12-20", ["page"], 5000);
    console.log(`G ${s} pages ${JSON.stringify(pg.sort((a, b) => b.impressions - a.impressions).slice(0, 70).map((r) => [path(r.keys[0]).slice(0, 90), r.clicks, r.impressions, r1(r.position)]))}`);
  }
  const leg = await q("https://riftcompare.com/", "2026-11-16", "2026-12-20", ["date", "page"], 25000);
  const m = new Map<string, [number, number, number]>();
  for (const r of leg) if (/legacy/.test(r.keys[1])) { const k = r.keys[0].slice(5); const v = m.get(k) ?? [0, 0, 0]; m.set(k, [v[0] + r.clicks, v[1] + r.impressions, v[2] + r.position * r.impressions]); }
  console.log(`G rc legacyday ${JSON.stringify([...m].sort().map(([k, v]) => [k, v[0], v[1], r1(v[2] / Math.max(1, v[1]))]))}`);
  const INS: [string, string[]][] = [
    ["sc-domain:opcompare.app", ["https://opcompare.app/", "https://opcompare.app/us", "https://opcompare.app/sealed", "https://opcompare.app/price-guide", "https://opcompare.app/guides/op18-green-luffy-leader-deck-guide", "https://opcompare.app/sets/op18-the-dominance-of-god", "https://opcompare.app/sealed/op18-booster-box", "https://opcompare.app/leaders", "https://opcompare.app/tools/box-ev"]],
    ["sc-domain:tcgprices.app", ["https://tcgprices.app/", "https://tcgprices.app/games/pokemon", "https://tcgprices.app/games/yugioh", "https://tcgprices.app/blog", "https://tcgprices.app/sets/reunion-diva", "https://tcgprices.app/sealed/booster-box", "https://tcgprices.app/restocks"]],
    ["sc-domain:dexcompare.io", ["https://dexcompare.io/", "https://dexcompare.io/us", "https://dexcompare.io/us/sets/delta-reign", "https://dexcompare.io/us/p/delta-reign-booster-box", "https://dexcompare.io/us/preorders/flowing-fists", "https://dexcompare.io/us/sealed", "https://dexcompare.io/us/type/booster-boxes", "https://dexcompare.io/us/sets/flowing-fists", "https://dexcompare.io/us/in-stock-at-msrp"]],
    ["https://riftcompare.com/", ["https://riftcompare.com/", "https://riftcompare.com/sets/legacy", "https://riftcompare.com/sets/legacy/gallery", "https://riftcompare.com/legacy-preorders", "https://riftcompare.com/blog/riftbound-legacy-spoilers-set-6", "https://riftcompare.com/sealed"]],
    ["sc-domain:mtgcompare.app", ["https://mtgcompare.app/us", "https://mtgcompare.app/us/cheapest-packs", "https://mtgcompare.app/us/type/play-booster-boxes", "https://mtgcompare.app/us/preorders/nauctis-the-sunken-realm"]],
  ];
  for (const [site, urls] of INS) for (const u of urls) console.log(`I ${JSON.stringify(await inspect(site, u))}`);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
