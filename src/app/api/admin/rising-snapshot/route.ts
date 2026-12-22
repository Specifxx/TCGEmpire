import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import type { RiseScope } from "@/lib/rise-predictor";
import { mintRisingSnapshot, risingSnapshotUrl } from "@/lib/mint-rising-snapshot";
import { COUNTRIES } from "@/lib/country";

export const dynamic = "force-dynamic";

// Mints a public, frozen copy of the Rising Cards screener (lib/mint-rising-snapshot.ts) — see the doc comment
// on model RisingSnapshot in prisma/schema.prisma for why a snapshot rather than
// a public live page.
//
// DUAL GATE (logged-in admin OR ?key=ADMIN_TOKEN), matching every /admin PAGE
// and the store-partners route this is modelled on. The mismatch that shape
// exists to avoid: a form on a page reached by ADMIN_TOKEN 403ing against its
// own API.
const scopeSchema = z.union([z.literal("GLOBAL"), z.enum(Object.keys(COUNTRIES) as [string, ...string[]])]);

const schema = z.object({
  scope: scopeSchema.default("GLOBAL"),
  key: z.string().optional(),
});

function authed(user: { isAdmin: boolean } | null, suppliedKey: string | undefined) {
  const token = process.env.ADMIN_TOKEN;
  return (!!token && suppliedKey === token) || !!user?.isAdmin;
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!authed(user, new URL(req.url).searchParams.get("key") ?? undefined)) {
    return NextResponse.json({ error: "Admin only" }, { status: 403 });
  }
  // Newest first, capped — this is a management list, not an archive browser.
  const rows = await prisma.risingSnapshot.findMany({
    orderBy: { createdAt: "desc" },
    take: 25,
    select: { id: true, token: true, scope: true, title: true, createdAt: true },
  });
  return NextResponse.json({
    snapshots: rows.map((r) => ({ ...r, url: risingSnapshotUrl(r.token) })),
  });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const user = await getCurrentUser();
  if (!authed(user, body?.key)) return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ error: "invalid scope" }, { status: 400 });
  const scope = parsed.data.scope as RiseScope;

  const minted = await mintRisingSnapshot(scope);
  if (!minted.ok) {
    return NextResponse.json(
      { error: "Rising Cards failed to load, so nothing was minted. Try again in a few minutes." },
      { status: 409 },
    );
  }
  return NextResponse.json({
    ok: true,
    title: minted.title,
    url: minted.url,
    picks: minted.data.picks.length,
    comparedWith: minted.data.weekAgo ?? null,
    cheapestOnEbay: minted.cheapestOnEbay,
    drops: minted.data.drops?.length ?? 0,
  });
}

// DELETE (owner, 2026-09-28: "have an option to delete snapshots too"). Same
// dual gate. The link stops working at once for everyone holding it —
// /rising/[token] is force-dynamic and 404s a missing token, and its share
// image falls back to the brand-only one — and the admin panel confirms before
// calling this, because there is no undo. Nothing else reads a snapshot:
// movement compares with the ranking a week ago, not with minted charts.
const deleteSchema = z.object({ id: z.string().min(1), key: z.string().optional() });

export async function DELETE(req: Request) {
  const body = await req.json().catch(() => null);
  const user = await getCurrentUser();
  if (!authed(user, body?.key)) return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const parsed = deleteSchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ error: "missing snapshot id" }, { status: 400 });

  const { count } = await prisma.risingSnapshot.deleteMany({ where: { id: parsed.data.id } });
  if (count === 0) return NextResponse.json({ error: "No such snapshot" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
