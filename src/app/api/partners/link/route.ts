import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { rotateToken } from "@/lib/partners/server";
import { sendPartnerNewLink } from "@/lib/partners/email";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

// "Lost your link?": emails a fresh dashboard link to a partner's own address. Always the same answer,
// so it never says whether an address is a partner.
export async function POST(req: Request) {
  const ok = NextResponse.json({ ok: true });
  if (!rateLimit(`partner-link:${clientIp(req)}`, 3, 60 * 60 * 1000).ok) return ok;
  const body = (await req.json().catch(() => null)) as { email?: string } | null;
  const email = String(body?.email ?? "").trim().toLowerCase().slice(0, 200);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return ok;
  const rows = await prisma.partner.findMany({ where: { email, status: { not: "suspended" } }, select: { id: true, code: true }, take: 3 });
  for (const r of rows) {
    const token = await rotateToken(r.id);
    await sendPartnerNewLink(email, r.code, `${SITE_URL}/partners/dashboard?t=${token}`).catch(() => false);
  }
  return ok;
}
