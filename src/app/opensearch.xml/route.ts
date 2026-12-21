import { openSearchXml } from "@/lib/opensearch";
import { OPENSEARCH } from "@/lib/opensearch-site";

// /opensearch.xml (lib/opensearch.ts): lets a browser add this site as an address-bar search engine. One static file.
export const dynamic = "force-static";

export function GET() {
  return new Response(openSearchXml(OPENSEARCH), {
    headers: {
      "Content-Type": "application/opensearchdescription+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400, s-maxage=604800",
    },
  });
}
