// The link picture of a page that shows a new Legacy card minutes after it is logged (lib/reveals/legacy-live.ts): the cards it
// draws, and its address. Apart from the drawing (lib/og/kit-og.tsx) on purpose: a page that imported that would take the renderer,
// the fonts and public/ into its own function.
import { isPreorderSetCode } from "@/lib/constants";
import { DEFAULT_COUNTRY } from "@/lib/country";
import { getLegacyRevealTiles } from "@/lib/radiance-reveals";
import { loadLegacyRevealItems } from "@/lib/reveals/legacy-live";
import type { RevealItem } from "@/lib/reveals/legacy-items";
import { LEGACY_SET_CODE } from "@/lib/sets/legacy";
import { SITE_URL } from "@/lib/site";

/** Every revealed Legacy card, from the live log. Empty once the set is out. */
export async function legacyReveals(): Promise<RevealItem[]> {
  if (!isPreorderSetCode(LEGACY_SET_CODE)) return [];
  return loadLegacyRevealItems((await getLegacyRevealTiles(DEFAULT_COUNTRY, 86400)) ?? []);
}

/**
 * `images` for such a page's openGraph. The address carries how many cards are known, so the next link posted gets a picture with the
 * new card while each picture keeps its day in the CDN. Nothing before the first card or once the set is out: Next then names the
 * page's opengraph-image file by itself.
 */
export async function revealsPicture(path: string): Promise<{ images?: { url: string; width: number; height: number; alt: string }[] }> {
  const { length } = await legacyReveals().catch(() => []);
  return length ? { images: [{ url: `${SITE_URL}${path}/opengraph-image?cards=${length}`, width: 1200, height: 630, alt: "The newest Riftbound Legacy cards, on RiftCompare" }] } : {};
}
