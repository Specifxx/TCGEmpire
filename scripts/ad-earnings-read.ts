// Read-only (20 Dec 2026, "do non-row ads earn?"): copies the stored earnings rows (tags, network clicks, placements) and a
// 14-day Vercel read of pop-up/bubble events, ENCRYPTED to a one-off key held by the thread that asked. Nothing readable
// reaches the public log or artifact. Writes nothing to the database.
import { constants, createCipheriv, publicEncrypt, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { prisma } from "../src/lib/db";
import { unpackStored } from "../src/lib/earnings/stored";

const PUB = process.env.READ_PUBKEY!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function vercel() {
  const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
  if (!token || !team) return { err: "no vercel" };
  const get = async (path: string, teamId: string, tries = 5): Promise<any> => {
    const r = await fetch(`https://api.vercel.com${path}&teamId=${teamId}`, { headers: { authorization: `Bearer ${token}` } });
    if ((r.status === 429 || r.status >= 500) && tries > 0) { await sleep(r.status === 429 ? 20000 : 4000); return get(path, teamId, tries - 1); }
    if (!r.ok) throw new Error(`${r.status}`);
    return r.json();
  };
  const teams = [team];
  try { const t: any = await fetch("https://api.vercel.com/v2/teams?limit=50", { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json()); for (const x of t.teams ?? []) if (!teams.includes(x.id)) teams.push(x.id); } catch {}
  const projects: any[] = [];
  for (const id of teams) { try { for (const p of (await get("/v9/projects?limit=100", id)).projects ?? []) projects.push({ ...p, teamId: id }); } catch {} }
  const until = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const since = new Date(until.getTime() - 14 * 864e5);
  const out: Record<string, any> = { since: since.toISOString(), until: until.toISOString() };
  const ONLY = /^(dexcompare|riftcompare|tcgempire|mtgcompare|tcgprices|tcgcompare|opcompare|gundamcompare|lorcanacompare|cyberpunkcompare|scentcompare|brickcompare|compareempire.*|camcompare|kaeyoung)$/;
  const q = async (p: any, by: string, filter: string) => {
    const j = await get(`/v1/query/web-analytics/events/aggregate?projectId=${p.id}&environment=production&since=${since.toISOString()}&until=${until.toISOString()}&by=${encodeURIComponent(by)}&limit=200&filter=${encodeURIComponent(filter)}`, p.teamId).catch((e: Error) => ({ err: e.message }));
    await sleep(150);
    return j;
  };
  for (const p of projects.filter((x) => ONLY.test(x.name))) {
    const s: Record<string, any> = {};
    s.names = await get(`/v1/query/web-analytics/events/aggregate?projectId=${p.id}&environment=production&since=${since.toISOString()}&until=${until.toISOString()}&by=eventName&limit=200`, p.teamId).catch((e: Error) => ({ err: e.message }));
    for (const k of ["placement", "surface", "source", "retailer"]) s[`buy_${k}`] = await q(p, `eventData/${k}`, "eventName eq 'buy_click'");
    for (const ev of ["takeover", "bubble", "op_ads", "ad_seen"]) s[`${ev}_k`] = await q(p, "eventData/k", `eventName eq '${ev}'`);
    s.takeover_v = await q(p, "eventData/v", "eventName eq 'takeover'");
    out[p.name] = s;
  }
  return out;
}

async function main() {
  const rows = await prisma.opsSnapshot.findMany({ where: { key: { startsWith: "earnings:" } }, select: { key: true, updatedAt: true } });
  console.log("stored keys:", rows.map((r) => r.key).join(", "));
  const want = rows.map((r) => r.key).filter((k) => /^earnings:(ebay|tcgplayer|adsense|goaffpro|network-clicks|placements|amazon.*|product-clicks|top-clicks)$/.test(k));
  const data: Record<string, unknown> = {};
  for (const k of want) {
    const r = await prisma.opsSnapshot.findUnique({ where: { key: k }, select: { json: true, updatedAt: true } });
    if (r) data[k] = { updatedAt: r.updatedAt, value: unpackStored(r.json) };
  }
  data.vercel = process.env.SKIP_VERCEL ? { skipped: true } : await vercel();
  const plain = Buffer.from(JSON.stringify(data));
  const key = randomBytes(32), iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  const wrapped = publicEncrypt({ key: PUB, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, key);
  writeFileSync("ad-read.enc.json", JSON.stringify({ k: wrapped.toString("base64"), iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), b: body.toString("base64") }));
  console.log(`encrypted ${plain.length} bytes`);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(String(e).slice(0, 200)); process.exit(1); });
