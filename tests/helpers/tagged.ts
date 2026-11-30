// Since 2026-11-30 a page, a payload or a data field holds /out/link?u=<plain url>&s=<sub-id>&l=<page>, never the raw tagged eBay, Amazon or
// Awin URL (lib/affiliate.ts affiliateUrl). The route builds the tag; tests that read the tag rebuild it here exactly as the route does.
import { affiliateUrlDirect, OUT_LINK_PATH } from "../../src/lib/affiliate";

export function tagged(href: string): string {
  const u = new URL(href, "https://x.test");
  if (u.pathname !== OUT_LINK_PATH) return href;
  const dest = u.searchParams.get("u") ?? "";
  return affiliateUrlDirect(dest, u.searchParams.get("s") ?? "riftcompare", `/${u.searchParams.get("l") ?? ""}`, { checkout: u.searchParams.get("c") !== "0" });
}
