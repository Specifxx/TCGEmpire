import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { getSealedProductBySlug, setLessSlugRedirect, setCatchAllRedirect, championDeckSlugRedirect, showdownDeckSlugRedirect, severalChampionDeckRedirect } from "@/lib/sealed-import";
import { DEFAULT_COUNTRY, type Country } from "@/lib/country";
import { isPreorderSetCode, SETS } from "@/lib/constants";
import { pageAlternates } from "@/lib/seo";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SealedProductView } from "@/components/SealedProductView";
import { SEALED_BUY_BOOT } from "@/lib/sealed-buy-test";
import { InlineAds } from "@/components/InlineAds";
import { bfStripByMarket } from "@/lib/bf-strip-sealed";
import { DiscordCta } from "@/components/DiscordCta";
import { TcgplayerCyberBanner } from "@/components/TcgplayerCyberBanner";
import { affiliateUrl } from "@/lib/affiliate";
import { BoxEvCard } from "@/components/BoxEvCard";
import { getBoxEvSummaries } from "@/lib/box-ev-summary";
import { headlineOffer } from "@/lib/sealed-offers";
import { AmazonAccessories } from "@/components/AmazonAccessories";

// A sealed product's own page (2026-11-03, owner: Amazon "up there with eBay and TCGplayer" on RiftCompare too, which
// had no sealed page to put it on; DECISIONS.md "Sealed products get their own pages"). The /sealed tiles and the quick
// view link here. ONE CACHED COPY PER PRODUCT, KEPT BY VERCEL'S CDN, the same way as /card/[id]: rendered per request
// (force-dynamic), kept a day plus a day of stale-while-revalidate (next.config.js `/sealed/:slug`), never ISR or
// generateStaticParams, and nothing in its server tree reads a cookie, a header or the session. Every market's group
// goes to the client island, which shows the visitor's. The loader is the /sealed page's own cached groups
// (getSealedProductBySlug), so the page adds no database read.
export const dynamic = "force-dynamic";

const pick = (byMarket: Awaited<ReturnType<typeof getSealedProductBySlug>>) =>
  byMarket[DEFAULT_COUNTRY] ?? Object.values(byMarket).find(Boolean) ?? null;

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const byMarket = await getSealedProductBySlug(params.slug);
  const g = pick(byMarket);
  if (!g) return { title: "Sealed product not found", robots: { index: false, follow: true } };
  const preorder = isPreorderSetCode(g.setCode);
  const markets = Object.keys(byMarket).length;
  return {
    title: `${g.name} Price${preorder ? " (Pre-order)" : ""} — Compare Riftbound Stores`,
    description: `Compare ${g.name} prices across the Riftbound stores we track${markets > 1 ? ` in ${markets} markets` : ""}, plus eBay and TCGplayer. Cheapest in-stock price first, with an MSRP check. Updated twice a day.`,
    alternates: pageAlternates(`/sealed/${params.slug}`),
  };
}

export default async function SealedProductPage({ params }: { params: { slug: string } }) {
  const byMarket = await getSealedProductBySlug(params.slug);
  const g = pick(byMarket);
  if (!g) {
    // A set-less product's old title-derived slugs (SET_LESS_GROUPS): one 301 to its one page, never a 404.
    const moved = setLessSlugRedirect(params.slug);
    if (moved) permanentRedirect(`/sealed/${moved}`);
    // A one-champion deck's old title page ("riftboundchampiondeckjinx"): its set's deck page.
    const deck = championDeckSlugRedirect(params.slug);
    if (deck) permanentRedirect(`/sealed/${deck}`);
    // A Showdown pair's old title page (2026-11-23): the pair's set page, or /sealed when the slug names no pair.
    // A deck page "named" by several champions (2026-11-25): the four-deck set, or the set's deck page.
    const several = severalChampionDeckRedirect(params.slug);
    if (several) permanentRedirect(`/sealed/${several}`);
    const pair = showdownDeckSlugRedirect(params.slug);
    if (pair) permanentRedirect(pair);
    const setHub = setCatchAllRedirect(params.slug);
    if (setHub) permanentRedirect(setHub);
    notFound();
  }
  const set = g.setCode ? SETS.find((s) => s.code === g.setCode) ?? null : null;
  const preorder = isPreorderSetCode(g.setCode);
  const listedIn = (Object.keys(byMarket) as Country[]).length;
  // "Is this box worth it?" (components/BoxEvCard.tsx): Booster Box and Booster Case pages of a released set whose
  // cards are priced well enough; the summary is one small cached entry (lib/box-ev-summary.ts), read at the top level.
  const isBox = g.productType === "Booster Box" || g.productType === "Booster Case";
  const ev = isBox && g.setCode && !preorder ? (await getBoxEvSummaries())[g.setCode] ?? null : null;
  const boxPrices: Partial<Record<Country, number>> = {};
  if (ev && g.productType === "Booster Box") {
    const now = Date.now();
    for (const [m, mg] of Object.entries(byMarket) as [Country, NonNullable<(typeof byMarket)[Country]>][]) {
      const best = headlineOffer(mg.listings.filter((l) => !l.retailer.startsWith("ebay")), now);
      if (best) boxPrices[m] = best.priceCents;
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
      <Breadcrumbs
        trail={[
          { name: "Sealed", href: "/sealed" },
          { name: g.name, href: `/sealed/${params.slug}` },
        ]}
      />
      <header className="mb-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="chip bg-brand-500/15 font-semibold text-brand-300">{g.productType}</span>
          {g.setCode && <span className="chip bg-ink-800 text-slate-300">{set?.name ?? g.setCode}</span>}
          {preorder && <span className="chip bg-amber-500/15 font-semibold text-amber-300">Pre-order</span>}
        </div>
        <h1 className="mt-2 text-2xl font-extrabold leading-tight text-white sm:text-3xl">{g.name} prices</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Every store we track that lists the {g.name}, cheapest in-stock first, with eBay and TCGplayer
          {listedIn > 1 ? `, in your market (we track it in ${listedIn} markets).` : "."}
        </p>
      </header>

      {/* Phones only: the compact TCGplayer strip on the first screen (owner, 2026-12-10: ads "should appear without having to scroll"). */}
      <InlineAds at="top" pageType="sealed_page" className="mt-4" />

      {/* The sealed buy test (lib/sealed-buy-test.ts): picks the arm before the price card paints. */}
      <script dangerouslySetInnerHTML={{ __html: SEALED_BUY_BOOT }} />
      <SealedProductView byMarket={byMarket} bf={bfStripByMarket(byMarket, g.setCode)} />
      {/* Amazon card-care picks (2026-12-14, lib/amazon-accessories.ts): under the price list, US/UK/CA, from 16 Dec, never a pre-order. */}
      {!preorder && <AmazonAccessories pageType="sealed" kind="sealed" className="mt-6" />}

      {ev && g.setCode && (
        <BoxEvCard setCode={g.setCode} setName={set?.name ?? g.setCode} evBoxUsdCents={ev.evBoxUsdCents} isCase={g.productType === "Booster Case"} boxPrices={boxPrices} />
      )}

      {/* TCGplayer's Cyber Weekend banner (lib/tcgplayer-cyber.ts): under the price table, 22 Nov to 1 Dec, labelled Ad. */}
      <TcgplayerCyberBanner
        href={affiliateUrl(
          `https://www.tcgplayer.com/search/riftbound-league-of-legends-trading-card-game/product?q=${encodeURIComponent(g.name)}&ProductTypeName=Sealed+Products`,
          "tcgplayer",
          `/sealed/${params.slug}`,
        )}
        at={Date.now()}
        pageType="sealed_page"
        name={g.name}
        className="mt-6"
      />
      <DiscordCta className="mt-6" />

      <nav className="mt-8 flex flex-wrap gap-2 text-sm" aria-label="More sealed">
        {g.setCode && (
          <Link href={`/sealed?set=${encodeURIComponent(g.setCode)}`} prefetch={false} className="chip border border-ink-700 hover:border-brand-500 hover:bg-ink-800">
            All {set?.name ?? g.setCode} sealed →
          </Link>
        )}
        <Link href="/sealed" prefetch={false} className="chip border border-ink-700 hover:border-brand-500 hover:bg-ink-800">
          All Riftbound sealed prices →
        </Link>
        {set && (
          <Link href={`/sets/${set.slug}`} prefetch={false} className="chip border border-ink-700 hover:border-brand-500 hover:bg-ink-800">
            {set.name} card prices →
          </Link>
        )}
      </nav>
      {/* Below the page's own content from tablet width up (2026-11-19); on phones the strip is at the top instead (2026-12-10). */}
      <InlineAds setCode={g.setCode ?? ""} pageType="sealed_page" className="mt-8" at="bottom" />
    </div>
  );
}
