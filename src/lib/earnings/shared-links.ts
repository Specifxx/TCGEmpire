// Shared links (owner, 2026-12-18: "our websites shouldn't be our only channels for TCGplayer clicks"). A link someone shares through
// TCG Prices' share-link tool or the hub bot's /wrap opens our own page (tcgcompare lib/link-wrap.ts); a buy click that visit makes
// carries `w<surface>` as the LAST part of its sub id (`tcgprices-us-card-123-wdiscord`), so Impact's SubId1, EPN's customid and the
// Amazon ascsubtag split orders by where the link was shared. Pure, for /admin/earnings and its tests.
import { inRange, toDisplay, type RangeKey, type TagDay } from "./core";

export const WRAP_SURFACES = ["tool", "discord", "copy", "ig", "x", "reddit", "fb", "chat", "other"] as const;
export type WrapSurface = (typeof WRAP_SURFACES)[number];

export const WRAP_SURFACE_LABEL: Record<WrapSurface, string> = {
  tool: "Share tool (anywhere)",
  discord: "Discord",
  copy: "Copy link button",
  ig: "Instagram",
  x: "X",
  reddit: "Reddit",
  fb: "Facebook",
  chat: "Group chat or text",
  other: "Somewhere else",
};

const TAIL = new RegExp(`[-_]w(${WRAP_SURFACES.join("|")})$`);

/** The surface a sale's tag says its visit was shared on, or null for an ordinary click. */
export function wrapSurfaceOfTag(tag: string): WrapSurface | null {
  const m = TAIL.exec(tag.trim().toLowerCase());
  return m ? (m[1] as WrapSurface) : null;
}

export interface WrapRow {
  surface: WrapSurface;
  label: string;
  sales: number;
  cents: number;
  /** Sales per network ("tcgplayer", "ebay", "amazon"). */
  byNetwork: Record<string, number>;
}

/** Orders and earnings (in `display`) per surface, across the tagged networks, biggest first. */
export function wrapBreakdown(sources: readonly { key: string; tags?: readonly TagDay[] }[], range: RangeKey, today: string, display: string): WrapRow[] {
  const m = new Map<WrapSurface, WrapRow>();
  for (const s of sources) {
    for (const r of s.tags ?? []) {
      const surface = wrapSurfaceOfTag(r.tag);
      if (!surface || !inRange(r.day, range, today)) continue;
      const row = m.get(surface) ?? { surface, label: WRAP_SURFACE_LABEL[surface], sales: 0, cents: 0, byNetwork: {} };
      row.sales += r.sales;
      row.cents += toDisplay(r.cents, r.currency, display);
      row.byNetwork[s.key] = (row.byNetwork[s.key] ?? 0) + r.sales;
      m.set(surface, row);
    }
  }
  return [...m.values()].sort((a, b) => b.cents - a.cents || b.sales - a.sales);
}
