import type { Split } from "@/lib/earnings/board";
import type { EarningsSourceKey } from "@/lib/earnings/core";

// The colours of the overview's stacked chart (2026-12-22, owner: "I want to see the split by site"). A colour belongs to
// a site or a source, never to its place in a list, so it stays the same in every range. The order below is also the
// stacking order: neighbours were checked for colour-blind separation in both themes, so a new one goes through the same
// check, and a site too small for its own colour is in "Other sites" (each is listed by name under the chart).

export type SplitKey = "site" | "source";
export interface Group {
  key: string;
  label: string;
  color: string;
}

export const SPLIT_CSS = `
.earn-split{--ea:#a9adb8;--e0:#7d818b;--e1:#338ced;--e2:#e76624;--e3:#00a888;--e4:#d28e05;--e5:#e24d8b;--e6:#0aac23;--e7:#9887ef;--e8:#eb6263}
:root[data-theme="light"] .earn-split{--ea:#6b707c;--e0:#9a9ea8;--e1:#257de0;--e2:#f47230;--e3:#00b894;--e4:#f2a600;--e5:#ee7fac;--e6:#008a17;--e7:#6a4ce2;--e8:#ec4647}
`;

const OTHER = "other";
export const SITE_GROUPS: Group[] = [
  { key: "rc", label: "RiftCompare", color: "var(--e1)" },
  { key: "dex", label: "DexCompare", color: "var(--e2)" },
  { key: "mtg", label: "MTG Compare", color: "var(--e3)" },
  { key: "amazon", label: "Amazon, all sites", color: "var(--e4)" },
  { key: "tcgprices", label: "TCG Prices", color: "var(--e5)" },
  { key: "oc", label: "OP Compare", color: "var(--e6)" },
  { key: OTHER, label: "Other sites", color: "var(--e7)" },
  { key: "", label: "No site tag", color: "var(--e0)" },
];

export const SOURCE_GROUPS: (Group & { key: EarningsSourceKey })[] = [
  { key: "amazon", label: "Amazon", color: "var(--e2)" },
  { key: "tcgplayer", label: "TCGplayer", color: "var(--e1)" },
  { key: "ebay", label: "eBay", color: "var(--e8)" },
  { key: "stripe", label: "Stripe", color: "var(--e7)" },
  { key: "adsense", label: "AdSense", color: "var(--e3)" },
  { key: "goaffpro", label: "Cardboard Hero", color: "var(--e4)" },
  { key: "fetchtcg", label: "Fetch TCG", color: "var(--e5)" },
  { key: "mediavine", label: "Mediavine", color: "var(--e6)" },
];
export const SOURCE_COLOR = Object.fromEntries(SOURCE_GROUPS.map((g) => [g.key, g.color])) as Record<EarningsSourceKey, string>;

const named = new Set(SITE_GROUPS.map((g) => g.key));
export const isOther = (site: string): boolean => site === OTHER || !named.has(site);

/** One figure for all of them together (a rate), which has no split to colour. */
export const ALL_COLOR = "var(--ea)";
export const siteColor = (site: string): string => SITE_GROUPS.find((g) => g.key === (isOther(site) ? OTHER : site))!.color;
/** The networks that count our clicks, in their earnings colours. */
export const NETWORK_GROUPS: Group[] = SOURCE_GROUPS.filter((g) => g.key === "ebay" || g.key === "tcgplayer" || g.key === "amazon");

/** Every site's cents folded into the chart's groups. */
export function groupSites(split: Split): Split {
  const out: Split = {};
  for (const [k, c] of Object.entries(split)) {
    const g = isOther(k) ? OTHER : k;
    out[g] = (out[g] ?? 0) + c;
  }
  return out;
}

export function addSplits(splits: readonly Split[]): Split {
  const out: Split = {};
  for (const s of splits) for (const [k, c] of Object.entries(s)) out[k] = (out[k] ?? 0) + c;
  return out;
}

/** Each bucket added to the ones before it: the running total, keeping its split. */
export function runningSplits(splits: readonly Split[]): Split[] {
  let sum: Split = {};
  return splits.map((s) => (sum = addSplits([sum, s])));
}
