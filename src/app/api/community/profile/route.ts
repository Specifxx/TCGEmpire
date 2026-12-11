import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { premiumCors, premiumSiteForOrigin } from "@/lib/sister-premium";
import { communityMember } from "@/lib/community-member";
import { checkProfileExtras } from "@/lib/profile-extras";

export const dynamic = "force-dynamic";

// The member's profile extras (lib/profile-extras.ts): cover, favourite game, what kind of collector they are. From RiftCompare or a
// sister site (its token, exact origin). POST { token?, cover?, game?, style? } -> { ok, cover, game, style } or { error }.
// Fixed lists only, never free text; "" or null clears one; a key left out stays as it is.

export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, { status: premiumSiteForOrigin(origin) ? 204 : 403, headers: premiumCors(origin) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = { ...premiumCors(origin), "Cache-Control": "no-store" };
  const rl = rateLimit(`community-profile:${clientIp(req)}`, 20, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Too many tries. Wait a minute." }, { status: 429, headers });
  const body = (await req.json().catch(() => null)) as { token?: unknown; cover?: unknown; game?: unknown; style?: unknown } | null;
  const member = await communityMember(req, body?.token);
  if (!member) return NextResponse.json({ error: "Sign in again" }, { status: 401, headers });
  const c = checkProfileExtras(body);
  if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400, headers });
  const u = await prisma.user.update({ where: { id: member.id }, data: c.data, select: { profileCover: true, favGame: true, collectorStyle: true } });
  return NextResponse.json({ ok: true, cover: u.profileCover, game: u.favGame, style: u.collectorStyle }, { headers });
}
