"use client";

import { type CSSProperties } from "react";
import { storyEvent } from "@/components/home/story-site";
import { useMovingStage } from "@/components/home/use-moving-stage";

// The card scanner page's pinned phone: the app's own screens change on it, one step after another, as the page scrolls (owner, 2027-01-02). It is
// the home page's scroll story stage (use-moving-stage.ts, globals.css `.ps-*`): a fast scroll plays the steps quicker and leaves none out, a tap
// on a step goes straight there, and under reduced motion nothing is pinned. The same file on every site that has a scanner page.
export interface ScannerStep {
  title: string;
  body: string;
  /** A screen in public/img/scanner. */
  screen: string;
  /** What the screen shows, for a screen reader. */
  alt: string;
}

export function ScannerTour({ steps, title }: { steps: ScannerStep[]; title: string }) {
  const { at, go, pin, stage } = useMovingStage(steps.length, "scanner");
  return (
    <section className="ps cs-tour" aria-labelledby="cs-tour-h" data-scanner-tour="">
      <div ref={pin} className="ps-pin" style={{ "--n": steps.length } as CSSProperties}>
        <div ref={stage} className="ps-stage" data-step={at + 1}>
          <div className="ps-words">
            <h2 id="cs-tour-h">{title}</h2>
            <ol className="ps-steps">
              {steps.map((w, i) => (
                <li key={w.title} data-on={i === at ? "" : undefined} data-past={i < at ? "" : undefined}>
                  <button
                    type="button"
                    aria-current={i === at ? "step" : undefined}
                    aria-label={w.title}
                    onClick={() => {
                      storyEvent(`scanner:step:${i + 1}`);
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
          </div>
          <div className="ps-scene">
            <i className="ps-light" aria-hidden="true" />
            <div className="cs-phone">
              {steps.map((w, i) => (
                <img key={w.screen} src={`/img/scanner/${w.screen}.webp`} alt={w.alt} width={508} height={1100} loading="lazy" decoding="async" data-on={i === at ? "" : undefined} data-past={i < at ? "" : undefined} aria-hidden={i !== at} />
              ))}
            </div>
          </div>
        </div>
        <div className="ps-run" aria-hidden="true" />
      </div>
    </section>
  );
}
