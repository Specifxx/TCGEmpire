import { loadMarketReport, reportCsv, reportDay } from "@/lib/market-report";
import { SITE_URL } from "@/lib/site";

// The monthly report's table as a file (lib/market-report.ts), from the same cached index the page reads. A route handler caches only
// through its CDN header here. Open to every origin: it is there to be reused.
export const dynamic = "force-dynamic";

export async function GET() {
  const markets = await loadMarketReport();
  const day = reportDay(markets);
  if (!day) return new Response("The index is being rebuilt.\n", { status: 503, headers: { "Cache-Control": "no-store" } });
  return new Response(reportCsv(markets, `${SITE_URL}/market/report`), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `inline; filename="riftbound-market-report-${day.toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
