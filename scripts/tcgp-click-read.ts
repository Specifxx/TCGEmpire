// Read-only (20 Dec 2026, TCGplayer click drop): network-reported Impact clicks from the stored earnings row, by day and tag.
import { PrismaClient } from "@prisma/client";
import { unpackStored } from "../src/lib/earnings/stored";
const prisma = new PrismaClient();
type Day = { day: string; network: string; clicks: number; orders: number; tag?: string };
async function main() {
  const rows = await prisma.$queryRawUnsafe<{ key: string; json: unknown; updatedAt: Date }[]>(`SELECT key, json, "updatedAt" FROM "OpsSnapshot" WHERE key LIKE 'earnings:network%'`);
  for (const r of rows) {
    const v = unpackStored<any>(r.json);
    const val = v?.value ?? v;
    console.log(`\n#### ${r.key} updated ${r.updatedAt.toISOString()} fetchedAt ${val?.fetchedAt ? new Date(val.fetchedAt).toISOString() : "?"} status ${val?.status} ${JSON.stringify(val?.reads ?? []).slice(0, 400)}`);
    const days: Day[] = val?.days ?? [];
    for (const net of ["tcgplayer", "ebay"]) {
      console.log(`-- ${net} by day`);
      for (const d of days.filter((x) => x.network === net).sort((a, b) => a.day.localeCompare(b.day)).slice(-40)) console.log(`${d.day} clicks ${String(d.clicks).padStart(7)} orders ${d.orders}`);
    }
    const tags: Day[] = (val?.tags ?? []).filter((x: Day) => x.network === "tcgplayer");
    const dayList = [...new Set(tags.map((t) => t.day))].sort().slice(-12);
    const byTag = new Map<string, number[]>();
    for (const t of tags) { const i = dayList.indexOf(t.day); if (i < 0) continue; const k = t.tag || "(none)"; if (!byTag.has(k)) byTag.set(k, Array(dayList.length).fill(0)); byTag.get(k)![i] += t.clicks; }
    console.log(`-- tcgplayer by tag   ${dayList.map((d) => d.slice(5)).join("  ")}`);
    for (const [k, a] of [...byTag.entries()].sort((x, y) => y[1].reduce((p, q) => p + q, 0) - x[1].reduce((p, q) => p + q, 0)).slice(0, 60)) console.log(`${k.slice(0, 40).padEnd(40)}${a.map((n) => String(n).padStart(7)).join("")}`);
  }
}
main().catch((e) => { console.error(String(e).slice(0, 300)); process.exit(1); }).finally(() => prisma.$disconnect());
