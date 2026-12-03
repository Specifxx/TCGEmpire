// Live <title>/description for the per-region compare landing pages.
// Reads getHomeStats() — the same cached stats every homepage already renders
// from, so the title costs no query of its own — and fails open to the
// count-free wording (see lib/home-metadata.ts for the same pattern).
import type { Metadata } from "next";
import { getHomeStats } from "./home-stats";
import {
  HOME_OG_IMAGE,
  pageAlternates,
  pageOpenGraph,
} from "./seo";
import {
  comparePricesDescription,
  comparePricesHreflang,
  comparePricesPath,
  comparePricesTitle,
  type CompareRegion,
} from "./compare-prices";

export async function comparePricesMetadata(region: CompareRegion): Promise<Metadata> {
  let stats: Awaited<ReturnType<typeof getHomeStats>> | null = null;
  try {
    stats = await getHomeStats();
  } catch {
    stats = null;
  }
  const path = comparePricesPath(region);
  const stat = stats?.statsByCountry[region];
  const title = comparePricesTitle(region);
  const description = comparePricesDescription(
    region,
    stat?.priced ?? null,
    stats?.liveStoresByCountry?.[region] ?? null,
  );
  return {
    title: { absolute: title },
    description,
    alternates: pageAlternates(path, { languages: comparePricesHreflang() }),
    openGraph: pageOpenGraph({ title, description, url: path, images: [HOME_OG_IMAGE] }),
    twitter: { card: "summary_large_image", title, description, images: [HOME_OG_IMAGE] },
  };
}
