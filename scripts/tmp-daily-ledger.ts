// One-off (removed after its run): prints the day-by-day ledger encrypted to a one-off key.
// PUBLIC LOG: prints only source names and statuses, never an amount.
import { createCipheriv, publicEncrypt, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadEarnings } from "../src/lib/earnings/sources";
import { loadCosts } from "../src/lib/earnings/costs";
import { dayIn, toDisplay } from "../src/lib/earnings/core";
import { dailyLedger, dailyLedgerText } from "../src/lib/earnings/daily-ledger";

async function main() {
  const today = dayIn(Date.now());
  const sources = await loadEarnings(false);
  const { prisma } = await import("../src/lib/db");
  const { readStored } = await import("../src/lib/earnings/stored");
  const costs = await loadCosts(false);
  const v = (await readStored<(typeof costs)[number]>(["cost:vercel"])).get("cost:vercel");
  const all = [...(v ? [v] : []), ...costs.filter((c) => c.key !== "vercel")];
  console.log(sources.map((s) => `${s.key}:${s.status}`).join(" "), `vercel:${v?.status ?? "missing"}`, `entries:${costs.length - 2}`);
  const rows = dailyLedger(sources, all, today, 45);
  const by = sources.map((s) => `${s.key}: ${rows.slice(-14).map((r) => `${r.day.slice(8)}=${Math.round(s.days.filter((d) => d.day === r.day).reduce((t, d) => t + toDisplay(d.cents, d.currency, "AUD"), 0)) / 100}`).join(" ")}`);
  const live = all.filter((c) => c.entry).map((c) => `${c.entry!.label} | ${c.entry!.recurrence} | ${c.entry!.currency} ${c.entry!.amountCents / 100} | from ${c.entry!.startDay} to ${c.entry!.endDay ?? "-"} | counted ${c.days.filter((d) => d.day >= rows[0].day).length}`);
  const text = [dailyLedgerText(rows), "BY SOURCE, last 14 days", ...by, "ENTRIES", ...live].join("\n");
  const k = randomBytes(32), iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  const wrapped = publicEncrypt({ key: readFileSync("scripts/tmp-pub.pem"), oaepHash: "sha256" }, k);
  console.log("SEALED " + [wrapped, iv, c.getAuthTag(), body].map((x) => x.toString("base64")).join("."));
  await prisma.$disconnect();
}
main().catch((e) => { console.error((e as Error).name); process.exit(1); });
