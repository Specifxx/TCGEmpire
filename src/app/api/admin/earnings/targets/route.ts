import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { TARGETS_KEY, parseTargets, type EarningsTarget } from "@/lib/earnings/overview";
import { readStored, writeStored } from "@/lib/earnings/stored";
import { liveRoute } from "@/lib/public-data/live-route";

export const dynamic = "force-dynamic";

// The owner's earnings checkpoints for /admin/earnings (2026-12-22; lib/earnings/overview.ts says why they are not in
// the source). POST { targets: "2030-01-31 1200\n…" } or { targets: [{ day, cents }] } replaces the whole list. Same
// gate as the cost entries: a signed-in admin, or ADMIN_TOKEN.
async function allowed(key: unknown): Promise<boolean> {
  const token = process.env.ADMIN_TOKEN;
  if (token && key === token) return true;
  return !!(await getCurrentUser())?.isAdmin;
}

async function handlePOST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!(await allowed(body?.key))) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const targets = parseTargets(body?.targets);
  if (!targets) return NextResponse.json({ error: "One checkpoint a line: the date, then the amount, like 2030-01-31 1200." }, { status: 400 });
  await writeStored(TARGETS_KEY, targets);
  // writeStored is best effort, so say "saved" only once the row reads back.
  const kept = (await readStored<EarningsTarget[]>([TARGETS_KEY])).get(TARGETS_KEY);
  if (JSON.stringify(kept) !== JSON.stringify(targets)) return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true, saved: targets.length });
}

export const POST = liveRoute(handlePOST);
