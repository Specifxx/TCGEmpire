"use client";

// "Also play Magic? MTG Compare": the flagship card sites point at each other near the top of the home page (owner, 2026-12-17:
// "our flagship website should have some really, really strong links to each other … near the top"; DECISIONS.md). One thin row
// of chips under the hero (one sideways row on a phone), home page only: never product, set or browse pages, where a sitewide
// block reads as a link network. The card-game side of the network only (never Scent, KaeYoung or another non-card site), plain
// followed links to each site's home, shown to every visitor alike. A click sends `cross_site_click` {from, to}, read per site
// pair on 31 Dec 2026. The same component (own picks) is on DexCompare, MTG Compare, RiftCompare, OP Compare and TCG Prices.
import { trackEvent } from "@/lib/analytics";

export interface SisterLink {
  /** The sister's id in lib/family-network.ts (FAMILY_SITES), so the test can check it sits on the card side. */
  to: string;
  href: string;
  /** The question in front of the name: what a reader of this site also plays. */
  ask: string;
  name: string;
}

export const SISTER_FROM = "rift";

export const SISTER_LINKS: readonly SisterLink[] = [
  { to: "op", href: "https://opcompare.app", ask: "Also play One Piece?", name: "OP Compare" },
  { to: "dex", href: "https://dexcompare.io", ask: "Collect Pokémon?", name: "DexCompare" },
  { to: "sealed", href: "https://tcgprices.app", ask: "Every other card game:", name: "TCG Prices" },
];

export function FlagshipSisters({ className = "" }: { className?: string }) {
  return (
    <nav
      aria-label="Our other card game sites"
      data-sister-sites=""
      className={`mx-auto flex w-full max-w-3xl items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:flex-wrap sm:justify-center ${className}`}
    >
      {SISTER_LINKS.map((s) => (
        <a
          key={s.to}
          href={s.href}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-ink-700 bg-ink-900 px-3 text-xs text-slate-200 transition-colors hover:border-gold/50 hover:text-white"
          onClick={() => {
            try {
              trackEvent("cross_site_click", { from: SISTER_FROM, to: s.to });
            } catch {
              /* analytics never gets in the way of the click */
            }
          }}
        >
          <span className="text-slate-400">{s.ask}</span> <b>{s.name}</b> <span aria-hidden="true">→</span>
        </a>
      ))}
    </nav>
  );
}
