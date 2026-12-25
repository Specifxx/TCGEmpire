// Our own drawings for the plans: four metals, one icon per tool, and the hero's lines. No outside art, no hooks.
import type { ReactNode } from "react";
import type { IconName, Tier } from "@/lib/plans";

const METAL: Record<Tier, [string, string, string, string]> = {
  bronze: ["#f3c9a0", "#c07a43", "#7a4522", "#ffe6cc"],
  silver: ["#f6f8fc", "#aab4c4", "#667186", "#ffffff"],
  gold: ["#ffeeb0", "#e2ab35", "#8f6210", "#fff8da"],
  diamond: ["#dffaff", "#77c9f2", "#6a6be0", "#ffffff"],
};

/** A tier's medal: a cut coin, or a gem for Diamond. `uid` keeps the gradient ids apart when a page draws several. */
export function Medal({ tier, size = 40, uid = "m" }: { tier: Tier; size?: number; uid?: string }) {
  const [hi, mid, lo, shine] = METAL[tier];
  const id = `${uid}-${tier}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="pl-medal">
      <defs>
        <linearGradient id={`${id}-a`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={hi} />
          <stop offset=".5" stopColor={mid} />
          <stop offset="1" stopColor={lo} />
        </linearGradient>
        <linearGradient id={`${id}-b`} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shine} />
          <stop offset=".45" stopColor={mid} />
          <stop offset="1" stopColor={hi} />
        </linearGradient>
      </defs>
      {tier === "diamond" ? (
        <>
          <path d="M14 7h20l9 12-19 23L5 19z" fill={`url(#${id}-a)`} />
          <path d="M14 7l-3 12H5zM34 7l3 12h6zM14 7l10 12L34 7z" fill={shine} opacity=".55" />
          <path d="M11 19h26L24 42z" fill={`url(#${id}-b)`} opacity=".75" />
          <path d="M18 19h12l-6 23z" fill={shine} opacity=".5" />
        </>
      ) : (
        <>
          <path d="M24 3l18 10.4v21.2L24 45 6 34.6V13.4z" fill={`url(#${id}-a)`} />
          <path d="M24 9l13 7.5v15L24 39l-13-7.5v-15z" fill={`url(#${id}-b)`} />
          <path d="M24 9l13 7.5L24 24 11 16.5z" fill={shine} opacity=".45" />
          <path d="M24 16.5l2.3 4.9 5.4.7-4 3.7 1 5.3-4.7-2.6-4.7 2.6 1-5.3-4-3.7 5.4-.7z" fill={lo} opacity=".75" />
        </>
      )}
    </svg>
  );
}

// Functions, so nothing is drawn when the module loads.
const P: Record<IconName, () => ReactNode> = {
  bars: () => <path d="M5 20V10M12 20V4M19 20v-7" />,
  gauge: () => <><path d="M4 17a8 8 0 1 1 16 0" /><path d="m12 17 4-6" /></>,
  steps: () => <path d="M4 20v-4h5v-4h5V8h6" />,
  coin: () => <><circle cx="12" cy="12" r="8" /><path d="M12 8v8m-3-5 3-3 3 3" /></>,
  box: () => <><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></>,
  gap: () => <><path d="M4 5h16M4 19h16" /><path d="M12 8v8m-2.5-2.5L12 16l2.5-2.5" /></>,
  floor: () => <><path d="M4 20h16" /><path d="m5 6 5 6 3-3 6 7" /></>,
  flame: () => <path d="M12 3c1 4 5 5.5 5 10.5A5 5 0 0 1 12 19a5 5 0 0 1-5-5.5c0-2 1-3 2-4 .5 1.5 1 2 2 2.5C11.5 9 10.5 6 12 3z" />,
  versus: () => <><path d="M4 7h11l-3-3M20 17H9l3 3" /></>,
  report: () => <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 16v-3M12 16V9M15 16v-5" /></>,
  shelf: () => <><path d="M4 4v16M20 4v16M4 12h16M4 20h16" /><path d="M8 12V8h4v4" /></>,
  bell: () => <><path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 8 2.5 8h-17S6 15 6 9" /><path d="M10.3 20.5a2 2 0 0 0 3.4 0" /></>,
  basket: () => <><path d="M3 6h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.3h8.6a1.5 1.5 0 0 0 1.5-1.2L20.5 9H6" /><circle cx="9.5" cy="20.5" r="1" /><circle cx="17" cy="20.5" r="1" /></>,
  chart: () => <><path d="M3 3v18h18" /><path d="m7 15 4-4 3 3 6-7" /></>,
  list: () => <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  search: () => <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></>,
  shield: () => <><path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6z" /><path d="m9 12 2 2 4-4" /></>,
  eye: () => <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  deck: () => <><rect x="8" y="3" width="11" height="15" rx="2" /><path d="M5 7v12a2 2 0 0 0 2 2h8" /></>,
  star: () => <path d="m12 3 2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z" />,
  book: () => <path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zm0 0v14" />,
  pulse: () => <path d="M3 12h4l2.5-7 5 14 2.5-7h4" />,
  tag: () => <><path d="M3 12V4h8l10 10-8 7z" /><path d="M7.5 8.5h.01" /></>,
};

export function PlanIcon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[name]()}
    </svg>
  );
}

export function LockGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

/** A row's own price line. */
export function Spark({ v, w = 72, h = 24 }: { v: readonly number[]; w?: number; h?: number }) {
  if (v.length < 3) return null;
  const lo = Math.min(...v);
  const span = Math.max(...v) - lo || 1;
  const pts = v.map((x, i) => `${((i / (v.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((x - lo) / span) * (h - 6)).toFixed(1)}`);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="pl-spark">
      <polyline points={pts.join(" ")} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** The hero's ground: soft light, and price lines running across it. Pure decoration. */
export function HeroArt() {
  return (
    <div className="pl-aurora" aria-hidden="true">
      <i />
      <i />
      <i />
      <svg viewBox="0 0 1200 420" preserveAspectRatio="none">
        <defs>
          <linearGradient id="pl-line" x1="0" x2="1">
            <stop offset="0" stopColor="#7cf5d6" stopOpacity="0" />
            <stop offset=".35" stopColor="#7cf5d6" />
            <stop offset=".7" stopColor="#9aa8ff" />
            <stop offset="1" stopColor="#ffd778" />
          </linearGradient>
          <linearGradient id="pl-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#9aa8ff" stopOpacity=".22" />
            <stop offset="1" stopColor="#9aa8ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 330C90 320 120 280 200 292s110 58 190 30 90-88 180-74 120 70 205 28 110-120 200-112 130 34 225-64V420H0z" fill="url(#pl-fill)" />
        <path d="M0 330C90 320 120 280 200 292s110 58 190 30 90-88 180-74 120 70 205 28 110-120 200-112 130 34 225-64" fill="none" stroke="url(#pl-line)" strokeWidth="2.5" />
        <path d="M0 370c120-8 150-44 250-34s130 40 230 12 120-62 220-46 140 40 230-6 150-70 270-66" fill="none" stroke="url(#pl-line)" strokeWidth="1.2" opacity=".55" />
        <path d="M0 290c100 10 170-52 270-40s120 46 220 14 130-70 230-50 130 20 210-32 150-52 270-74" fill="none" stroke="url(#pl-line)" strokeWidth="1" opacity=".35" />
      </svg>
    </div>
  );
}
