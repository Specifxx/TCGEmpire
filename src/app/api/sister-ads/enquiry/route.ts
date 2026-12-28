import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { adCorsHeaders, adSiteForOrigin, validateDataRequest, validateEnquiry } from "@/lib/sister-ads/packages";
import { sendDataRequest, sendEnquiry } from "@/lib/sister-ads/server";

export const dynamic = "force-dynamic";

// THE /advertise PAGES' ENQUIRY FORM (owner, 2026-12-07). A company asks a question or for
// something the packages do not cover. Called from the nine card sites (exact origins, no
// wildcard), rate limited; nothing is stored: the owner is emailed (bounded) and replies.
export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, { status: adSiteForOrigin(origin) ? 204 : 403, headers: adCorsHeaders(origin) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = { ...adCorsHeaders(origin), "Cache-Control": "no-store" };
  const site = adSiteForOrigin(origin);
  if (!site) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers });
  const rl = rateLimit(`ad-enquiry:${clientIp(req)}`, 4, 60 * 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Too many tries. Please wait a while, or email us." }, { status: 429, headers: { ...headers, "Retry-After": String(rl.retryAfter) } });
  const body = await req.json().catch(() => null);
  // A filled honeypot is a bot: answer as if it worked and send nothing.
  if (typeof body?.fax === "string" && body.fax.trim()) return NextResponse.json({ ok: true }, { headers });
  // "Use our prices" (owner, 2026-12-28): the same door, limits and honeypot, its own fields.
  if (body?.kind === "data") {
    const d = validateDataRequest(body);
    if (!d.ok) return NextResponse.json({ error: d.error }, { status: 400, headers });
    await sendDataRequest(site.key, d.request);
    return NextResponse.json({ ok: true }, { headers });
  }
  const v = validateEnquiry(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400, headers });
  await sendEnquiry(site.key, v.enquiry);
  return NextResponse.json({ ok: true }, { headers });
}
