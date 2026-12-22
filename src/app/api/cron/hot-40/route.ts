import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { liveRoute } from "@/lib/public-data/live-route";
import { mintRisingSnapshot, risingSnapshotUrl } from "@/lib/mint-rising-snapshot";
import { REUSE_HOURS, WEEKLY_MIN_PICKS, weeklyHot40 } from "@/lib/hot-40-weekly";
import type { RisingSnapshotData } from "@/lib/rising-snapshot";

// The week's public Hot 40 link (2026-12-22), for the ranked-list post Rift puts on Reddit. Called by
// .github/workflows/hot-40.yml every Sunday evening UTC, with Authorization: Bearer <CRON_SECRET>, before Monday's posts are
// written. The same mint as the admin panel's button (lib/mint-rising-snapshot.ts): a frozen, noindex page behind an unguessable
// link, never the live Premium list. POST only, because it writes a row; a second call within a day answers with the same link.
export const dynamic = "force-dynamic";
export const maxDuration = 120;

async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const recent = await prisma.risingSnapshot.findFirst({
      where: { scope: "GLOBAL", createdAt: { gte: new Date(Date.now() - REUSE_HOURS * 3_600_000) } },
      orderBy: { createdAt: "desc" },
      select: { token: true, title: true, createdAt: true, data: true },
    });
    if (recent) {
      const data = recent.data as unknown as RisingSnapshotData;
      if (data.picks.length >= WEEKLY_MIN_PICKS) {
        const chart = weeklyHot40({ title: recent.title, url: risingSnapshotUrl(recent.token), createdAt: recent.createdAt, data });
        return NextResponse.json({ ok: true, reused: true, ...chart });
      }
    }

    const minted = await mintRisingSnapshot("GLOBAL", { minPicks: WEEKLY_MIN_PICKS });
    if (!minted.ok) {
      const error =
        minted.reason === "thin"
          ? `Only ${minted.picks} cards were ranked, so nothing was minted (it takes ${WEEKLY_MIN_PICKS}).`
          : "Rising Cards failed to load, so nothing was minted. Try again in a few minutes.";
      return NextResponse.json({ ok: false, error }, { status: 409 });
    }
    return NextResponse.json({ ok: true, reused: false, ...weeklyHot40(minted) });
  } catch (e) {
    // The reason stays in Vercel's log: the caller's log is public, and a database error names its host.
    console.error("[hot-40] mint failed:", e);
    return NextResponse.json({ ok: false, error: "The chart could not be minted." }, { status: 500 });
  }
}

export const POST = liveRoute(handle);
