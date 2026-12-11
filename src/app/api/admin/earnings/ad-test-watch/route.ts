import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addDays, dayIn } from "@/lib/earnings/core";
import { loadEarnings } from "@/lib/earnings/sources";
import { WATCH_SITES, adWatchRows } from "@/lib/earnings/ad-watch";
import type { GscDay } from "@/lib/ops/gsc-daily";
import { liveRoute } from "@/lib/public-data/live-route";

export const dynamic = "force-dynamic";

// The ad test watch's private half (lib/earnings/ad-watch.ts): tagged earnings and orders per day for
// Rift, MTG, Dex and OP, with Search Console clicks and impressions from the stored growth:gsc snapshot.
// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD (Sydney days; default the last 21). Read-only, stored data only.
// Same gate as the other earnings routes: a signed-in admin, or ADMIN_TOKEN as a Bearer header.
const isDay = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

async function allowed(key: string | null): Promise<boolean> {
  const token = process.env.ADMIN_TOKEN;
  if (token && key === token) return true;
  return !!(await getCurrentUser())?.isAdmin;
}

async function handleGET(req: Request) {
  const key = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!(await allowed(key))) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const url = new URL(req.url);
  const today = dayIn(Date.now());
  const to = isDay(url.searchParams.get("to")) ? url.searchParams.get("to")! : today;
  let from = isDay(url.searchParams.get("from")) ? url.searchParams.get("from")! : addDays(to, -20);
  if (from > to || from < addDays(to, -90)) from = addDays(to, -20);
  const [sources, gscRow] = await Promise.all([
    loadEarnings(false),
    prisma.opsSnapshot.findUnique({ where: { key: "growth:gsc" }, select: { json: true } }),
  ]);
  const gsc = ((gscRow?.json ?? {}) as { updatedAt?: string; sites?: Record<string, { days?: GscDay[] }> });
  const lag = Object.fromEntries(sources.filter((s) => ["ebay", "tcgplayer", "amazon"].includes(s.key)).map((s) => [s.key, { status: s.status, reportedThrough: s.reportedThrough ?? null, latestDay: s.days.at(-1)?.day ?? null, fetchedAt: s.fetchedAt }]));
  return NextResponse.json(
    { from, to, currency: "AUD", sites: WATCH_SITES, networks: lag, gscUpdatedAt: gsc.updatedAt ?? null, rows: adWatchRows(sources, gsc.sites ?? {}, from, to) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export const GET = liveRoute(handleGET);
