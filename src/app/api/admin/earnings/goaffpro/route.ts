import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { forgetEarnings, GOAFFPRO_PORTAL_KEY, type GoaffproPortalStored } from "@/lib/earnings/sources";
import { goaffproPortalSales, mergeGoaffproRead } from "@/lib/earnings/core";
import { readStored, writeStored } from "@/lib/earnings/stored";
import { liveRoute } from "@/lib/public-data/live-route";

export const dynamic = "force-dynamic";

// Cardboard Hero's portal read (lib/earnings/core.ts goaffproPortalSales says why): POST { rows: [{ order, at, commission }],
// orders, earnings, from } from the weekly Claude in Chrome read. Merged with earlier reads by order number; an order the portal
// no longer lists is dropped only when the read proves itself whole (mergeGoaffproRead). Same dual gate as the Fetch TCG read: a signed-in admin, or ADMIN_TOKEN.
async function allowed(body: { key?: unknown } | null): Promise<boolean> {
  const token = process.env.ADMIN_TOKEN;
  if (token && body?.key === token) return true;
  return !!(await getCurrentUser())?.isAdmin;
}

async function handlePOST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!(await allowed(body))) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const fresh = goaffproPortalSales(Array.isArray(body?.rows) ? body!.rows : []);
  if (!fresh.length) return NextResponse.json({ error: "No orders read from the portal" }, { status: 400 });
  const before = (await readStored<GoaffproPortalStored>([GOAFFPRO_PORTAL_KEY])).get(GOAFFPRO_PORTAL_KEY);
  const num = (v: unknown) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
  const [orders, earnings] = [num(body?.orders), num(body?.earnings)];
  const { sales, dropped, why } = mergeGoaffproRead(before?.sales ?? [], fresh, { from: body?.from, orders, earnings });
  const stored: GoaffproPortalStored = { readAt: Date.now(), orders, earnings, sales };
  await writeStored(GOAFFPRO_PORTAL_KEY, stored);
  forgetEarnings("goaffpro");
  const total = sales.reduce((a, s) => a + Number(s.affiliate_commission ?? 0), 0);
  return NextResponse.json({ ok: true, read: fresh.length, kept: sales.length, dropped, nothingDroppedBecause: why, total: Math.round(total * 100) / 100, portalEarnings: stored.earnings, portalOrders: stored.orders });
}

export const POST = liveRoute(handlePOST);
