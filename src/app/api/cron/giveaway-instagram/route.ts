import { NextResponse } from "next/server";
import { GIVEAWAYS, giveawayByKey } from "@/lib/giveaway";
import type { IgComment } from "@/lib/giveaway-ig";
import { syncIgSteps } from "@/lib/giveaway-ig-server";
import { prisma } from "@/lib/db";
import { liveRoute } from "@/lib/public-data/live-route";

// The Instagram post's bonus (lib/giveaway-ig.ts), called weekly by .github/workflows/giveaway-instagram.yml with
// Authorization: Bearer <CRON_SECRET>. GET lists the posts to read; POST { giveaway, comments } takes ALL of one post's comments and
// credits the entrants in them. Answers counts only, never a name: the job's log is public. ?dry=1 writes nothing.
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const allowed = (req: Request) => !!process.env.CRON_SECRET && req.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;
const no = () => NextResponse.json({ error: "Unauthorized" }, { status: 401 });

export const GET = liveRoute(async (req: Request) => {
  if (!allowed(req)) return no();
  const now = Date.now();
  const live = GIVEAWAYS.filter((g) => g.igPost && Date.parse(g.opensAt) <= now);
  const drawn = new Set((await prisma.giveawayDraw.findMany({ where: { giveaway: { in: live.map((g) => g.key) } }, select: { giveaway: true } })).map((d) => d.giveaway));
  return NextResponse.json({ posts: live.filter((g) => !drawn.has(g.key)).map((g) => ({ giveaway: g.key, post: g.igPost })) });
});

export const POST = liveRoute(async (req: Request) => {
  if (!allowed(req)) return no();
  const body = (await req.json().catch(() => null)) as { giveaway?: unknown; comments?: unknown } | null;
  const g = typeof body?.giveaway === "string" ? giveawayByKey(body.giveaway) : null;
  if (!g?.igPost || !Array.isArray(body?.comments)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const comments: IgComment[] = [];
  for (const c of body.comments as Record<string, unknown>[])
    if (typeof c?.username === "string" && typeof c.text === "string" && typeof c.at === "string" && !Number.isNaN(Date.parse(c.at)))
      comments.push({ username: c.username, text: c.text.slice(0, 2200), at: c.at });
  try {
    return NextResponse.json({ ok: true, ...(await syncIgSteps(g, comments, { dryRun: new URL(req.url).searchParams.get("dry") === "1" })) });
  } catch (e) {
    console.error("[giveaway-instagram]", e);
    return NextResponse.json({ ok: false, error: "sync failed" }, { status: 500 });
  }
});
