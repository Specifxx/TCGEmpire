"use client";
// TCGplayer's sale card (owner, 2026-11-27: "a pop-up on every single website … the 10% store credit … here's some items to get
// started"). It is a small card in the corner, or a short sheet along the bottom on a phone, and never a full-screen
// interstitial. There is no backdrop and nothing on the page is blocked or moved. It is labelled Ad, and ✕ or Escape closes it
// for good. It shows only while TCGplayer's sale runs (tcgSaleOn, the same clock as the row chip), once a visit, after
// OPEN_AFTER_MS on the page, and never while the visitor is typing: a focused text field or a key in the last QUIET_MS makes it
// wait. It takes the visit's one prompt slot (`slotKey`, each site's own) and stands down when another prompt already has it.
// The links are drawn by the site with its own tagged helpers (`children`). It never opens a window and never navigates by
// itself.
// LAST DAY (owner, 2026-11-30, the sale's final day): from BF_MODE.lastChance to the sale's end the card is a bigger, calm
// Cyber Monday card with the time left (no flashing, no red, no movement: owner, 2026-11-30, "way too salesy"). Same rules: once a visit, never while typing, no backdrop, ✕ keeps it away for 6 hours (it deliberately ignores the earlier "closed for good": the final push is a new message, owner 2026-11-30), reduced motion
// stops the movement, and it removes itself when the countdown reaches zero.
// After the sale (owner, 2026-11-28: "keep the banners going and the pop-ups going"), the same card keeps its slot all year with
// the offer calendar's words (lib/offer-calendar.ts): the season and TCGplayer's own standing offer, never an invented discount.
// It is still once a visit, never while typing, and its ✕ keeps it away for OFFER_CLOSE_DAYS.
import { useEffect, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { BF_MODE, BF_PHASE_LABEL, bfHref, bfPhase, formatCountdown, lastChanceOn, type BfPhase } from "@/lib/bf-mode";
import { OFFER_CLOSE_DAYS, OFFER_PHASE_SHORT, offerCalendarOn, tcgOfferCopy, offerPhase, visitorOffset, type OfferPhase } from "@/lib/offer-calendar";
import { tcgSaleOn } from "@/components/TcgSaleChip";
import { MIN_TILES, loadPopupEbay, popupArm, popupClick, popupShown, usePopupMarket, type PopupTile } from "@/lib/popup-ab";
import { NoPopupsForPremium } from "@/components/NoPopupsForPremium";

// OFF (owner, 2026-12-03: "are the pop up ads getting any clicks? if not then get rid of them as they cause annoyance").
// Measured 2-3 Dec: about 1 click per 100 visitors who saw a pop-up, and A$52 of tagged sales in 30 days, nearly all in the
// Cyber Weekend sale. The sale bar and the in-page offers stay. Set true to bring the pop-up back.
export const CORNER_CARD_ON = false;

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

function TcgSalePopupShown({
  slotKey,
  dealsHref,
  offerHref,
  gifts,
  children,
}: {
  /** The site's own one-prompt-a-visit sessionStorage key. */
  slotKey: string;
  /** Our own Black Friday deals page (bfHref turns it into the Cyber Monday page on Monday). */
  dealsHref: string;
  /** Our own deals page once the sale is over (defaults to `dealsHref`). */
  offerHref?: string;
  /** Christmas gift ideas (owner, 2026-12-01: "the site should be poised around Christmas … pop-ups … with suggestions"): tagged
   *  TCGplayer searches drawn by the site, each an <a> holding a <b> title and a <span> note. Shown only in the Christmas phases. */
  gifts?: ReactNode;
  /** Two or three tagged TCGplayer links, drawn by the site. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<BfPhase>("cyberWeekend");
  const [offer, setOffer] = useState<OfferPhase | null>(null);
  const [last, setLast] = useState(false);
  const [left, setLeft] = useState(0);
  // The advertiser test (lib/popup-ab.ts): "ebay" swaps the card's body for live eBay listings; any other value is TCGplayer's card.
  const [arm, setArm] = useState("tcg");
  const [tiles, setTiles] = useState<PopupTile[]>([]);
  const market = usePopupMarket();
  useEffect(() => {
    const live = (t: number) => CORNER_CARD_ON && (tcgSaleOn(t) || offerCalendarOn(t));
    if (!live(Date.now())) return;
    let lastKey = 0;
    const onKey = () => (lastKey = Date.now());
    window.addEventListener("keydown", onKey, { capture: true, passive: true });
    window.addEventListener("input", onKey, { capture: true, passive: true });
    let timer = 0;
    // The eBay arm's listings are read once, before the card is due, so a thin market falls back to TCGplayer's card unseen.
    let ebay: PopupTile[] | null = null;
    let asked = false;
    let dead = false;
    const tryOpen = () => {
      const now = Date.now();
      if (dead || !live(now)) return;
      if (typingTarget(document.activeElement) || now - lastKey < QUIET_MS || document.querySelector("dialog[open]")) {
        timer = window.setTimeout(tryOpen, 2000);
        return;
      }
      const sale = tcgSaleOn(now);
      const isLast = sale && lastChanceOn(now);
      if (!isLast && !asked && popupArm(now) === "ebay") {
        asked = true;
        void loadPopupEbay(market).then((t) => {
          ebay = t;
          tryOpen();
        });
        return;
      }
      if (asked && ebay === null) return;
      if (!claimSlot(slotKey, sale, isLast)) return;
      // The final-day card is TCGplayer's sale and is never part of the test.
      const want = isLast ? "tcg" : popupArm(now);
      const use = want === "ebay" && ebay && ebay.length >= MIN_TILES;
      const shown = want === "ebay" && !use ? "ebay_empty" : want;
      setArm(use ? "ebay" : "tcg");
      setTiles(use ? ebay!.slice(0, 4) : []);
      if (!isLast) popupShown(shown, market);
      setOffer(sale ? null : offerPhase(now, visitorOffset()));
      setPhase(bfPhase(now));
      setLast(isLast);
      setLeft(BF_MODE.end - now);
      setOpen(true);
    };
    timer = window.setTimeout(tryOpen, lastChanceOn(Date.now()) ? LAST_CHANCE_OPEN_MS : OPEN_AFTER_MS);
    return () => {
      dead = true;
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey, { capture: true });
      window.removeEventListener("input", onKey, { capture: true });
    };
  }, [slotKey, market]);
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
  const onCardClick = (e: ReactMouseEvent) => {
    const a = (e.target as Element | null)?.closest?.("a") ?? null;
    if (a) popupClick(last ? "tcg" : arm, a as HTMLAnchorElement, market);
  };
  if (arm === "ebay" && !last && tiles.length >= MIN_TILES) {
    // THE eBAY ARM (lib/popup-ab.ts): the Christmas card's calm look, but live eBay listings from the site's own day-old eBay data.
    // Labelled Ad, every link rel sponsored; it claims nothing about price beyond each listing's own, and no "cheapest" or discount.
    const xmas = offer === "christmas" || offer === "greenMonday" || offer === "lastOrders";
    return (
      <aside
        data-tcg-sale-popup=""
        data-tcg-offer={offer ?? undefined}
        data-pop-arm="ebay"
        role="dialog"
        aria-modal="false"
        aria-label="Live eBay listings (ad)"
        onClick={onCardClick}
        style={{
          position: "fixed",
          zIndex: 60,
          left: "max(12px, env(safe-area-inset-left))",
          right: "max(12px, env(safe-area-inset-right))",
          bottom: "max(12px, env(safe-area-inset-bottom))",
          maxWidth: 520,
          maxHeight: "calc(100vh - 24px)",
          overflowY: "auto",
          marginLeft: "auto",
          background: "#ffffff",
          color: "#18181b",
          border: "1px solid #e4e4e7",
          borderTop: "4px solid #166534",
          borderRadius: 16,
          boxShadow: "0 12px 40px rgba(15,23,42,.18)",
          padding: "18px 20px 16px",
          fontSize: 15,
          lineHeight: 1.45,
        }}
      >
        <button
          type="button"
          aria-label="Close the eBay listings"
          onClick={close}
          style={{ position: "absolute", top: 10, right: 10, width: 36, height: 36, borderRadius: 999, color: "#52525b", background: "transparent", fontSize: 16 }}
        >
          ✕
        </button>
        <p style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, paddingRight: 36 }}>
          <span style={{ background: "#dcfce7", color: "#166534", borderRadius: 6, padding: "2px 8px", fontSize: 12, fontWeight: 700 }}>
            {xmas ? "Christmas gift ideas" : "Live listings"}
          </span>
          <span style={{ color: "#71717a", fontSize: 12 }}>Ad · eBay</span>
        </p>
        <p style={{ margin: "10px 0 4px", fontSize: 21, lineHeight: 1.25, fontWeight: 800 }}>{xmas ? "Gift ideas on eBay right now" : "On eBay right now"}</p>
        <p style={{ margin: 0, color: "#3f3f46", fontSize: 14 }}>Real listings from our latest eBay check. Paid links: we may earn a commission.</p>
        <div className="pop-ebay-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, margin: "14px 0 12px" }}>
          {tiles.map((t) => (
            <a key={t.key} href={t.href} target="_blank" rel="sponsored nofollow noopener" data-retailer="ebay_popup" data-page="sale_bar" data-surface="ebay_popup" data-card={t.key}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={t.image} alt={t.name} width={56} height={56} loading="lazy" />
              <span className="pop-ebay-txt">
                <b>{t.name}</b>
                <span>{t.price} on eBay</span>
              </span>
            </a>
          ))}
        </div>
        <a href={offerHref ?? dealsHref} style={{ color: "#1d4ed8", fontSize: 14, fontWeight: 600 }}>
          Or compare store prices first →
        </a>
        <style>{`.pop-ebay-grid a{display:flex;align-items:center;gap:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:8px 10px;color:#18181b;text-decoration:none;min-width:0}.pop-ebay-grid a:hover{border-color:#166534;background:#f0fdf4}.pop-ebay-grid img{width:56px;height:56px;object-fit:contain;flex:none;border-radius:8px;background:#fff}.pop-ebay-txt{display:flex;flex-direction:column;gap:2px;min-width:0}.pop-ebay-txt b{font-size:13px;font-weight:700;color:#14532d;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.pop-ebay-txt span{font-size:12.5px;color:#52525b}`}</style>
      </aside>
    );
  }
  if (last) {
    // Calm and big (owner, 2026-11-30: "way too salesy … get rid of all the flashing … don't make it red … make it a really big
    // pop-up, and make the colors more tame"; "it's not Black Friday, it's Cyber Monday"). Nothing moves or flashes, no red, no marquee: a large,
    // readable white card in the corner (a full-width sheet on a phone), still no backdrop and nothing blocked.
    const hours = Math.floor(left / 3600e3);
    const mins = Math.floor((left % 3600e3) / 60e3);
    return (
      <aside
        data-tcg-sale-popup=""
        data-tcg-last-chance=""
        onClick={onCardClick}
        role="dialog"
        aria-modal="false"
        aria-label="Cyber Monday: TCGplayer's 10% store credit sale ends today"
        style={{
          position: "fixed",
          zIndex: 60,
          left: "max(12px, env(safe-area-inset-left))",
          right: "max(12px, env(safe-area-inset-right))",
          bottom: "max(12px, env(safe-area-inset-bottom))",
          maxWidth: 480,
          marginLeft: "auto",
          background: "#ffffff",
          color: "#18181b",
          border: "1px solid #e4e4e7",
          borderRadius: 16,
          boxShadow: "0 12px 40px rgba(15,23,42,.18)",
          padding: "20px 22px 18px",
          fontSize: 15,
          lineHeight: 1.5,
        }}
      >
        <button
          type="button"
          aria-label="Close the Cyber Monday card"
          onClick={close}
          style={{ position: "absolute", top: 10, right: 10, width: 36, height: 36, borderRadius: 999, color: "#52525b", background: "transparent", fontSize: 16 }}
        >
          ✕
        </button>
        <p style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, paddingRight: 36 }}>
          <span style={{ background: "#e0e7ff", color: "#1e3a8a", borderRadius: 6, padding: "2px 8px", fontSize: 12, fontWeight: 700 }}>
            Cyber Monday · last day
          </span>
          <span style={{ color: "#71717a", fontSize: 12 }}>Ad · TCGplayer</span>
        </p>
        <p style={{ margin: "12px 0 4px", fontSize: 24, lineHeight: 1.25, fontWeight: 800 }}>10% back in TCGplayer store credit</p>
        <p style={{ margin: 0, color: "#3f3f46", fontSize: 15 }}>
          On TCGplayer orders until 11PM Monday 30 Nov, New York time
          <span data-tcg-countdown="" style={{ color: "#52525b", fontVariantNumeric: "tabular-nums" }}>
            {` (about ${hours > 0 ? `${hours}h ` : ""}${mins}m left)`}
          </span>
          . Some places to start:
        </p>
        <div className="tcg-sale-popup-links" style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "14px 0 12px" }}>
          {children}
        </div>
        <a href={bfHref(dealsHref, phase)} style={{ color: "#1d4ed8", fontSize: 14, fontWeight: 600 }}>
          Or compare store prices first →
        </a>
        <style>{`.tcg-sale-popup-links a{display:inline-block;background:#eef2ff;color:#1e3a8a;border:1px solid #c7d2fe;border-radius:999px;padding:8px 14px;font-weight:600;font-size:14px;text-decoration:none}.tcg-sale-popup-links a:hover{background:#e0e7ff}`}</style>
      </aside>
    );
  }
  if (offer && gifts && (offer === "christmas" || offer === "greenMonday" || offer === "lastOrders")) {
    // The Christmas gift guide (owner, 2026-12-01): a big, calm card with four gift ideas, each a tagged TCGplayer search. The words
    // claim only TCGplayer's standing offer (TCG_OFFER_COPY); no invented discount, no countdown, nothing that flashes or moves.
    const xmas = tcgOfferCopy(offer, Date.now());
    return (
      <aside
        data-tcg-sale-popup=""
        data-tcg-offer={offer}
        data-tcg-gifts=""
        onClick={onCardClick}
        role="dialog"
        aria-modal="false"
        aria-label={`TCGplayer: ${xmas.head}`}
        style={{
          position: "fixed",
          zIndex: 60,
          left: "max(12px, env(safe-area-inset-left))",
          right: "max(12px, env(safe-area-inset-right))",
          bottom: "max(12px, env(safe-area-inset-bottom))",
          maxWidth: 520,
          maxHeight: "calc(100vh - 24px)",
          overflowY: "auto",
          marginLeft: "auto",
          background: "#ffffff",
          color: "#18181b",
          border: "1px solid #e4e4e7",
          borderTop: "4px solid #166534",
          borderRadius: 16,
          boxShadow: "0 12px 40px rgba(15,23,42,.18)",
          padding: "18px 20px 16px",
          fontSize: 15,
          lineHeight: 1.45,
        }}
      >
        <button
          type="button"
          aria-label="Close the Christmas gift ideas"
          onClick={close}
          style={{ position: "absolute", top: 10, right: 10, width: 36, height: 36, borderRadius: 999, color: "#52525b", background: "transparent", fontSize: 16 }}
        >
          ✕
        </button>
        <p style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, paddingRight: 36 }}>
          <span style={{ background: "#dcfce7", color: "#166534", borderRadius: 6, padding: "2px 8px", fontSize: 12, fontWeight: 700 }}>
            {offer === "christmas" ? "Christmas" : OFFER_PHASE_SHORT[offer]} gift ideas
          </span>
          <span style={{ color: "#71717a", fontSize: 12 }}>Ad · TCGplayer</span>
        </p>
        <p style={{ margin: "10px 0 4px", fontSize: 22, lineHeight: 1.25, fontWeight: 800 }}>{xmas.head}</p>
        <p style={{ margin: 0, color: "#3f3f46", fontSize: 14 }}>{xmas.line}</p>
        <div className="tcg-gift-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, margin: "14px 0 12px" }}>
          {gifts}
        </div>
        <a href={offerHref ?? dealsHref} style={{ color: "#1d4ed8", fontSize: 14, fontWeight: 600 }}>
          Or compare store prices first →
        </a>
        <style>{`.tcg-gift-grid a{display:flex;flex-direction:column;gap:2px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;color:#18181b;text-decoration:none}.tcg-gift-grid a:hover{border-color:#166534;background:#f0fdf4}.tcg-gift-grid b{font-size:14px;font-weight:700;color:#14532d}.tcg-gift-grid span{font-size:12.5px;color:#52525b;line-height:1.35}`}</style>
      </aside>
    );
  }
  const label = offer ? OFFER_PHASE_SHORT[offer] : BF_PHASE_LABEL[phase];
  const copy = offer ? tcgOfferCopy(offer, Date.now()) : null;
  return (
    <aside
      data-tcg-sale-popup=""
      role="dialog"
      aria-modal="false"
      data-tcg-offer={offer ?? undefined}
      onClick={onCardClick}
      aria-label={offer ? `TCGplayer: ${copy!.head}` : `TCGplayer ${BF_PHASE_LABEL[phase]} sale`}
      className="tcg-sale-popup"
      style={{
        position: "fixed",
        zIndex: 60,
        left: "max(12px, env(safe-area-inset-left))",
        right: "max(12px, env(safe-area-inset-right))",
        bottom: "max(12px, env(safe-area-inset-bottom))",
        maxWidth: 440,
        marginLeft: "auto",
        background: "#ffffff",
        color: "#18181b",
        border: "1px solid #e4e4e7",
        borderRadius: 14,
        boxShadow: "0 12px 40px rgba(15,23,42,.18)",
        padding: "18px 20px 16px",
        fontSize: 14,
        lineHeight: 1.4,
      }}
    >
      <button
        type="button"
        aria-label={offer ? "Close the TCGplayer card" : "Close the TCGplayer sale card"}
        onClick={close}
        style={{ position: "absolute", top: 6, right: 6, width: 32, height: 32, borderRadius: 999, color: "#52525b", background: "transparent" }}
      >
        ✕
      </button>
      <p style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, paddingRight: 28 }}>
        <span style={{ background: "#e0e7ff", color: "#1e3a8a", borderRadius: 6, padding: "2px 8px", fontSize: 12, fontWeight: 700 }}>
          {label}
        </span>
        <span style={{ color: "#71717a", fontSize: 12 }}>Ad · TCGplayer</span>
      </p>
      <p style={{ margin: "10px 0 4px", fontSize: 21, lineHeight: 1.25, fontWeight: 800 }}>{copy ? copy.head : "10% back in TCGplayer store credit"}</p>
      <p style={{ margin: 0, color: "#3f3f46", fontSize: 14 }}>
        {copy ? copy.line : "On TCGplayer orders until 11PM Monday 30 Nov, New York time. Some places to start:"}
      </p>
      <div className="tcg-sale-popup-links" style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "10px 0 8px" }}>
        {children}
      </div>
      <a href={offer ? offerHref ?? dealsHref : bfHref(dealsHref, phase)} style={{ color: "#1d4ed8", fontSize: 14, fontWeight: 600 }}>
        Or compare store prices first →
      </a>
      <style>{`.tcg-sale-popup-links a{display:inline-block;background:#eef2ff;color:#1e3a8a;border:1px solid #c7d2fe;border-radius:999px;padding:7px 13px;font-weight:600;font-size:14px;text-decoration:none}.tcg-sale-popup-links a:hover{background:#e0e7ff}`}</style>
    </aside>
  );
}

/** Never for Premium members (owner, 2026-12-13): see NoPopupsForPremium. */
export function TcgSalePopup(props: Parameters<typeof TcgSalePopupShown>[0]) {
  return (
    <NoPopupsForPremium>
      <TcgSalePopupShown {...props} />
    </NoPopupsForPremium>
  );
}
