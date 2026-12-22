import React from "react";
import { formatMoney } from "@/lib/format";
import { cardImageForOg } from "@/lib/card-image-url";
import { ogArt } from "@/lib/og/kit-og";
import { MovesPicture, ogMoney } from "@/lib/og/moves-og";
import { hotListName, weekMove, type RisingSnapshotDrop, type RisingSnapshotPick } from "@/lib/rising-snapshot";

// The Hot 40 share image's composition, as a pure function of the frozen data.
//
// SEPARATE FROM THE ROUTE ON PURPOSE. A Next image route may only export the
// handful of names Next recognises (default, alt, size, contentType, runtime…),
// so a helper exported from opengraph-image.tsx is rejected by `next build`
// even though `tsc` accepts it — the same trap that moved the /gallery title
// builders into lib/gallery-seo.ts. Keeping the composition here also means it
// can be rendered and LOOKED AT without a database: scripts/render-hot40-og.tsx
// draws it from a fixture, which is how the layout was checked before it
// shipped rather than after.
export const HOT40_SIZE = { width: 1200, height: 630 };

const GREEN = "#34d17e";
// The brand mark and name (2026-10-16 rebrand, lib/brand.ts ORANGE_LIGHT).
// GREEN above stays: it is a price move, not the brand.
const BRAND = "#34d17e";
const ROSE = "#fb7185";
const SLATE = "#94a3b8";

/** "+8.2%" / "−1.4%" — the sign is explicit so a reader never has to infer it. */
function delta(v: number): string {
  return `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}%`;
}

// THE MOVE IS weekMove(), NOT trend7 (2026-09-25). On a payload minted from the
// rebuilt ranking, a pick with nothing comparable a week ago has a NULL move —
// and trend7 carries it as 0, which this image used to print as a green
// "+0.0% 7d" (and "+0.0% 30d") on the social card. Null draws a dash in grey.
// A 30-day figure is drawn only for a legacy payload, where it was real; the
// rebuilt ranking has no 30-day move.
const moveColor = (m: number | null) => (m == null ? SLATE : m >= 0 ? GREEN : ROSE);

/** Satori has no ellipsis, so long names are cut here rather than overflowing. */
function clip(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;
}

// cardImageForOg, NOT cardImageSrc: the mirror is WebP and satori cannot
// decode it — see that helper's comment. Null means "draw the placeholder".
const artOf = (p: RisingSnapshotPick | undefined): string | null =>
  p ? cardImageForOg({ imageThumbUrl: p.imageThumbUrl }) : null;

/** One of the two runner-up rows: rank, art, name, week-on-week move. */
function Runner({ p, rank }: { p: RisingSnapshotPick; rank: number }) {
  const m = weekMove(p);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ display: "flex", width: 22, fontSize: 24, fontWeight: 800, color: "#64748b" }}>{String(rank)}</div>
      {artOf(p) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={artOf(p)!} alt="" aria-hidden="true" width={40} height={56} style={{ width: 40, height: 56, borderRadius: 5, objectFit: "cover" }} />
      ) : (
        <div style={{ display: "flex", width: 40, height: 56, borderRadius: 5, background: "rgba(148,163,184,0.12)" }} />
      )}
      <div style={{ display: "flex", flex: 1, fontSize: 26, fontWeight: 600, color: "#cbd5e1" }}>
        {clip(p.displayName, 24)}
      </div>
      <div style={{ display: "flex", fontSize: 26, fontWeight: 800, color: moveColor(m) }}>{m == null ? "—" : delta(m)}</div>
    </div>
  );
}


/** The cards' pictures as data URLs, by card id. */
export type Hot40Arts = ReadonlyMap<string, string | null>;

/** The six pictures the split layout draws, read before the drawing starts (lib/og/kit-og.tsx): satori would fetch each with no time limit. */
export async function hot40Arts(picks: RisingSnapshotPick[], drops: RisingSnapshotDrop[]): Promise<Hot40Arts> {
  const cards = [...picks.slice(0, 3), ...drops.slice(0, 3)];
  const arts = await ogArt(cards.map((c) => ({ imageThumbUrl: c.imageThumbUrl })), 300);
  return new Map(cards.map((c, i) => [c.id, arts[i]]));
}

/**
 * Half rises, half drops (owner, 2026-11-20, from a Reddit reply to a Hot 40 post: "show me the biggest drops"): the
 * Hot 40's top three on the left with their week-on-week moves, the week's three biggest price drops on the right, both
 * frozen in the payload. Drawn only for a snapshot that carries drops; older ones keep the layout below.
 */
function SplitImage({ picks, drops, dateLabel, arts }: { picks: RisingSnapshotPick[]; drops: RisingSnapshotDrop[]; dateLabel: string | null; arts: Hot40Arts }) {
  const list = `Hot ${picks.length}`;
  return (
    <MovesPicture
      title={`Riftbound ${list}`}
      sub={dateLabel ?? ""}
      left={{
        title: `Top 3 of the ${list}`,
        tone: "plain",
        rows: picks.slice(0, 3).map((p) => ({ id: p.id, name: p.displayName, art: arts.get(p.id) ?? null, pct: weekMove(p), now: p.priceCents != null ? ogMoney(p.priceCents, p.currency) : null })),
        empty: "",
      }}
      right={{
        title: "Biggest drops · 7 days",
        tone: "down",
        rows: drops.slice(0, 3).map((d) => ({ id: d.id, name: d.displayName, art: arts.get(d.id) ?? null, pct: d.pct, before: ogMoney(d.refCents, d.currency), now: ogMoney(d.nowCents, d.currency) })),
        empty: "",
      }}
      foot={`${list}: ranked by demand and price timing. Drops: cheapest price now against 7 days ago, cards $3 and up.`}
      path="riftcompare.com"
    />
  );
}

/**
 * The whole 1200x630 frame. `picks` is the frozen snapshot's list (may be
 * empty), `dateLabel` the already-formatted freeze date (null when unknown),
 * `drops` the frozen week's biggest drops (absent on older snapshots), `arts`
 * the split layout's card pictures (hot40Arts).
 */
export function Hot40Image({ picks, dateLabel, drops, arts = new Map() }: { picks: RisingSnapshotPick[]; dateLabel: string | null; drops?: RisingSnapshotDrop[]; arts?: Hot40Arts }) {
  if (picks.length > 0 && drops && drops.length > 0) return <SplitImage picks={picks} drops={drops} dateLabel={dateLabel} arts={arts} />;
  const top = picks[0];
  const runners = picks.slice(1, 3);
  const name = picks.length > 0 ? hotListName(picks.length) : "RiftCompare Hot 40";
  const art = artOf(top);
  const topMove = top ? weekMove(top) : null;
  const legacy = top ? top.vsLastWeekPct === undefined : false;

  return (

  <div
    style={{
      width: "100%",
      height: "100%",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "48px 60px",
      background: "linear-gradient(135deg, #04131c 0%, #062436 55%, #013951 100%)",
      fontFamily: "sans-serif",
    }}
  >
    {/* ── Left: the list's name, its leader, then the runners-up ─────── */}
    <div style={{ display: "flex", flexDirection: "column", width: 700 }}>
      <div style={{ display: "flex", fontSize: 28, fontWeight: 800, color: BRAND, letterSpacing: -0.5 }}>{name}</div>

      {top ? (
        <div style={{ display: "flex", flexDirection: "column", marginTop: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 40,
                height: 40,
                borderRadius: 9,
                background: BRAND,
                color: "#1e3043",
                fontSize: 24,
                fontWeight: 900,
              }}
            >
              1
            </div>
            <div style={{ display: "flex", fontSize: 44, fontWeight: 800, color: "#ffffff", lineHeight: 1.05 }}>
              {clip(top.displayName, 26)}
            </div>
          </div>

          {/* #1's numbers: price and the week-on-week move (plus the 30-day
              move on a legacy payload, where it was measured). */}
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 16 }}>
            {top.priceCents != null && (
              <div style={{ display: "flex", fontSize: 30, fontWeight: 700, color: "#e2e8f0" }}>
                {formatMoney(top.priceCents, top.currency)}
              </div>
            )}
            {topMove != null && (
              <div
                style={{
                  display: "flex",
                  padding: "5px 13px",
                  borderRadius: 999,
                  background: topMove >= 0 ? "rgba(52,209,126,0.14)" : "rgba(251,113,133,0.14)",
                  color: moveColor(topMove),
                  fontSize: 26,
                  fontWeight: 800,
                }}
              >
                {`${delta(topMove)} vs last week`}
              </div>
            )}
            {legacy && (
              <div style={{ display: "flex", fontSize: 24, fontWeight: 600, color: SLATE }}>
                {`${delta(top.trend30)} 30 days`}
              </div>
            )}
          </div>

          {runners.length > 0 && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 12,
                marginTop: 22,
                paddingTop: 20,
                borderTop: "1px solid rgba(148,163,184,0.18)",
              }}
            >
              {runners.map((p, i) => (
                <Runner key={p.id} p={p} rank={i + 2} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: "flex", marginTop: 18, fontSize: 38, fontWeight: 700, color: "#e2e8f0" }}>
          Riftbound cards ranked by demand and price-timing signals
        </div>
      )}

      <div style={{ display: "flex", marginTop: 24, fontSize: 19, color: "#64748b" }}>
        {dateLabel ? `Frozen ${dateLabel} · riftcompare.com` : "riftcompare.com"}
      </div>
    </div>

    {/* ── Right: #1's own art, still the biggest thing in the frame. ─── */}
    {art ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={art} alt="" aria-hidden="true" width={335} height={468} style={{ width: 335, height: 468, borderRadius: 18, objectFit: "cover" }} />
    ) : (
      <div style={{ display: "flex", width: 335, height: 468, borderRadius: 18, background: "rgba(148,163,184,0.10)" }} />
    )}
  </div>
  );
}
