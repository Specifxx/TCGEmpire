import { createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";
const p = new PrismaClient() as any;
const sha = (s: string) => createHash("sha256").update(s.trim().toLowerCase()).digest("hex");
(async () => {
  const rows = await p.announcementOptOut.findMany({ select: { id: true, email: true, optedOutAt: true } });
  const ids = rows.filter((r: any) => sha(r.email) === process.env.ERASE_EMAIL_SHA256 && !r.optedOutAt).map((r: any) => r.id);
  const r = await p.announcementOptOut.deleteMany({ where: { id: { in: ids } } });
  console.log("deleted send-token rows:", r.count);
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => p.$disconnect());
