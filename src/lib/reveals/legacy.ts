// Legacy's reveal log (2026-12-17, owner: "for Radiance we had a card gallery
// better than the official one ... all the spoilers from the streams we were
// screenshotting and adding to our gallery"). One entry per revealed printing in
// ./legacy-reveals.json, appended by the capture routine (docs/legacy-reveal-capture.md):
// WHEN it was shown, WHO showed it, WHERE we captured it and HOW (official vs a
// stream or event capture). The card's own facts are its prisma/manual-cards.json
// row (same externalId), so it gets a real card page and joins the set gallery.
//
// Pure data and helpers, no database: the gallery component joins the log to the
// Card rows it reads, and the RSS feed reads the log alone.
import raw from "./legacy-reveals.json";

export type RevealKind = "official" | "partner" | "stream" | "event";

export interface RevealLink {
  name: string;
  url: string;
}

export interface RevealEntry {
  externalId: string;
  setCode: string;
  collectorNumber: string;
  name: string;
  /** The printed type line where it says more than the card row's type: "Champion Unit, Freljord". */
  typeLine?: string;
  /** Both domains of a two-domain card; the card row holds only the top gem. */
  domains?: string[];
  /** ISO time the card was first shown in full. */
  revealedAt: string;
  kind: RevealKind;
  /** Who showed it, in words: "Riot Games, on the Convergence Fest stage". */
  shownBy: string;
  /** The public page or video we read it from. */
  source: RevealLink;
  /** Whose capture or render of the card image we host, when not the source's own. */
  imageVia?: RevealLink;
  /** Path under public/. */
  image: string;
  /** Where reveal-images.yml fetched the image from. */
  imageFrom?: string;
  note?: string;
}

export const LEGACY_REVEALS: RevealEntry[] = (raw as { entries: RevealEntry[] }).entries;

/** The badge a visitor sees. Official and partner reveals are Riot's own; the rest we captured. */
export const REVEAL_KIND_LABEL: Record<RevealKind, string> = {
  official: "Official",
  partner: "Official preview",
  stream: "Stream capture",
  event: "Event photo",
};

export const REVEAL_KIND_HELP: Record<RevealKind, string> = {
  official: "Shown by Riot on its own site or channels.",
  partner: "Revealed by one of Riot's official preview partners.",
  stream: "Captured from a Riot or partner livestream or stage. Text and art can still change before Riot lists it.",
  event: "Photographed at a public event. Text and art can still change before Riot lists it.",
};

export function isOfficialKind(kind: RevealKind): boolean {
  return kind === "official" || kind === "partner";
}

/** "LGC 029/239" — the key the gallery joins Card rows on. */
export function revealKey(setCode: string, collectorNumber: string): string {
  return `${setCode} ${collectorNumber}`.toUpperCase();
}

const BY_KEY = new Map(LEGACY_REVEALS.map((e) => [revealKey(e.setCode, e.collectorNumber), e]));

export function legacyRevealFor(setCode: string, collectorNumber: string): RevealEntry | undefined {
  return BY_KEY.get(revealKey(setCode, collectorNumber));
}

export interface RevealDay<T> {
  /** YYYY-MM-DD in UTC. */
  day: string;
  items: T[];
}

/** Newest day first, and inside a day by collector number (the order Riot's list will use). */
export function groupByRevealDay<T extends { revealedAt: string; collectorNumber: string }>(items: T[]): RevealDay<T>[] {
  const days = new Map<string, T[]>();
  for (const it of items) {
    const day = it.revealedAt.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), it]);
  }
  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([day, list]) => ({
      day,
      items: [...list].sort((a, b) => a.collectorNumber.localeCompare(b.collectorNumber, "en", { numeric: true })),
    }));
}

/** Distinct sources of one day's reveals, for the credit line under it. */
export function daySources(items: RevealEntry[]): { shownBy: string; source: RevealLink; imageVia?: RevealLink }[] {
  const seen = new Map<string, { shownBy: string; source: RevealLink; imageVia?: RevealLink }>();
  for (const e of items) {
    const k = `${e.shownBy}|${e.source.url}|${e.imageVia?.url ?? ""}`;
    if (!seen.has(k)) seen.set(k, { shownBy: e.shownBy, source: e.source, imageVia: e.imageVia });
  }
  return [...seen.values()];
}

/** "13 December 2026" in UTC, for day headings and the feed. */
export function revealDayLabel(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
