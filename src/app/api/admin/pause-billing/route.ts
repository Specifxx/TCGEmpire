import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { stripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";

// Admin-only: skip a member's Stripe charges until a date (owner, 2026-12-13: a member annoyed by a pop-up ad test got
// "2 months of free Premium"; a grant alone would not stop the plan renewing). Pairs with /api/admin/grant-premium, which
// covers the access; this voids the invoices Stripe raises before `resumesAt` (pause_collection behavior "void"), so the
// subscription stays active (entitled) and simply bills again from that date. Same dual gate as grant-premium.
const MAX_DAYS = 400; // a typo guard

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const token = process.env.ADMIN_TOKEN;
  const keyOk = !!token && body?.key === token;
  const me = await getCurrentUser();
  if (!(keyOk || me?.isAdmin)) {
    return NextResponse.json({ error: "Not authorised" }, { status: 404 });
  }
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const resumesAt = Date.parse(typeof body?.resumesAt === "string" ? body.resumesAt : "");
  if (!email) return NextResponse.json({ error: "Missing email" }, { status: 400 });
  if (!Number.isFinite(resumesAt) || resumesAt <= Date.now() || resumesAt > Date.now() + MAX_DAYS * 86_400_000) {
    return NextResponse.json({ error: `resumesAt must be an ISO time within ${MAX_DAYS} days` }, { status: 400 });
  }
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { email: true, stripeCustomerId: true },
  });
  if (!user) return NextResponse.json({ error: "No account with that email" }, { status: 404 });
  if (!user.stripeCustomerId) return NextResponse.json({ ok: true, email: user.email, paused: [], note: "No Stripe customer: nothing bills" });

  const subs = await stripe().subscriptions.list({ customer: user.stripeCustomerId, status: "all", limit: 10 });
  const live = subs.data.filter((s) => s.status === "active" || s.status === "trialing" || s.status === "past_due");
  const resumes_at = Math.floor(resumesAt / 1000);
  const paused: string[] = [];
  for (const s of live) {
    await stripe().subscriptions.update(s.id, {
      pause_collection: { behavior: "void", resumes_at },
      metadata: { billingPausedAt: new Date().toISOString(), billingPausedBy: me?.email ?? "ADMIN_TOKEN" },
    });
    paused.push(s.id);
  }
  console.log(`admin pause-billing: ${user.email} ${paused.length} subscription(s) until ${new Date(resumesAt).toISOString()} by ${me?.email ?? "ADMIN_TOKEN"}`);
  return NextResponse.json({ ok: true, email: user.email, paused: paused.length, resumesAt: new Date(resumesAt).toISOString() });
}
