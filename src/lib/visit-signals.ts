// What a visit does on the way to a buy click, how fast pages really are for visitors, and what they search for in vain
// (owner, 2026-12-22: "collect more data and keep improving"). Read by TCGEmpire's lib/analytics/signals.ts for the weekly
// "what the data says, what we change" list. Two events, from one visit in VS_WEIGHT:
//   visit_step {k: "<phone|desk>:<page they landed on>:<step>", w}  each step once a visit
//   page_speed {lcp, inp, cls: "<phone|desk>:<page>:<bucket>", w}   once a visit, for the page they landed on
// `act` is the first real tap, key, scroll or mouse move, so rates are out of people, not out of robots that only load a page.
// No id, no URL, no words: buckets only. The coin lives in sessionStorage and ends with the tab.
// Pure helpers; the component is components/VisitSignals.tsx. Identical files in DexCompare, MTG, TCG Prices, OP and RiftCompare.

export const VS_KEY = "vs";
/** One visit in this many sends; `w` on the event says so, and the reader multiplies by it. */
export const VS_WEIGHT = 3;
export const VS_EVENT = "visit-step";

/** land: page loaded. act: a person did something. The rest: what they did. */
export const STEPS = ["land", "act", "product", "qv", "search", "filter", "email", "buy", "paid"] as const;
export type VisitStep = (typeof STEPS)[number];
export type PageClass = "home" | "product" | "list" | "guide" | "other";

export interface VisitState {
  /** 1 = this visit sends, 0 = it does not. */
  c: 0 | 1;
  /** The page class it landed on. */
  l: PageClass;
  /** The steps already sent. */
  s: string[];
}

const REGIONS = new Set(["au", "us", "uk", "gb", "ca", "nz", "eu", "sg", "jp"]);
const LISTS = new Set(["sets", "set", "sealed", "browse", "cards", "type", "games", "deals", "price-guide", "hot-100", "preorders", "pokemon", "japanese", "out-of-print", "movers", "search"]);
const GUIDES = new Set(["blog", "guides", "learn"]);

/** The kind of page a path is. `products` are the first segments whose child is a product page on this site. */
export function pageClass(pathname: string, products: readonly string[]): PageClass {
  const parts = pathname.toLowerCase().split("/").filter(Boolean);
  if (parts.length && REGIONS.has(parts[0])) parts.shift();
  const [first, second] = parts;
  if (!first) return "home";
  if (second && products.includes(first)) return "product";
  if (GUIDES.has(first)) return "guide";
  if (LISTS.has(first)) return "list";
  return "other";
}

export function parseVisit(raw: string | null): VisitState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as VisitState;
    return (v.c === 0 || v.c === 1) && typeof v.l === "string" && Array.isArray(v.s) ? v : null;
  } catch {
    return null;
  }
}

/** Upper edges in milliseconds (CLS: score). A value past the last edge is that edge with a "+". */
export const LCP_EDGES = [1000, 1500, 2000, 2500, 3000, 4000, 6000] as const;
export const INP_EDGES = [100, 200, 300, 500] as const;
export const CLS_EDGES = [0.05, 0.1, 0.25] as const;
export function bucket(value: number, edges: readonly number[]): string {
  for (const e of edges) if (value <= e) return String(e);
  return `${edges[edges.length - 1]}+`;
}

/** The words of a search that found nothing, safe to count: letters and digits only, 80 characters (at 40 the word that
 *  made a long name fail was cut off). "" when the visitor may have
 *  typed something about a person (an email address, a phone or order number), which is never sent. */
export function missWords(q: string): string {
  if (/@/.test(q) || /\d[\d\s().-]{5,}\d/.test(q)) return "";
  return q.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80).trim();
}

/** Say that this visit reached a step. Safe anywhere in the browser; counted once a visit, and only in a sampled visit. */
export function visitStep(step: VisitStep): void {
  if (typeof window === "undefined" || typeof CustomEvent === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(VS_EVENT, { detail: step }));
  } catch {
    /* never in the way of the page */
  }
}
