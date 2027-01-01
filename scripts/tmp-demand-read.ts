// ONE-OFF, READ-ONLY (branch only, never merged): earnings and clicks per site for the ad line-up question. Output is encrypted.
import { createCipheriv, publicEncrypt, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { readStored } from "../src/lib/earnings/stored";
import { prisma } from "../src/lib/db";
const since = new Date(Date.now() - 62 * 86400_000).toISOString().slice(0, 10);
async function main() {
  const m = await readStored<any>(["tcgplayer", "ebay", "network-clicks", "top-clicks", "signals", "ad-stats"]);
  const src = (k: string) => { const s = m.get(k); return s && { fetchedAt: s.fetchedAt, through: s.reportedThrough, days: (s.days ?? []).filter((d: any) => d.day >= since), tags: (s.tags ?? []).filter((d: any) => d.day >= since), items: (s.items ?? []).filter((d: any) => d.day >= since) }; };
  const nc = m.get("network-clicks"), sg = m.get("signals");
  const out = { tcgplayer: src("tcgplayer"), ebay: src("ebay"), clicks: nc && { days: nc.days.filter((d: any) => d.day >= since), tags: nc.tags.filter((d: any) => d.day >= since) }, top: m.get("top-clicks"), weeks: sg?.weeks, adStats: m.get("ad-stats") };
  const key = randomBytes(32), iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(gzipSync(JSON.stringify(out))), c.final()]);
  const pem = readFileSync("scripts/tmp-demand-read.pub.pem", "utf8");
  writeFileSync("tmp-demand.enc.json", JSON.stringify({ k: publicEncrypt(pem, key).toString("base64"), iv: iv.toString("base64"), t: c.getAuthTag().toString("base64"), d: body.toString("base64") }));
  console.log("rows:", [...m.keys()].join(","));
}
main().finally(() => prisma.$disconnect());
