"use client";
// TCGplayer's sale card (owner, 2026-11-27: "a pop-up on every single website … the 10% store credit … here's some items to get
// started"). It is a small card in the corner, or a short sheet along the bottom on a phone, and never a full-screen
// interstitial. There is no backdrop and nothing on the page is blocked or moved. It is labelled Ad, and ✕ or Escape closes it
// for good. It shows only while TCGplayer's sale runs (tcgSaleOn, the same clock as the row chip), once a visit, after
// OPEN_AFTER_MS on the page, and never while the visitor is typing: a focused text field or a key in the last QUIET_MS makes it
// wait. It takes the visit's one prompt slot (`slotKey`, each site's own) and stands down when another prompt already has it.
// The links are drawn by the site with its own tagged helpers (`children`). It never opens a window and never navigates by
// itself.
// LAST CHANCE (owner, 2026-11-30, the sale's final day): from BF_MODE.lastChance to the sale's end the card turns bright, moves and
// counts down to the second. Same rules: once a visit, never while typing, no backdrop, ✕ keeps it away for 6 hours (it deliberately ignores the earlier "closed for good": the final push is a new message, owner 2026-11-30), reduced motion
// stops the movement, and it removes itself when the countdown reaches zero.
// After the sale (owner, 2026-11-28: "keep the banners going and the pop-ups going"), the same card keeps its slot all year with
// the offer calendar's words (lib/offer-calendar.ts): the season and TCGplayer's own standing offer, never an invented discount.
// It is still once a visit, never while typing, and its ✕ keeps it away for OFFER_CLOSE_DAYS.
import { useEffect, useState, type ReactNode } from "react";
import { BF_MODE, BF_PHASE_LABEL, bfHref, bfPhase, formatCountdown, lastChanceOn, type BfPhase } from "@/lib/bf-mode";
import { OFFER_CLOSE_DAYS, OFFER_PHASE_SHORT, TCG_OFFER_COPY, offerCalendarOn, offerPhase, type OfferPhase } from "@/lib/offer-calendar";
import { tcgSaleOn } from "@/components/TcgSaleChip";

export const OPEN_AFTER_MS = 9000;
export const QUIET_MS = 5000;
/** LAST CHANCE opens sooner: the sale is nearly over (owner, 2026-11-30). Still never while typing. */
export const LAST_CHANCE_OPEN_MS = 5000;
const LAST_CLOSE_HOURS = 6;
const LAST_CLOSED_KEY = "tcg-lastchance-closed-at";
const SHOWN_KEY = "tcg-sale-popup";
const CLOSED_KEY = "tcg-sale-popup-closed";
const OFFER_CLOSED_KEY = "tcg-offer-popup-closed-at";
const NAME = "tcg-sale-popup";

function typingTarget(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  if (el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  if (el.tagName !== "INPUT") return false;
  const t = ((el as HTMLInputElement).type || "text").toLowerCase();
  return !["button", "submit", "reset", "checkbox", "radio", "range", "color", "file", "image", "hidden"].includes(t);
}

/** Takes the visit's one prompt slot; false when another prompt has it, or storage is refused. */
function claimSlot(slotKey: string, sale: boolean, last: boolean): boolean {
  try {
    if (sessionStorage.getItem(SHOWN_KEY) === "1") return false;
    if (last) {
      // The final push ignores the earlier "closed for good": it is a different, final message, and a ✕ keeps it away for hours only.
      const at = Number(localStorage.getItem(LAST_CLOSED_KEY) || 0);
      if (at && Date.now() - at < LAST_CLOSE_HOURS * 3600 * 1000) return false;
    } else if (sale && localStorage.getItem(CLOSED_KEY) === "1") return false;
    if (!sale) {
      const at = Number(localStorage.getItem(OFFER_CLOSED_KEY) || 0);
      if (at && Date.now() - at < OFFER_CLOSE_DAYS * 24 * 3600 * 1000) return false;
    }
    const cur = sessionStorage.getItem(slotKey);
    if (cur && cur !== NAME) return false;
    sessionStorage.setItem(slotKey, NAME);
    sessionStorage.setItem(SHOWN_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

export function TcgSalePopup({
  slotKey,
  dealsHref,
  offerHref,
  children,
}: {
  /** The site's own one-prompt-a-visit sessionStorage key. */
  slotKey: string;
  /** Our own Black Friday deals page (bfHref turns it into the Cyber Monday page on Monday). */
  dealsHref: string;
  /** Our own deals page once the sale is over (defaults to `dealsHref`). */
  offerHref?: string;
  /** Two or three tagged TCGplayer links, drawn by the site. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<BfPhase>("cyberWeekend");
  const [offer, setOffer] = useState<OfferPhase | null>(null);
  const [last, setLast] = useState(false);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const live = (t: number) => tcgSaleOn(t) || offerCalendarOn(t);
    if (!live(Date.now())) return;
    let lastKey = 0;
    const onKey = () => (lastKey = Date.now());
    window.addEventListener("keydown", onKey, { capture: true, passive: true });
    window.addEventListener("input", onKey, { capture: true, passive: true });
    let timer = 0;
    const tryOpen = () => {
      const now = Date.now();
      if (!live(now)) return;
      if (typingTarget(document.activeElement) || now - lastKey < QUIET_MS || document.querySelector("dialog[open]")) {
        timer = window.setTimeout(tryOpen, 2000);
        return;
      }
      const sale = tcgSaleOn(now);
      const isLast = sale && lastChanceOn(now);
      if (!claimSlot(slotKey, sale, isLast)) return;
      setOffer(sale ? null : offerPhase(now));
      setPhase(bfPhase(now));
      setLast(isLast);
      setLeft(BF_MODE.end - now);
      setOpen(true);
    };
    timer = window.setTimeout(tryOpen, lastChanceOn(Date.now()) ? LAST_CHANCE_OPEN_MS : OPEN_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey, { capture: true });
      window.removeEventListener("input", onKey, { capture: true });
    };
  }, [slotKey]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);
  useEffect(() => {
    if (!open || !last) return;
    // The countdown ticks each second off the real clock, and the card goes the moment the sale ends.
    const tick = window.setInterval(() => {
      const ms = BF_MODE.end - Date.now();
      if (ms <= 0) setOpen(false);
      else setLeft(ms);
    }, 1000);
    return () => window.clearInterval(tick);
  }, [open, last]);
  useEffect(() => {
    if (!open) return;
    // Never over the site's own bar at the foot of the screen (owner's rule: nothing covers a buy button). On phones the card is a
    // sheet along the bottom; from 28 Nov it hid Dex's quick-buy bar and phone store clicks fell by a third (Click Integrity,
    // 2026-11-30). So while it is open, any fixed or sticky bar touching the screen's bottom edge (a quick-buy bar, a dock)
    // lifts the card above it. Checked every 600 ms because those bars slide in and out on scroll.
    const BASE = "max(12px, env(safe-area-inset-bottom))";
    const lift = () => {
      const h = window.innerHeight;
      const w = window.innerWidth;
      document.querySelectorAll<HTMLElement>("[data-tcg-sale-popup]").forEach((card) => {
        let top = h;
        for (const x of [8, w / 2, w - 8]) {
          for (const el of document.elementsFromPoint(x, h - 2)) {
            if (card.contains(el)) continue;
            for (let n: HTMLElement | null = el as HTMLElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
              const s = getComputedStyle(n);
              if (s.position !== "fixed" && s.position !== "sticky") continue;
              const r = n.getBoundingClientRect();
              if (r.height > 0 && r.height < h / 2) top = Math.min(top, r.top);
              break;
            }
          }
        }
        const inset = Math.max(0, Math.round(h - top));
        const want = inset > 0 ? `${inset + 12}px` : BASE;
        if (card.style.bottom !== want) card.style.bottom = want;
      });
    };
    lift();
    const t = window.setInterval(lift, 600);
    return () => window.clearInterval(t);
  }, [open, last]);
  function close() {
    try {
      if (last) localStorage.setItem(LAST_CLOSED_KEY, String(Date.now()));
      else if (offer) localStorage.setItem(OFFER_CLOSED_KEY, String(Date.now()));
      else localStorage.setItem(CLOSED_KEY, "1");
    } catch {
      /* storage refused: it closes for this page */
    }
    setOpen(false);
  }
  if (!open) return null;
  if (last) {
    return (
      <aside
        data-tcg-sale-popup=""
        data-tcg-last-chance=""
        role="dialog"
        aria-modal="false"
        aria-label="Last chance: TCGplayer's 10% store credit sale ends 30 Nov"
        className="tcg-last-chance"
        style={{
          position: "fixed",
          zIndex: 60,
          left: "max(12px, env(safe-area-inset-left))",
          right: "max(12px, env(safe-area-inset-right))",
          bottom: "max(12px, env(safe-area-inset-bottom))",
          maxWidth: 380,
          marginLeft: "auto",
          background: "#0b0b0c",
          color: "#fff",
          borderRadius: 12,
          overflow: "hidden",
          fontSize: 14,
          lineHeight: 1.4,
        }}
      >
        <div aria-hidden="true" className="tcg-lc-marquee">
          <div className="tcg-lc-track">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i}>LAST CHANCE ★ LAST CHANCE ★ LAST CHANCE ★ </span>
            ))}
          </div>
        </div>
        <button
          type="button"
          aria-label="Close the last chance card"
          onClick={close}
          style={{ position: "absolute", top: 28, right: 4, width: 32, height: 32, borderRadius: 999, color: "#d4d4d8", background: "transparent", zIndex: 2 }}
        >
          ✕
        </button>
        <div style={{ padding: "10px 16px 12px" }}>
          <p style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, paddingRight: 30 }}>
            <span className="tcg-lc-pulse" style={{ background: "#ffd400", color: "#0b0b0c", borderRadius: 4, padding: "1px 6px", fontSize: 11, fontWeight: 800, letterSpacing: ".05em", textTransform: "uppercase" }}>
              Ends 30 Nov
            </span>
            <span style={{ color: "#a1a1aa", fontSize: 12 }}>Ad · TCGplayer</span>
          </p>
          <p style={{ margin: "8px 0 2px", fontSize: 20, lineHeight: 1.2, fontWeight: 900 }}>Last chance: 10% back in TCGplayer store credit</p>
          <p style={{ margin: 0, color: "#d4d4d8", fontSize: 13 }}>On TCGplayer orders until 11PM Monday 30 Nov, New York time.</p>
          <p className="tcg-lc-count" style={{ margin: "10px 0 0", display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: ".06em", textTransform: "uppercase", color: "#ff5a5f" }}>Sale ends in</span>
            <span data-tcg-countdown="" style={{ fontSize: 24, fontWeight: 900, color: "#ffd400", fontVariantNumeric: "tabular-nums" }}>
              {formatCountdown(left)}
            </span>
          </p>
          <div className="tcg-sale-popup-links" style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "10px 0 8px" }}>
            {children}
          </div>
          <a href={bfHref(dealsHref, phase)} style={{ color: "#ffd400", fontSize: 13, fontWeight: 700 }}>
            Or compare store prices first →
          </a>
        </div>
        <style>{`
.tcg-last-chance{border:3px solid #ffd400;animation:tcg-lc-border 1s steps(2,jump-none) infinite}
.tcg-lc-marquee{background:#e11d2e;color:#fff;overflow:hidden;white-space:nowrap;font-weight:900;font-size:13px;letter-spacing:.08em;height:24px;line-height:24px}
.tcg-lc-track{display:inline-block;animation:tcg-lc-scroll 14s linear infinite}
.tcg-lc-pulse{animation:tcg-lc-pulse .8s ease-in-out infinite alternate}
.tcg-lc-count span:last-child{animation:tcg-lc-pulse .8s ease-in-out infinite alternate}
.tcg-sale-popup-links a{display:inline-block;background:#ffd400;color:#0b0b0c;border-radius:999px;padding:6px 12px;font-weight:800;font-size:13px;text-decoration:none}
.tcg-sale-popup-links a:hover{background:#ffe34d}
@keyframes tcg-lc-scroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@keyframes tcg-lc-border{0%{border-color:#ffd400}50%{border-color:#e11d2e}100%{border-color:#e11d2e}}
@keyframes tcg-lc-pulse{from{transform:scale(1)}to{transform:scale(1.08)}}
@media (prefers-reduced-motion:reduce){.tcg-last-chance,.tcg-lc-track,.tcg-lc-pulse,.tcg-lc-count span:last-child{animation:none}.tcg-lc-track{display:block}}
`}</style>
      </aside>
    );
  }
  const label = offer ? OFFER_PHASE_SHORT[offer] : BF_PHASE_LABEL[phase];
  const copy = offer ? TCG_OFFER_COPY[offer] : null;
  return (
    <aside
      data-tcg-sale-popup=""
      role="dialog"
      aria-modal="false"
      data-tcg-offer={offer ?? undefined}
      aria-label={offer ? `TCGplayer: ${copy!.head}` : `TCGplayer ${BF_PHASE_LABEL[phase]} sale`}
      className="tcg-sale-popup"
      style={{
        position: "fixed",
        zIndex: 60,
        left: "max(12px, env(safe-area-inset-left))",
        right: "max(12px, env(safe-area-inset-right))",
        bottom: "max(12px, env(safe-area-inset-bottom))",
        maxWidth: 360,
        marginLeft: "auto",
        background: "#0b0b0c",
        color: "#fff",
        border: "1px solid #27272a",
        borderRadius: 10,
        boxShadow: "0 10px 30px rgba(0,0,0,.35)",
        padding: "14px 16px 12px",
        fontSize: 14,
        lineHeight: 1.4,
      }}
    >
      <button
        type="button"
        aria-label={offer ? "Close the TCGplayer card" : "Close the TCGplayer sale card"}
        onClick={close}
        style={{ position: "absolute", top: 6, right: 6, width: 32, height: 32, borderRadius: 999, color: "#a1a1aa", background: "transparent" }}
      >
        ✕
      </button>
      <p style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, paddingRight: 28 }}>
        <span style={{ background: "#ffd400", color: "#0b0b0c", borderRadius: 4, padding: "1px 6px", fontSize: 11, fontWeight: 800, letterSpacing: ".05em", textTransform: "uppercase" }}>
          {label}
        </span>
        <span style={{ color: "#a1a1aa", fontSize: 12 }}>Ad · TCGplayer</span>
      </p>
      <p style={{ margin: "8px 0 2px", fontSize: 17, fontWeight: 800 }}>{copy ? copy.head : "10% back in TCGplayer store credit"}</p>
      <p style={{ margin: 0, color: "#d4d4d8", fontSize: 13 }}>
        {copy ? copy.line : "On TCGplayer orders until 11PM Monday 30 Nov, New York time. Some places to start:"}
      </p>
      <div className="tcg-sale-popup-links" style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "10px 0 8px" }}>
        {children}
      </div>
      <a href={offer ? offerHref ?? dealsHref : bfHref(dealsHref, phase)} style={{ color: "#ffd400", fontSize: 13, fontWeight: 700 }}>
        Or compare store prices first →
      </a>
      <style>{`.tcg-sale-popup-links a{display:inline-block;background:#ffd400;color:#0b0b0c;border-radius:999px;padding:5px 11px;font-weight:700;font-size:13px;text-decoration:none}.tcg-sale-popup-links a:hover{background:#ffe34d}`}</style>
    </aside>
  );
}
