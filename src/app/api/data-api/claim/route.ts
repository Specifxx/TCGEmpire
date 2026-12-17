import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { stripe, stripeEnabled } from "@/lib/stripe";
import { claimFromSession, dataCors, isDataOrigin, signDataKey, signReportPass } from "@/lib/data-api/server";

export const dynamic = "force-dynamic";

// The buyer's key (or report pass) for a paid TCG Prices Data checkout. The Checkout Session id in the success URL is the
// proof of purchase; asking again signs a fresh copy of the same key, so a lost tab is not a lost key for 30 days.
export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, { status: isDataOrigin(origin) ? 204 : 403, headers: dataCors(origin) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = { ...dataCors(origin), "Cache-Control": "no-store" };
  if (!isDataOrigin(origin)) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers });
  if (!rateLimit(`data-claim:${clientIp(req)}`, 20, 10 * 60_000).ok) return NextResponse.json({ error: "Too many tries." }, { status: 429, headers });
  if (!stripeEnabled()) return NextResponse.json({ error: "Not available right now." }, { status: 503, headers });
  const body = (await req.json().catch(() => null)) as { session_id?: unknown } | null;
  const id = typeof body?.session_id === "string" && /^cs_(live|test)_[A-Za-z0-9]{10,200}$/.test(body.session_id) ? body.session_id : null;
  if (!id) return NextResponse.json({ error: "No purchase found." }, { status: 400, headers });
  try {
    const s = await stripe().checkout.sessions.retrieve(id);
    const c = claimFromSession(s);
    const email = s.customer_details?.email ?? null;
    if (c.kind === "pending") return NextResponse.json({ status: "pending" }, { status: 202, headers });
    if (c.kind === "none") return NextResponse.json({ error: "No purchase found." }, { status: 404, headers });
    if (c.kind === "key") return NextResponse.json({ status: "ok", kind: "key", tier: c.tier, key: await signDataKey(c.subId, c.tier), email }, { headers });
    return NextResponse.json({ status: "ok", kind: "report", report: c.report, pass: await signReportPass(id, c.report), email }, { headers });
  } catch (e) {
    console.error("data-api claim failed:", e);
    return NextResponse.json({ error: "No purchase found." }, { status: 404, headers });
  }
}
