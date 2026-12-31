import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { cachedOrDirect } from "@/lib/price-history";
import { CONTENT_TAG } from "@/lib/revalidate-content";
import { isPreorderSetCode } from "@/lib/constants";
import { SITE_URL } from "@/lib/site";
import { formatDayUtc } from "@/lib/format";
import { COUNTRY_LIST } from "@/lib/country";
import { getSealedGroups } from "@/lib/sealed-import";
import { affiliateUrl } from "@/lib/affiliate";
import { BoxEvCalculator, type BoxEvOffers, type BoxEvSet, type PullCard } from "@/components/BoxEvCalculator";
import { cheapestBoxOffers, NO_BOOSTER_SETS, poolOf, POOL_ORDER, quotableSets, type PoolKey } from "@/lib/box-ev";
import { newestFirst } from "@/lib/pack-deal";
import { EXAMPLE_NAME, isNewSet, NEW_SET_EXAMPLE, newSetFallInWords, wholeMoney } from "@/lib/new-set-prices";
import { releaseDateLabel, releaseDayLabel } from "@/lib/release-calendar";
import { pageAlternates, pageOpenGraph } from "@/lib/seo";
import { AdSlot } from "@/components/AdSlot";
import { HubIntro } from "@/components/HubIntro";
import { RelatedGuides } from "@/components/RelatedGuides";
import { guidesForTool } from "@/lib/content/tool-guides";
import { preferMarketRows, TCG_US_MARKET_READ_KEYS } from "@/lib/tcg-market-rows";

// ─────────────────────────────────────────────────────────────────────────────
// /tools/box-ev — what is a sealed box actually worth if you open it?
// ─────────────────────────────────────────────────────────────────────────────
// REAL ISR NOW. This route used to call getCountry(), which reads cookies() and
// therefore made `revalidate` inert — every single visit re-rendered the page
// and re-ran both queries. It no longer needs to know the country: every card is
// valued in USD and the CLIENT converts to the viewer's currency, exactly as
// TcgMarketPrice and the set galleries already do. One cached render now serves
// every visitor and every crawler.
export const revalidate = 86400;

export const metadata: Metadata = {
  title: { absolute: "Riftbound Booster Box EV Calculator | RiftCompare" },
  description:
    "Expected value of a Riftbound booster box, from real TCGplayer prices — including Ultimate, signature, over-numbered and alt-art chase pulls. Tune the pull rates yourself.",
  alternates: pageAlternates("/tools/box-ev"),
  openGraph: pageOpenGraph({
    title: "Riftbound Booster Box EV Calculator",
    description: "Expected value per box from real market prices — is opening worth it?",
    url: "/tools/box-ev",
  }),
};

// How many cards per pool to ship for the visual "what you're chasing" grid.
// Capped hard: the POOLS are computed from every card, but only a handful get a
// picture. A 200-tile grid on an ISR page costs more in HTML weight and LCP than
// it earns, and the grid's job is to show the top of each pool, not all of it.
const GRID_PER_POOL = 8;

// ── Data ─────────────────────────────────────────────────────────────────────
// ONE pricing basis for everything: the TCGplayer US market price. It is
// TCGplayer's own English fair-market figure — deliberately not the cheapest
// listing, which is frequently a foreign-language copy (see lib/tcgplayer.ts) —
// it exists for essentially every card, and being one number for all markets
// means the EV is comparable everywhere and only the currency changes.
// MIGRATED TO cachedOrDirect (2026-09-14, DECISIONS.md "Find the fifth burn
// before RM10 dies"). Both reads are genuinely whole-catalogue by design — the
// comment above (GRID_PER_POOL) already explains that the POOLS need every
// card even though only a handful get a picture — so neither can safely take
// a `take` cap, and every field selected on `cards` is actually rendered (see
// the grid below), so nothing here was a real trim candidate either. What was
// missing was visibility: this used to call unstable_cache directly, which
// has no size instrumentation at all. cachedOrDirect's oversize check is the
// correct fix for an already-correctly-scoped read.
function getBoxEvData() {
  return cachedOrDirect(
    async () => {
      // TCGplayer's US MARKET price — what the owner asked Box EV to use for
      // coverage (tests/tcgplayer.test.ts). Since 2026-09-23 that lives in its own
      // reference row; the "tcgplayer" row is now the cheapest English listing,
      // which is one seller's ask and would make set EV jumpy. Falls back per card
      // to the legacy row — see lib/tcg-market-rows.ts, imported instead of TCG_US
      // so this page still doesn't drag the importer's module graph into its bundle.
      const tcgUs = preferMarketRows(
        await prisma.retailerPrice
          .findMany({
            where: { retailer: { in: [...TCG_US_MARKET_READ_KEYS] }, country: "US" },
            select: { cardId: true, priceCents: true, isFoil: true, retailer: true },
          })
          .catch(() => [] as { cardId: string; priceCents: number; isFoil: boolean; retailer: string }[]),
      );

      const cards = await prisma.card
        .findMany({
          // Promos excluded: they come from events and box toppers, not packs.
          // `variant: null` is DELIBERATELY no longer filtered — alt-art clones
          // are a chase pool now rather than something to hide.
          where: { isPromo: false },
          select: {
            id: true, slug: true, name: true, setCode: true, rarity: true,
            collectorNumber: true, variant: true, isOvernumbered: true,
            imageThumbUrl: true, orientation: true, domain: true, type: true,
          },
        })
        .catch(() => [] as CardRow[]);

      return { tcgUs, cards };
    },
    ["box-ev-usd-basis"],
    { revalidate: 86400, tags: [CONTENT_TAG] },
  );
}

type CardRow = {
  id: string; slug: string | null; name: string; setCode: string; rarity: string;
  collectorNumber: string; variant: string | null; isOvernumbered: boolean;
  imageThumbUrl: string | null; orientation: string | null;
  domain: string; type: string;
};

/** "22 Oct": the day a row of the new-set table was read. */
const shortDate = (iso: string) => formatDayUtc(new Date(`${iso}T00:00:00Z`));

export default async function BoxEvPage() {
  const { tcgUs, cards } = await getBoxEvData();

  // One canonical USD value per card. Non-foil is the headline; a foil row is
  // only a fallback, because a foil-only print is a different physical product
  // from the base pull — cards priced that way are flagged rather than silently
  // blended in. Mirrors CardMarketSection's resolution exactly.
  const usdByCard = new Map<string, number>();
  const foilOnly = new Set<string>();
  for (const r of tcgUs) {
    if (!r.isFoil) continue;
    usdByCard.set(r.cardId, r.priceCents);
    foilOnly.add(r.cardId);
  }
  for (const r of tcgUs) {
    if (r.isFoil) continue;
    usdByCard.set(r.cardId, r.priceCents);
    foilOnly.delete(r.cardId);
  }

  // Aggregate per set, per pool. Everything stays in USD cents end to end; the
  // single conversion happens in the browser at render time.
  type Cell = { sum: number; priced: number; total: number; top: number; cards: PullCard[] };
  const bySet = new Map<string, Map<PoolKey, Cell>>();

  for (const c of cards) {
    const pool = poolOf(c);
    if (!pool) continue;
    const pools = bySet.get(c.setCode) ?? new Map<PoolKey, Cell>();
    bySet.set(c.setCode, pools);
    const cell = pools.get(pool) ?? { sum: 0, priced: 0, total: 0, top: 0, cards: [] };
    cell.total += 1;
    const usd = usdByCard.get(c.id) ?? null;
    if (usd != null && usd > 0) {
      cell.sum += usd;
      cell.priced += 1;
      if (usd > cell.top) cell.top = usd;
    }
    cell.cards.push({
      id: c.id,
      slug: c.slug ?? c.id,
      name: c.name,
      rarity: c.rarity,
      collectorNumber: c.collectorNumber,
      usdCents: usd,
      foil: foilOnly.has(c.id),
      imageThumbUrl: c.imageThumbUrl,
      orientation: c.orientation,
      domain: c.domain,
      type: c.type,
    });
    pools.set(pool, cell);
  }

  // An unpriced card counts as zero, so a set whose cards are mostly unpriced
  // would open on a value far too low: it waits, as it does on the "Is this box
  // worth it?" card (lib/box-ev.ts boxEvSummaries).
  const pricedShare = (pools: Map<PoolKey, Cell>) => {
    const cells = [...pools.values()];
    const total = cells.reduce((n, c) => n + c.total, 0);
    return total > 0 ? cells.reduce((n, c) => n + c.priced, 0) / total : 0;
  };

  // NEWEST FIRST: the first set is the one the calculator opens on, and that was
  // Origins, the oldest, until 2026-12-22. A set joins by itself on its street
  // date and not before: the prices asked for cards nobody has yet would call
  // almost any pre-order a bargain (the table under the calculator shows it).
  // NO_BOOSTER_SETS: Proving Grounds is a preconstructed deck, not 24 packs.
  const listed = quotableSets(
    newestFirst().filter((s) => !isPreorderSetCode(s.code) && !NO_BOOSTER_SETS.has(s.code) && bySet.has(s.code)),
    (s) => pricedShare(bySet.get(s.code)!),
  );
  const sets: BoxEvSet[] = listed.map((s) => {
    const pools = bySet.get(s.code)!;
    return {
      setCode: s.code,
      setName: s.name,
      isNew: isNewSet(s.code),
      pools: POOL_ORDER.filter((p) => pools.has(p)).map((pool) => {
        const cell = pools.get(pool)!;
        return {
          pool,
          avgUsdCents: cell.total > 0 ? Math.round(cell.sum / cell.total) : 0,
          // Every card's price alone, so a visitor's own bulk rule can be applied in the browser. Dearest first: it packs small.
          cents: cell.cards.map((c) => c.usdCents ?? 0).sort((x, y) => y - x),
          topUsdCents: cell.top,
          priced: cell.priced,
          total: cell.total,
          // Most valuable first — the grid answers "what am I actually chasing".
          top: [...cell.cards].sort((a, b) => (b.usdCents ?? 0) - (a.usdCents ?? 0)).slice(0, GRID_PER_POOL),
        };
      }),
    };
  });

  // The cheapest in-stock Booster Box per set, per market, to start the price
  // field from (the calculator picks the visitor's market after mount).
  //
  // getSealedGroups CACHES ITSELF (a per-market memo plus cachedOrDirect), so it
  // is called here, at the top level of the page, and NEVER inside
  // getBoxEvData's cachedOrDirect callback: Next.js skips the cache read of
  // anything nested in another unstable_cache, and it would re-pull the sealed
  // table on every outer miss (egress rule 6 in lib/db.ts,
  // tests/nested-cache.test.ts). Its TTL (2 days) is above this page's 1-day
  // revalidate, so it cannot drag the page's cadence down (rule 5). Only about
  // thirty small objects (sets × markets) reach the client.
  const boxSetCodes = new Set(sets.map((s) => s.setCode));
  const boxOffers: BoxEvOffers = {};
  const byMarket = await Promise.all(
    COUNTRY_LIST.map(async ({ code }) => [code, await getSealedGroups(code).catch(() => [])] as const),
  );
  for (const [market, groups] of byMarket) {
    for (const [setCode, o] of cheapestBoxOffers(groups, boxSetCodes)) {
      (boxOffers[setCode] ??= {})[market] = {
        priceCents: o.priceCents,
        retailer: o.retailer,
        retailerName: o.retailerName,
        href: affiliateUrl(o.url, o.retailer, `${SITE_URL}/tools/box-ev`),
      };
    }
  }

  // The next set sold in packs that has a date, for the line that says when it joins.
  const next = newestFirst()
    .filter((s) => s.releasedOn && isPreorderSetCode(s.code) && !NO_BOOSTER_SETS.has(s.code))
    .at(-1);

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Box EV Calculator", item: `${SITE_URL}/tools/box-ev` },
    ],
  };
  const appLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Riftbound Booster Box EV Calculator",
    url: `${SITE_URL}/tools/box-ev`,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Web",
    // USD, not the viewer's currency. The tool is free and the price basis is
    // USD; naming a converted currency here would imply a converted price.
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description:
      "Free Riftbound booster box expected-value calculator: values every card at its TCGplayer market price, includes signature, over-numbered and alt-art chase pulls, and lets you tune the pull rates.",
  };

  return (
    <div className="mx-auto max-w-4xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumbLd, appLd]) }} />

      <div className="mb-5">
        <nav className="mb-3 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-slate-300">Home</Link>
          <span>/</span>
          <span className="text-slate-300">Box EV Calculator</span>
        </nav>
        <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">Riftbound Booster Box EV Calculator</h1>
        {/* The method, above the calculator (2026-09-26, "Blog and tools,
            joined up"): lib/content/hub-intros.ts. It replaced a short lede and
            the method paragraph that used to open "What EV can't tell you"
            below, so the two never say the same thing twice. */}
        <HubIntro path="/tools/box-ev" />
      </div>

      {sets.length === 0 ? (
        // Fails open: a DB blip renders an explanation, never a 500 on an
        // indexed page.
        <div className="card-surface grid place-items-center p-16 text-center text-slate-400">
          <div>
            <p className="text-base font-semibold text-white">Price data is still warming up</p>
            <p className="mt-1 text-sm">
              This tool runs off the market prices our import reads twice a day. Check back shortly, or{" "}
              <Link href="/browse" className="text-brand-400 hover:underline">browse cards</Link> meanwhile.
            </p>
          </div>
        </div>
      ) : (
        <BoxEvCalculator sets={sets} offers={boxOffers} next={next && { name: next.name, outOn: releaseDayLabel(next.releasedOn)! }} />
      )}

      {/* What a new set's number is worth (2026-12-22): one measured example, so a
          visitor deciding on a pre-order or a release-day box sees how long the
          first prices lasted. The rows and their source: lib/new-set-prices.ts. */}
      <section id="new-set-prices" className="card-surface mt-6 scroll-mt-32 p-5">
        <h2 className="font-bold text-white">How fast a new set&apos;s box value falls</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">{newSetFallInWords()}</p>
        <table className="mt-3 w-full max-w-lg text-left text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              <th scope="col" className="pb-2 pr-3 align-bottom font-semibold">{EXAMPLE_NAME}, in US dollars</th>
              <th scope="col" className="pb-2 pl-2 text-right align-bottom font-semibold">Cards in a box</th>
              <th scope="col" className="pb-2 pl-2 text-right align-bottom font-semibold">Cheapest box</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-800">
            {NEW_SET_EXAMPLE.rows.map((r) => (
              <tr key={r.day}>
                <th scope="row" className="py-2 pr-3 font-normal text-slate-300">
                  {r.when} <span className="whitespace-nowrap text-xs text-slate-500">{shortDate(r.day)}</span>
                </th>
                <td className="num py-2 pl-2 text-right font-semibold text-white">{wholeMoney(r.cardsUsdCents)}</td>
                <td className="num py-2 pl-2 text-right text-slate-300">{wholeMoney(r.boxUsdCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Cards at TCGplayer&apos;s US market price that day, worked out the way the calculator does it. The box is the
          cheapest in stock at an independent US store we track.
        </p>
        {next && (
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            <Link href={`/sets/${next.slug}`} className="text-brand-400 hover:underline">{next.name}</Link> is out{" "}
            {releaseDateLabel(next.releasedOn)} and joins the calculator that day.
          </p>
        )}
      </section>

      {/* The guide behind the number, after the calculator and before the ad. */}
      <RelatedGuides guides={guidesForTool("/tools/box-ev")} className="card-surface mt-6 p-5" />

      <AdSlot className="mt-6" height={100} />

      <section className="card-surface mt-6 p-5">
        <h2 className="font-bold text-white">What EV can&apos;t tell you</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Whether <em>your</em> box is worth opening. Expected value is an average over many boxes, and a few very
          expensive cards pull it up: most boxes land under it, and a few land far over it. It also assumes you could sell
          every card at market price, and bulk commons are close to unsellable. Treat a box as entertainment with a partial
          refund, not an investment.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          If you want particular cards,{" "}
          <Link href="/browse" className="text-brand-400 hover:underline">buying the singles</Link> is almost always
          cheaper and always certain. Either way,{" "}
          <Link href="/sealed" className="text-brand-400 hover:underline">compare box prices</Link> before you buy, or{" "}
          <Link href="/games/pack-sim" className="text-brand-400 hover:underline">open some virtual packs</Link> first: the
          same cards at the same odds, with live prices and no money.
        </p>
      </section>
    </div>
  );
}
