import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { adCorsHeaders, adSiteForOrigin } from "@/lib/sister-ads/packages";
import { validateApplication } from "@/lib/sister-ads/spotlight";
import { applySpotlight } from "@/lib/sister-ads/server";

export const dynamic = "force-dynamic";

// THE STORE SPOTLIGHT FORM on DexCompare, MTG Compare and OP Compare's /advertise pages (owner, 2026-12-09: "a nice way for
// future customers ... feedback acknowledged"). kind "apply" keeps an "applied" row for the owner (/admin/sister-ads, one
// button starts the free weeks); kind "feedback" is a Feedback row. Both notify the owner (bounded) and send the store an
// acknowledgement at once. Exact origins only, rate limited, a honeypot.
export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, { status: adSiteForOrigin(origin) ? 204 : 403, headers: adCorsHeaders(origin) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = { ...adCorsHeaders(origin), "Cache-Control": "no-store" };
  const site = adSiteForOrigin(origin);
  if (!site) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers });
  const rl = rateLimit(`spotlight-apply:${clientIp(req)}`, 4, 60 * 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Too many tries. Please wait a while, or email us." }, { status: 429, headers: { ...headers, "Retry-After": String(rl.retryAfter) } });
  const body = await req.json().catch(() => null);
  if (typeof body?.fax === "string" && body.fax.trim()) return NextResponse.json({ ok: true }, { headers });
  const v = validateApplication(body, site.key);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400, headers });
  try {
    await applySpotlight(v.a);
  } catch (e) {
    console.error("[spotlight/apply]", e);
    return NextResponse.json({ error: "We couldn't save that just now. Please try again in a minute, or email us." }, { status: 500, headers });
  }
  return NextResponse.json({ ok: true }, { headers });
}
