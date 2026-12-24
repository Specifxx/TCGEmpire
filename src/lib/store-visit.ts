import { isPaidLink, outboundRel } from "./affiliate";
import type { RetailerInfo } from "./retailers";
import { dealForHost } from "./store-partner-deals";

// The "Visit <store>" button on a store's own profile (/stores/[slug]). DECISIONS.md, 2026-12-24.
//
// A store that asked for it (`visitPath`, lib/retailers.ts) gets one ordinary link to the page it chose. That holds only
// while no money passes between us: a store we earn from (an affiliate programme or a partner deal) or one that pays us
// (`paysUs`: the Stores plan) goes back to "sponsored nofollow" by itself, as Google requires of a paid link.
export function storeVisitLink(
  store: Pick<RetailerInfo, "base" | "visitPath">,
  paysUs: boolean,
): { href: string; rel: string } {
  const href = store.base + (store.visitPath ?? "");
  const commercial = paysUs || isPaidLink(href) || dealForHost(new URL(href).hostname) != null;
  return { href, rel: store.visitPath && !commercial ? "noopener" : outboundRel(href) };
}
