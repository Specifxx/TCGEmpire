// Read-only (21 Dec 2026): is the stored analytics copy filled? Counts and times only (public repo). Never merged.
import { readStored } from "../src/lib/earnings/stored";
import { prisma } from "../src/lib/db";
type P = { status: string; readAt?: number; daily: unknown[] };
(async () => {
  const rows = await readStored<any>(["web-analytics", "vercel-wa-state", "wa-cron-last"]);
  const a = rows.get("web-analytics") as { fetchedAt: number; projects: P[] } | undefined;
  console.log("web-analytics:", a ? `fetchedAt ${new Date(a.fetchedAt).toISOString()}, projects ${a.projects.length}, ok ${a.projects.filter((p) => p.status === "ok").length}, no-analytics ${a.projects.filter((p) => p.status === "no-analytics").length}, error ${a.projects.filter((p) => p.status === "error").length}` : "MISSING");
  const s = rows.get("vercel-wa-state");
  console.log("breaker:", s ? `blockedUntil ${s.blockedUntil} last429 ${s.last429At}` : "never tripped");
  const l = rows.get("wa-cron-last") ?? {};
  console.log("cron last:", Object.entries(l).map(([k, v]) => `${k} ${new Date(v as number).toISOString()}`).join(", ") || "none");
  const c = await prisma.counter.findMany({ where: { key: { startsWith: "vercel-wa:" } }, select: { key: true, value: true } });
  console.log("hourly counts:", c.map((x) => `${x.key.slice(10)}=${x.value}`).join(" "));
  await prisma.$disconnect();

})().catch((e) => { console.error("verify failed:", (e as Error).message); process.exit(1); });
