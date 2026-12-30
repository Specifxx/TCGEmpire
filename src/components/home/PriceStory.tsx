"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { Story } from "@/lib/price-story";
import { StoryLink, storyEvent, useStoryKey } from "./story-site";
import { useMovingStage } from "./use-moving-stage";

// What the site does, shown while the page scrolls (owner, 2026-12-29: "it visually like shows you like what our website does ... like the
// price rows and everything in a very, very like very cool dynamic visual way"). One real product on one still stage: its name is typed, the
// shops' prices arrive, they fall into order with the cheapest on top, then its price line draws. The same file on every site that has it; the
// site's own link, market and event are in ./story-site. The scene only moves by opacity and transform (globals.css `story:start`), and is
// hidden from a screen reader, who gets the four steps and the link in words.
const STEPS = 4;

function steps(s: Story, site: string, hint: string): { title: string; body: string }[] {
  const dearest = s.rows[s.rows.length - 1];
  return [
    { title: "Search for it", body: hint },
    { title: "See what every store asks", body: `${s.stores} stores in ${s.place} have this one in stock today. Here are ${s.rows.length} of them.` },
    { title: "Every price in one list", body: `The highest here asks ${dearest.more.slice(1)} more than the lowest for the same thing. You pick the store, and buy from it, never from us.` },
    s.line
      ? { title: "Buy now, or wait", body: `See its cheapest price for the last ${s.line.days} days. ${site} can email you when it drops.` }
      : { title: "Buy now, or wait", body: `Not today? ${site} can email you when the price drops.` },
  ];
}

export function PriceStory({ stories, only, first, site, hint }: { stories: Partial<Record<string, Story>>; /** The page's own market, when it has one. */ only?: string; /** The market shown when the visitor's has no story. */ first: string; site: string; hint: string }) {
  const mine = useStoryKey(only);
  const key = stories[mine] ? mine : first;
  const s = stories[key];
  const { at, go, pin, stage } = useMovingStage(s ? STEPS : 0, key);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setSeen(true), io.disconnect()), { threshold: 0.45 });
    io.observe(el);
    return () => io.disconnect();
  }, [stage]);
  if (!s) return null;
  const words = steps(s, site, hint);
  const type = { "--ps-type": `${s.query.length * 70}ms`, "--ps-keys": `steps(${s.query.length})` } as CSSProperties;
  return (
    <section className="ps" aria-labelledby="ps-h" data-price-story="">
      <div ref={pin} className="ps-pin" style={{ "--n": STEPS } as CSSProperties}>
        <div ref={stage} className="ps-stage" data-step={at + 1} data-in={seen ? "" : undefined}>
          <div className="ps-words">
            <h2 id="ps-h">One search. Every store. Cheapest first.</h2>
            <ol className="ps-steps">
              {words.map((w, i) => (
                <li key={w.title} data-on={i === at ? "" : undefined} data-past={i < at ? "" : undefined}>
                  <button
                    type="button"
                    aria-current={i === at ? "step" : undefined}
                    onClick={() => {
                      storyEvent(`step:${i + 1}`);
                      go(i);
                    }}
                  >
                    <span className="ps-no" aria-hidden="true">
                      {i + 1}
                    </span>
                    {w.title}
                  </button>
                  <p>
                    <b aria-hidden="true">{w.title}</b>
                    {w.body}
                  </p>
                </li>
              ))}
            </ol>
            <StoryLink href={s.href} className="ps-go" onClick={() => storyEvent("open")}>
              See all {s.stores} prices <span aria-hidden="true">→</span>
              <span className="sr-only"> for {s.name}</span>
            </StoryLink>
          </div>
          <div className="ps-scene" aria-hidden="true">
            <i className="ps-light" />
            <div className="ps-screen">
              <div className="ps-bar" style={type}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.8-3.8" />
                </svg>
                <span className="ps-typed">
                  <span>{s.query}</span>
                  <i />
                </span>
              </div>
              <div className="ps-view">
                <ul className="ps-hits">
                  {s.hits.map((h, i) => (
                    <li key={h.name} style={{ "--i": i } as CSSProperties}>
                      <span className="ps-pic">{h.img && <img src={h.img} alt={h.name} width={48} height={48} loading="lazy" decoding="async" />}</span>
                      <span className="ps-name">{h.name}</span>
                      <b>{h.price}</b>
                    </li>
                  ))}
                </ul>
                <div className="ps-item">
                  <span className="ps-pic">{s.img && <img src={s.img} alt={s.name} width={48} height={48} loading="lazy" decoding="async" />}</span>
                  <span className="ps-name">{s.name}</span>
                </div>
                <div className="ps-rows">
                  {s.rows.map((r, i) => (
                    <div key={r.store} className="ps-row" style={{ "--to": i, "--from": r.from, "--part": r.part } as CSSProperties}>
                      <i className="ps-len" />
                      <span className="ps-store">{r.store}</span>
                      {i === 0 ? <span className="ps-best">Best price</span> : <span className="ps-more">{r.more}</span>}
                      <b>{r.price}</b>
                    </div>
                  ))}
                </div>
                <div className="ps-wait">
                  {s.line && (
                    <div className="ps-chart">
                      <svg viewBox="0 0 320 96" preserveAspectRatio="none">
                        <path d={s.line.area} className="ps-area" />
                        <path d={s.line.d} className="ps-line" vectorEffect="non-scaling-stroke" />
                      </svg>
                      <i className="ps-dot" style={{ top: `${s.line.end}%` }} />
                      <span className="ps-hi">{s.line.high}</span>
                      {s.line.low !== s.line.high && <span className="ps-lo">{s.line.low}</span>}
                    </div>
                  )}
                  <span className="ps-bell">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0" />
                    </svg>
                    Email me under {s.rows[0].price}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="ps-run" aria-hidden="true" />
      </div>
    </section>
  );
}
