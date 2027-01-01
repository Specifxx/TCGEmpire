import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { prisma } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { stripe } from "@/lib/stripe";
import { saleHonoured } from "@/lib/premium-sale";
import { ensureSaleCoupon } from "@/lib/sale-coupon";
import { buildCheckoutSessionParams } from "@/lib/checkout-params";
import { isPremium, premiumCheckoutEnabled, priceCurrencyOf, priceIdFor, trialOfferedTo, PREMIUM_TRIAL_DAYS, PREMIUM_TRIAL_FEE_CENTS } from "@/lib/premium";
import { freeWeekMayCheckout } from "@/lib/premium-free-week-server";
import { premiumCors, premiumSiteForOrigin, verifyPremiumSession } from "@/lib/sister-premium";
import { diamondPriceId, goldPriceId } from "@/lib/plan-level";
import { storeCheckoutMetadata, validateStoreName, validateStoreUrl } from "@/lib/store-plan";
import { billedByLine, brandFromSurface } from "@/lib/premium-brand";

export const dynamic = "force-dynamic";

// Premium checkout started ON the sister site (owner, 2026-11-10: the member never visits riftcompare.com). The sister's browser sends its
// premium-session token; we open Stripe's hosted Checkout for that account (the same Premium price, trial and webhook as /api/premium/
// checkout) and send them back to the sister site after paying or cancelling. Returns { url } for the browser to follow.
export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, { status: premiumSiteForOrigin(origin) ? 204 : 403, headers: premiumCors(origin) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = { ...premiumCors(origin), "Cache-Control": "no-store" };
  const site = premiumSiteForOrigin(origin);
  if (!site) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers });
  if (!rateLimit(`sister-premium-checkout:${clientIp(req)}`, 10, 10 * 60_000).ok) return NextResponse.json({ error: "Too many tries." }, { status: 429, headers });
  if (!premiumCheckoutEnabled()) return NextResponse.json({ error: "Checkout isn't available right now." }, { status: 503, headers });
  const body = (await req.json().catch(() => null)) as { token?: unknown; plan?: unknown; tier?: unknown; storeName?: unknown; storeUrl?: unknown } | null;
  const email = await verifyPremiumSession(body?.token, site);
  if (!email) return NextResponse.json({ error: "Sign in again" }, { status: 401, headers });
  const plan: "monthly" | "annual" = body?.plan === "annual" ? "annual" : "monthly";
  // Which plan (2026-12-25): "gold", "diamond" (the store plan: it needs the store's name and address), else Silver.
  const tier = body?.tier === "gold" ? ("gold" as const) : body?.tier === "diamond" ? ("diamond" as const) : ("premium" as const);
  const storeName = tier === "diamond" ? validateStoreName(body?.storeName) : null;
  const storeUrl = tier === "diamond" ? validateStoreUrl(body?.storeUrl) : null;
  if (storeName && !storeName.ok) return NextResponse.json({ error: storeName.error }, { status: 400, headers });
  if (storeUrl && !storeUrl.ok) return NextResponse.json({ error: storeUrl.error }, { status: 400, headers });

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, stripeCustomerId: true, trialStartedAt: true, premiumUntil: true, premiumTier: true, premiumTierFloor: true, isAdmin: true },
    });
    if (!user) return NextResponse.json({ error: "Sign in again" }, { status: 401, headers });
    // A free week or the emailed 3-day pass is a gift, not a subscription: its holder may still subscribe (premium-free-week-server.ts).
    // A Silver or Gold member may still add their store's Diamond plan: it is the store's, on its own subscription.
    if (tier !== "diamond" && isPremium(user, "premium") && !(await freeWeekMayCheckout(user).catch(() => false))) return NextResponse.json({ error: "You're already a member." }, { status: 409, headers });
    if (tier === "diamond" && storeName?.ok && storeUrl?.ok) {
      const metadata = storeCheckoutMetadata(user.id, storeName.value, storeUrl.value);
      const s = await stripe().checkout.sessions.create({
        mode: "subscription",
        line_items: [{ price: diamondPriceId(plan), quantity: 1 }],
        ...(user.stripeCustomerId ? { customer: user.stripeCustomerId } : { customer_email: user.email }),
        client_reference_id: user.id,
        metadata,
        subscription_data: { metadata },
        success_url: `${site.url}/premium?welcome=1`,
        cancel_url: `${site.url}/premium`,
      });
      if (!s.url) throw new Error("no checkout url");
      return NextResponse.json({ ok: true, url: s.url }, { headers });
    }
    const priceId = tier === "gold" ? goldPriceId(plan) : priceIdFor("premium", plan);
    const trialEligible = await trialOfferedTo(user);
    const currency = trialEligible && PREMIUM_TRIAL_FEE_CENTS > 0 ? await priceCurrencyOf(priceId) : "usd";
    prisma.premiumClick.create({ data: { userId: user.id, source: "checkout", surface: `sister-${site.key}`, tier } }).catch(() => {});
    // The New Year offer (lib/premium-sale.ts). If its coupon cannot be had this fails, never at full price.
    const sale = saleHonoured() ? await ensureSaleCoupon(stripe()) : null;
    const params = (adaptivePricing: boolean): Stripe.Checkout.SessionCreateParams =>
      buildCheckoutSessionParams({
        userId: user.id,
        email: user.email,
        stripeCustomerId: user.stripeCustomerId,
        tier: tier === "gold" ? "gold" : "premium",
        plan,
        priceId,
        currency,
        trial: trialEligible ? { days: PREMIUM_TRIAL_DAYS, feeCents: PREMIUM_TRIAL_FEE_CENTS } : null,
        coupon: null,
        sale,
        surface: `sister-${site.key}`,
        brand: (() => {
          const b = brandFromSurface(`sister-${site.key}`);
          return { name: b.name, sister: b.sister, billedBy: billedByLine(b) };
        })(),
        adaptivePricing,
        returnUrls: { success: `${site.url}/premium?welcome=1`, cancel: `${site.url}/premium?plan=${plan}` },
      });
    let session: Stripe.Checkout.Session;
    try {
      session = await stripe().checkout.sessions.create(params(true));
    } catch {
      session = await stripe().checkout.sessions.create(params(false));
    }
    if (!session.url) throw new Error("no checkout url");
    return NextResponse.json({ ok: true, url: session.url }, { headers });
  } catch (e) {
    console.error("[sister-premium] checkout failed:", e);
    return NextResponse.json({ error: "Couldn't open checkout. Try again." }, { status: 502, headers });
  }
}
