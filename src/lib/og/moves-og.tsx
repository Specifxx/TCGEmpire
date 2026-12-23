// The link picture of a ranked list of price moves: the Hot 40 snapshot and /movers. The picture IS the list (a Reddit link post
// shows only its title and this picture): three rows on the left, three on the right, each with the card, its real move and its
// prices, exactly as the page lists them.
import React from "react";
import { formatMoney } from "@/lib/format";
import { OG_DOWN, OG_GROUND, OG_INK, OG_MUTED, OG_SOFT, OG_UP, OgBrand } from "@/lib/og/kit-og";

export interface MoveRow {
  id: string;
  name: string;
  /** Data URL, or null for a plain tile. */
  art: string | null;
  /** Signed percent; null when there is nothing a week ago to compare with. */
  pct: number | null;
  /** "US$8.00" now, and a week ago where the list has it. */
  now: string | null;
  before?: string | null;
}

export interface MoveColumn {
  title: string;
  tone: "up" | "down" | "plain";
  rows: MoveRow[];
  /** Said instead of rows when the list is empty. */
  empty: string;
}

export interface MovesOg {
  /** "Riftbound price movers" */
  title: string;
  /** "7 days to 22 December 2026" */
  sub: string;
  left: MoveColumn;
  right: MoveColumn;
  /** How the numbers are measured, in one line. */
  foot: string;
  /** "riftcompare.com/movers" */
  path: string;
}

/** Satori has no ellipsis over two lines, so a long name is cut here. */
const clip = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`);

/** "+8.2%", "−1.4%", or null for a price that has not moved (under 0.05%), which is neither a rise nor a drop. */
export function moveText(pct: number | null): string | null {
  if (pct == null || Math.abs(pct) < 0.05) return null;
  return `${pct > 0 ? "+" : "−"}${Math.abs(pct).toFixed(1)}%`;
}

/** "US$42.59", and "US$1,368" from a thousand up: two such prices with their cents do not fit a row. */
export function ogMoney(cents: number, currency: string): string {
  return Math.abs(cents) < 100_000 ? formatMoney(cents, currency) : formatMoney(Math.round(cents / 100) * 100, currency).slice(0, -3);
}

function Row({ r }: { r: MoveRow }) {
  const move = moveText(r.pct);
  const up = (r.pct ?? 0) > 0;
  const price = move && r.before && r.now ? `${r.before} to ${r.now}` : r.now;
  // "US$399.99 to US$799.99" beside "+100.0%" ran over the edge of its row at the usual size.
  const priceSize = (price?.length ?? 0) > 21 ? 20 : 23;
  return (
    <div style={{ display: "flex", alignItems: "center", height: 134, padding: 9, borderRadius: 16, background: "rgba(159,179,195,0.10)" }}>
      {r.art ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={r.art} alt="" aria-hidden="true" width={83} height={116} style={{ width: 83, height: 116, borderRadius: 6, objectFit: "cover" }} />
      ) : (
        <div style={{ display: "flex", width: 83, height: 116, borderRadius: 6, background: "rgba(159,179,195,0.14)" }} />
      )}
      <div style={{ display: "flex", flexDirection: "column", width: 424, marginLeft: 18 }}>
        <div style={{ display: "flex", fontSize: 25, fontWeight: 600, color: OG_SOFT, lineHeight: 1.16 }}>{clip(r.name, 56)}</div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 9 }}>
          {move ? (
            <div style={{ display: "flex", marginRight: 14, padding: "1px 12px 3px", borderRadius: 999, background: up ? "rgba(52,209,126,0.16)" : "rgba(251,113,133,0.16)", color: up ? OG_UP : OG_DOWN, fontSize: 30, fontWeight: 800 }}>{move}</div>
          ) : null}
          {price ? <div style={{ display: "flex", fontSize: priceSize, fontWeight: 600, color: move ? OG_MUTED : OG_SOFT, whiteSpace: "nowrap" }}>{price}</div> : null}
          {!move ? <div style={{ display: "flex", marginLeft: price ? 14 : 0, fontSize: 21, fontWeight: 600, color: OG_MUTED }}>{r.pct == null ? "no price a week ago" : "same as last week"}</div> : null}
        </div>
      </div>
    </div>
  );
}

function Column({ c }: { c: MoveColumn }) {
  const color = c.tone === "up" ? OG_UP : c.tone === "down" ? OG_DOWN : OG_INK;
  return (
    <div style={{ display: "flex", flexDirection: "column", width: 543, gap: 9 }}>
      <div style={{ display: "flex", fontSize: 27, fontWeight: 800, color, marginBottom: 2 }}>{c.title}</div>
      {c.rows.length ? c.rows.slice(0, 3).map((r) => <Row key={r.id} r={r} />) : <div style={{ display: "flex", fontSize: 24, fontWeight: 600, color: OG_MUTED }}>{c.empty}</div>}
    </div>
  );
}

export function MovesPicture(p: MovesOg) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: "30px 50px 24px", background: OG_GROUND, fontFamily: "Geist" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <OgBrand height={44} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <div style={{ display: "flex", fontSize: 32, fontWeight: 800, color: OG_INK, letterSpacing: -0.8, lineHeight: 1.1 }}>{p.title}</div>
          <div style={{ display: "flex", marginTop: 3, fontSize: 20, fontWeight: 600, color: OG_MUTED }}>{p.sub}</div>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14 }}>
        <Column c={p.left} />
        <Column c={p.right} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "auto", fontSize: 18, fontWeight: 600, color: OG_MUTED }}>
        <div style={{ display: "flex" }}>{p.foot}</div>
        <div style={{ display: "flex", color: OG_SOFT }}>{p.path}</div>
      </div>
    </div>
  );
}
