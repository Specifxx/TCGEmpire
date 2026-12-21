/**
 * One-off erasure of one person's account and personal data (a GDPR/Privacy Act deletion request).
 * The person is identified by the SHA-256 of their lower-cased email (ERASE_EMAIL_SHA256), so the address
 * never lands in this public repo, its workflow inputs or its logs. Output is counts only.
 *
 * Walks every Prisma model: rows whose email-like column hashes to the target, rows whose userId is the
 * account's id, then the User row itself (the rest cascades). DRY=1 (default) only counts.
 * Kept by law (not touched): Stripe's own records and marketplace orders, which this walk does not reach.
 */
import { createHash } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";

const sha = (s: string) => createHash("sha256").update(s.trim().toLowerCase()).digest("hex");
const TARGET = (process.env.ERASE_EMAIL_SHA256 || "").toLowerCase();
const DRY = process.env.DRY !== "0";
const prisma = new PrismaClient() as any;

async function main() {
  if (!/^[0-9a-f]{64}$/.test(TARGET)) throw new Error("ERASE_EMAIL_SHA256 missing");
  const models = Prisma.dmmf.datamodel.models;
  const emailCols = (m: (typeof models)[number]) =>
    m.fields.filter((f) => f.kind === "scalar" && f.type === "String" && !f.isList && /email$/i.test(f.name)).map((f) => f.name);
  const lower = (n: string) => n[0].toLowerCase() + n.slice(1);
  const log: string[] = [];

  // 1. The account.
  const users: { id: string; email: string }[] = await prisma.user.findMany({ select: { id: true, email: true } });
  const hit = users.filter((u) => sha(u.email) === TARGET);
  const ids = hit.map((u) => u.id);
  const emails = new Set<string>(hit.map((u) => u.email));
  log.push(`users scanned ${users.length}, accounts found ${hit.length}`);
  if (hit.length) {
    const u = await prisma.user.findFirst({ where: { id: { in: ids } }, select: { premiumUntil: true, stripeCustomerId: true, avatarImage: true, avatarUrl: true, createdAt: true, lastLoginAt: true, signupSource: true } }).catch(() => null);
    if (u) log.push(`account: created ${u.createdAt?.toISOString().slice(0, 10)}, last login ${u.lastLoginAt?.toISOString().slice(0, 10) ?? "never"}, signupSource ${u.signupSource ?? "?"}, premium ${u.premiumUntil ? "yes" : "no"}, stripe ${u.stripeCustomerId ? "yes" : "no"}, own photo ${u.avatarImage ? "yes" : "no"}, avatarUrl ${u.avatarUrl ? "yes" : "no"}`);
  }

  // 2. Every email-like column: find the stored spellings that hash to the target.
  const plan: { model: string; where: any; label: string }[] = [];
  for (const m of models) {
    if (m.name === "User" || m.name === "AnnouncementOptOut") continue; // the opt-out list is kept on purpose: it is what stops us mailing them again
    for (const col of emailCols(m)) {
      let rows: any[] = [];
      try { rows = await prisma[lower(m.name)].findMany({ select: { [col]: true } }); } catch (e: any) { log.push(`skip ${m.name}.${col}: ${String(e.message).split("\n").pop()}`); continue; }
      const found = [...new Set(rows.map((r) => r[col]).filter((v) => typeof v === "string" && sha(v) === TARGET))] as string[];
      found.forEach((v) => emails.add(v));
      if (found.length) plan.push({ model: m.name, where: { [col]: { in: found } }, label: `${m.name}.${col}` });
    }
    if (ids.length && m.fields.some((f) => f.name === "userId" && f.kind === "scalar")) {
      plan.push({ model: m.name, where: { userId: { in: ids } }, label: `${m.name}.userId` });
    }
  }

  // 3. Count (and delete).
  let total = 0;
  for (const p of plan) {
    const n = await prisma[lower(p.model)].count({ where: p.where }).catch(() => -1);
    if (n > 0) {
      log.push(`${DRY ? "would delete" : "deleting"} ${n} x ${p.label}`);
      total += n;
    }
  }
  if (!DRY) {
    for (let pass = 0; pass < 3; pass++) {
      for (const p of plan) { try { await prisma[lower(p.model)].deleteMany({ where: p.where }); } catch (e: any) { if (pass === 2) log.push(`FAILED ${p.label}: ${String(e.message).split("\n").pop()}`); } }
    }
    if (ids.length) { try { const r = await prisma.user.deleteMany({ where: { id: { in: ids } } }); log.push(`deleted ${r.count} User row(s)`); } catch (e: any) { log.push(`FAILED User: ${String(e.message).split("\n").pop()}`); } }
  } else if (ids.length) log.push(`would delete ${ids.length} User row(s)`);

  // 4. Verify nothing remains.
  let left = 0;
  for (const p of plan) left += Math.max(0, await prisma[lower(p.model)].count({ where: p.where }).catch(() => 0));
  if (ids.length) left += await prisma.user.count({ where: { id: { in: ids } } });
  log.push(`${DRY ? "DRY RUN" : "DONE"}: ${total} related row(s) matched, ${DRY ? "nothing deleted" : `${left} row(s) remain`}`);
  console.log(log.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) require("node:fs").appendFileSync(process.env.GITHUB_STEP_SUMMARY, "```\n" + log.join("\n") + "\n```\n");
  if (!DRY && left) process.exitCode = 1;
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
