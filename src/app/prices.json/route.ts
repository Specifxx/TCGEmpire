import { buildPriceFile } from "@/lib/price-file";

// The free public price file (lib/price-file.ts). Written at the build and served as a file: no function runs for it and no
// database is read, and only a release changes it. Open to every origin, so a browser tool can read it directly.
export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(buildPriceFile()), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Robots-Tag": "noindex",
      "Cache-Control": "public, s-maxage=86400",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
