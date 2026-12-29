// The home page's scroll story (owner, 2026-12-29: "when you scroll down, it visually like shows you like what our website does ... the price
// rows and everything"): one real product, searched, compared, sorted and charted. The same file on every site that has it. Pure: the page
// hands in prices it already read, and nothing here invents, converts or rounds one.

/** One shop's price for the product, in the shop's own currency. `store` is the shop's name. */
export interface StoryOffer {
  store: string;
  cents: number;
}
export interface StoryRow {
  store: string;
  price: string;
  /** What it asks over the cheapest, "" for the cheapest itself. */
  more: string;
  /** Its price as a share of the dearest one shown, 0 to 1: the length of its bar. */
  part: number;
  /** Where it stands before the rows are put in order. */
  from: number;
}
export interface StoryLine {
  /** The line and the area under it, in a 320 by 96 box. */
  d: string;
  area: string;
  /** Where today's point sits, in percent of the box's height. */
  end: number;
  days: number;
  low: string;
  high: string;
}
export interface StoryHit {
  name: string;
  img: string | null;
  price: string;
}
export interface Story {
  name: string;
  img: string | null;
  href: string;
  /** The words the scene types, and what they find. */
  query: string;
  hits: StoryHit[];
  rows: StoryRow[];
  /** Shops that have it in stock, which can be more than the rows shown. */
  stores: number;
  /** "the US", "Australia". */
  place: string;
  line: StoryLine | null;
}

export const STORY_ROWS = 5;
export const STORY_MIN = 4;
/** A price this far over the cheapest is left out of the scene: it would make the saving look bigger than a shopper would find. */
const FAR = 1.6;
/** The dearest shown must ask at least this much more, or there is nothing to see. */
const SPREAD = 1.03;
/** Where each row stands before the sort, cheapest first in the list: the cheapest never starts on top. */
const BEFORE: Record<number, number[]> = { 4: [2, 0, 3, 1], 5: [3, 1, 4, 0, 2] };

/** Up to five shops spread over the range from the cheapest up, or null when too few shops or no real difference. */
export function storyRows(offers: readonly StoryOffer[], money: (cents: number) => string): StoryRow[] | null {
  const best = new Map<string, number>();
  for (const o of offers) if (o.cents > 0 && o.cents < (best.get(o.store) ?? Infinity)) best.set(o.store, o.cents);
  const all = [...best].map(([store, cents]) => ({ store, cents })).sort((a, b) => a.cents - b.cents || a.store.localeCompare(b.store));
  const near = all.filter((o) => o.cents <= all[0].cents * FAR);
  if (near.length < STORY_MIN) return null;
  const n = Math.min(STORY_ROWS, near.length);
  const picked = Array.from({ length: n }, (_, i) => near[Math.round((i * (near.length - 1)) / (n - 1))]);
  const top = picked[n - 1].cents;
  if (top < picked[0].cents * SPREAD) return null;
  return picked.map((o, i) => ({
    store: o.store,
    price: money(o.cents),
    more: o.cents > picked[0].cents ? `+${money(o.cents - picked[0].cents)}` : "",
    part: Math.round((o.cents / top) * 1000) / 1000,
    from: BEFORE[n][i],
  }));
}

/** The daily cheapest prices as one line, oldest first; null under `min` days with a price. A day with none keeps the one before. */
export function storyLine(days: readonly (number | null)[], money: (cents: number) => string, min = 7): StoryLine | null {
  const known = days.filter((c): c is number => c != null && c > 0);
  if (known.length < min) return null;
  const vals: number[] = [];
  for (const c of days) {
    const v = c != null && c > 0 ? c : vals[vals.length - 1];
    if (v != null) vals.push(v);
  }
  const low = Math.min(...known);
  const high = Math.max(...known);
  // A price that never moved is a flat line through the middle.
  const y = (c: number) => (high === low ? 48 : 86 - ((c - low) / (high - low)) * 76);
  const x = (i: number) => (i / (vals.length - 1)) * 320;
  const at = (n: number) => String(Math.round(n * 10) / 10);
  let d = `M0 ${at(y(vals[0]))}`;
  for (let i = 1; i < vals.length; i++) if (vals[i] !== vals[i - 1] || i === vals.length - 1) d += `H${at(x(i))}${vals[i] !== vals[i - 1] ? `V${at(y(vals[i]))}` : ""}`;
  return { d, area: `${d}V96H0Z`, end: Math.round((y(vals[vals.length - 1]) / 96) * 1000) / 10, days: vals.length, low: money(low), high: money(high) };
}

/** The product the scene shows: the first with a price line that moved, else the first with a line, else the first at all. */
export function pickStory(stories: readonly (Story | null | undefined)[]): Story | null {
  const real = stories.filter((s): s is Story => Boolean(s));
  return real.find((s) => s.line && s.line.low !== s.line.high) ?? real.find((s) => s.line) ?? real[0] ?? null;
}

/** Words short enough for a tap-to-try chip, each once, whatever its case. */
export function tryWords(words: readonly (string | null | undefined)[], take = 4, longest = 26): string[] {
  const out: string[] = [];
  for (const w of words) {
    const t = w?.replace(/\s+/g, " ").trim();
    if (t && t.length <= longest && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t);
    if (out.length === take) break;
  }
  return out;
}
