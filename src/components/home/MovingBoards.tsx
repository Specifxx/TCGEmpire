"use client";

import { useRef } from "react";
import Link from "next/link";
import { useCountry } from "@/components/CountryProvider";
import { useQuickView } from "@/components/QuickView";
import { planClick } from "@/components/plans/plan-adapter";
import { trackEvent } from "@/lib/analytics";
import { cardThumbProps, productThumb } from "@/lib/card-image-url";
import { COUNTRIES, DEFAULT_COUNTRY } from "@/lib/country";
import { type MovingBoard, type MovingRow } from "@/lib/home-moving";
import { cardImageAlt } from "@/lib/image-alt";
import { PLAN_SITE } from "@/lib/plan-config";
import { has } from "@/lib/plans";
import { useMe } from "@/lib/use-me";
import { useMovingStage, useSwipe } from "./use-moving-stage";

// The boards lie on one stage that stands still while the page scrolls by; one fades into the next where it is, slowly, and a fast
// scroll plays them quicker but skips none (use-moving-stage.ts; owner, 2026-12-29 and 31). The visitor's tap, key or sideways swipe picks a board. Under reduced
// motion, or where the stage does not fit the window, they are plain tabs. Every row is a real link in the server's HTML, and a plain click
// opens the quick view where the product has one.
function Row({ row, n, faded, board }: { row: MovingRow; n: number; faded: boolean; board: string }) {
  const { open } = useQuickView();
  const down = useRef<{ x: number; y: number; t: number } | null>(null);
  const sealed = row.href.startsWith("/sealed/");
  // A plain click on a card opens its quick view; a modified click, a drag or a box goes to the page.
  function onClick(e: React.MouseEvent) {
    trackEvent("home_moving", { k: `open:${board}` });
    if (!row.card) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const d = down.current;
    if (d && (Math.abs(e.clientX - d.x) > 8 || Math.abs(e.clientY - d.y) > 8 || Date.now() - d.t > 600)) return;
    e.preventDefault();
    open(row.card);
  }
  const img = row.img && (sealed ? { src: productThumb(row.img) } : cardThumbProps({ imageThumbUrl: row.img }, "(max-width: 767px) 40vw, 200px"));
  return (
    <li style={{ "--i": n } as React.CSSProperties} className={faded ? "mv-item is-faded" : "mv-item"} aria-hidden={faded || undefined}>
      <Link href={row.href} prefetch={false} tabIndex={faded ? -1 : undefined} onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY, t: Date.now() })} onClick={onClick}>
        <span className={sealed ? "mv-pic mv-box" : "mv-pic"}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {img && <img {...img} alt={cardImageAlt({ name: row.title })} width={200} height={279} loading="lazy" decoding="async" />}
          <span className="mv-badge num" data-tone={row.tone}>
            {row.badge}
          </span>
        </span>
        <span className="mv-price num">{row.price}</span>
        <span className="mv-name">{row.title}</span>
        {row.sub && <span className="mv-sub">{row.sub}</span>}
      </Link>
    </li>
  );
}

export function MovingBoards({ byMarket }: { byMarket: Record<string, MovingBoard[]> }) {
  const { country } = useCountry();
  const { premium, level } = useMe();
  const boards = byMarket[country]?.length ? byMarket[country] : (byMarket[DEFAULT_COUNTRY] ?? []);
  const place = COUNTRIES[byMarket[country]?.length ? country : DEFAULT_COUNTRY].place;
  const count = boards.length;
  const { at, go, pin, stage, tabs } = useMovingStage(count, country);
  const swipe = useSwipe((by) => boards[at + by] && choose(at + by));
  if (!count) return null;
  function choose(i: number, focus = false) {
    trackEvent("home_moving", { k: `tab:${boards[i].id}` });
    go(i);
    if (focus) (tabs.current?.children[i] as HTMLElement | undefined)?.focus({ preventScroll: true });
  }
  function onKey(e: React.KeyboardEvent) {
    const to = e.key === "ArrowRight" ? (at + 1) % count : e.key === "ArrowLeft" ? (at + count - 1) % count : e.key === "Home" ? 0 : e.key === "End" ? count - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    choose(to, true);
  }
  const locked = boards.some((b) => b.plan && !(b.plan === "gold" ? has(level, "gold") : premium));

  return (
    <section className="mv" aria-labelledby="mv-h" data-home-moving="">
      <div ref={pin} className="mv-pin" style={{ "--n": count } as React.CSSProperties}>
        <div ref={stage} className="mv-stage">
          <div className="mv-head">
            <h2 id="mv-h">See what&apos;s moving before you buy</h2>
            <p>From today&apos;s store prices in {place}</p>
          </div>
          <div ref={tabs} className="mv-tabs" role="tablist" aria-label="What's moving" onKeyDown={onKey}>
            {boards.map((b, i) => (
              <button key={b.id} type="button" role="tab" id={`mv-t-${b.id}`} aria-controls={`mv-p-${b.id}`} aria-selected={i === at} tabIndex={i === at ? 0 : -1} onClick={() => choose(i)}>
                {b.label}
              </button>
            ))}
          </div>
          <div className="mv-boards" {...swipe}>
            {boards.map((b, i) => {
              const open = !b.plan || (b.plan === "gold" ? has(level, "gold") : premium);
              return (
                <div
                  key={b.id}
                  role="tabpanel"
                  id={`mv-p-${b.id}`}
                  aria-labelledby={`mv-t-${b.id}`}
                  className="mv-board"
                  data-on={i === at || undefined}
                  data-past={i < at || undefined}
                >
                  <div className="mv-top">
                    <span className="mv-count" aria-hidden="true">
                      {i + 1} / {count}
                    </span>
                    <h3>{b.label}</h3>
                    <p>{b.line}</p>
                    <Link href={b.all.href} prefetch={false} className="mv-all">
                      {b.all.text} <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                  <ul role="list" className="mv-row">
                    {b.rows.map((r, n) => (
                      <Row key={r.key} row={r} n={n} board={b.id} faded={!open && n >= b.free} />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
        <div className="mv-run" aria-hidden="true" />
      </div>
      <p className="mv-foot">
        {locked && (
          <a
            href={PLAN_SITE.plansHref}
            onClick={() => {
              planClick("nav:home");
              trackEvent("premium_locked_click", { feature: `home-${boards[at]?.id}` });
            }}
          >
            Full lists with Premium
          </a>
        )}
        <Link href="/sealed" prefetch={false}>
          Booster boxes and cases
        </Link>
        <Link href="/browse" prefetch={false}>
          Every card
        </Link>
      </p>
    </section>
  );
}
