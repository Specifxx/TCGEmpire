"use client";

import { productThumb } from "@/lib/card-image-url";
import { formatMoney } from "@/lib/format";
import type { SealedGroup } from "@/lib/sealed-import";
import { useSealedQuickView } from "./SealedQuickView";
import { sealedImageAlt } from "@/lib/image-alt";
import { SealedWatchButton } from "./SealedWatchButton";
import { sealedPath } from "@/lib/sealed-slug";

// A single compact sealed-product tile for the /sealed grid — the RiftCompare twin
// of DexCompare's SealedTile. The tile is a real link to the product's own page,
// /sealed/<slug> (2026-11-03), so crawlers and new tabs reach it; a plain click
// opens the quick-view popup in place instead (no navigation). Images
// come from arbitrary store/eBay CDNs, so a plain lazy <img> is used rather than
// next/image (which would need every host allow-listed).
//
// `soldOutEverywhere` is computed by /sealed on the server from the same
// getSealedGroups() read (lib/sealed-offers.ts soldOutEverywhere): every store we
// track lists the product and says sold out on a fresh read. Without it, a tile
// with no open offer only knows it can't be bought right now, which includes
// stores we haven't read lately, so it says that and not "sold out".
export function SealedTile({
  group,
  currency,
  soldOutEverywhere = false,
  quickView = true,
  caseKey,
}: {
  group: SealedGroup;
  currency: string;
  soldOutEverywhere?: boolean;
  /** false: the tile is a plain link to the product's page. The homepage shelf passes its groups
   *  without listings (site review X2, 2026-11-10), so it has nothing to show in a quick view. */
  quickView?: boolean;
  /** Boxes and cases W7: the set's case groupKey when this Booster Box has a live case (lib/sealed-view.ts caseKeys, from 2 Jan). */
  caseKey?: string;
}) {
  const g = group;
  const soldOut = g.lowestPriceCents == null;
  const { open } = useSealedQuickView();
  const fmt = (cents: number) => formatMoney(cents, currency);

  // The watch heart (2026-09-29) is a SIBLING of the tile's link, never a
  // child — a button inside a link is invalid HTML, and its own click must
  // not open the quick view. Sits top-right; the sold-out badge moved under
  // the product-type chip to make room.
  return (
    <div className="relative">
    <SealedWatchButton groupKey={g.groupKey} name={g.name} compact className="absolute right-2 top-2 z-10" />
    {/* "Case available" (boxes and cases W7): a sibling of the tile's link like the heart, on the photo's bottom corner, bx-only. */}
    {caseKey && (
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 aspect-square">
        <a href={sealedPath(caseKey)} data-ad="case-chip" data-tier="case" className="bx-only chip pointer-events-auto absolute bottom-2 left-2 bg-ink-950/80 text-[10px] font-semibold text-slate-200 hover:text-white">
          Case available
        </a>
      </div>
    )}
    <a
      href={sealedPath(g.groupKey)}
      onClick={(e) => {
        if (!quickView) return; // a plain link (the homepage shelf, whose groups carry no listings)
        // A modified or middle click opens the page itself (new tab, new window).
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        open(g, currency);
      }}
      className="cv-auto group card-surface relative flex h-full w-full flex-col overflow-hidden text-left transition-[transform,box-shadow,border-color] duration-base motion-safe:hover:-translate-y-0.5 hover:border-ink-600 hover:shadow-glow focus-within:border-brand-500/60 active:translate-y-0"
    >
      <div className="relative grid aspect-square w-full place-items-center overflow-hidden bg-ink-950 p-4">
        {g.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={productThumb(g.imageUrl)}
            alt={sealedImageAlt(g.name)}
            loading="lazy"
            decoding="async"
            className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <span className="px-2 text-center text-sm font-bold text-slate-600">{g.productType}</span>
        )}
        <span className="absolute left-2 top-2 chip bg-ink-950/70 text-[10px] font-semibold text-slate-300">
          {g.productType}
        </span>
        {soldOut && (
          <span className="absolute left-2 top-9 chip bg-[#9f1239] text-[10px] font-semibold text-[#ffffff]">
            {soldOutEverywhere ? "Sold out" : "Unavailable"}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 border-t border-ink-800 p-3">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white" title={g.name}>
          {g.name}
        </h3>
        {g.setCode && <p className="text-xs text-slate-500">{g.setCode}</p>}

        {/* The one sealed signal that needs no price history: nobody we track
            can sell it to you today, on a fresh read from every one of them. */}
        {soldOutEverywhere && (
          <span className="chip w-fit bg-rose-500/15 text-[10px] font-semibold text-rose-300">
            Sold out at every store we track
          </span>
        )}

        {/* Availability-at-MSRP signal (A4) — the buy signal Riftbound buyers scan for. */}
        {!soldOut && g.msrpCents != null && (
          g.atMsrp ? (
            <span className="chip w-fit bg-emerald-500/15 text-[10px] font-semibold text-emerald-400">✓ At MSRP</span>
          ) : g.overMsrpPct != null && g.overMsrpPct > 0 ? (
            <span className="chip w-fit bg-red-500/15 text-[10px] font-semibold text-red-400">
              {Math.round(g.overMsrpPct)}% over MSRP
            </span>
          ) : null
        )}

        <div className="mt-auto flex items-end justify-between pt-1">
          <div>
            {soldOut ? (
              <div className="text-sm font-medium text-slate-500">Currently unavailable</div>
            ) : (
              <>
                <div className="text-[11px] text-slate-500">from</div>
                <div className="num text-lg font-bold text-accent">{fmt(g.lowestPriceCents as number)}</div>
              </>
            )}
          </div>
          {g.storeCount > 0 && (
            <div className="text-right text-[11px] font-semibold text-brand-400">
              <span className="num">{g.storeCount}</span> {g.storeCount === 1 ? "store" : "stores"}
            </div>
          )}
        </div>
      </div>
    </a>
    </div>
  );
}
