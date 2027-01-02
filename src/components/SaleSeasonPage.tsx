import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getSealedGroups } from "@/lib/sealed-import";
import { withLiveStock } from "@/lib/preorder-live-stock";
import { getCountry, getDisplayCurrency } from "@/lib/get-country";
import { COUNTRIES, COUNTRY_LIST } from "@/lib/country";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { TELEGRAM_URL } from "@/components/DiscordCta";
import { HubFaq } from "@/components/HubFaq";
import { EbaySearchPanel } from "@/components/EbaySearchPanel";
import { SaleDeals } from "@/components/SaleDeals";
import { SaleHowWeCalculate } from "@/components/SaleHowWeCalculate";
import { ebayLabel, ebaySealedQuery, ebaySearchUrl } from "@/lib/affiliate";
import { faqPage, ldJson, webPage } from "@/lib/jsonld";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";
import { HOW_PICKED, sealedDeals } from "@/lib/black-friday";
import { topDealLine } from "@/lib/deal-line";
import { saleDealRows } from "@/lib/sale-deals-data";
import { listRegions, saleDates, saleHeading, saleIntro, saleYear, SALE_SEASONS, type SaleSlug, saleIndexable } from "@/lib/sale-seasons";
import { sealedSlug } from "@/lib/sealed-slug";
import { DISCORD_URL } from "@/lib/site";
import { RegionLine } from "@/components/RegionLine";

// The seasonal sale pages: /boxing-day, /january-sales and /lunar-new-year (2026-11-02,
// DECISIONS.md "Seasonal sale pages"). One URL each, kept every year like /black-friday, and
// listing exactly what /black-friday lists, in the same list (components/SaleDeals.tsx, since
// 2026-12-23): in-stock sealed products whose cheapest store in the visitor's market is well under
// the other stores, the MSRP or the product's own last 30 days. Never a "was" price or a deadline.
// The wording names every market we cover, never one country, because the visitor's market decides
// the rows. THE DEALS COME FIRST: one sentence with today's best one, then the list; what the day
// is and how a saving is worked out stand under it.

export type SalePath = "/boxing-day" | "/january-sales" | "/lunar-new-year";
/** The likely deals whose stores are asked again before the page lists them. */
const RECHECKED = 24;

function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

// Every market RiftCompare prices, in words, for the region-neutral intro.
const REGIONS = listRegions(COUNTRY_LIST.map((c) => c.place));

function faqs(slug: SaleSlug, year: number) {
  const name = SALE_SEASONS[slug].name;
  const day = saleDates(slug, year);
  return [
    {
      q: `Will Riftbound be cheaper in the ${name}${slug === "january-sales" ? "" : " sales"}?`,
      a: `Some stores discount sealed product ${slug === "january-sales" ? `through January ${year}` : `around ${name} (${day ? longDate(day.start) : year})`}, but many Riftbound booster boxes already sell at or under the US$120 MSRP at the cheapest stores. Compare any sale price with the live lowest price here rather than with the MSRP or a crossed-out "was" price.`,
    },
    {
      q: "How does this page pick a deal?",
      a: HOW_PICKED,
    },
    {
      q: "How often are the prices updated?",
      a: `Store prices are re-read every day, and a store that was sold out at our last check is left out. ${name} sales start and end at each store's own time, so confirm the price at checkout.`,
    },
    {
      q: "Does the price include postage?",
      a: "No. Prices are the store's listed item price. A booster box ships as a parcel, so check the store's checkout for postage before you compare two close prices.",
    },
  ];
}

export function saleMetadata(slug: SaleSlug): Metadata {
  const year = saleYear(slug, new Date().toISOString().slice(0, 10));
  const name = SALE_SEASONS[slug].name;
  const path = `/${slug}`;
  return {
    title: { absolute: `Riftbound ${saleHeading(slug, year)}: Sealed Prices` },
    description: `${name} ${year} Riftbound deals: booster boxes and sealed product under the other stores or the MSRP today, in your currency, checked daily across ${REGIONS}.`,
    keywords: [`Riftbound ${name}`, `Riftbound ${SALE_SEASONS[slug].searchName}`, `Riftbound booster box ${name}`, "Riftbound sale"],
    alternates: pageAlternates(path),
    openGraph: siteOpenGraph({
      title: `Riftbound ${saleHeading(slug, year)}`,
      description: "Sealed Riftbound products under the other stores or the MSRP, checked daily.",
      url: path,
    }),
    ...(saleIndexable(slug, new Date().toISOString().slice(0, 10)) ? {} : { robots: { index: false, follow: true } }),
  };
}

/** `lead` is a page's own opening with its own h1 (/boxing-day, components/boxing): it stands across the page in place of the plain header. */
export async function SaleSeasonPage({ slug, lead }: { slug: SaleSlug; lead?: ReactNode }) {
  const PATH = `/${slug}` as SalePath;
  const name = SALE_SEASONS[slug].name;
  const country = getCountry();
  const info = COUNTRIES[country];
  const currency = getDisplayCurrency(country);
  const year = saleYear(slug, new Date().toISOString().slice(0, 10));
  // Caches itself; never wrap it in another cache (CLAUDE.md).
  const groups = await getSealedGroups(country).catch(() => []);
  // The snapshot's stock is up to a day old, and a deal is usually a store's last
  // few boxes: Eternal Magic's A$350 Origins box led this page for AU after it
  // sold out (owner, 2026-11-01). The likely deals' open offers are re-checked at
  // the store (Shopify's own `available`, held six hours, one-way: it can only
  // close an offer), then the deals are picked again from what is still open.
  const candidates = sealedDeals(groups).slice(0, RECHECKED).map((d) => d.group);
  const checked = await withLiveStock(candidates).catch(() => candidates);
  const deals = sealedDeals(checked);
  const rows = saleDealRows(groups, deals, country, PATH, slug);
  // One deal in words first (lib/deal-line.ts, 2026-12-23): the one the list opens with.
  const listed = new Set(rows.map((r) => r.slug));
  const topDeal = topDealLine(deals.filter((d) => listed.has(sealedSlug(d.group.groupKey))), country);
  const ebay = ebayLabel(country);
  const qa = faqs(slug, year);

  const ld = ldJson(
    webPage({
      name: `Riftbound ${saleHeading(slug, year)}`,
      href: PATH,
      description: "Riftbound sealed products under the other stores or the MSRP today, checked daily.",
      type: "CollectionPage",
    }),
    faqPage(qa),
  );

  const Title = lead ? "h2" : "h1";
  return (
    <>
    {lead}
    <div className={`mx-auto max-w-4xl${lead ? " pt-10" : ""}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      <Breadcrumbs trail={[{ name: SALE_SEASONS[slug].linkLabel, href: PATH }]} />

      <header className="mt-2">
        <span className="chip mb-2 inline-flex bg-gold/15 text-[11px] font-bold uppercase tracking-wide text-gold [font-feature-settings:'lnum'_1]">
          {saleWhen(slug, year)}
        </span>
        <Title className="font-display text-2xl font-extrabold text-white sm:text-4xl">{lead ? "More deals today" : `Riftbound ${SALE_SEASONS[slug].linkLabel}`}</Title>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          {topDeal && <>{topDeal} </>}
          {rows.length ? `${rows.length} ${rows.length === 1 ? "deal" : "deals"} in ${info.adjective} stores today` : `Sealed Riftbound in ${info.adjective} stores`}, in {currency}.{" "}
          <a href="#how-we-calculate" className="text-brand-400 hover:underline">How we calculate</a>
        </p>
        <p className="mt-1 text-xs text-slate-500">Paid links: we may earn a commission, at no cost to you.</p>
      </header>
      <RegionLine />
      <InlineAds at="top" pageType="sale" className="mt-4" />

      <section aria-labelledby="deals-h" className="mt-4">
        <h2 id="deals-h" className="sr-only">Riftbound sealed deals by product</h2>
        {rows.length > 0 ? (
          <SaleDeals rows={rows} country={country} currency={currency} page={PATH} discordHref={DISCORD_URL || null} telegramHref={TELEGRAM_URL} />
        ) : (
          <div className="card-surface p-6">
            <p className="font-bold text-white">No standout sealed deals in your market today</p>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
              No tracked store is far enough under the others, the MSRP or its own last 30 days right now. This page fills in on its own as
              stores cut prices. Meanwhile every sealed product is on the{" "}
              <Link href="/sealed" className="text-brand-400 hover:underline">sealed price comparison</Link>.
            </p>
          </div>
        )}
      </section>

      {/* "Also on eBay": under the comparison, never in it (2026-09-26 rule). */}
      <EbaySearchPanel
        heading="Also on eBay"
        sub={`Searches of ${ebay}. eBay sellers set their own prices; compare them with the stores above.`}
        country={country}
        pageType={slug.replace(/-/g, "_")}
        className="mt-6"
        links={[
          { label: `Search ${ebay} for Riftbound booster boxes`, href: ebaySearchUrl(country, ebaySealedQuery("Booster Box", "Booster Box"), `${slug}-box`) },
          { label: `Search ${ebay} for Riftbound sealed bundles`, href: ebaySearchUrl(country, "Riftbound (bundle,champion deck,starter)", `${slug}-bundle`) },
        ]}
      />

      <p className="mt-8 text-sm leading-relaxed text-slate-300">{saleIntro(slug, year, REGIONS)}</p>

      <SaleHowWeCalculate />

      <div className="mt-8 flex flex-wrap gap-2 text-sm">
        {slug === "boxing-day" && <Link href="/guides/riftbound-boxing-day-sales-2026" className="btn-ghost">Cheaper than Black Friday?</Link>}
        <Link href="/sealed" className="btn-ghost">All sealed prices</Link>
        <Link href="/black-friday" className="btn-ghost">Black Friday deals</Link>
        <Link href="/sets/radiance" className="btn-ghost">Radiance prices</Link>
        <Link href="/legacy-preorders" className="btn-ghost">Legacy pre-orders</Link>
        <Link href="/release-dates" className="btn-ghost">Release dates</Link>
      </div>

      <HubFaq faqs={qa} />
    </div>
    </>
  );
}

function saleWhen(slug: SaleSlug, year: number): string {
  const d = saleDates(slug, year);
  if (!d) return `${SALE_SEASONS[slug].name} ${year}`;
  return d.start === d.end ? `${SALE_SEASONS[slug].name} · ${longDate(d.start)}` : `${SALE_SEASONS[slug].name} · ${longDate(d.start)} to ${longDate(d.end)}`;
}
