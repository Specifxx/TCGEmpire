"use client";

// Sends the visit steps and the landing page's real speed for one visit in three (lib/visit-signals.ts). Renders nothing.
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { track } from "@vercel/analytics";
import { isAutomatedBrowser } from "@/lib/automated-browser";
import { CLS_EDGES, INP_EDGES, LCP_EDGES, STEPS, VS_EVENT, VS_KEY, VS_WEIGHT, bucket, pageClass, parseVisit, visitStep, type VisitState, type VisitStep } from "@/lib/visit-signals";

const device = () => (window.innerWidth < 768 ? "phone" : "desk");

// `track()` drops an event while `window.va` does not exist yet, and on some sites it only exists after the consent check: wait up
// to 15 s. A visitor who never allows analytics is never counted, the same as their page views.
function send(name: string, props: Record<string, string | number>, tries = 0): void {
  try {
    if (typeof (window as unknown as { va?: unknown }).va === "function") track(name, props);
    else if (tries < 30) window.setTimeout(() => send(name, props, tries + 1), 500);
  } catch {
    /* never in the way of the page */
  }
}

/** This visit's record: made on the first page, kept in the tab. A tab opened from our own page is the same visit, so it is left out. */
function visit(products: readonly string[]): VisitState {
  const had = parseVisit(window.sessionStorage.getItem(VS_KEY));
  if (had) return had;
  let fromUs = false;
  try {
    fromUs = !!document.referrer && new URL(document.referrer).host === window.location.host;
  } catch {
    /* an odd referrer is not ours */
  }
  const v: VisitState = { c: !fromUs && !isAutomatedBrowser() && Math.random() < 1 / VS_WEIGHT ? 1 : 0, l: pageClass(window.location.pathname, products), s: [] };
  window.sessionStorage.setItem(VS_KEY, JSON.stringify(v));
  return v;
}

function reached(step: VisitStep): void {
  const v = parseVisit(window.sessionStorage.getItem(VS_KEY));
  if (!v || !v.c || v.s.includes(step)) return;
  v.s.push(step);
  window.sessionStorage.setItem(VS_KEY, JSON.stringify(v));
  send("visit_step", { k: `${device()}:${v.l}:${step}`, w: VS_WEIGHT });
}

interface Shift extends PerformanceEntry {
  value: number;
  hadRecentInput: boolean;
}

/** Largest paint, slowest response to a tap and layout shift of this page load, sent once when the visitor leaves or hides it. */
function watchSpeed(page: string): void {
  if (typeof PerformanceObserver === "undefined" || document.visibilityState !== "visible") return;
  let lcp = 0;
  let inp = 0;
  let cls = 0;
  let run = 0;
  let first = 0;
  let last = 0;
  let sent = false;
  const observers: PerformanceObserver[] = [];
  const watch = (type: string, on: (e: PerformanceEntry) => void, more: Record<string, unknown> = {}) => {
    try {
      const o = new PerformanceObserver((l) => l.getEntries().forEach(on));
      o.observe({ type, buffered: true, ...more } as PerformanceObserverInit);
      observers.push(o);
    } catch {
      /* this browser does not measure it */
    }
  };
  watch("largest-contentful-paint", (e) => (lcp = e.startTime));
  watch("first-input", (e) => (inp = Math.max(inp, e.duration)));
  watch("event", (e) => {
    if ((e as unknown as { interactionId?: number }).interactionId) inp = Math.max(inp, e.duration);
  }, { durationThreshold: 40 });
  watch("layout-shift", (e) => {
    const s = e as Shift;
    if (s.hadRecentInput) return;
    // Google's session window: shifts under 1 s apart, 5 s at most; the score is the worst window.
    if (run && s.startTime - last < 1000 && s.startTime - first < 5000) run += s.value;
    else {
      run = s.value;
      first = s.startTime;
    }
    last = s.startTime;
    cls = Math.max(cls, run);
  });
  const leave = () => {
    if (document.visibilityState !== "hidden" || sent) return;
    sent = true;
    observers.forEach((o) => o.disconnect());
    if (!lcp) return;
    const at = `${device()}:${page}:`;
    send("page_speed", { lcp: at + bucket(lcp, LCP_EDGES), cls: at + bucket(cls, CLS_EDGES), ...(inp ? { inp: at + bucket(inp, INP_EDGES) } : {}), w: VS_WEIGHT });
  };
  document.addEventListener("visibilitychange", leave);
}

/** `products`: the first path segments whose child is a product page on this site. */
export function VisitSignals({ products }: { products: readonly string[] }) {
  const pathname = usePathname();
  const quickViewAt = useRef(-Infinity);

  useEffect(() => {
    if (window.location.pathname.startsWith("/admin")) return;
    const offs: (() => void)[] = [];
    try {
      const v = visit(products);
      if (!v.c) return;
      if (!v.s.length) watchSpeed(v.l);
      const on = (type: string, fn: (e: Event) => void, target: EventTarget = document) => {
        const safe = (e: Event) => {
          try {
            fn(e);
          } catch {
            /* storage blocked: count nothing */
          }
        };
        target.addEventListener(type, safe, { capture: true, passive: true });
        offs.push(() => target.removeEventListener(type, safe, { capture: true }));
      };
      on(VS_EVENT, (e) => {
        const step = (e as CustomEvent<VisitStep>).detail;
        if (!STEPS.includes(step)) return;
        if (step === "qv") quickViewAt.current = Date.now();
        reached("act");
        reached(step);
      }, window);
      const acts = ["pointerdown", "keydown", "touchstart", "wheel", "mousemove"];
      let acted = v.s.includes("act");
      for (const a of acts)
        on(a, (e) => {
          if (acted || !e.isTrusted) return;
          acted = true;
          reached("act");
        });
      on("input", (e) => {
        if ((e.target as Element | null)?.matches?.('input[type="search"], input[role="combobox"], input[role="searchbox"], input[name="q"]')) visitStep("search");
      });
      on("change", (e) => {
        if ((e.target as Element | null)?.matches?.('main select, main input[type="checkbox"], main input[type="radio"], main input[type="range"]')) visitStep("filter");
      });
      on("submit", (e) => {
        if ((e.target as Element | null)?.querySelector?.('input[type="email"]')) visitStep("email");
      });
      reached("land");
    } catch {
      /* storage blocked: count nothing */
    }
    return () => offs.forEach((off) => off());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one set of listeners for the page load
  }, []);

  // The product step. A quick view puts the product's URL in the address bar while it is open: that is `qv`, not a product page.
  useEffect(() => {
    if (!pathname || pageClass(pathname, products) !== "product") return;
    const t = window.setTimeout(() => {
      try {
        if (Date.now() - quickViewAt.current > 2000) reached("product");
      } catch {
        /* storage blocked: count nothing */
      }
    }, 600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `products` is a constant of the site
  }, [pathname]);
  return null;
}
