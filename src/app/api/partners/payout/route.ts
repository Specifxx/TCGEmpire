import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { partnerByToken, requestPayout } from "@/lib/partners/server";
import { formatAud } from "@/lib/partners/rules";
import { notifyOwnerBounded } from "@/lib/ops/notify-owner";

export const dynamic = "force-dynamic";

// A partner asks for their cleared balance (dashboard button). The owner pays it by PayPal or Wise
// and marks it paid in /admin/partners, which also books the cost.
export async function POST(req: Request) {
  if (!rateLimit(`partner-payout:${clientIp(req)}`, 10, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const body = (await req.json().catch(() => null)) as { token?: string } | null;
  const p = await partnerByToken(body?.token);
  if (!p) return NextResponse.json({ error: "This link has expired. Ask for a new one on the partners page." }, { status: 401 });
  if (p.status !== "active") return NextResponse.json({ error: "Your account is being checked. We'll email you." }, { status: 403 });
  const r = await requestPayout(p);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  await notifyOwnerBounded({ kind: "partner", headline: `Payout request: ${p.code} ${formatAud(r.amountCents)}`, from: `${p.name} <${p.email}>`, fields: [["Pay to", `${p.payoutMethod} ${p.payoutEmail}`], ["Amount", formatAud(r.amountCents)]] });
  return NextResponse.json({ ok: true, amountCents: r.amountCents });
}
