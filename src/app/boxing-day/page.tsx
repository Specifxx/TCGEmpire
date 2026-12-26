import type { Metadata } from "next";
import { BoxingLanding } from "@/components/boxing/BoxingLanding";
import "@/components/boxing/boxing.css";
import { boxingRegions, withLivePrices, LIVE_FROM, type BoxingItem } from "@/components/boxing/types";
import { SaleSeasonPage, saleMetadata } from "@/components/SaleSeasonPage";
import content from "@/content/boxing-day.json";
import type { Country } from "@/lib/country";
import { getSealedGroups } from "@/lib/sealed-import";
import { sealedSlug } from "@/lib/sealed-slug";
import { siteOpenGraph } from "@/lib/seo";

// One URL kept every year (DECISIONS.md, "Seasonal sale pages", 2026-11-02). Six hours, the
// floor for pages buyers act on; the page reads getCountry(), so it renders per request anyway.
// It opens with every region's Boxing Day prices beside Black Friday's (components/boxing, owner
// 2026-12-26), and its link picture says Boxing Day.
export const revalidate = 21600;

const ITEMS = content.items as unknown as BoxingItem[];
const PICTURE = { url: "/bd26/share.jpg", width: 1200, height: 630, alt: "Riftbound on Boxing Day: today against Black Friday" };

export const generateMetadata = (): Metadata => {
  const title = "Boxing Day Riftbound deals: today against Black Friday";
  const description = "Boxing Day prices for Riftbound booster boxes in every region we cover, each beside its lowest Black Friday price.";
  return {
    ...saleMetadata("boxing-day"),
    openGraph: siteOpenGraph({ title, description, url: "/boxing-day", images: [PICTURE] }),
    twitter: { card: "summary_large_image", title, description, images: [PICTURE] },
  };
};

/** Each region's cheapest shop with stock, from the same cached reads the sealed pages make. Not asked for while the checked prices stand. */
async function lowestToday(): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (Date.now() < LIVE_FROM) return out;
  await Promise.all(
    boxingRegions(ITEMS).map(async (r) => {
      for (const g of await getSealedGroups(r as Country).catch(() => [])) {
        const open = g.listings.filter((l) => l.inStock && !l.retailer.startsWith("ebay")).map((l) => l.priceCents);
        if (open.length) out.set(`${r}:${sealedSlug(g.groupKey)}`, Math.min(...open) / 100);
      }
    }),
  );
  return out;
}

export default async function Page() {
  const live = await lowestToday();
  return (
    <SaleSeasonPage
      slug="boxing-day"
      lead={
        <BoxingLanding
          game={content.game}
          items={withLivePrices(ITEMS, (slug, r) => live.get(`${r}:${slug}`) ?? null)}
          poster={content.poster}
          lights={content.lights as [string, string, string]}
          href={(i) => `/sealed/${i.slug}`}
        />
      }
    />
  );
}
