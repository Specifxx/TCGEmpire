import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { approveAd, declineApplied, endAd, grantPackage, offerPackage, grantSpotlight, offerSpotlight, recordStoreSales, rejectAd, startApplied, withdrawSpotlight } from "@/lib/sister-ads/server";
import { validateSpotlight, validateStoreSales } from "@/lib/sister-ads/spotlight";
import { validatePackageGrant } from "@/lib/sister-ads/packages";

// Approve, reject or end a sister site's paid featured listing (/admin/sister-ads).
// Same gate as /api/admin/featured.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const token = process.env.ADMIN_TOKEN;
  const keyOk = !!token && body?.key === token;
  const user = await getCurrentUser();
  if (!(keyOk || user?.isAdmin)) return NextResponse.json({ error: "Not authorised" }, { status: 404 });
  const action = body?.action;
  // A Store spotlight: four free weeks now, or a paid four weeks on offer (the reply carries the store's pay link).
  if (action === "grant_spotlight" || action === "offer_spotlight") {
    const v = validateSpotlight(body);
    if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
    try {
      return NextResponse.json({ ok: true, ...(action === "grant_spotlight" ? await grantSpotlight(v.s) : await offerSpotlight(v.s)) });
    } catch (e) {
      console.error("[admin/sister-ads spotlight]", e);
      return NextResponse.json({ error: "Could not save it" }, { status: 500 });
    }
  }
  // A company package placed by hand: four free weeks, or four weeks paid by invoice/PayPal (amountCents, after it arrived).
  if (action === "grant_package") {
    const v = validatePackageGrant(body);
    if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
    try {
      return NextResponse.json({ ok: true, ...(await grantPackage(v.g)) });
    } catch (e) {
      console.error("[admin/sister-ads package]", e);
      return NextResponse.json({ error: "Could not save it" }, { status: 500 });
    }
  }
  // A package offered by Stripe pay link at an agreed amount (owner, 2026-12-16): card held at Checkout, charged on Approve.
  if (action === "offer_package") {
    const v = validatePackageGrant(body);
    if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
    if (v.g.amountCents <= 0) return NextResponse.json({ error: "A pay link needs an amount; use grant_package for free weeks." }, { status: 400 });
    try {
      return NextResponse.json({ ok: true, ...(await offerPackage(v.g)) });
    } catch (e) {
      console.error("[admin/sister-ads offer package]", e);
      return NextResponse.json({ error: "Could not save it" }, { status: 500 });
    }
  }
  // A store's own figure for one month's orders and sales from our traffic (subscription or commission, /admin/earnings).
  if (action === "record_sales") {
    const v = validateStoreSales(body);
    if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
    try {
      await recordStoreSales(v.host, v.month, v.salesCents, v.orders);
      return NextResponse.json({ ok: true });
    } catch (e) {
      console.error("[admin/sister-ads sales]", e);
      return NextResponse.json({ error: "Could not save it" }, { status: 500 });
    }
  }
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id || !["approve", "reject", "end", "withdraw", "start_applied", "decline_applied"].includes(action)) return NextResponse.json({ error: "Missing id or action" }, { status: 400 });
  try {
    if (action === "approve") {
      const r = await approveAd(id);
      return NextResponse.json(r, { status: r.ok ? 200 : 409 });
    }
    if (action === "reject") {
      const r = await rejectAd(id, String(body?.reason ?? ""));
      return NextResponse.json(r, { status: r.ok ? 200 : 409 });
    }
    if (action === "start_applied") {
      const r = await startApplied(id);
      return NextResponse.json(r, { status: r.ok ? 200 : 409 });
    }
    if (action === "decline_applied") {
      const r = await declineApplied(id, String(body?.reason ?? ""));
      return NextResponse.json(r, { status: r.ok ? 200 : 409 });
    }
    if (action === "withdraw") {
      const r = await withdrawSpotlight(id);
      return NextResponse.json(r, { status: r.ok ? 200 : 409 });
    }
    await endAd(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[admin/sister-ads]", e);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}
