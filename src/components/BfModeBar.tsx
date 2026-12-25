"use client";
// The Black Friday to Cyber Monday bar (lib/bf-mode.ts): drawn in the server HTML in place of the promo line under the header, and
// read against the clock again in the browser, so once the window ends the page switches with no new build. The ✕ hides it for
// this visit only. Never a pop-up, never fixed or floating.
// After TCGplayer's sale (owner, 2026-11-28: "keep the banners going"), the same bar carries the offer calendar
// (lib/offer-calendar.ts) when the site passes `evergreen`: the season or the site's own event, our own page, and the
// partner's standing offer (labelled Ad). Without `evergreen` it falls back to the ordinary line (`children`), as before.
import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { CORE_QUIET } from "@/lib/core-quiet";
import { BF_MODE, BF_PHASE_LABEL, bfHref, bfModeOn, bfPhase, lastChanceOn, type BfPhase } from "@/lib/bf-mode";
import {
  OFFER_PHASE_LABEL,
  OFFER_PHASE_SHORT,
  activeEvent,
  offerCalendarOn,
  offerBarDue,
  offerBarPaid,
  offerPhase,
  visitorOffset,
  tcgOrderByNote,
  type OfferEvent,
  type OfferPhase,
} from "@/lib/offer-calendar";

const CLOSED_KEY = "bf-mode-closed";
const OFFER_CLOSED_KEY = "offer-bar-closed";

export type EvergreenBar = {
  /** The bar's words outside an event, e.g. "Riftbound sealed deals". */
  title: string;
  line?: string;
  /** Our own page for each season; `href` for any season not named. */
  hrefs?: Partial<Record<OfferPhase, string>>;
  href: string;
  cta?: string;
  /** The site's own dated events (lib/offer-calendar.ts OfferEvent); the first one running wins. */
  events?: readonly OfferEvent[];
  /** The partner's standing offer as a labelled paid link, drawn by the site with its own tagged helper. */
  ad?: ReactNode;
  /** A TCGplayer site: the bar also carries TCGplayer's Christmas order-by date while it is ahead (tcgOrderByNote). */
  tcgplayer?: boolean;
};

type Shown = { kind: "bf"; phase: BfPhase } | { kind: "offer"; phase: OfferPhase; event: OfferEvent | null } | { kind: "none" };

function read(now: number, evergreen: EvergreenBar | undefined, offset?: number): Shown {
  if (bfModeOn(now)) return { kind: "bf", phase: bfPhase(now) };
  if (evergreen && offerCalendarOn(now)) {
    // Only while something dated is true (offerBarDue, owner 2026-12-04); any other day, no bar.
    const phase = offerPhase(now, offset);
    const event = activeEvent(evergreen.events, now);
    return offerBarDue(phase, Boolean(event), Boolean(evergreen.tcgplayer), now) ? { kind: "offer", phase, event } : { kind: "none" };
  }
  return { kind: "none" };
}

export function BfModeBar({
  on,
  phase: serverPhase = "blackFriday",
  now: serverNow,
  href,
  title,
  line,
  cta = "Shop the deals",
  ad,
  evergreen,
  children,
}: {
  /** The server's answer to bfModeOn() when it drew the page. */
  on: boolean;
  /** The server's bfPhase() when it drew the page; the browser reads the clock again. */
  phase?: BfPhase;
  /** The server's clock when it drew the page (for the offer calendar); the browser reads the clock again. */
  now?: number;
  /** Our own Black Friday deals page. */
  href: string;
  title: string;
  line?: string;
  cta?: string;
  /** An optional second, labelled paid link (TCGplayer's sale), drawn by the site with its own tagged link. */
  ad?: ReactNode;
  /** The offer calendar's bar, shown once the sale is over (lib/offer-calendar.ts). */
  evergreen?: EvergreenBar;
  /** The ordinary promo line, shown again once Black Friday mode ends and no `evergreen` is given. */
  children?: ReactNode;
}) {
  const [shown, setShown] = useState<Shown>(() =>
    on ? { kind: "bf", phase: serverPhase } : read(serverNow ?? Date.now(), evergreen),
  );
  const [closed, setClosed] = useState(false);
  const pathname = usePathname();
  // The clock the paid button is judged by (offerBarPaid): the server's, then the browser's once mounted.
  const [clock, setClock] = useState<number>(() => serverNow ?? Date.now());
  // TCGplayer's Christmas order-by date, read against the browser's clock only (never in the server HTML the CDN keeps).
  const [note, setNote] = useState<string | null>(null);
  // The final stretch of TCGplayer's sale (lib/bf-mode.ts lastChanceOn): the chip says "Cyber Monday · last day" (calm, no flashing: owner, 2026-11-30) on the sites that carry the sale link.
  const [lastChance, setLastChance] = useState(false);
  useEffect(() => {
    const now = Date.now();
    setLastChance(Boolean(ad) && lastChanceOn(now));
    // A page left open across either edge of the window re-reads the clock at that edge.
    const edge = [BF_MODE.lastChance, BF_MODE.end].find((t) => t > now);
    const edgeTimer = edge && edge - now < 2 ** 31 - 1 ? window.setTimeout(() => setLastChance(Boolean(ad) && lastChanceOn(Date.now())), edge - now + 50) : 0;
    setClock(now);
    const s = read(now, evergreen, visitorOffset());
    setShown(s);
    setNote(s.kind === "offer" && evergreen?.tcgplayer ? tcgOrderByNote(s.phase, now) : null);
    try {
      if (sessionStorage.getItem(s.kind === "offer" ? OFFER_CLOSED_KEY : CLOSED_KEY) === "1") setClosed(true);
    } catch {
      /* storage refused: the bar shows */
    }
    return () => window.clearTimeout(edgeTimer);
    // evergreen is static per page; read the clock once a mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (shown.kind === "none") return <>{children}</>;
  if (closed) return null;
  const offer = shown.kind === "offer" ? shown : null;
  const last = lastChance && !offer;
  const chip = last ? "Cyber Monday · last day" : offer ? offer.event?.label ?? OFFER_PHASE_LABEL[offer.phase] : BF_PHASE_LABEL[shown.kind === "bf" ? shown.phase : "blackFriday"];
  const chipShort = offer ? offer.event?.label ?? OFFER_PHASE_SHORT[offer.phase] : chip;
  const link = offer
    ? offer.event?.href ?? evergreen?.hrefs?.[offer.phase] ?? evergreen!.href
    : bfHref(href, shown.kind === "bf" ? shown.phase : "blackFriday");
  // Never a link to the page it is on (2026-12-22): on /legacy-preorders the "Legacy pre-orders" bar only pushed the prices down.
  if (link === pathname) return null;
  const words = offer ? offer.event?.title ?? evergreen!.title : title;
  const sub = offer ? (offer.event ? undefined : evergreen!.line) : line;
  const button = offer ? evergreen!.cta ?? "See the deals" : cta;
  // Core update quiet mode (lib/core-quiet.ts): no paid link rides the bar under the header, and the Christmas ad bar is not drawn.
  const paid = CORE_QUIET ? null : offer ? (offerBarPaid(offer.phase, Boolean(offer.event), Boolean(evergreen!.tcgplayer), clock) ? evergreen!.ad : null) : ad;
  // Christmas on a TCGplayer site (owner, 2026-12-06: "get rid of all the texts … Christmas deals, the free shipping ad and
  // Offer ends 11 Dec … half the size"): while TCGplayer's order-by date is ahead, one slim line, no chip, no button, no note.
  if (offer && evergreen?.tcgplayer && !offer.event && tcgOrderByNote(offer.phase, clock) !== null) {
    if (CORE_QUIET) return null;
    return (
      <div data-offer-bar={offer.phase} data-xmas-bar="" className="relative" style={{ background: "#eef8ff", color: "#14532d", borderBottom: "1px solid #bfe3f7" }}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-2 px-4 py-1 pr-10 text-center text-xs">
          <b>Christmas deals</b>
          {paid ? <span className="inline-flex items-center gap-1"><span data-bar-ad="" data-compact="" className="text-xs">{paid}</span><span data-bar-ad-tag="" style={{ fontSize: 9, lineHeight: 1, letterSpacing: "0.05em", textTransform: "uppercase", color: "#64748b" }}>Ad</span></span> : null}
          <span style={{ color: "#475569" }}>Offer ends 11 Dec</span>
        </div>
        <style>{`[data-bar-ad][data-compact] a{display:inline-block;border-radius:9999px;padding:2px 10px;background:#16a34a;color:#fff!important;font-weight:800;text-decoration:none!important;line-height:1.3;font-size:11px}[data-bar-ad][data-compact] a *{color:#fff!important}[data-bar-ad][data-compact] a:hover{background:#15803d}`}</style>
        <button
          type="button"
          aria-label="Hide the Christmas deals bar"
          className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full"
          style={{ color: "#64748b" }}
          onClick={() => {
            try {
              sessionStorage.setItem(OFFER_CLOSED_KEY, "1");
            } catch {
              /* storage refused: it hides for this page */
            }
            setClosed(true);
          }}
        >
          ✕
        </button>
      </div>
    );
  }
  return (
    <div
      data-bf-mode={offer ? undefined : "on"}
      data-offer-bar={offer ? offer.event ? "event" : offer.phase : undefined}
      className="relative"
      style={{ background: "#eef8ff", color: "#14532d", borderBottom: "1px solid #bfe3f7" }}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-3 gap-y-1.5 px-4 py-2 pr-11 text-center text-sm">
        <a href={link} className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1" style={{ color: "#14532d", textDecoration: "none" }}>
          <span
            className="rounded px-1.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider"
            style={{ background: "linear-gradient(90deg, #4338ca, #0e7490)", color: "#fff" }}
          >
            <span className="sm:hidden">{chipShort}</span>
            <span className="hidden sm:inline">{chip}</span>
          </span>
          <b>{words}</b>
          {sub ? <span className="hidden md:inline" style={{ color: "#475569" }}>{sub}</span> : null}
          <span className="font-semibold underline underline-offset-2" style={{ color: "#166534" }}>
            {button} →
          </span>
        </a>
        {/* The partner's paid link is the bar's button and our own page a plain underlined link (owner, 2026-12-01: "make the
            see the deals underlined and the ad the actual button"). The "Ad" disclosure is small fine print beside the button, never its text (owner, 2026-12-03; released at once, owner-now). */}
        {paid ? <span className="inline-flex items-center gap-1"><span data-bar-ad="" className="text-xs sm:text-sm">{paid}</span><span data-bar-ad-tag="" style={{ fontSize: 9, lineHeight: 1, letterSpacing: "0.05em", textTransform: "uppercase", color: "#64748b" }}>Ad</span></span> : null}
        {note ? <span data-bar-note="" className="basis-full text-xs" style={{ color: "#475569" }}>{note}</span> : null}
        <style>{`[data-bar-ad] a{display:inline-block;border-radius:9999px;padding:4px 14px;background:#16a34a;color:#fff!important;font-weight:800;text-decoration:none!important;line-height:1.3;box-shadow:0 1px 2px rgba(22,101,52,.25)}[data-bar-ad] a *{color:#fff!important}[data-bar-ad] a:hover{background:#15803d}`}</style>
      </div>
      <button
        type="button"
        aria-label={`Hide the ${chip} bar`}
        className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full"
        style={{ color: "#64748b" }}
        onClick={() => {
          try {
            sessionStorage.setItem(offer ? OFFER_CLOSED_KEY : CLOSED_KEY, "1");
          } catch {
            /* storage refused: it hides for this page */
          }
          setClosed(true);
        }}
      >
        ✕
      </button>
    </div>
  );
}
