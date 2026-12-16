import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

// Stops the deal alert behind `t`. POST only: the email's link opens /alerts/deals/stop, which POSTs here, and
// mail clients' RFC 8058 one-click Unsubscribe POSTs here directly. Never on GET, so a link scanner prefetching
// the email cannot turn anyone's alert off.
export async function POST(req: Request) {
  const url = new URL(req.url);
  let token = url.searchParams.get("t") ?? "";
  if (!token) {
    const body = await req.json().catch(() => null);
    token = typeof body?.t === "string" ? body.t : "";
  }
  if (!token || token.length > 100) return NextResponse.json({ error: "Missing token." }, { status: 400 });
  const { count } = await prisma.dealAlert.updateMany({ where: { unsubToken: token }, data: { active: false } });
  return NextResponse.json({ ok: true, stopped: count });
}
