import { NextResponse } from "next/server";
import { spotlightCheckout } from "@/lib/sister-ads/server";

export const dynamic = "force-dynamic";

// A store's pay link for a Store spotlight month the owner offered on /admin/sister-ads (lib/sister-ads/spotlight.ts). The id is
// the order's own unguessable id. Opening it sends the store to Stripe Checkout (card held, charged on the owner's approval).
// Never cached: every open asks Stripe afresh (or reuses the Checkout already open).
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const noStore = { "Cache-Control": "no-store" };
  if (!/^[a-z0-9]{20,40}$/.test(id)) return new NextResponse("This pay link is not valid. Reply to our email and we'll send a new one.", { status: 404, headers: noStore });
  try {
    const url = await spotlightCheckout(id);
    if (!url) return new NextResponse("This Store spotlight is already paid for, or no longer on offer. Reply to our email if that's unexpected.", { status: 410, headers: noStore });
    return NextResponse.redirect(url, { status: 303, headers: noStore });
  } catch (e) {
    console.error("[spotlight/pay]", e);
    return new NextResponse("Payment could not start just now. Please try the link again in a minute.", { status: 503, headers: noStore });
  }
}
