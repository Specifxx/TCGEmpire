// THE MONDAY TRAFFIC SCOREBOARD (the traffic-first plan, 11 Dec 2026: /channel_private/traffic-first-plan-2026-12-11.md).
// Measures the week just ended against the next checkpoint's targets in that plan: visitors (every site, Vercel Web
// Analytics), Google clicks (the focus sites Dex, MTG and RiftCompare, Search Console via HQ), Reddit buy clickers by
// post and Instagram followers. A measure with no source wired yet says so instead of a number: real figures only.
// PURE: callers pass in the data. Targets are the plan's table; change them there, not here by guess.
import type { HqRow } from "./view";

/** The plan's checkpoints, in date order: the week ending on or before each date is judged against it. */
export interface Checkpoint {
  /** The checkpoint date (YYYY-MM-DD). */
  date: string;
  /** Visitors in a week, every site. */
  visitors: number;
  /** The plan's "hold" floor for visitors, where it names one. */
  visitorsHold: number | null;
  /** Google clicks in a week, the focus sites. */
  googleClicks: number;
  /** Reddit buy clickers in a week, by post. */
  redditBuyClickers: number;
  /** Instagram followers at the checkpoint; null where the plan sets none. */
  instagramFollowers: number | null;
}

export const TRAFFIC_CHECKPOINTS: readonly Checkpoint[] = [
  { date: "2026-12-21", visitors: 25_000, visitorsHold: 31_000, googleClicks: 650, redditBuyClickers: 300, instagramFollowers: 520 },
  { date: "2027-01-18", visitors: 27_000, visitorsHold: 31_000, googleClicks: 860, redditBuyClickers: 300, instagramFollowers: 620 },
  { date: "2027-02-15", visitors: 34_000, visitorsHold: null, googleClicks: 1_100, redditBuyClickers: 400, instagramFollowers: 730 },
  { date: "2027-03-15", visitors: 41_000, visitorsHold: null, googleClicks: 1_400, redditBuyClickers: 450, instagramFollowers: 865 },
  { date: "2027-04-19", visitors: 51_000, visitorsHold: null, googleClicks: 1_800, redditBuyClickers: 500, instagramFollowers: 1_000 },
  { date: "2027-05-17", visitors: 63_000, visitorsHold: null, googleClicks: 2_200, redditBuyClickers: 550, instagramFollowers: null },
];

/** The sites the plan focuses on: Google clicks are counted for these only (plan: FOCUS Dex, MTG, Rift). */
export const FOCUS_SITE_KEYS = ["dex", "mtg", "rc"] as const;

/** The checkpoint a Monday is judged against: the first on or after `today`, else the last one. */
export function checkpointFor(today: string, list: readonly Checkpoint[] = TRAFFIC_CHECKPOINTS): Checkpoint {
  return list.find((c) => c.date >= today) ?? list[list.length - 1];
}

/** Google clicks, last 7 days, summed over the focus sites; null when none of them has a week of data. */
export function focusGoogleClicks(rows: readonly Pick<HqRow, "site" | "clicks">[]): number | null {
  const xs = rows.filter((r) => (FOCUS_SITE_KEYS as readonly string[]).includes(r.site.key)).map((r) => r.clicks.last7);
  return xs.some((x) => x != null) ? xs.reduce<number>((n, x) => n + (x ?? 0), 0) : null;
}

export interface ScoreRow {
  label: string;
  /** This week's figure; null when the measure is not read yet. */
  actual: number | null;
  target: number | null;
  /** The plan's hold floor, shown as a note (visitors only). */
  hold: number | null;
  met: boolean | null;
  /** Plain words: the basis, or why there is no figure. */
  note: string;
}

export interface Scoreboard {
  checkpointDate: string;
  rows: ScoreRow[];
}

export interface ScoreboardInput {
  today: string;
  /** Visitors over the last 7 full days, every site (lib/hq/trends.ts visitorsWeek). */
  visitors: number | null;
  /** Google clicks over the last 7 settled days, focus sites (focusGoogleClicks). */
  googleClicks: number | null;
  /** Reddit buy clickers by post over the last 7 days; null until that source is wired. */
  redditBuyClickers?: number | null;
  /** Instagram followers now; null until that source is wired. */
  instagramFollowers?: number | null;
}

const NOT_READ = {
  reddit: "Not read yet: buy clickers by Reddit post need the post's campaign tag counted per click.",
  instagram: "Not read yet: the follower count is not connected to this report.",
};

export function buildScoreboard(x: ScoreboardInput, list: readonly Checkpoint[] = TRAFFIC_CHECKPOINTS): Scoreboard {
  const cp = checkpointFor(x.today, list);
  const at = (actual: number | null, target: number | null) => (actual == null || target == null ? null : actual >= target);
  const rows: ScoreRow[] = [
    {
      label: "Visitors, every site",
      actual: x.visitors,
      target: cp.visitors,
      hold: cp.visitorsHold,
      met: at(x.visitors, cp.visitors),
      note: "Daily visitors summed over the last 7 days (Vercel Web Analytics).",
    },
    {
      label: "Google clicks, Dex + MTG + RiftCompare",
      actual: x.googleClicks,
      target: cp.googleClicks,
      hold: null,
      met: at(x.googleClicks, cp.googleClicks),
      note: "Search Console clicks, last 7 settled days.",
    },
    {
      label: "Reddit buy clickers, by post",
      actual: x.redditBuyClickers ?? null,
      target: cp.redditBuyClickers,
      hold: null,
      met: at(x.redditBuyClickers ?? null, cp.redditBuyClickers),
      note: x.redditBuyClickers == null ? NOT_READ.reddit : "Buy clicks from Reddit posts, last 7 days.",
    },
    {
      label: "Instagram followers",
      actual: x.instagramFollowers ?? null,
      target: cp.instagramFollowers,
      hold: null,
      met: at(x.instagramFollowers ?? null, cp.instagramFollowers),
      note: x.instagramFollowers == null ? NOT_READ.instagram : "Follower count now.",
    },
  ];
  return { checkpointDate: cp.date, rows };
}

const n = (v: number | null) => (v == null ? "not read yet" : v.toLocaleString("en-US"));

/** One plain-text line per measure, for the text part of the report. Pure. */
export function scoreboardLines(s: Scoreboard): string[] {
  return s.rows.map((r) => {
    const mark = r.met == null ? "•" : r.met ? "✓" : "✗";
    const goal = r.target == null ? "no target" : `target ${n(r.target)}${r.hold ? ` (hold ${n(r.hold)})` : ""}`;
    return `${mark} ${r.label}: ${n(r.actual)}, ${goal} by ${s.checkpointDate}. ${r.note}`;
  });
}
