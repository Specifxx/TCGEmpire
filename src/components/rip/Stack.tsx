"use client";
import { useEffect, useRef, useState } from "react";
import { HoloCard, lightAt } from "./Card";
import type { Tier } from "./kit";
import * as sfx from "./sfx";

export interface StackCard { key: string; src?: string | null; name: string; tier: Tier; slot: string; /** A hit: it comes up face down, and a tap turns it over. */ secret?: boolean }

/** The pulled cards in the hand, face up. Swipe (or tap) the front card away to see the next; drag it down slowly to
 *  edge the card behind it, as you would with a real pack. The rarest slots come last, and a hit comes up face down. */
export function Stack({ cards, index, turned, onTurn, onNext, onEdge }: {
  cards: StackCard[];
  index: number;
  /** The front card has been turned over (only a `secret` card asks). */
  turned: boolean;
  onTurn: () => void;
  onNext: () => void;
  onEdge?: () => void;
}) {
  const top = useRef<HTMLDivElement | null>(null);
  const g = useRef<{ id: number; x0: number; y0: number; t0: number; x: number; y: number; vx: number; lt: number } | null>(null);
  const [flying, setFlying] = useState<{ key: string; dx: number; dy: number; rot: number } | null>(null);
  const edged = useRef(false);

  // A new front card: reset its pose.
  useEffect(() => {
    const el = top.current;
    if (!el) return;
    el.style.transition = "";
    el.style.transform = "";
    edged.current = false;
  }, [index]);

  const hidden = !!cards[index]?.secret && !turned;
  const turn = (el: HTMLElement) => {
    el.style.transition = "transform .45s cubic-bezier(.2,1.5,.4,1)";
    el.style.transform = "";
    onTurn();
  };

  const pose = (el: HTMLElement, dx: number, dy: number) => {
    el.style.transform = `translate3d(${dx}px, ${dy}px, 40px) rotate(${dx * 0.05}deg) rotateY(${dx * 0.06}deg) rotateX(${-dy * 0.035}deg)`;
  };

  const throwCard = (dx: number, dy: number) => {
    const c = cards[index];
    if (!c) return;
    sfx.flick();
    const dir = dx === 0 ? -1 : Math.sign(dx);
    setFlying({ key: c.key, dx: dir * Math.max(window.innerWidth * 0.7, 420), dy: dy * 1.5 - 60, rot: dir * 28 });
    setTimeout(() => setFlying(null), 380);
    onNext();
  };

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const now = performance.now();
    g.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: now, x: 0, y: 0, vx: 0, lt: now };
    e.currentTarget.style.transition = "none";
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = g.current;
    const el = e.currentTarget;
    if (!s || s.id !== e.pointerId) return;
    const now = performance.now();
    const x = e.clientX - s.x0;
    // Dragging down is resisted a little, like pulling a card against the one behind it.
    const y = (e.clientY - s.y0) * (e.clientY > s.y0 ? 0.85 : 0.5);
    s.vx = (x - s.x) / Math.max(1, now - s.lt);
    s.x = x;
    s.y = y;
    s.lt = now;
    pose(el, x, y);
    const r = el.getBoundingClientRect();
    lightAt(el.querySelector(".rp-hc") as HTMLElement, Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
    if (!edged.current && y > 40 && Math.abs(x) < 60) {
      edged.current = true;
      onEdge?.();
    }
  };
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = g.current;
    const el = e.currentTarget;
    if (!s || s.id !== e.pointerId) return;
    g.current = null;
    const dt = performance.now() - s.t0;
    const dist = Math.hypot(s.x, s.y);
    lightAt(el.querySelector(".rp-hc") as HTMLElement, 0.5, 0.5, true);
    if (hidden && (dist < 8 || Math.abs(s.x) > 60)) return turn(el);
    if (dist < 8 && dt < 350) return throwCard(-1, 0); // a tap
    if (Math.abs(s.x) > 100 || (Math.abs(s.vx) > 0.6 && Math.abs(s.x) > 30)) return throwCard(s.x, s.y);
    el.style.transition = "transform .45s cubic-bezier(.2,1.5,.4,1)";
    el.style.transform = "";
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      if (hidden) return onTurn();
      throwCard(e.key === "ArrowRight" ? 1 : -1, 0);
    }
  };

  const rest = cards.slice(index, index + 4);
  return (
    <div className="rp-stack" aria-live="polite">
      {rest
        .map((c, i) => (
          <div
            key={c.key}
            ref={i === 0 ? top : undefined}
            className={`rp-slot ${i === 0 ? "front" : ""}`}
            style={{ zIndex: 10 - i, ["--i" as string]: i }}
            onPointerDown={i === 0 ? down : undefined}
            onPointerMove={i === 0 ? move : undefined}
            onPointerUp={i === 0 ? up : undefined}
            onPointerCancel={i === 0 ? up : undefined}
            tabIndex={i === 0 ? 0 : -1}
            onKeyDown={i === 0 ? key : undefined}
            aria-label={i === 0 ? (hidden ? "A hit, face down. Press Enter to turn it over." : `${c.name || "A common card"}. Swipe or press Enter for the next card.`) : undefined}
          >
            <HoloCard src={c.src} alt={i === 0 && !hidden ? c.name : ""} tier={c.tier} tilt={i === 0} back={!!c.secret && (i > 0 || !turned)} className={i === 0 && !hidden ? "reveal" : ""} />
          </div>
        ))
        .reverse()}
      {flying && (
        <div className="rp-slot flying" style={{ ["--fx" as string]: `${flying.dx}px`, ["--fy" as string]: `${flying.dy}px`, ["--fr" as string]: `${flying.rot}deg`, zIndex: 20 }}>
          <HoloCard src={cards.find((c) => c.key === flying.key)!.src} alt="" tier={cards.find((c) => c.key === flying.key)!.tier} tilt={false} />
        </div>
      )}
    </div>
  );
}
