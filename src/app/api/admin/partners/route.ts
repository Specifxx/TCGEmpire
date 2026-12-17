import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

// /admin/partners actions. Same gate as every admin mutation: a signed-in admin, or ADMIN_TOKEN.
//   { action: "status", id, status: active|review|suspended, note? }
//   { action: "paid", payoutId, reference }   marks a payout paid and books it under Costs ("Creators")
//   { action: "reject", payoutId }
async function allowed(body: Record<string, unknown> | null): Promise<boolean> {
  const token = process.env.ADMIN_TOKEN;
  if (token && body?.key === token) return true;
  return !!(await getCurrentUser())?.isAdmin;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!(await allowed(body))) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const action = String(body?.action ?? "");
  if (action === "status") {
    const status = String(body?.status ?? "");
    if (!["active", "review", "suspended"].includes(status)) return NextResponse.json({ error: "Bad status" }, { status: 400 });
    const note = typeof body?.note === "string" ? body.note.trim().slice(0, 300) || null : undefined;
    await prisma.partner.update({ where: { id: String(body?.id ?? "") }, data: { status, ...(note !== undefined ? { note } : {}) } });
    return NextResponse.json({ ok: true });
  }
  if (action === "paid" || action === "reject") {
    const payout = await prisma.partnerPayout.findUnique({ where: { id: String(body?.payoutId ?? "") }, select: { id: true, status: true, amountCents: true, currency: true, partner: { select: { code: true } } } });
    if (!payout || payout.status !== "requested") return NextResponse.json({ error: "Not an open request" }, { status: 400 });
    if (action === "reject") {
      await prisma.partnerPayout.update({ where: { id: payout.id }, data: { status: "rejected" } });
      return NextResponse.json({ ok: true });
    }
    const reference = String(body?.reference ?? "").trim().slice(0, 120);
    if (!reference) return NextResponse.json({ error: "Enter the PayPal or Wise reference" }, { status: 400 });
    const day = new Date().toISOString().slice(0, 10);
    await prisma.$transaction([
      prisma.partnerPayout.update({ where: { id: payout.id }, data: { status: "paid", paidAt: new Date(), reference } }),
      prisma.manualCost.create({ data: { label: `Partner payout [${payout.partner.code}]`, category: "Creators", amountCents: payout.amountCents, currency: payout.currency, startDay: day, recurrence: "once", endDay: null, note: reference } }),
    ]);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
