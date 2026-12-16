import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isPremium } from "@/lib/premium";
import { COUNTRIES } from "@/lib/country";
import { parseDealAlertInput } from "@/lib/deal-alerts";

// A member's one saved deal alert (lib/deal-alerts.ts). GET reads it, POST saves it (Premium only: anyone else
// gets 402 code "premium" and the form opens the upgrade dialog), DELETE turns it off. Per-user, uncached.
export const dynamic = "force-dynamic";

const MARKETS = Object.keys(COUNTRIES);
const noStore = { "Cache-Control": "private, no-store" };

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ signedIn: false, premium: false, alert: null }, { headers: noStore });
  const alert = await prisma.dealAlert.findUnique({
    where: { userId: user.id },
    select: { market: true, minPct: true, maxCents: true, active: true, lastSentAt: true },
  });
  return NextResponse.json({ signedIn: true, premium: isPremium(user), alert: alert?.active ? alert : null }, { headers: noStore });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first.", code: "signin" }, { status: 401 });
  if (!isPremium(user)) return NextResponse.json({ error: "Deal alerts are a Premium feature.", code: "premium" }, { status: 402 });
  const parsed = parseDealAlertInput(await req.json().catch(() => null), MARKETS);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { market, minPct, maxCents } = parsed.value;
  const alert = await prisma.dealAlert.upsert({
    where: { userId: user.id },
    update: { market, minPct, maxCents, active: true },
    create: { userId: user.id, market, minPct, maxCents, unsubToken: randomBytes(18).toString("base64url") },
    select: { market: true, minPct: true, maxCents: true, active: true, lastSentAt: true },
  });
  return NextResponse.json({ ok: true, alert }, { headers: noStore });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  await prisma.dealAlert.updateMany({ where: { userId: user.id }, data: { active: false } });
  return NextResponse.json({ ok: true }, { headers: noStore });
}
