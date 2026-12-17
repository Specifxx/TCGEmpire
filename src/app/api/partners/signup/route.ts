import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createPartner } from "@/lib/partners/server";
import { sendPartnerWelcome } from "@/lib/partners/email";
import { notifyOwnerBounded } from "@/lib/ops/notify-owner";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

// Join the partner programme (/partners). Same origin only. The partner gets their code at once and
// their private dashboard link by email (also shown once on the page). DECISIONS.md "Partner programme".
const url = z.string().trim().url().max(300).refine((u) => /^https?:\/\//i.test(u), "http(s) only");
const schema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(200),
  siteUrl: url,
  platform: z.enum(["Website or blog", "YouTube", "Newsletter", "TikTok", "Instagram", "Discord", "Twitch", "Podcast", "Other"]),
  games: z.string().trim().max(120).optional(),
  payoutMethod: z.enum(["paypal", "wise"]),
  payoutEmail: z.string().trim().toLowerCase().email().max(200),
  code: z.string().trim().max(20).optional(),
  agree: z.literal(true),
  website: z.string().max(0).optional(), // honeypot
});

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && new URL(SITE_URL).origin !== origin && process.env.NODE_ENV === "production") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (!rateLimit(`partner-signup:${clientIp(req)}`, 5, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many sign-ups from here. Try again in an hour." }, { status: 429 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    const msg = field === "agree" ? "Please accept the partner terms." : field === "siteUrl" ? "Enter the full address of your site or channel." : field ? `Please check: ${String(field)}.` : "Please check the form.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  const d = parsed.data;
  const res = await createPartner({ name: d.name, email: d.email, siteUrl: d.siteUrl, platform: d.platform, games: d.games, payoutMethod: d.payoutMethod, payoutEmail: d.payoutEmail, code: d.code || undefined });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 409 });
  const dashboardUrl = `${SITE_URL}/partners/dashboard?t=${res.token}`;
  await sendPartnerWelcome(d.email, d.name, res.code, dashboardUrl).catch(() => false);
  await notifyOwnerBounded({ kind: "partner", headline: `New partner: ${d.name} (${res.code})`, from: `${d.name} <${d.email}>`, fields: [["Site", d.siteUrl], ["Platform", d.platform], ["Games", d.games ?? null], ["Code", res.code], ["Payout", d.payoutMethod]] });
  return NextResponse.json({ ok: true, code: res.code, dashboardUrl }, { headers: { "Cache-Control": "no-store" } });
}
