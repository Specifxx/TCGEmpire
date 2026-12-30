import type { IconName } from "@/lib/plans";

// ONE LINE ICON FOR EACH PREMIUM FEATURE (owner, 2026-12-30: "Really nice like logos or icons depicting these features"). Our own
// drawings on one 24px grid: the shape in the page's ink, the part that says what it does in the tile's soft tint (.pv-ic .t).
const DRAW: Record<IconName, [shape: string, says: string]> = {
  bars: ["M4 20h16M6 20v-5M18 20v-3", "M10 20V9M14 20V5M12 5.5 14 3.5l2 2"],
  gauge: ["M4.2 17.5a9 9 0 1 1 15.6 0M6.5 17.5h.01M17.5 17.5h.01", "m12 13.5 3.8-4.3M12 13.5h.01"],
  steps: ["M3.5 20.5h5v-4h4v-4h4v-4h4", "m4 11 6-6M6.2 5H10v3.8"],
  coin: ["M12 20.5a8.5 8.5 0 1 0-8.5-8.5", "M12 7.8v8.4M14.4 9.6c-.5-.7-1.4-1-2.4-1-1.4 0-2.5.6-2.5 1.7 0 2.4 5 1.2 5 3.7 0 1.1-1.1 1.8-2.5 1.8-1.1 0-2-.4-2.5-1.100M3.5 20.500l3.5-3.5"],
  box: ["M12 3.5 4 7.500v9l8 4 8-4v-9zM4 7.500l8 4 8-4M12 11.500v9", "m8 5.5 8 4v3"],
  gap: ["M4 5v14M20 5v14", "M8 12h8M10 9.5 7.5 12l2.5 2.500M14 9.500l2.5 2.5-2.5 2.5"],
  floor: ["M3.5 20.500h17M4 5.500l4 5 3.5-2.5", "M11.5 8l3.5 8M12 17h6M15 13v4"],
  flame: ["M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.3 2.2-5 3.7-7.3.9-1.4 1.3-2.8 1.3-4.5 3.4 1.5 4.2 4.2 4.2 6.3 1-.4 1.5-1.2 1.7-2.1 1.3 1.7 2.1 4.2 2.1 6.9 0 4.2-2.6 6.9-6.5 6.900z", "M12 17.800c-1.4 0-2.3-.9-2.3-2.3 0-1.6 1.4-2.3 2.3-4 .9 1.7 2.3 2.4 2.3 4 0 1.4-.9 2.3-2.3 2.300z"],
  versus: ["M4 9.5 5.3 5h4.400L11 9.500zM5 9.500V13h5V9.500M13 9.5 14.3 5h4.400L20 9.500zM14 9.500V13h5V9.5", "M4 19h6M14 19h6M7 17v4M12 16v5"],
  report: ["M6 3.500h9l4 4v13H6zM15 3.500v4h4", "M9.5 17v-2.500M12.5 17v-5M15.5 17v-3.5"],
  shelf: ["M4 3.500v17M20 3.500v17M4 10.500h16M4 18h16", "M7 10.500V6h3.500v4.500M14 18v-4.500h3V18"],
  bell: ["M6 16.500v-5.200a6 6 0 0 1 12 0v5.200l1.5 2h-15zM10 21h4", "M12 3v2M12 9v3.500M10.3 11 12 12.700l1.7-1.7"],
  basket: ["M3.5 9.500h17l-1.8 10.500H5.300zM8 9.500l3-6M16 9.500l-3-6", "m9 14.7 2.2 2.2 3.8-4"],
  chart: ["M4 4v16h16", "m7 15 3.5-4 3 2.500L20 6.5"],
  list: ["M4 4h16v16H4z", "m7.5 9 1.2 1.200L11 8M13.5 9H17M7.5 15l1.2 1.200L11 14M13.5 15H17"],
  search: ["M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3 20.5 20.5", "m7.7 11.7 2-2 1.6 1.3 2-2.5"],
  shield: ["M12 3.5 5 6v5.500c0 4.3 2.8 7.3 7 9 4.2-1.7 7-4.7 7-9V6z", "m9 12 2.2 2.200L15.2 10"],
  eye: ["M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],
  deck: ["M8 6.500h10a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1zM5 17V5a1 1 0 0 1 1-1h9.5", "m13 10.5 1 2 2.2.3-1.6 1.6.4 2.2-2-1-2 1 .4-2.2-1.6-1.6 2.2-.3z"],
  star: ["M12 3.500l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z", "M10 12.300l1.5 1.5 2.7-2.8"],
  book: ["M4 5c3-1 5.5-.7 8 1 2.5-1.7 5-2 8-1v14c-3-1-5.5-.7-8 1-2.5-1.7-5-2-8-1zM12 6v14", "M7 9.500c.9-.1 1.7 0 2.5.3M14.5 9.800c.8-.3 1.6-.4 2.5-.3M7 13c.9-.1 1.7 0 2.5.3"],
  pulse: ["M4 6.500h16v14H4zM8 3.500v4M16 3.500v4M4 10.500h16", "M7 16h2.500l1.5-2.5 2 4 1.3-1.500H17"],
  tag: ["M11.5 3.500H20.500v9l-8.5 8-8.5-8.500z", "M16.5 7.500h.01M9 12l3 3M11 10.500l1.5 1.5"],
};
/** The tint, by what the feature is about: watching, prices, stock, buying. */
const TINT: Record<IconName, 1 | 2 | 3 | 4> = {
  bell: 1, eye: 1, star: 1, pulse: 1, gauge: 1, flame: 1,
  bars: 2, chart: 2, steps: 2, floor: 2, search: 2, book: 2,
  box: 3, shelf: 3, deck: 3, list: 3, report: 3, versus: 3,
  tag: 4, basket: 4, coin: 4, gap: 4, shield: 4,
};

export function FeatureIcon({ name, big = false }: { name: IconName; big?: boolean }) {
  const [shape, says] = DRAW[name] ?? DRAW.star;
  return (
    <span className={`pv-ic is-t${TINT[name] ?? 1}${big ? " is-big" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d={shape} />
        <path className="t" d={says} />
      </svg>
    </span>
  );
}
