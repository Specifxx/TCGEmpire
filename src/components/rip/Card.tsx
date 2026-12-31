"use client";
import { createContext, forwardRef, useCallback, useContext, useRef } from "react";
import type { Tier } from "./kit";

/** The words on the back of a card: the site's own, never the publisher's back. */
export const CardBack = createContext<string[]>([]);

/** One trading card with the light on it: a pointer-driven tilt, a glare, and for foils and hits a rainbow foil layer
 *  with sparkle. All CSS (transforms and gradients on the compositor); the JS only writes four custom properties. */
export const HoloCard = forwardRef<HTMLDivElement, {
  /** No picture: the card is drawn plain with its name on it. */
  src?: string | null;
  alt: string;
  tier: Tier;
  tilt?: boolean;
  className?: string;
  style?: React.CSSProperties;
  back?: boolean;
}>(function HoloCard({ src, alt, tier, tilt = true, className = "", style, back = false }, ref) {
  const local = useRef<HTMLDivElement | null>(null);
  const raf = useRef(0);
  const words = useContext(CardBack);
  const set = useCallback((el: HTMLDivElement | null) => {
    local.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  }, [ref]);

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!tilt || e.pointerType === "touch") return;
    const el = local.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => lightAt(el, x, y));
  };
  const leave = () => {
    const el = local.current;
    if (el) lightAt(el, 0.5, 0.5, true);
  };

  return (
    <div ref={set} className={`rp-hc t-${tier} ${back ? "is-back" : ""} ${className}`} style={style} onPointerMove={move} onPointerLeave={leave}>
      <div className="rp-hc-in">
        <div className="rp-hc-front">
          {/* The name sits under the picture: it shows while the picture loads and when there is none. */}
          <span className="rp-hc-name" aria-hidden={!!src}>{alt}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {src && <img src={src} alt={alt} draggable={false} decoding="async" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />}
          {tier !== "base" && <i className="rp-hc-foil" aria-hidden />}
          <i className="rp-hc-glare" aria-hidden />
        </div>
        <div className="rp-hc-back" aria-hidden><b>{words.map((w) => <span key={w}>{w}</span>)}</b></div>
      </div>
    </div>
  );
});

/** Point the light at (x, y) in the card's own 0..1 space; `rest` eases it back to the middle. */
export function lightAt(el: HTMLElement, x: number, y: number, rest = false) {
  el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
  el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
  el.style.setProperty("--rx", `${((0.5 - y) * 22).toFixed(2)}deg`);
  el.style.setProperty("--ry", `${((x - 0.5) * 26).toFixed(2)}deg`);
  el.style.setProperty("--hyp", `${Math.min(1, Math.hypot(x - 0.5, y - 0.5) * 2).toFixed(3)}`);
  el.classList.toggle("lit", !rest);
}
