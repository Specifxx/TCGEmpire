import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { setMonthly } from "@/lib/marketing-pace";

// The form on /announcements/how-often. No sign-in: holding the unguessable token from the email is the permission, as for the
// opt-out beside it, and all it can do is slow our mail down or back to weekly.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const token = form?.get("token");
  const every = form?.get("every");
  if (typeof token !== "string" || !token || (every !== "month" && every !== "week")) return NextResponse.json({ ok: false, error: "Missing token" }, { status: 400 });
  const row = await prisma.announcementOptOut.findUnique({ where: { token }, select: { email: true } });
  if (!row) return NextResponse.json({ ok: false, error: "Unknown or expired link" }, { status: 400 });
  await setMonthly(prisma, row.email, every === "month");
  return NextResponse.redirect(new URL(`/announcements/how-often?token=${encodeURIComponent(token)}&saved=1`, req.url), 303);
}
