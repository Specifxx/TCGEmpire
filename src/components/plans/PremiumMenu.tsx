"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { featureId, GOLD_TOOLS, TIER_NAME, TRIAL_DAYS, type PlanLevel } from "@/lib/plans";
import { PLAN_SITE } from "@/lib/plan-config";
import { planClick, usePlan } from "./plan-adapter";
import { SALE } from "@/lib/premium-sale";
import { useSale } from "./sale";
import "./plans.css";

// THE PREMIUM DROP-DOWN (owner, 2026-12-25: "a little drop-down menu of premium, which basically has all the features", on every
// site and on phones). One list for both: a panel under the header on a computer, a row that opens in place in the phone menu.
// The last line is always the plans. The word itself always goes to /premium (owner, 2026-12-30: "if I hover over it, it should have the
// drop down, yes, but if I click on it, it should take me to the page"): the dashboard anyone can open, or a member's own.

// The strongest few from each plan, names only (owner, 2026-12-28: "premium has too much now ... I want it more subtle"). The rest
// are one press away, on the plans, the dashboard and along the top of every tool.
const SHORT = ["movers", "vanishing-stock", "price-gaps", "floor-finder", "set-heat", "store-report"];
interface Item { name: string; href: string }
// A visitor's Silver lines open that feature on the Premium dashboard, which says what it does and how to get it; the page behind it
// looks like any other page to someone without it.
const items = (region: string | undefined, member: boolean): Item[] => [
  ...PLAN_SITE.silver.slice(0, 4).filter((f) => f.href || !member).map((f) => ({ name: f.name, href: member ? PLAN_SITE.itemHref(f.href, region) : `${PLAN_SITE.plansHref}#${featureId(f.name)}` })),
  ...GOLD_TOOLS.filter((t) => SHORT.includes(t.id)).map((t) => ({ name: t.name, href: PLAN_SITE.toolHref(t.id, region) })),
];

/** The drop-down: one plain column of names, and the plans under a line. */
export function PremiumPanelList({ region, extra }: { region?: string; extra?: ReactNode }) {
  const { level, trial } = usePlan();
  const sale = useSale();
  return (
    <div className="pl-menu-grid">
      {extra && <div className="pl-menu-extra">{extra}</div>}
      <ul>
        {items(region, !!level).map((i) => <li key={i.name}><a href={i.href}>{i.name}</a></li>)}
      </ul>
      <a className="pl-menu-all" href={PLAN_SITE.plansHref} onClick={() => !level && planClick("nav:premium-menu")}><span>{level ? "Your dashboard" : "See Premium plans"}</span>{!level && (sale || trial !== false) && <small>{sale ? `${SALE.pct}% off until ${SALE.endsText}` : `${TRIAL_DAYS} days free`}</small>}</a>
    </div>
  );
}

/** The plan this browser last had. Before the account answers, a member's button already carries the star and already leads to
 *  their dashboard, so nothing changes under a finger once the page has loaded. The account's answer always wins. */
const LAST_LEVEL = "pl-level";
function useKnownLevel(): PlanLevel | null {
  const { ready, level } = usePlan();
  const [last, setLast] = useState<PlanLevel | null>(null);
  useEffect(() => {
    try {
      if (!ready) {
        const kept = localStorage.getItem(LAST_LEVEL);
        if (kept === "silver" || kept === "gold" || kept === "diamond") setLast(kept);
      } else if (level) localStorage.setItem(LAST_LEVEL, level);
      else localStorage.removeItem(LAST_LEVEL);
    } catch {
      /* storage blocked: the account's answer is enough */
    }
  }, [ready, level]);
  return ready ? level : last;
}

/**
 * The header's own Premium item: ONE element for everyone, the same size before and after the account answers (owner, 2026-12-26:
 * "Premium is still super glitchy on mobile phones": it was a button that turned into a wider link a moment after the page, and a
 * tap in between was lost). A press always follows the link; a mouse over it, or the arrow key, shows the list. The list hangs from the
 * page, not from the header (a blurred bar is the box its fixed children are placed in). `compact`: the star alone. `fit`: the star alone where a phone's row has no room for the word.
 */
export function PremiumMenu({ region, className = "", label, compact = false, fit = false, extra }: { region?: string; className?: string; label?: ReactNode; compact?: boolean; fit?: boolean; /** Rows above the list on a phone, for a site with no phone menu. */ extra?: ReactNode }) {
  const level = useKnownLevel();
  const [open, setOpen] = useState(false);
  const [going, setGoing] = useState(false);
  const [at, setAt] = useState({ top: 64, left: 12 });
  const wrap = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const byKey = useRef(false);
  const id = useId();
  const inside = (t: EventTarget | null) => !!t && (!!wrap.current?.contains(t as Node) || !!panel.current?.contains(t as Node));
  const place = () => {
    const bar = wrap.current?.closest("header");
    const word = wrap.current?.getBoundingClientRect();
    if (!bar || !word) return;
    const top = Math.max(0, Math.round(bar.getBoundingClientRect().bottom));
    // Under the word, and never past the edge of the window.
    const left = Math.max(12, Math.round(Math.min(word.left - 8, document.documentElement.clientWidth - 276)));
    setAt((was) => (was.top === top && was.left === left ? was : { top, left }));
  };
  const show = () => {
    clearTimeout(timer.current);
    place();
    setOpen(true);
  };
  const hideSoon = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), 180);
  };
  useEffect(() => {
    if (!open) return;
    if (byKey.current) panel.current?.querySelector("a")?.focus();
    byKey.current = false;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      wrap.current?.querySelector<HTMLElement>(".pl-menu-btn")?.focus();
    };
    const out = (e: PointerEvent) => !inside(e.target) && setOpen(false);
    const from = window.scrollY;
    // A real scroll away closes the list.
    const moved = () => (Math.abs(window.scrollY - from) > 80 ? setOpen(false) : place());
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", out);
    window.addEventListener("scroll", moved, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", out);
      window.removeEventListener("scroll", moved);
      window.removeEventListener("resize", place);
    };
  }, [open]);
  useEffect(() => {
    // Back from the dashboard: the page may come back as it was left.
    const back = () => setGoing(false);
    window.addEventListener("pageshow", back);
    return () => {
      window.removeEventListener("pageshow", back);
      clearTimeout(timer.current);
    };
  }, []);
  const press = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (!level) planClick(compact ? "nav:premium-star" : "nav:premium");
    // The word dims under the finger at once, so the press is seen before the next page is.
    setGoing(true);
  };
  return (
    <div
      ref={wrap}
      className={`pl pl-menu ${className}`}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        show();
      }}
      onPointerLeave={(e) => e.pointerType === "mouse" && hideSoon()}
      onBlur={(e) => e.relatedTarget && !inside(e.relatedTarget) && setOpen(false)}
    >
      {/* A plain link: it works before the page's scripts arrive. */}
      <a
        href={PLAN_SITE.plansHref}
        className={`pl-menu-btn${level ? " is-member" : ""}${compact ? " is-compact" : ""}${fit ? " is-fit" : ""}${going ? " is-going" : ""}`}
        aria-label={level ? "Premium dashboard" : "Premium"}
        {...(level ? { "data-premium-home": "" } : { "aria-expanded": open, "aria-controls": id })}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== " ") return;
          e.preventDefault();
          byKey.current = true;
          show();
        }}
        onClick={press}
      >
        <span className="pl-menu-word">{label ?? "Premium"}</span>
        <span className="pl-menu-mark" aria-hidden="true">
          <svg className="is-star" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"><path d="M10 2l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z" /></svg>
          <svg className="is-arrow" viewBox="0 0 10 10"><path d="m1.5 3 3.5 3.5L8.5 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      </a>
      {open &&
        createPortal(
          <div ref={panel} id={id} className="pl pl-menu-panel" style={{ top: at.top, "--pl-top": `${at.top}px`, "--pl-left": `${at.left}px` } as CSSProperties} onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}>
            <PremiumPanelList region={region} extra={extra} />
          </div>,
          document.body,
        )}
    </div>
  );
}

/**
 * The phone menu's Premium row. The word is a link to the Premium page (owner, 2026-12-30: "if I click on it, it should take me to the
 * page"); only the arrow at its end opens the same short list of names in place. A plain link and a plain <details>, side by side, so
 * both work before the page's scripts do.
 */
export function PremiumMenuList({ region, open = false, onNavigate }: { region?: string; open?: boolean; onNavigate?: () => void }) {
  const { level, trial } = usePlan();
  const sale = useSale();
  return (
    <>
    {level && (
      <a className="pl pl-mhome" href={PLAN_SITE.plansHref} onClick={onNavigate} data-premium-home>
        <b>Premium dashboard</b><small>{TIER_NAME[level]}</small>
      </a>
    )}
    <div className="pl pl-mrow">
    {!level && (
      <a className="pl-mrow-go" href={PLAN_SITE.plansHref} onClick={() => { planClick("nav:menu"); onNavigate?.(); }}>
        Premium{(sale || trial !== false) && <small>{sale ? `${SALE.pct}% off` : `${TRIAL_DAYS} days free`}</small>}
      </a>
    )}
    <details className="pl-mlist" open={open || undefined} data-premium-mobile>
      <summary aria-label={level ? undefined : "What is in Premium"}>
        <span>{level ? "Premium tools" : ""}</span>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </summary>
      <ul onClick={(e) => (e.target as HTMLElement).closest("a") && onNavigate?.()}>
        {items(region, !!level).map((i) => <li key={i.name}><a href={i.href}>{i.name}</a></li>)}
        <li><a className="pl-mlist-all" href={PLAN_SITE.plansHref} onClick={() => !level && planClick("nav:menu")}>{level ? "Your dashboard" : "See Premium plans"}</a></li>
      </ul>
    </details>
    </div>
    </>
  );
}
