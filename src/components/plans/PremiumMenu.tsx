"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { GOLD_TOOLS, TIER_NAME, type IconName, type PlanLevel } from "@/lib/plans";
import { PLAN_SITE } from "@/lib/plan-config";
import { Medal, PlanIcon } from "./PlanArt";
import { planClick, usePlan } from "./plan-adapter";
import "./plans.css";

// THE PREMIUM DROP-DOWN (owner, 2026-12-25: "a little drop-down menu of premium, which basically has all the features", on every
// site and on phones). One list for both: a panel under the header on a computer, a row that opens in place in the phone menu.
// The last line is always the plans. For a member the word itself is the way in (owner, 2026-12-25: "when they click premium, they
// immediately enter the dashboard"): a press opens /premium, their dashboard; hovering still shows the list.

interface Item { name: string; line: string; icon: IconName; href: string; isNew?: boolean }
const GROUPS = (region?: string): { tier: PlanLevel; items: Item[] }[] => [
  { tier: "silver", items: PLAN_SITE.silver.map((f) => ({ ...f, href: PLAN_SITE.itemHref(f.href, region) })) },
  ...(["gold", "diamond"] as const).map((tier) => ({
    tier,
    items: GOLD_TOOLS.filter((t) => t.tier === tier).map((t) => ({ name: t.name, line: t.line, icon: t.icon, href: PLAN_SITE.toolHref(t.id, region), isNew: true })),
  })),
];

/** The panel: Gold in the middle and widest, Silver and Diamond beside it. */
export function PremiumPanelList({ region, extra }: { region?: string; extra?: ReactNode }) {
  const { level } = usePlan();
  // Two menus stand in one page (phone and computer); a hidden one's gradients cannot be drawn, so each has its own.
  const uid = useId().replace(/:/g, "");
  return (
    <div className="pl-menu-grid">
      {extra && <div className="pl-menu-extra">{extra}</div>}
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
      <a className="pl-menu-all" href={PLAN_SITE.plansHref} onClick={() => !level && planClick("nav:premium-menu")}>{level ? "Open your dashboard" : "See Premium plans"}<span aria-hidden="true">→</span></a>
    </div>
  );
}

/** The plan this browser last had. Before the account answers, a member's button already carries their medal and already leads to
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

const phone = () => window.matchMedia("(max-width: 759px)").matches;

/**
 * The header's own Premium item: ONE element for everyone, the same size before and after the account answers (owner, 2026-12-26:
 * "Premium is still super glitchy on mobile phones": it was a button that turned into a wider link a moment after the page, and a
 * tap in between was lost). For a visitor a press opens the list; for a member it goes to their dashboard. The list hangs from the
 * page, not from the header (a blurred bar is the box its fixed children are placed in), and on a phone it is a sheet that fills
 * the screen under the bar. `compact`: the star alone. `fit`: the star alone where a phone's row has no room for the word.
 */
export function PremiumMenu({ region, className = "", label, compact = false, fit = false, extra }: { region?: string; className?: string; label?: ReactNode; compact?: boolean; fit?: boolean; /** Rows above the list on a phone, for a site with no phone menu. */ extra?: ReactNode }) {
  const level = useKnownLevel();
  const [open, setOpen] = useState(false);
  const [going, setGoing] = useState(false);
  const [top, setTop] = useState(64);
  const wrap = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hovered = useRef(false);
  const byKey = useRef(false);
  const id = useId();
  const uid = id.replace(/:/g, "");
  const inside = (t: EventTarget | null) => !!t && (!!wrap.current?.contains(t as Node) || !!panel.current?.contains(t as Node));
  const place = () => {
    const bar = wrap.current?.closest("header");
    if (bar) setTop(Math.max(0, Math.round(bar.getBoundingClientRect().bottom)));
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
    // On a phone the page behind the sheet does not move at all; a computer's page may, and a real scroll away closes the list.
    const moved = () => (!phone() && Math.abs(window.scrollY - from) > 80 ? setOpen(false) : place());
    const hold = (e: TouchEvent) => {
      if (!phone()) return;
      const list = panel.current?.querySelector(".pl-menu-grid");
      if (!list?.contains(e.target as Node) || list.scrollHeight <= list.clientHeight) e.preventDefault();
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", out);
    document.addEventListener("touchmove", hold, { passive: false });
    window.addEventListener("scroll", moved, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("touchmove", hold);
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
    if (level) return setGoing(true);
    e.preventDefault();
    // Hovering has already opened it for a mouse: the first press keeps it open. Every other press toggles. Never read the
    // click's own pointerType: not every phone browser sends one, and a second tap then did not close the menu.
    if (open && !hovered.current) setOpen(false);
    else {
      if (compact && !open) planClick("nav:premium-star");
      byKey.current = e.detail === 0;
      show();
    }
    hovered.current = false;
  };
  return (
    <div
      ref={wrap}
      className={`pl pl-menu ${className}`}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        hovered.current = !open;
        show();
      }}
      onPointerLeave={(e) => e.pointerType === "mouse" && hideSoon()}
      onBlur={(e) => e.relatedTarget && !inside(e.relatedTarget) && setOpen(false)}
    >
      {/* A real link, so a tap before the page's scripts arrive still leads somewhere: to the plans, or a member's dashboard. */}
      <a
        href={PLAN_SITE.plansHref}
        className={`pl-menu-btn${level ? " is-member" : ""}${compact ? " is-compact" : ""}${fit ? " is-fit" : ""}${going ? " is-going" : ""}`}
        aria-label={level ? "Premium dashboard" : "Premium"}
        {...(level ? { "data-premium-home": "" } : { role: "button", "aria-expanded": open, "aria-controls": id })}
        onKeyDown={(e) => {
          if (e.key !== " " || level) return;
          e.preventDefault();
          e.currentTarget.click();
        }}
        onClick={press}
      >
        <span className="pl-menu-word">{label ?? "Premium"}</span>
        <span className="pl-menu-mark" aria-hidden="true">
          {level ? (
            <Medal tier={level} size={20} uid={uid} />
          ) : (
            <>
              <svg className="is-star" viewBox="0 0 20 20" fill="currentColor"><path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" /></svg>
              <svg className="is-arrow" viewBox="0 0 10 10"><path d="m1.5 3 3.5 3.5L8.5 3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </>
          )}
        </span>
      </a>
      {open &&
        createPortal(
          <div ref={panel} id={id} className="pl pl-menu-panel" style={{ top, "--pl-top": `${top}px` } as CSSProperties} onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}>
            <PremiumPanelList region={region} extra={extra} />
          </div>,
          document.body,
        )}
    </div>
  );
}

/**
 * The phone menu's Premium row: it opens in place into one indented list of everything, small "New" pills, and the plans last.
 * Plain <details>, so it works before the page's scripts do.
 */
export function PremiumMenuList({ region, open = false, onNavigate }: { region?: string; open?: boolean; onNavigate?: () => void }) {
  const { level } = usePlan();
  return (
    <>
    {level && (
      <a className="pl pl-mhome" href={PLAN_SITE.plansHref} onClick={onNavigate} data-premium-home>
        <Medal tier={level} size={30} uid="mnav" />
        <span><b>Premium dashboard</b><small>{TIER_NAME[level]}</small></span>
        <i aria-hidden="true">→</i>
      </a>
    )}
    <details className="pl pl-mlist" open={open || undefined} data-premium-mobile>
      <summary>
        <span>{level ? "Premium tools" : "Premium"}</span>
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
        <li><a className="pl-mlist-all" href={PLAN_SITE.plansHref} onClick={() => !level && planClick("nav:menu")}>{level ? "Open your dashboard" : "See Premium plans"}<span aria-hidden="true">→</span></a></li>
      </ul>
    </details>
    </>
  );
}
