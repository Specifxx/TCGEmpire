"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { GOLD_TOOLS, TIER_NAME, type IconName, type PlanLevel } from "@/lib/plans";
import { PLAN_SITE } from "@/lib/plan-config";
import { Medal, PlanIcon } from "./PlanArt";
import { planClick } from "./plan-adapter";
import "./plans.css";

// THE PREMIUM DROP-DOWN (owner, 2026-12-25: "a little drop-down menu of premium, which basically has all the features", on every
// site and on phones). One list for both: a panel under the header on a computer, a row that opens in place in the phone menu.
// The last line is always the plans.

interface Item { name: string; line: string; icon: IconName; href: string; isNew?: boolean }
const GROUPS = (region?: string): { tier: PlanLevel; items: Item[] }[] => [
  { tier: "silver", items: PLAN_SITE.silver.map((f) => ({ ...f, href: PLAN_SITE.itemHref(f.href, region) })) },
  ...(["gold", "diamond"] as const).map((tier) => ({
    tier,
    items: GOLD_TOOLS.filter((t) => t.tier === tier).map((t) => ({ name: t.name, line: t.line, icon: t.icon, href: PLAN_SITE.toolHref(t.id, region), isNew: true })),
  })),
];

/** The panel: Gold in the middle and widest, Silver and Diamond beside it. */
export function PremiumPanelList({ region }: { region?: string }) {
  // Two menus stand in one page (phone and computer); a hidden one's gradients cannot be drawn, so each has its own.
  const uid = useId().replace(/:/g, "");
  return (
    <div className="pl-menu-grid">
      {GROUPS(region).map((g) => (
        <div key={g.tier} className={`is-${g.tier}`}>
          <p className="pl-menu-head"><Medal tier={g.tier} size={20} uid={uid} />{TIER_NAME[g.tier]}</p>
          <ul>
            {g.items.map((i) => (
              <li key={i.name}>
                <a href={i.href}>
                  <PlanIcon name={i.icon} size={18} />
                  <span><b>{i.name}</b><small>{i.line}</small></span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <a className="pl-menu-all" href={PLAN_SITE.plansHref} onClick={() => planClick("nav:premium-menu")}>See Premium plans<span aria-hidden="true">→</span></a>
    </div>
  );
}

/**
 * The header's own Premium item. Hover or press opens it; the label is a button, so a tap never leaves the page. The panel hangs
 * from the bar (position fixed under it), so it is never cut off by the header's own width.
 */
export function PremiumMenu({ region, className = "", label }: { region?: string; className?: string; label?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [top, setTop] = useState(64);
  const wrap = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const id = useId();
  const show = () => {
    clearTimeout(timer.current);
    const bar = wrap.current?.closest("header");
    if (bar) setTop(Math.round(bar.getBoundingClientRect().bottom));
    setOpen(true);
  };
  const hideSoon = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), 180);
  };
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      wrap.current?.querySelector("button")?.focus();
    };
    const out = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const shut = () => setOpen(false);
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", out);
    window.addEventListener("scroll", shut, { passive: true });
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", out);
      window.removeEventListener("scroll", shut);
    };
  }, [open]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div
      ref={wrap}
      className={`pl pl-menu ${className}`}
      onPointerEnter={(e) => e.pointerType === "mouse" && show()}
      onPointerLeave={(e) => e.pointerType === "mouse" && hideSoon()}
      onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node) && setOpen(false)}
    >
      <button
        type="button"
        className="pl-menu-btn premium-cta"
        aria-expanded={open}
        aria-controls={id}
        // A mouse has already opened it by hovering: the press keeps it open. Touch and keyboard toggle.
        onClick={(e) => (open && (e.nativeEvent as PointerEvent).pointerType !== "mouse" ? setOpen(false) : show())}
      >
        {label ?? "Premium"}
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="m1.5 3 3.5 3.5L8.5 3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <div id={id} className="pl-menu-panel" hidden={!open} style={{ top }} onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}>
        <PremiumPanelList region={region} />
      </div>
    </div>
  );
}

/**
 * The phone menu's Premium row: it opens in place into one indented list of everything, small "New" pills, and the plans last.
 * Plain <details>, so it works before the page's scripts do.
 */
export function PremiumMenuList({ region, open = false, onNavigate }: { region?: string; open?: boolean; onNavigate?: () => void }) {
  return (
    <details className="pl pl-mlist" open={open || undefined} data-premium-mobile>
      <summary>
        <span>Premium</span>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </summary>
      <ul onClick={(e) => (e.target as HTMLElement).closest("a") && onNavigate?.()}>
        {[...GROUPS(region)].sort((a, b) => ["gold", "silver", "diamond"].indexOf(a.tier) - ["gold", "silver", "diamond"].indexOf(b.tier)).flatMap((g) =>
          g.items.map((i) => (
            <li key={i.name}>
              <a href={i.href}><PlanIcon name={i.icon} size={18} />{i.name}{i.isNew && <em>New</em>}{g.tier === "diamond" && <small>Stores</small>}</a>
            </li>
          )),
        )}
        <li><a className="pl-mlist-all" href={PLAN_SITE.plansHref} onClick={() => planClick("nav:menu")}>See Premium plans<span aria-hidden="true">→</span></a></li>
      </ul>
    </details>
  );
}
