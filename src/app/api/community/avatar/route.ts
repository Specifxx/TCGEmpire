import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { premiumCors, premiumSiteForOrigin } from "@/lib/sister-premium";
import { communityMember } from "@/lib/community-member";
import { checkAvatarPick } from "@/lib/avatars";
import { checkAvatarUpload } from "@/lib/profile-extras";

export const dynamic = "force-dynamic";

// Choose the member's profile picture (lib/avatars.ts) from RiftCompare or a sister site (its token, exact origin).
// POST { token?, pick, image? } -> { ok, avatarPick, upload } or { error }. "" or null goes back to the default.
// pick "upload" carries the member's own photo (lib/profile-extras.ts checkAvatarUpload: a small WebP/JPEG data URL their browser
// cropped). It is kept on their row and shown only to them; any other pick deletes it, so we never hold a photo they aren't using.

export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, { status: premiumSiteForOrigin(origin) ? 204 : 403, headers: premiumCors(origin) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = { ...premiumCors(origin), "Cache-Control": "no-store" };
  const rl = rateLimit(`community-avatar:${clientIp(req)}`, 20, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Too many tries. Wait a minute." }, { status: 429, headers });
  const body = (await req.json().catch(() => null)) as { token?: unknown; pick?: unknown; image?: unknown } | null;
  const member = await communityMember(req, body?.token);
  if (!member) return NextResponse.json({ error: "Sign in again" }, { status: 401, headers });
  const c = checkAvatarPick(body?.pick);
  if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400, headers });
  if (c.pick === "upload") {
    const up = checkAvatarUpload(body?.image);
    if (!up.ok) return NextResponse.json({ error: up.error }, { status: 400, headers });
    await prisma.user.update({ where: { id: member.id }, data: { avatarPick: "upload", avatarImage: up.image } });
    return NextResponse.json({ ok: true, avatarPick: "upload", upload: up.image }, { headers });
  }
  await prisma.user.update({ where: { id: member.id }, data: { avatarPick: c.pick, avatarImage: null } });
  return NextResponse.json({ ok: true, avatarPick: c.pick, upload: null }, { headers });
}
