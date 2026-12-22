// Two link pictures made of real cards beside a few words: a FAN of three (a set, the virtual packs, a tool) and a WALL of six (a
// gallery). The words say what the page is; no price and no list that goes stale, because every platform keeps its own copy.
import React from "react";
import { OG_GROUND, OG_INK, OG_MUTED, OG_SOFT, OgBrand, OgMark } from "@/lib/og/kit-og";

export interface CardsOg {
  /** Small line over the title: "Riftbound". */
  kicker: string;
  /** The big words: "Legacy". */
  title: string;
  /** What the page is, in one line: "Every card shown so far". */
  line: string;
  /** One quiet fact under it: "17 cards · out 29 January 2027". */
  sub?: string | null;
  /** Card art as data URLs, the most striking first. */
  arts: string[];
  /** A product photo (white ground) in front of two cards, for a page about a box. */
  product?: string | null;
}

/** Card art is 744 x 1039. */
const RATIO = 1039 / 744;
// "Vendetta" at 104 is 458 pixels wide and the cards start at 540.
const titleSize = (s: string) => (s.length <= 8 ? 104 : s.length <= 9 ? 90 : s.length <= 13 ? 72 : s.length <= 20 ? 62 : 54);

function Words({ p, width }: { p: CardsOg; width: number }) {
  const size = titleSize(p.title);
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width, height: 630, padding: "52px 0 46px 60px" }}>
      <OgBrand />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 34, fontWeight: 600, color: OG_MUTED }}>{p.kicker}</div>
        <div style={{ display: "flex", marginTop: 4, fontSize: size, fontWeight: 800, color: OG_INK, letterSpacing: -size * 0.038, lineHeight: 1.02 }}>{p.title}</div>
        <div style={{ display: "flex", marginTop: 20, fontSize: 33, fontWeight: 600, color: OG_SOFT, lineHeight: 1.22 }}>{p.line}</div>
        {p.sub && <div style={{ display: "flex", marginTop: 8, fontSize: 27, fontWeight: 600, color: OG_MUTED, lineHeight: 1.25 }}>{p.sub}</div>}
      </div>
      <div style={{ display: "flex", fontSize: 24, fontWeight: 600, color: OG_MUTED }}>riftcompare.com</div>
    </div>
  );
}

const Ground = ({ children }: { children: React.ReactNode }) => (
  <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", overflow: "hidden", background: OG_GROUND, fontFamily: "Geist" }}>{children}</div>
);

const Card = ({ src, w, style }: { src: string; w: number; style?: React.CSSProperties }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={src} alt="" aria-hidden="true" width={w} height={Math.round(w * RATIO)} style={{ borderRadius: Math.round(w * 0.055), ...style }} />
);

/**
 * Three cards fanned out, the first in the middle and in front; or a product with two cards behind it. One or two cards alone stand
 * upright, and a set nobody has shown a card of yet has the mark in their place.
 */
export function CardFan(p: CardsOg) {
  const shadow = "0 14px 30px rgba(0,0,0,0.5)";
  const at = (left: number, top: number, turn = 0): React.CSSProperties => ({ position: "absolute", left, top, boxShadow: shadow, ...(turn ? { transform: `rotate(${turn}deg)` } : {}) });
  if (p.product && p.arts.length >= 2) {
    return (
      <Ground>
        <Words p={p} width={560} />
        <Card src={p.arts[0]} w={262} style={at(566, 66, -7)} />
        <Card src={p.arts[1]} w={262} style={at(880, 66, 7)} />
        <div style={{ ...at(676, 206), display: "flex", alignItems: "center", justifyContent: "center", width: 356, height: 356, borderRadius: 24, background: "#ffffff" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.product} alt="" aria-hidden="true" width={316} height={316} style={{ objectFit: "contain" }} />
        </div>
      </Ground>
    );
  }
  const [mid, left, right] = p.arts;
  // Back to front: the middle card is drawn last, over the other two. A list, not a fragment: satori lays a fragment out as a box.
  const cards =
    left && right
      ? [{ src: left, w: 250, style: at(560, 128, -8) }, { src: right, w: 250, style: at(905, 128, 8) }, { src: mid, w: 306, style: at(704, 101) }]
      : left
        ? [{ src: mid, w: 290, style: at(566, 112) }, { src: left, w: 290, style: at(872, 112) }]
        : mid
          ? [{ src: mid, w: 340, style: at(760, 78) }]
          : [];
  return (
    <Ground>
      <Words p={p} width={cards.length ? 560 : 720} />
      {cards.length === 0 && <OgMark size={400} style={{ position: "absolute", left: 742, top: 115 }} />}
      {cards.map((c) => (
        <Card key={c.style.left as number} {...c} />
      ))}
    </Ground>
  );
}

/** Six cards in two rows, filling the height. Fewer than six fall back to the fan. */
export function CardWall(p: CardsOg) {
  if (p.arts.length < 6) return CardFan(p);
  const w = 192;
  const gap = 14;
  return (
    <Ground>
      <Words p={p} width={556} />
      <div style={{ display: "flex", flexWrap: "wrap", position: "absolute", left: 556, top: 40, width: 3 * w + 2 * gap, gap }}>
        {p.arts.slice(0, 6).map((a, i) => (
          <Card key={i} src={a} w={w} />
        ))}
      </div>
    </Ground>
  );
}
