import { affiliateUrlDirect, needsOutLink } from "@/lib/affiliate";
import { logClickVerdict, stripAffiliateParams, untagReason } from "@/lib/bot-click";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

// Every eBay, Amazon and Awin link on a page goes through here (owner, 2026-11-30; lib/affiliate.ts affiliateUrl). The page carries only
// the PLAIN destination (u), the sub-id (s) and the page (l); the affiliate URL is built here, server-side. A person is sent on tagged;
// a HEAD probe, a crawler or a request with no User-Agent or Accept-Language is sent to the merchant's own page with every affiliate
// parameter stripped, so the network never counts it. Never a 403. Not an open redirect: u must be a link affiliateUrlDirect would send
// to eBay, Amazon or Awin (needsOutLink), https only. Never cached, never indexed, disallowed in robots.txt (/out/).
const HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer-when-downgrade" };
const HOME = { status: 302, headers: { ...HEADERS, Location: "/" } };

export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  let dest: URL;
  try {
    dest = new URL(q.get("u") ?? "");
  } catch {
    return new Response(null, HOME);
  }
  if (dest.protocol !== "https:") return new Response(null, HOME);
  const sub = (q.get("s") ?? "riftcompare").replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 80) || "riftcompare";
  const page = (q.get("l") ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  const loc = page ? `${SITE_URL}/${page}` : SITE_URL;
  const tagged = affiliateUrlDirect(dest.toString(), sub, loc, { checkout: q.get("c") !== "0" });
  if (!needsOutLink(dest.toString(), tagged)) return new Response(null, HOME);
  const why = untagReason(req);
  logClickVerdict("out-link", why, dest.hostname);
  return new Response(null, { status: 302, headers: { ...HEADERS, Location: why ? stripAffiliateParams(dest.toString()) : tagged } });
}

// HEAD is answered like GET but always untagged (untagReason), so a link checker never reaches a network.
export function HEAD(req: Request) {
  return GET(req);
}
