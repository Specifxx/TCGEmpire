import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { stripe } from "@/lib/stripe";
import { premiumCheckoutEnabled } from "@/lib/premium";
import { SITE_URL } from "@/lib/site";
import { parsePassKind } from "@/lib/premium-pass";
import { PASS_USER_SELECT, passOffersForUser, passSessionParams, releaseFounderSeat, reserveFounderSeat } from "@/lib/premium-pass-server";
import { APP_NO_PURCHASE, isAppUserAgent } from "@/lib/app-auth";

export const dynamic = "force-dynamic";

// A one-off pass bought on RiftCompare's own /premium (lib/premium-pass.ts; the sister sites use /api/sister-premium/pass).
// Signed in only: a pass is time on one account, so the account must be known before paying. We open a one-off Stripe
// Checkout only when the account is offered that pass right now, and return { url }. The webhook grants the time.
export async function POST(req: Request) {
  if (isAppUserAgent(req.headers.get("user-agent"))) return NextResponse.json({ error: APP_NO_PURCHASE }, { status: 403 });
  if (!rateLimit(`premium-pass:${clientIp(req)}`, 10, 10 * 60_000).ok) return NextResponse.json({ error: "Too many tries." }, { status: 429 });
  if (!premiumCheckoutEnabled()) return NextResponse.json({ error: "Checkout isn't available right now." }, { status: 503 });
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { pass?: unknown } | null;
  const kind = parsePassKind(body?.pass);
  if (!kind) return NextResponse.json({ error: "Pick a pass." }, { status: 400 });
  try {
    const user = await prisma.user.findUnique({ where: { id: me.id }, select: PASS_USER_SELECT });
    if (!user) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
    const offers = await passOffersForUser(user);
    if (!offers.some((o) => o.kind === kind)) {
      return NextResponse.json({ error: kind === "founder" ? "Founder places aren't open to this account." : "Your subscription already includes everything a pass gives." }, { status: 409 });
    }
    prisma.premiumClick.create({ data: { userId: user.id, source: "checkout", surface: `premium-page:pass-${kind}`, tier: "premium" } }).catch(() => {});
    if (kind === "founder" && !(await reserveFounderSeat())) return NextResponse.json({ error: "All 100 Founder places are taken." }, { status: 409 });
    const session = await stripe()
      .checkout.sessions.create(
        passSessionParams({
          kind,
          userId: user.id,
          email: user.email,
          siteKey: "rift",
          billedBy: "Billed by RiftCompare.",
          successUrl: `${SITE_URL}/premium?pass=1`,
          cancelUrl: `${SITE_URL}/premium#passes`,
        }),
      )
      .catch(async (e: unknown) => {
        if (kind === "founder") await releaseFounderSeat().catch(() => {});
        throw e;
      });
    if (!session.url) throw new Error("no checkout url");
    return NextResponse.json({ ok: true, url: session.url });
  } catch (e) {
    console.error("[premium] pass checkout failed:", e);
    return NextResponse.json({ error: "Couldn't open checkout. Try again." }, { status: 502 });
  }
}
