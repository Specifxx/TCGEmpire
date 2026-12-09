import { NextResponse } from "next/server";
import { looksLikeBot } from "@/lib/bot-click";
import { storeClicked } from "@/lib/sister-ads/server";

export const dynamic = "force-dynamic";

// A visitor on DexCompare, MTG Compare or OP Compare clicked a Store spotlight store's own price row (owner, 2026-12-09: "track
// the amount of traffic that we're sending them"). A beacon from the page; the link itself goes straight to the store. Counted
// by store, site and month, and only for a store with a spotlight run (lib/sister-ads/server.ts storeClicked); nothing about the
// visitor is kept. A self-declared crawler is not a visitor. Open CORS, never cached, always 204.
export async function POST(req: Request) {
  const u = new URL(req.url);
  const site = u.searchParams.get("site") ?? "";
  const host = (u.searchParams.get("host") ?? "").toLowerCase();
  if (/^[a-z]{2,8}$/.test(site) && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) && host.length <= 200 && !looksLikeBot(req.headers)) await storeClicked(site, host).catch(() => {});
  return new NextResponse(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" } });
}
