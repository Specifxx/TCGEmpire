// The Riftbound set a page is about, from its path alone (client-safe, pure): /sets/<slug>, /sealed/<code>-<type>, a card slug that
// carries a set code. Used by the rails to put the page's own set's case and box first (boxes and cases plan W4, 2026-12-18).
import { SETS } from "./constants";

const CODES = new Set(SETS.map((s) => s.code.toLowerCase()));

export function setOfPath(pathname: string | null | undefined): string {
  if (!pathname) return "";
  const [, top, slug] = pathname.split("/");
  if (!slug) return "";
  if (top === "sets") return SETS.find((s) => s.slug === slug)?.code ?? "";
  const parts = slug.toLowerCase().split("-");
  if (top === "sealed") return CODES.has(parts[0]) ? parts[0].toUpperCase() : "";
  if (top === "card") {
    const hit = parts.find((p) => CODES.has(p));
    return hit ? hit.toUpperCase() : "";
  }
  return "";
}
