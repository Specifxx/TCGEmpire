// New Legacy reveals on the live site minutes after they are committed, without a release (2026-12-22, DECISIONS.md).
//
// The capture routine commits a card to main the day it is shown (docs/legacy-reveal-capture.md), but a page reads the data
// its RELEASE bundled, so a card waited for the next morning's build: up to twenty hours behind the spoiler sites it competes
// with. Both files below are public on GitHub the moment they are committed, so the reveal pages read them from there:
//   • the reveal log, used when it knows at least as many cards as the release's own copy;
//   • the captured card rows (type, cost, Might, text), only when the log names a card this release has no row for.
// legacy-reveals-live.yml purges LEGACY_REVEALS_TAG after each commit; between purges one answer is kept for a day.
//
// unstable_cache, not fetch's own cache: the set page is force-dynamic, where Next ignores a fetch's `revalidate`. A read that
// fails throws, so it is never cached, and the page draws the release's own log. Never `cache: "no-store"`: a static page that
// reads such a fetch answers 500 the first time it regenerates (the five sites' 500s to Google, 22 Dec 2026).
import { unstable_cache } from "next/cache";
import rawGallery from "@/lib/fast-news/data/legacy-gallery.json";
import { galleryEntry, galleryRow, parseGallery, type GalleryCard } from "@/lib/fast-news/gallery";
import { cardArtThumb, riotArtJpg, webArt } from "@/lib/card-image-url";
import type { RevealTile } from "@/lib/radiance-reveals";
import { CONTENT_TAG } from "@/lib/revalidate-content";
import { LEGACY_REVEALS, REVEAL_KIND_LABEL, revealKey, type RevealEntry } from "@/lib/reveals/legacy";
import { buildRevealItems, type CapturedRow, type RevealItem } from "@/lib/reveals/legacy-items";
import { isBeforeLegacyRelease, LEGACY_SET_CODE } from "@/lib/sets/legacy";

export const LEGACY_REVEALS_TAG = "legacy-reveals";

const MAIN = "https://raw.githubusercontent.com/Specifxx/TCGEmpire/main";
const LOG_PATH = "src/lib/reveals/legacy-reveals.json";
const ROWS_PATH = "prisma/manual-cards.json";
// Riot's own gallery, read every ten minutes by scripts/fast-news-watch.ts (2027-01-01, docs/fast-news.md).
const GALLERY_PATH = "src/lib/fast-news/data/legacy-gallery.json";
const DAY = 86_400;

async function readMain(path: string): Promise<unknown> {
  const res = await fetch(`${MAIN}/${path}`, { signal: AbortSignal.timeout(4_000) });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const link = (v: unknown): v is { name: string; url: string } =>
  !!v && text((v as { name?: unknown }).name) && /^https:\/\//.test(String((v as { url?: unknown }).url));

/** The log's entries that a page can draw; one malformed entry is left out, never the page. */
export function parseRevealLog(json: unknown): RevealEntry[] {
  const entries = (json as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(entries)) throw new Error("legacy-reveals.json has no entries");
  return (entries as RevealEntry[]).filter(
    (e) =>
      !!e &&
      text(e.externalId) &&
      e.setCode === LEGACY_SET_CODE &&
      text(e.collectorNumber) &&
      text(e.name) &&
      /^\d{4}-\d{2}-\d{2}T/.test(String(e.revealedAt)) &&
      e.kind in REVEAL_KIND_LABEL &&
      text(e.shownBy) &&
      link(e.source) &&
      (e.imageVia === undefined || link(e.imageVia)) &&
      /^\/legacy-spoilers\/[a-z0-9-]+\.jpg$/.test(String(e.image)),
  );
}

export function parseCapturedRows(json: unknown): CapturedRow[] {
  if (!Array.isArray(json)) throw new Error("manual-cards.json is not a list");
  const num = (v: unknown) => (typeof v === "number" ? v : null);
  const str = (v: unknown) => (text(v) ? v : null);
  return (json as Record<string, unknown>[])
    .filter((r) => r?.setCode === LEGACY_SET_CODE && text(r.externalId))
    .map((r) => ({
      externalId: r.externalId as string,
      type: str(r.type),
      energyCost: num(r.energyCost),
      might: num(r.might),
      domain: str(r.domain),
      rarity: str(r.rarity),
      text: str(r.description),
    }));
}

const options = { revalidate: DAY, tags: [LEGACY_REVEALS_TAG, CONTENT_TAG] };
const liveLog = unstable_cache(async () => parseRevealLog(await readMain(LOG_PATH)), ["legacy-reveal-log-v1"], options);
const liveRows = unstable_cache(async () => parseCapturedRows(await readMain(ROWS_PATH)), ["legacy-reveal-rows-v1"], options);

const liveGallery = unstable_cache(async () => parseGallery(await readMain(GALLERY_PATH)), ["legacy-riot-gallery-v1"], options);

const BUNDLED_GALLERY = parseGallery(rawGallery);

async function riotGallery(): Promise<GalleryCard[]> {
  const live = await liveGallery().catch(() => null);
  return live && live.length >= BUNDLED_GALLERY.length ? live : BUNDLED_GALLERY;
}

/** The log, then each card of Riot's gallery the log does not have: a card we captured first keeps its own entry and picture. */
export function withRiotGallery(log: RevealEntry[], gallery: GalleryCard[]): RevealEntry[] {
  const have = new Set(log.map((e) => revealKey(e.setCode, e.collectorNumber)));
  return [...log, ...gallery.map((c) => galleryEntry(c, LEGACY_SET_CODE)).filter((e) => !have.has(revealKey(e.setCode, e.collectorNumber)))];
}

/** The newest reveal log there is: main's, or this release's own copy when main's cannot be read or is older. */
export async function getLegacyRevealLog(): Promise<RevealEntry[]> {
  if (!isBeforeLegacyRelease()) return LEGACY_REVEALS;
  const [live, gallery] = await Promise.all([liveLog().catch(() => null), riotGallery()]);
  return withRiotGallery(live && live.length >= LEGACY_REVEALS.length ? live : LEGACY_REVEALS, gallery);
}

/** Every revealed Legacy card for a page, `tiles` being the release's card rows (getLegacyRevealTiles). */
export async function loadLegacyRevealItems(tiles: RevealTile[]): Promise<RevealItem[]> {
  const log = await getLegacyRevealLog();
  const have = new Set(tiles.map((t) => revealKey(t.setCode, t.collectorNumber)));
  const rows = log.some((e) => !have.has(revealKey(e.setCode, e.collectorNumber))) ? await liveRows().catch(() => []) : [];
  const riot = (await riotGallery()).map((c) => galleryRow(c, LEGACY_SET_CODE));
  return buildRevealItems(tiles, log, [...rows, ...riot]);
}

const BUNDLED = new Set(LEGACY_REVEALS.map((e) => e.externalId));

/** Whether this release was built with the card: it has a page and a place in the set's gallery. */
export const inThisRelease = (e: RevealEntry): boolean => BUNDLED.has(e.externalId);

/**
 * The picture of a revealed card: ours at 600 px, the 300 px copy beside it (scripts/fetch-reveal-images.py writes both), or
 * the 1200 px one the gallery opens full screen (scripts/sharpen-reveal-images.py).
 * A card from Riot's gallery is Riot's own picture, resized; "full" is a JPEG, which the share pictures and the feed need.
 * A card newer than this release has its files on main only, so it is drawn from there until the next release hosts it.
 */
export function revealImageSrc(e: RevealEntry, size: "full" | "thumb" | "hd" = "full"): string {
  if (!e.image.startsWith("/legacy-spoilers/")) return size === "thumb" ? cardArtThumb(e.image) : size === "hd" ? webArt(e.image) : riotArtJpg(e.image);
  const path = size === "full" ? e.image : e.image.replace(/^\/legacy-spoilers\/(.+)\.jpg$/, `/legacy-spoilers/${size}/$1.webp`);
  return inThisRelease(e) ? path : `${MAIN}/public${path}`;
}
