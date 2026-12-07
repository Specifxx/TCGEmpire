import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { stripeEnabled } from "@/lib/stripe";
import { allowedOrigin, corsHeaders } from "@/lib/sister-alerts/sites";
import { validateAd } from "@/lib/sister-ads/core";
import { PACKAGE_WEEKS, TIERS, adCorsHeaders, adSiteForOrigin, packagesOn, scopesFor, type Tier } from "@/lib/sister-ads/packages";
import { createOrder } from "@/lib/sister-ads/server";

export const dynamic = "force-dynamic";

// THE SISTER SITES' "FEATURE YOUR LISTING" FORM (owner, 2026-11-09). Called
// cross-origin from a sister site's /advertise page (exact origins, no wildcard,
// like /api/sister-alerts). It validates the form, saves the order and returns a
// Stripe Checkout URL; nothing is shown anywhere until the owner approves it.
export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  const ok = allowedOrigin(origin) ?? adSiteForOrigin(origin);
  return new NextResponse(null, { status: ok ? 204 : 403, headers: allowedOrigin(origin) ? corsHeaders(origin) : adCorsHeaders(origin) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  // A sister site (the weekly listing and the packages), or RiftCompare / OP Compare themselves (packages only).
  const adFrom = adSiteForOrigin(origin);
  const fromSite = allowedOrigin(origin) ?? adFrom;
  const headers = { ...(allowedOrigin(origin) ? corsHeaders(origin) : adCorsHeaders(origin)), "Cache-Control": "no-store" };
  if (!fromSite) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers });
  if (!stripeEnabled()) return NextResponse.json({ error: "Payments are not switched on yet. Please try again later." }, { status: 503, headers });
  const rl = rateLimit(`sister-ads:${clientIp(req)}`, 6, 10 * 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Too many tries. Please wait a few minutes." }, { status: 429, headers: { ...headers, "Retry-After": String(rl.retryAfter) } });
  const body = await req.json().catch(() => null);
  // A company package (2026-12-07): the tier and scope ride the same form; the scope must be one this site sells.
  let pkg: { scope: ReturnType<typeof scopesFor>[number]["key"]; tier: Tier } | undefined;
  if (body?.tier != null || body?.scope != null) {
    if (!packagesOn() || !adFrom) return NextResponse.json({ error: "Packages can't be bought here yet. Send the enquiry form instead." }, { status: 400, headers });
    const sc = scopesFor(adFrom.key).find((s) => s.key === body?.scope);
    if (!sc || !(TIERS as readonly string[]).includes(body?.tier)) return NextResponse.json({ error: "Choose a package and where it should run." }, { status: 400, headers });
    pkg = { scope: sc.key, tier: body.tier as Tier };
    body.weeks = PACKAGE_WEEKS;
  } else if (!allowedOrigin(origin)) {
    return NextResponse.json({ error: "Choose a package." }, { status: 400, headers });
  }
  const v = validateAd(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400, headers });
  if (body?.terms !== true) return NextResponse.json({ error: "Please tick the box to agree to the listing rules." }, { status: 400, headers });
  try {
    const { url } = await createOrder(fromSite.key, v.ad, pkg);
    return NextResponse.json({ ok: true, url }, { headers });
  } catch (e) {
    console.warn("[sister-ads] order failed:", e);
    return NextResponse.json({ error: "Couldn't start checkout. Please try again." }, { status: 503, headers });
  }
}
