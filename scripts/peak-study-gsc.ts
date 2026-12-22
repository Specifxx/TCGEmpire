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
const WIN: [string, string, string, number][] = [["A", "2026-09-28", "2026-11-08", 42], ["B", "2026-11-16", "2026-11-30", 15], ["C", "2026-12-07", "2026-12-20", 14]];
async function main() {
  tok = await token();
  for (const [s, p] of SITES) {
    try {
      const days = await q(p, "2026-09-28", "2026-12-21", ["date"]);
      console.log(`G ${s} day ${JSON.stringify(days.map((d) => [d.keys[0].slice(5), d.clicks, d.impressions, r1(d.position)]))}`);
      const pages: Record<string, Map<string, Row>> = {}, qs: Record<string, Map<string, Row>> = {};
      for (const [w, a, b] of WIN) {
        pages[w] = new Map((await q(p, a, b, ["page"])).map((r) => [path(r.keys[0]), r]));
        qs[w] = new Map((await q(p, a, b, ["query"], 10000)).map((r) => [r.keys[0], r]));
      }
      const perDay = (m: Map<string, Row>, k: string, n: number) => (m.get(k)?.clicks ?? 0) / n;
      for (const [name, set] of [["page", pages], ["query", qs]] as const) {
        const keys = new Set([...set.A.keys(), ...set.C.keys()]);
        const diff = [...keys].map((k) => [k, perDay(set.C, k, 14) - perDay(set.A, k, 42)] as const).sort((x, y) => x[1] - y[1]);
        const show = (k: string) => [k.slice(0, 80), r1(perDay(set.A, k, 42) * 7), r1(perDay(set.B, k, 15) * 7), r1(perDay(set.C, k, 14) * 7), set.A.get(k) ? r1(set.A.get(k)!.position) : null, set.C.get(k) ? r1(set.C.get(k)!.position) : null, r1(((set.C.get(k)?.impressions ?? 0) / 14) * 7)];
        console.log(`G ${s} ${name}-lost ${JSON.stringify(diff.slice(0, 22).map((d) => show(d[0])))}`);
        console.log(`G ${s} ${name}-gain ${JSON.stringify(diff.slice(-22).reverse().map((d) => show(d[0])))}`);
        console.log(`G ${s} ${name}-peak ${JSON.stringify([...set.A.values()].sort((x, y) => y.clicks - x.clicks).slice(0, 22).map((r) => show(name === "page" ? path(r.keys[0]) : r.keys[0])))}`);
      }
      const near = [...qs.C.values()].filter((r) => r.position >= 3 && r.position <= 20 && r.impressions >= 15).sort((x, y) => y.impressions - x.impressions).slice(0, 60);
      console.log(`G ${s} near ${JSON.stringify(near.map((r) => [r.keys[0].slice(0, 70), r.clicks, r.impressions, r1(r.position)]))}`);
      const ctry = await q(p, "2026-12-07", "2026-12-20", ["country"], 12);
      console.log(`G ${s} country ${JSON.stringify(ctry.map((r) => [r.keys[0], r.clicks, r.impressions]))}`);
    } catch (e) { console.log(`GERR ${s} ${String(e).slice(0, 160)}`); }
  }
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
