"use client";

import { useRef, useState } from "react";
import { useMe } from "@/lib/use-me";
import { useWatchlist } from "@/lib/use-watchlist";
import type { FreeLimitBody } from "@/lib/free-limits";
import { useCountry } from "./CountryProvider";
import { FreeLimitPanel, FreeLimitPopover } from "./FreeLimitPanel";
import { PLUS_ON_SALE } from "@/lib/site";

// "Watch this card's price" — and, now, "stop watching it".
//
// TWO AUDIENCES, ONE BUTTON:
//   • Signed OUT — unchanged behaviour. Dispatches the same price-alert-prompt
//     event PriceAlertModal already listens for, which collects an email. No
//     account required, because the anonymous flow is a real conversion path and
//     gating it behind sign-up would cost more than the watchlist gains.
//   • Signed IN — a real toggle against the account's watchlist, so the button
//     can finally show whether you are already watching, and let you stop.
//
// The prop signature is deliberately unchanged ({ cardId, variant }) so all five
// call sites — CardTile, QuickView, games/shared, and two on the card page —
// compile untouched. In particular the card page is an ISR route: this component
// reads the session client-side precisely so that page stays cacheable.
// "responsive" (2026-09-23) is a 48px heart square below sm and the labelled
// button from sm; it is one more value of the same `variant` prop, so the
// { cardId, variant } shape is unchanged and all five call sites still compile.
//
// `limitInline` (2026-09-28): at the free watchlist limit, render the upgrade
// panel as the button's next sibling (full width, so a flex-wrap parent puts
// it on its own line) instead of the body-portalled popover. For hosts inside
// a Dialog — QuickView — where the panel must stay inside the focus trap and
// can't be painted over by the dialog's own layer.
export function PriceWatchButton({
  cardId,
  variant = "icon",
  limitInline = false,
}: {
  cardId: string;
  variant?: "icon" | "full" | "responsive";
  limitInline?: boolean;
}) {
  const { user, loaded: meLoaded } = useMe();
  const { watched, watch, unwatch } = useWatchlist();
  const { country } = useCountry();
  const [busy, setBusy] = useState(false);
  // The free watchlist limit, when this tap hit it (lib/free-limits.ts): the
  // upgrade panel opens beside THIS heart — the only place it ever appears.
  const [limit, setLimit] = useState<FreeLimitBody | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  const watching = !!watched?.has(cardId);

  async function click(e: React.MouseEvent) {
    // LOAD-BEARING: this button is a SIBLING of the tile's <Link>, not a child,
    // and these two calls are why toggling a watch never navigates to the card
    // or trips the top loading bar. See the note in CardTile.
    e.preventDefault();
    e.stopPropagation();
    if (busy || !meLoaded) return;

    if (!user) {
      window.dispatchEvent(new CustomEvent("price-alert-prompt", { detail: { cardId } }));
      return;
    }

    setBusy(true);
    try {
      if (watching) await unwatch(cardId);
      else await watch(cardId, country, { onLimit: setLimit });
    } finally {
      setBusy(false);
    }
  }

  // A HEART, not a bell (2026-09-21, owner: "the wishlist icon should be a
  // heart and not a bell"). Changed HERE as well as in the header, not only
  // there: HeaderWatchButton's own doc comment records that an earlier pass
  // made the header disagree with this control and it was reverted with "it
  // should be the same icon as the watch has". One concept, one glyph.
  const bell = (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      // Filled when watching — the state has to be legible at tile size, where
      // there is no room for a label.
      fill={watching ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M12 20.5 4.2 12.9a4.8 4.8 0 0 1 0-6.8 4.8 4.8 0 0 1 6.8 0l1 1 1-1a4.8 4.8 0 0 1 6.8 0 4.8 4.8 0 0 1 0 6.8Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  const limitPrompt = !limit ? null : limitInline ? (
    <FreeLimitPanel kind="watchlist" count={limit.count} onClose={() => setLimit(null)} className="w-full basis-full" />
  ) : (
    <FreeLimitPopover anchor={btnRef.current} kind="watchlist" count={limit.count} onClose={() => setLimit(null)} />
  );

  const label = watching ? "Stop watching this card" : "Watch this card's price";
  // The tooltip teaches (2026-09-29): what a free watch does, and that Plus
  // and Premium watch sealed products and whole decks too — one line, no popup.
  const hint = watching
    ? "You'll get an email when the price drops — click to stop"
    : PLUS_ON_SALE
      ? "Watch this card: a free email when its price hits a new low (free accounts watch as many cards as they like). Plus adds your own target price and sealed-product watches; Premium watches a whole deck's delivered price."
      : "Watch this card: a free email when its price hits a new low (free accounts watch as many cards as they like, with your own target price on one card and one sealed-product watch). Premium sets a target on every card, watches every sealed product and a whole deck's delivered price.";

  // The icon on a card tile carries the first clause only: a homepage draws 64 tiles, and the
  // full sentence was ~16 KB of its HTML (site review X2, 2026-11-10). The labelled buttons
  // keep the full hint.
  const tileHint = watching ? hint : "Watch this card: a free email when its price hits a new low";

  if (variant === "full" || variant === "responsive") {
    const responsive = variant === "responsive";
    return (
      <>
      <button
        ref={btnRef}
        onClick={click}
        disabled={busy}
        aria-pressed={watching}
        aria-label={label}
        title={hint}
        // Quiet secondary/outline, never the brand-green primary fill — the
        // page's retailer buy buttons are the only primary CTA (see
        // CardMarketSection's buyButtonClass). "Watching" keeps a gold
        // border/tint as its active-state signal, which reads as a distinct
        // state, not a second competing primary colour.
        //
        // whitespace-nowrap on both labelled variants (2026-09-23): "Watch
        // price" wrapped onto two lines, a 103x58 button at 390 and 108x58 /
        // 133x58 at 1280 / 1440, beside a one-line Share. The responsive
        // square is w-12 px-0 below sm: the utility px-0 beats .btn's px-4
        // because .btn lives in @layer components, and sm:px-4 restores it
        // together with the label.
        className={`${
          watching
            ? "btn border border-gold/50 bg-gold/15 text-gold hover:bg-gold/25"
            : "btn-ghost"
        } whitespace-nowrap${responsive ? " w-12 px-0 sm:w-auto sm:px-4" : ""}`}
      >
        {bell}
        {/* Hidden, not removed, below sm on the responsive variant — the
            aria-label, title and aria-pressed above still name the icon-only
            state. */}
        <span className={responsive ? "hidden sm:inline" : undefined}>{watching ? "Watching" : "Watch price"}</span>
      </button>
      {limitPrompt}
      </>
    );
  }

  return (
    <>
    <button
      ref={btnRef}
      onClick={click}
      disabled={busy}
      aria-pressed={watching}
      aria-label={label}
      title={tileHint}
      className={`tap-icon rounded-full border transition-colors ${
        watching
          ? "border-gold/60 bg-ink-950/80 text-gold"
          : "wb-off"
      }`}
    >
      {bell}
    </button>
    {limitPrompt}
    </>
  );
}
