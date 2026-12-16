import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { forgetEarnings } from "@/lib/earnings/sources";
import { dayIn } from "@/lib/earnings/core";
import { liveRoute } from "@/lib/public-data/live-route";
import { markerNote, parsePortalText, portalDelta, PORTAL_TAG, validPortalRead, type PortalRead } from "@/lib/earnings/fetchtcg-portal";

export const dynamic = "force-dynamic";

// Fetch TCG's affiliate portal read (lib/earnings/fetchtcg-portal.ts says why): POST { text } (the portal page's
// innerText) or { referrals, earned, unpaid, currency } in dollars. Books the growth since the last read on today's
// (Sydney) date and replaces today's marker. Same dual gate as the manual entries: a signed-in admin, or ADMIN_TOKEN.
async function allowed(body: { key?: unknown } | null): Promise<boolean> {
  const token = process.env.ADMIN_TOKEN;
  if (token && body?.key === token) return true;
  return !!(await getCurrentUser())?.isAdmin;
}

function readFrom(body: Record<string, unknown> | null): PortalRead | null {
  if (typeof body?.text === "string") return parsePortalText(body.text.slice(0, 20_000));
  const n = (v: unknown) => Math.round(Number(v) * 100);
  return { referrals: Number(body?.referrals), earnedCents: n(body?.earned), unpaidCents: n(body?.unpaid ?? 0), currency: String(body?.currency ?? "AUD").toUpperCase() };
}

async function handlePOST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!(await allowed(body))) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const read = readFrom(body);
  if (!validPortalRead(read)) return NextResponse.json({ error: "Could not read referrals and earnings from the portal" }, { status: 400 });
  const day = dayIn(Date.now());
  const result = await prisma.$transaction(async (tx) => {
    const booked = await tx.manualEarning.aggregate({
      where: { source: "fetchtcg", currency: read.currency, OR: [{ tag: null }, { tag: { not: PORTAL_TAG } }] },
      _sum: { amountCents: true },
    });
    const delta = portalDelta(read.earnedCents, booked._sum.amountCents ?? 0);
    if (delta !== 0) {
      await tx.manualEarning.create({
        data: { source: "fetchtcg", day, amountCents: delta, currency: read.currency, note: `Portal read: ${read.referrals} referrals, total ${(read.earnedCents / 100).toFixed(2)} ${read.currency}` },
      });
    }
    await tx.manualEarning.deleteMany({ where: { source: "fetchtcg", tag: PORTAL_TAG, day } });
    await tx.manualEarning.create({
      data: { source: "fetchtcg", day, tag: PORTAL_TAG, amountCents: read.unpaidCents, units: read.referrals, currency: read.currency, note: markerNote(read) },
    });
    return { delta };
  });
  forgetEarnings("fetchtcg");
  return NextResponse.json({ ok: true, day, booked: result.delta / 100, referrals: read.referrals, earned: read.earnedCents / 100, unpaid: read.unpaidCents / 100, currency: read.currency });
}

export const POST = liveRoute(handlePOST);
