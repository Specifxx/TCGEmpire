import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { partnerByToken } from "@/lib/partners/server";

export const dynamic = "force-dynamic";

// A partner updates their payout details or site from their dashboard.
const schema = z.object({
  token: z.string().max(80),
  payoutMethod: z.enum(["paypal", "wise"]),
  payoutEmail: z.string().trim().toLowerCase().email().max(200),
  siteUrl: z.string().trim().url().max(300).refine((u) => /^https?:\/\//i.test(u)),
});

export async function POST(req: Request) {
  if (!rateLimit(`partner-details:${clientIp(req)}`, 10, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Please check the details." }, { status: 400 });
  const p = await partnerByToken(parsed.data.token);
  if (!p) return NextResponse.json({ error: "This link has expired." }, { status: 401 });
  await prisma.partner.update({ where: { id: p.id }, data: { payoutMethod: parsed.data.payoutMethod, payoutEmail: parsed.data.payoutEmail, siteUrl: parsed.data.siteUrl } });
  return NextResponse.json({ ok: true });
}
