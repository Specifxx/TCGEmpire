import { NextResponse } from "next/server";
import { COUNTRIES } from "@/lib/country";
import { readGold } from "@/lib/gold-file";

// One market's prepared Gold file (lib/gold-tools.ts), read by a member's browser once per tool page. Public store prices we
// already publish, so the copy is the CDN's and carries nothing about who asked; the lock is on the page, as on every Premium
// tool here (DECISIONS.md, 2026-12-25).
export async function GET(_req: Request, { params }: { params: { market: string } }) {
  const market = params.market.toUpperCase();
  const file = market in COUNTRIES ? readGold(market) : null;
  if (!file) return NextResponse.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "public, s-maxage=21600" } });
  return NextResponse.json(file, { headers: { "Cache-Control": "public, max-age=1800, s-maxage=21600, stale-while-revalidate=86400", "X-Robots-Tag": "noindex" } });
}
