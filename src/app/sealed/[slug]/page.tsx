import { PageStage } from "@/components/PageStage";
import { productThumb } from "@/lib/card-image-url";
import { ShareButton } from "@/components/ShareButton";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { getSealedProductBySlug, getSealedSlugRedirect, setLessSlugRedirect, setCatchAllRedirect, championDeckSlugRedirect, showdownDeckSlugRedirect, severalChampionDeckRedirect, preRiftEntrySlugRedirect, deckDisplaySlugRedirect } from "@/lib/sealed-import";
import { COUNTRIES, DEFAULT_COUNTRY, type Country } from "@/lib/country";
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
import { isNewSet } from "@/lib/new-set-prices";
import { headlineOffer } from "@/lib/sealed-offers";
import { AmazonAccessories } from "@/components/AmazonAccessories";
import { sealedPageIndexable } from "@/lib/sealed-fold";
import { sealedAnswer, sealedFaq } from "@/lib/sealed-answer";
import { SITE_URL } from "@/lib/site";
import { caseKeyFor } from "@/lib/case-link";
import { sealedSlug } from "@/lib/sealed-slug";
import { CaseLine } from "@/components/CaseLine";
import { RememberSealed } from "@/components/ReturnCard";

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
  const answer = sealedAnswer(byMarket, { preorder });
  return {
    title: `${g.name} Price${preorder ? " (Pre-order)" : ""} — Compare Riftbound Stores`,
    description: answer?.aggregate ? answer.sentence : `Compare ${g.name} prices across the Riftbound stores we track${markets > 1 ? ` in ${markets} markets` : ""}, plus eBay and TCGplayer. Check availability and compare store listings.`,
    alternates: pageAlternates(`/sealed/${params.slug}`),
    // A page made from one store's title (lib/sealed-fold.ts) stays live but out of the index and the sitemap.
    ...(sealedPageIndexable(g.groupKey) ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function SealedProductPage({ params }: { params: { slug: string } }) {
  const byMarket = await getSealedProductBySlug(params.slug);
  const g = pick(byMarket);
  if (!g) {
    // A store-title page folded into its product's page (2026-12-14, lib/sealed-fold.ts): one 308 there.
    const folded = await getSealedSlugRedirect(params.slug);
    if (folded) permanentRedirect(`/sealed/${folded}`);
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
    // A page a Pre-Rift ticket made (2026-12-23): the list of sealed products.
    const ticket = preRiftEntrySlugRedirect(params.slug);
    if (ticket) permanentRedirect(ticket);
    const display = deckDisplaySlugRedirect(params.slug);
    if (display) permanentRedirect(display);
    notFound();
  }
  const set = g.setCode ? SETS.find((s) => s.code === g.setCode) ?? null : null;
  const preorder = isPreorderSetCode(g.setCode);
  const listedIn = (Object.keys(byMarket) as Country[]).length;
  // The same set's case page (lib/case-link.ts, 2026-12-17): a Booster Box or Bundle page links it when any market lists it.
  const caseKey = caseKeyFor(g);
  const caseSlug = caseKey ? sealedSlug(caseKey) : null;
  const caseByMarket = caseSlug ? await getSealedProductBySlug(caseSlug) : {};
  const caseGroup = Object.values(caseByMarket).find((x) => x && (x.lowestPriceCents ?? 0) > 0) ?? null;
  // The case line (components/CaseLine.tsx, W2): the US case's and box's TCGplayer rows, US$ (TCGplayer sells in US$ only).
  const tcgRow = (gr: { listings: { retailer: string; priceCents: number; url: string; inStock: boolean }[] } | null | undefined) =>
    gr?.listings.find((l) => l.retailer === "tcgplayer" && l.priceCents > 0 && !!l.url) ?? null;
  const caseTcg = g.productType === "Booster Box" ? tcgRow(caseByMarket.US) : null;
  const boxTcg = caseTcg ? tcgRow(byMarket.US) : null;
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

  // The answer line, the plain table and the Product JSON-LD (lib/sealed-answer.ts): store rows only, never eBay or Amazon.
  const answer = sealedAnswer(byMarket, { preorder });
  const answerPlace = answer ? COUNTRIES[answer.market].place : "";
  const faq = sealedFaq(g.name, answer, { preorder });
  const productLd = answer?.aggregate
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: g.name,
        category: "Trading Card Game Sealed Product",
        brand: { "@type": "Brand", name: "Riftbound" },
        ...(g.imageUrl ? { image: g.imageUrl.startsWith("http") ? g.imageUrl : `${SITE_URL}${g.imageUrl}` } : {}),
        url: `${SITE_URL}/sealed/${params.slug}`,
        offers: {
          "@type": "AggregateOffer",
          priceCurrency: answer.currency,
          lowPrice: (answer.aggregate.lowCents / 100).toFixed(2),
          highPrice: (answer.aggregate.highCents / 100).toFixed(2),
          offerCount: answer.aggregate.count,
          availability: preorder ? "https://schema.org/PreOrder" : "https://schema.org/InStock",
        },
      }
    : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
      <PageStage src={g.imageUrl ? productThumb(g.imageUrl) : null} />
      {/* Boxes and cases W4 step 2: remembered in this browser for the return card on /sealed (lib/bx-last.ts). */}
      <RememberSealed slug={params.slug} name={g.name} href={`/sealed/${params.slug}`} img={g.imageUrl ?? null} />
      {productLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productLd).replace(/</g, "\\u003c") }} />}
      <Breadcrumbs
        trail={[
          { name: "Sealed", href: "/sealed" },
          // The set crumb (2026-12-25, held for the freeze): hub > set > product, the same /sets page the chips link.
          ...(set ? [{ name: set.name, href: `/sets/${set.slug}` }] : []),
          { name: g.name, href: `/sealed/${params.slug}` },
        ]}
      />
      <header className="relative mb-5">
        <div className="flex min-h-11 flex-wrap items-center gap-1.5 pr-28 sm:min-h-0 sm:pr-0">
          <span className="chip bg-brand-500/15 font-semibold text-brand-300">{g.productType}</span>
          {g.setCode && <span className="chip bg-ink-800 text-slate-300">{set?.name ?? g.setCode}</span>}
          {preorder && <span className="chip bg-amber-500/15 font-semibold text-amber-300">Pre-order</span>}
        </div>
        <h1 className="pp-title mt-2 text-white">{g.name} prices</h1>
        {/* The answer first (2026-12-14, AEO): one plain sentence in the server HTML, the baseline market's cheapest open
            store offer with the day it was read. The price card below follows the visitor's own market. */}
        {answer && (
          <p data-sealed-answer="" className="mt-2 max-w-3xl text-[15px] font-medium leading-snug text-slate-100">
            {answer.sentence}
          </p>
        )}
        {/* Phones skip this line (design pass 2026-12-16): the price table's own heading says the same, and it held the table
            84px lower on a 390px phone. It stays in the server HTML. */}
        <p className="mt-1 hidden max-w-2xl text-sm text-slate-400 sm:block">
          Every store we track that lists the {g.name}, cheapest in-stock first, with eBay and TCGplayer
          {listedIn > 1 ? `, in your market (we track it in ${listedIn} markets).` : "."}
        </p>
        {/* Phones: at the end of the chips, so the photo and the price start a row higher. */}
        <div className="absolute right-0 top-0 sm:static sm:mt-2">
          <ShareButton name={g.name} medium="sealed" />
        </div>
        {answer && answer.rows.length > 0 && (
          <details className="mt-2 max-w-xl text-sm">
            <summary className="cursor-pointer text-slate-300 hover:text-white">
              Price table: {answer.rows.length === 1 ? "the store" : `${answer.rows.length} cheapest stores`} in {answerPlace}
            </summary>
            <table className="mt-2 w-full text-left text-sm">
              <caption className="sr-only">{g.name}: in-stock store prices in {answerPlace}, cheapest first</caption>
              <thead>
                <tr className="text-xs uppercase tracking-wide text-slate-500">
                  <th scope="col" className="py-1 pr-3 font-semibold">Store</th>
                  <th scope="col" className="py-1 pr-3 font-semibold">Price ({answer.currency})</th>
                  <th scope="col" className="py-1 font-semibold">Stock</th>
                </tr>
              </thead>
              <tbody>
                {answer.rows.map((r) => (
                  <tr key={r.store} className="border-t border-ink-800">
                    <td className="py-1 pr-3 text-slate-200">{r.store}</td>
                    <td className="num py-1 pr-3 text-slate-100">{r.price}</td>
                    <td className="py-1 text-slate-400">{preorder ? "Pre-order" : "In stock"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </header>

      {/* Phones only: the compact TCGplayer strip on the first screen (owner, 2026-12-10: ads "should appear without having to scroll"). */}
      <InlineAds at="top" pageType="sealed_page" className="mt-4" />

      {/* The sealed buy test (lib/sealed-buy-test.ts): picks the arm before the price card paints. */}
      <script dangerouslySetInnerHTML={{ __html: SEALED_BUY_BOOT }} />
      <SealedProductView byMarket={byMarket} bf={bfStripByMarket(byMarket, g.setCode)} />
      {caseTcg && caseByMarket.US && (
        <CaseLine input={{ box: { priceCents: boxTcg?.priceCents ?? null }, kase: { name: caseByMarket.US.name, url: caseTcg.url, priceCents: caseTcg.priceCents, inStock: caseTcg.inStock } }} />
      )}
      {/* Amazon card-care picks (2026-12-14, lib/amazon-accessories.ts): under the price list, US/UK/CA, from 16 Dec, never a pre-order. */}
      {!preorder && <AmazonAccessories pageType="sealed" kind="sealed" className="mt-6" />}

      {ev && g.setCode && (
        <BoxEvCard setCode={g.setCode} setName={set?.name ?? g.setCode} evBoxUsdCents={ev.evBoxUsdCents} isCase={g.productType === "Booster Case"} isNew={isNewSet(g.setCode)} boxPrices={boxPrices} />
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
      {caseGroup && caseSlug && (
        <Link href={`/sealed/${caseSlug}`} prefetch={false} data-case-link=""
          className="mt-6 flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-700 px-4 py-3 text-sm hover:border-brand-500 hover:bg-ink-800">
          <span className="min-w-0 flex-1 basis-48">
            <span className="block text-xs text-slate-400">Buying several? Compare the sealed case</span>
            <span className="font-semibold text-white underline underline-offset-2">{caseGroup.name}</span>
          </span>
          <span className="text-slate-200">Compare case prices →</span>
        </Link>
      )}
      {/* The page's one ad block, after the prices and what the box holds, before the questions (owner, 2026-12-27: "smarter ad
          placements"), this set first. It sat at the very end of the page until then. Never above a price. */}
      <InlineAds setCode={g.setCode ?? ""} pageType="sealed_page" className="mt-6" at="bottom" />
      <DiscordCta className="mt-6" />

      {/* GEO (Bill, 18 Dec 2026): the page's questions, answered from the same store rows as the answer line, and FAQPage. */}
      {faq.length > 0 && (
        <section aria-labelledby="sealed-faq" className="mt-8 max-w-3xl">
          <h2 id="sealed-faq" className="text-lg font-bold text-white">Questions</h2>
          <div className="mt-2 divide-y divide-ink-800 rounded-lg border border-ink-800">
            {faq.map((f) => (
              <details key={f.q} className="px-4 py-3">
                <summary className="cursor-pointer font-semibold text-slate-100">{f.q}</summary>
                <p className="mt-1 text-sm leading-relaxed text-slate-300">{f.a}</p>
              </details>
            ))}
          </div>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "FAQPage",
                mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
              }).replace(/</g, "\\u003c"),
            }}
          />
        </section>
      )}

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
    </div>
  );
}
