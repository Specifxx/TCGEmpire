// The ban waves the watcher read from Riot (docs/fast-news.md). Pure, and bundled with every card page through lib/banlist.ts, so
// only the small facts are here: Riot's words and the photo are in data/ban-details.json.
import type { BanFormat, BannedCard } from "@/lib/banlist";

export interface WaveCard {
  name: string;
  slug: string;
  formats: BanFormat[];
}

export interface BanWave {
  /** The address of its post, /blog/<slug>. Never changes once given. */
  slug: string;
  /** Riot's announcement. */
  url: string;
  title: string;
  /** Day Riot posted it, and day it applies from (ISO). */
  announced: string;
  effective: string;
  cards: WaveCard[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const WAVE_SLUG = /^riftbound-[a-z]+-20\d\d-bans(-\d)?$/;
const RIOT = /^https:\/\/playriftbound\.com\/en-us\/news\/[a-z0-9/_-]+$/;

function isWave(w: BanWave): boolean {
  return (
    !!w &&
    WAVE_SLUG.test(String(w.slug)) &&
    RIOT.test(String(w.url)) &&
    typeof w.title === "string" &&
    DAY.test(String(w.announced)) &&
    DAY.test(String(w.effective)) &&
    Array.isArray(w.cards) &&
    w.cards.length > 0 &&
    w.cards.every(
      (c) =>
        !!c &&
        typeof c.name === "string" &&
        c.name.length > 0 &&
        /^[a-z0-9-]+$/.test(String(c.slug)) &&
        Array.isArray(c.formats) &&
        c.formats.length > 0 &&
        c.formats.every((f) => f === "Standard" || f === "2v2"),
    )
  );
}

/** Newest first. A file that is not a list throws; one malformed wave is left out. */
export function parseWaves(json: unknown): BanWave[] {
  const waves = (json as { waves?: unknown } | null)?.waves;
  if (!Array.isArray(waves)) throw new Error("bans.json has no waves");
  return (waves as BanWave[]).filter(isWave).sort((a, b) => b.announced.localeCompare(a.announced));
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The whole list, newest first: the waves' cards, then the hand-written ones. A card in both keeps its hand-written row. */
export function withWaveCards(hand: BannedCard[], waves: BanWave[]): BannedCard[] {
  const out = hand.map((b) => ({ ...b }));
  const added: BannedCard[] = [];
  // Oldest wave first, so a card banned in one format and later in the other keeps the day it was first banned.
  for (const w of [...waves].reverse()) {
    const fresh: BannedCard[] = [];
    for (const c of w.cards) {
      const known = [...out, ...added].find((b) => same(b.name, c.name));
      if (known) known.formats = (["Standard", "2v2"] as BanFormat[]).filter((f) => known.formats.includes(f) || c.formats.includes(f));
      else fresh.push({ name: c.name, slug: c.slug, formats: [...c.formats], effective: w.effective });
    }
    added.unshift(...fresh);
  }
  return [...added, ...out];
}

export const lastUpdated = (hand: string, waves: BanWave[]): string => waves.reduce((max, w) => (w.announced > max ? w.announced : max), hand);
