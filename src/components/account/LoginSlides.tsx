"use client";

import { useEffect, useState } from "react";
import { JoinArt, JoinDefs, JoinDots, JoinHills } from "./JoinArt";

// The panel beside the sign-in buttons on /login (owner, 2026-12-25: a pale, drawn panel, never one solid colour, and pale in dark mode
// too). It sells the FREE account, one benefit a slide: never a price or Premium. One slide every 6 s, paused on hover and focus, none
// under prefers-reduced-motion; every slide sits in the same grid cell, so the height never changes. The same drawings
// (JoinArt.tsx) as the sister sites; the colours are the `join` block at the end of globals.css.

const SLIDES = [
  {
    key: "alerts",
    scene: "alert",
    kicker: "Price alerts",
    title: "Name your price. We email you.",
    body: "Set a target on any Riftbound card or box, and get an email when a store goes under it.",
  },
  {
    key: "portfolio",
    scene: "binder",
    kicker: "Portfolio",
    title: "See what your collection is worth",
    body: "Add the cards you own and follow their value as store prices move.",
  },
  {
    key: "deals",
    scene: "deal",
    kicker: "Deals",
    title: "Today's top three deals",
    body: "A free account opens the top three rows of Deal Finder and Rising Cards.",
  },
  {
    key: "free",
    scene: "pass",
    kicker: "No password",
    title: "Free, in one tap",
    body: "Continue with Google or Discord, or get a sign-in link by email. Comparing prices stays free for everyone.",
  },
] as const;

export function LoginSlides({ className = "" }: { className?: string }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % SLIDES.length), 6000);
    return () => clearInterval(t);
  }, [paused]);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Why create a free RiftCompare account"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`join-panel ${className}`}
    >
      <JoinDefs />
      <JoinHills />
      <div className="join-slides">
        {SLIDES.map((x, n) => (
          <div key={x.key} role="group" aria-roledescription="slide" aria-label={`${n + 1} of ${SLIDES.length}`} aria-hidden={n !== i} className="join-slide">
            <JoinArt scene={x.scene} />
            <div className="join-words">
              <p className="join-kicker">{x.kicker}</p>
              <p className="join-title font-display">{x.title}</p>
              <p className="join-body">{x.body}</p>
            </div>
          </div>
        ))}
      </div>
      <JoinDots n={SLIDES.length} i={i} set={setI} />
    </section>
  );
}
