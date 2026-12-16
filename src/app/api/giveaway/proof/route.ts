import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { SITE_URL } from "@/lib/site";
import { giveawayByKey } from "@/lib/giveaway";
import { verifyProofToken } from "@/lib/giveaway-draw";
import { proofState, saveProof } from "@/lib/giveaway-proof";

export const dynamic = "force-dynamic";

// The winner's proof form (/giveaway/proof#t=<token>, lib/giveaway-proof.ts). The token names the giveaway and the winning account.
// Optional for the winner: nothing here affects the prize or any entry.
const noStore = { "Cache-Control": "no-store" };

// GET ?t=<token>: is the link good, and what the winner has sent so far.
export async function GET(req: Request) {
  const t = await verifyProofToken(new URL(req.url).searchParams.get("t"));
  const g = t ? giveawayByKey(t.giveaway) : null;
  if (!t || !g) return NextResponse.json({ ok: false }, { status: 401, headers: noStore });
  const s = await proofState(g, t.userId).catch(() => ({ ok: false as const }));
  if (!s.ok) return NextResponse.json({ ok: false }, { status: 401, headers: noStore });
  return NextResponse.json(s, { headers: noStore });
}

// POST { token, photoImage?, review?, rating?, showName?, consent }: saves the winner's proof for a hand check.
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== SITE_URL && !origin.endsWith("://localhost:3000")) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers: noStore });
  if (!rateLimit(`giveaway-proof:${clientIp(req)}`, 10, 60 * 60_000).ok) return NextResponse.json({ error: "Too many tries. Wait a little." }, { status: 429, headers: noStore });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const t = await verifyProofToken(b?.token);
  const g = t ? giveawayByKey(t.giveaway) : null;
  if (!t || !g) return NextResponse.json({ error: "This link isn't valid or has expired." }, { status: 401, headers: noStore });
  const r = await saveProof(g, t.userId, b ?? {});
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status, headers: noStore });
  return NextResponse.json({ ok: true }, { headers: noStore });
}
