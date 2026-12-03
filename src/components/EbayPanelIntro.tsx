"use client";

// The line under "Also available on eBay" on a card page. The Listings tab is
// the live listings carousel (EbayAdCarouselLive), which Premium members see
// like everyone (owner, 2026-12-02: Premium sees all ads), so this line
// describes the live listings for every viewer.
export function EbayPanelIntro() {
  return (
    <p className="mt-1 text-xs text-slate-500">
      Live raw listings, including used and international sellers — a useful cross-check on the store prices above, and
      often the only source for older printings. Graded slabs and live auctions each get their own tab, so neither
      distorts the raw price.
    </p>
  );
}
