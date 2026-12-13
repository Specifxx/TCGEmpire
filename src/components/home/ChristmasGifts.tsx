import Link from "next/link";
import { CHRISTMAS_FESTIVE_LAYER, seasonMarkupLive } from "@/lib/season";
import { xmasLastMinute } from "@/lib/xmas-delivery";

// Christmas (until Boxing Day): the hero's one eyebrow pill, linking the existing gift guide. A one-line card with a
// sub line until 2026-11-13 (owner, 2026-11-12), a small pill since the minimal redesign (the hero is words and the
// search). Server HTML, not a heading; in the HTML around the season, shown only while <html> carries
// data-season="christmas" (globals.css .xmas-banner-row). CHRISTMAS_FESTIVE_LAYER (lib/season.ts) off falls back to
// the quieter 2026-11-08 gifts pill.
export function ChristmasGifts() {
  if (!seasonMarkupLive("christmas")) return null;
  if (!CHRISTMAS_FESTIVE_LAYER) {
    return (
      <div className="rb-gifts-row mb-4 justify-center sm:mb-5">
        <Link href="/sealed" className="rb-gifts">
          <b>Christmas gifts</b>
          <span className="hidden opacity-75 sm:inline">· every booster box and bundle, cheapest first →</span>
        </Link>
      </div>
    );
  }
  // 14-24 December: the same pill names the gift guide's carrier send-by dates (box near its top) (lib/xmas-delivery.ts).
  const lastMinute = xmasLastMinute();
  return (
    <div className="xmas-banner-row mb-4 justify-center sm:mb-5">
      <Link href="/blog/riftbound-gift-guide-2026" prefetch={false} className="xmas-banner">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="8" width="18" height="4" rx="1" />
            <path d="M5 12v8h14v-8M12 8v12M12 8c-2.5 0-4-1-4-2.5S9.5 3 11 4.5 12 8 12 8Zm0 0c2.5 0 4-1 4-2.5S14.5 3 13 4.5 12 8 12 8Z" />
          </svg>
        <b>{lastMinute ? "Last-minute gifts and send-by dates" : "Christmas gift guide"}</b>
        <span className="xmas-banner-go" aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
