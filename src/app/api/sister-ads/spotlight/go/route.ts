import { NextResponse } from "next/server";
import { looksLikeBot } from "@/lib/bot-click";
import { spotlightClick, spotlightClicked } from "@/lib/sister-ads/server";

export const dynamic = "force-dynamic";

// A click on a Store spotlight box, for the numbers the store is sent (lib/sister-ads/spotlight.ts).
//
// POST is what the box uses: its link goes STRAIGHT to the store's own product page and a beacon tells us it was clicked, so the
// store's link never depends on RiftCompare being up and nothing here redirects anyone. Open CORS, always 204.
//
// GET is the redirect form, kept so a page that still carries a /go link is never a dead link: counted, then on to the store's
// own page. The destination must be an owner-approved spotlight store's own page (its host or a subdomain), so this is never an
// open redirect; anything else goes back to DexCompare. A self-declared crawler is sent on but not counted. Never cached.
export async function POST(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (/^[a-z0-9]{20,40}$/.test(id) && !looksLikeBot(req.headers)) await spotlightClicked(id).catch(() => {});
  return new NextResponse(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" } });
}

export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id") ?? "";
  const to = u.searchParams.get("to") ?? "";
  const noStore = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  let dest: string | null = null;
  if (/^[a-z0-9]{20,40}$/.test(id) && to.length <= 2000) dest = await spotlightClick(id, to, !looksLikeBot(req.headers)).catch(() => null);
  return NextResponse.redirect(dest ?? "https://dexcompare.io/", { status: 302, headers: noStore });
}
