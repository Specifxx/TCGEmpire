import { NextResponse } from "next/server";
import { spotlightClick } from "@/lib/sister-ads/server";

export const dynamic = "force-dynamic";

// A click on a Store spotlight box: counted, then straight on to the store's own product page (lib/sister-ads/spotlight.ts). The
// destination must be the spotlight store's own page (its host or a subdomain), so this is never an open redirect; anything else
// goes to the store's home page or, failing that, back to DexCompare. Never cached.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id") ?? "";
  const to = u.searchParams.get("to") ?? "";
  const noStore = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  let dest: string | null = null;
  if (/^[a-z0-9]{20,40}$/.test(id) && to.length <= 2000) dest = await spotlightClick(id, to).catch(() => null);
  return NextResponse.redirect(dest ?? "https://dexcompare.io/", { status: 302, headers: noStore });
}
