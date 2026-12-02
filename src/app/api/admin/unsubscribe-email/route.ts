import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { normalizeEmail, unsubscribeEverywhere } from "@/lib/email-preferences";

export const dynamic = "force-dynamic";

// Admin-only: take an address off every list (price alerts, news and offers, the weekly digest, the newsletter, release alerts and
// the sister sites' alerts) for a reader who asked by email. Keeps their account and watchlist; sends nothing. Same dual gate as the
// other admin mutations (logged-in admin OR ADMIN_TOKEN via body.key); 404 otherwise.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const token = process.env.ADMIN_TOKEN;
  const keyOk = !!token && token.length >= 32 && body?.key === token;
  const me = await getCurrentUser();
  if (!(keyOk || me?.isAdmin)) return NextResponse.json({ error: "Not authorised" }, { status: 404 });
  const email = normalizeEmail(body?.email);
  if (!email) return NextResponse.json({ error: "Enter the address to unsubscribe" }, { status: 400 });
  const r = await unsubscribeEverywhere(email, "admin");
  console.log(`admin unsubscribe-email: ${r.email} by ${me?.email ?? "ADMIN_TOKEN"} — newsletter ${r.newsletterRemoved}, release alerts ${r.releaseAlertsRemoved}, sister alerts ${r.sisterAlertsRemoved}`);
  return NextResponse.json({ ok: true, ...r });
}
