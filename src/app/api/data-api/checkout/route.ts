import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { stripe, stripeEnabled } from "@/lib/stripe";
import { dataReportId, dataTier } from "@/lib/data-api/plans";
import { dataCors, isDataOrigin, reportCheckoutParams, subscriptionCheckoutParams } from "@/lib/data-api/server";

export const dynamic = "force-dynamic";

// TCG Prices Data checkout (lib/data-api/plans.ts), started from tcgprices.app/data/pricing or a report page. No account:
// Stripe collects the email, the buyer comes back to tcgprices.app/data/welcome, which claims the key (../claim).
export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, { status: isDataOrigin(origin) ? 204 : 403, headers: dataCors(origin) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = { ...dataCors(origin), "Cache-Control": "no-store" };
  if (!isDataOrigin(origin)) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers });
  if (!rateLimit(`data-checkout:${clientIp(req)}`, 10, 10 * 60_000).ok) return NextResponse.json({ error: "Too many tries." }, { status: 429, headers });
  if (!stripeEnabled()) return NextResponse.json({ error: "Checkout isn't available right now." }, { status: 503, headers });
  const body = (await req.json().catch(() => null)) as { tier?: unknown; report?: unknown; title?: unknown } | null;
  const tier = dataTier(body?.tier);
  const report = dataReportId(body?.report);
  if (!tier && !report) return NextResponse.json({ error: "Pick a plan." }, { status: 400, headers });
  const title = typeof body?.title === "string" ? body.title.replace(/[^\p{L}\p{N} :,.'&()-]/gu, "").slice(0, 80) : report ?? "";
  try {
    const session = await stripe().checkout.sessions.create(tier ? subscriptionCheckoutParams(tier) : reportCheckoutParams(report!, title || report!));
    return NextResponse.json({ url: session.url }, { headers });
  } catch (e) {
    console.error("data-api checkout failed:", e);
    return NextResponse.json({ error: "Couldn't start checkout. Try again." }, { status: 500, headers });
  }
}
