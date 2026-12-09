import { NextResponse } from "next/server";
import { spotlightSeen } from "@/lib/sister-ads/server";

export const dynamic = "force-dynamic";

// A Store spotlight box was shown (navigator.sendBeacon from the box, once per tab per spotlight): one counter row per spotlight,
// for the numbers the store is sent. Open CORS (a beacon carries no credentials), never cached, always 204.
export async function POST(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (/^[a-z0-9]{20,40}$/.test(id)) await spotlightSeen(id).catch(() => {});
  return new NextResponse(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" } });
}
