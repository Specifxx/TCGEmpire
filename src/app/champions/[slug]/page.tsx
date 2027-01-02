import { InlineAds } from "@/components/InlineAds";
import { championPrices } from "@/lib/champion-prices";
import type { Metadata } from "next";
import { notFoundMetadata } from "@/lib/not-found-metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { DatabaseFan } from "@/components/browse/DatabaseFan";
import { CardTile } from "@/components/CardTile";
import { cardTileSelect } from "@/lib/cards";
import { COUNTRIES, DEFAULT_COUNTRY, priceField } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { CHAMPIONS, championBySlug, championCardWhere } from "@/lib/champions";
import { setByCode } from "@/lib/constants";
import { EbayBuyCta } from "@/components/EbayBuyCta";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SITE_URL } from "@/lib/site";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";
import { buildCollectionNarrative } from "@/lib/content/collection-narrative";
import { getSiteMedianCents } from "@/lib/content/site-median";
import { CHAMPION_THIN_THRESHOLD } from "@/lib/champions";
import { RelatedGuides } from "@/components/RelatedGuides";
import { guidesForChampion } from "@/lib/content/related-guides";
import { InlineSignupPrompt } from "@/components/InlineSignupPrompt";

import { getRiftboundStocksLinks, rbsChampionUrl } from "@/lib/riftboundstocks";
import { RegionLine } from "@/components/RegionLine";

// riftdecks.com's /legends/<champion> pages rank #1 for champion queries with
// build price and win rate in the snippet; ours 404'd entirely. This is the
// cross-set topical hub for "<champion> riftbound" — every printing of every
// card featuring them, priced live, which is the one thing we can do better than
// a deck site: they show one TCGplayer USD figure, we show the cheapest in-stock
// price in each of our six markets.
export const revalidate = 86400;

export async function generateStaticParams() {
  return CHAMPIONS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const champ = championBySlug(params.slug);
  if (!champ) return notFoundMetadata("Champion");
  // A hub with a handful of printings is a directory entry, not a page. Below
  // the threshold it stays crawlable and linked but is kept out of the index,
  // matching how the type/rarity/printing facets already behave. Fails OPEN: a
  // count query that throws returns -1 and leaves the page indexable.
  // Rows, not a bare count: the description below needs this champion's own
  // domain and set spread, and both come from the same tiny query. Scoped to one
  // champion (a few dozen rows of four scalar fields), so this is well inside
  // the per-request budget in lib/db.ts.
  const rows = await prisma.card
    .findMany({ where: championCardWhere(champ), select: { domain: true, setCode: true, type: true, lowestPriceCentsUs: true } })
    .catch(() => null);
  const cardCount = rows?.length ?? -1;

  // WHY THIS ISN'T "Every Riftbound {name} card across all sets — …".
  // That sentence varied only by the champion's name, so all 33 champion hubs
  // shipped what a near-duplicate detector — and Google's own clustering — reads
  // as one description (GROWTH-AUDIT.md § 4). The name is one token in ~30.
  //
  // Domain and set names are CATEGORICAL and genuinely differ between champions:
  // Ahri is a Mind champion in Origins, Draven a Chaos/Fury one across Origins
  // and Unleashed. Those are words, not digits, so they separate the pages for a
  // reader and a crawler alike — and every one is a fact read off this
  // champion's own rows, never asserted.
  const domains = [...new Set(rows?.map((r) => r.domain) ?? [])].sort();
  const setNames = [...new Set(rows?.map((r) => setByCode(r.setCode)?.name ?? r.setCode) ?? [])];
  const domainBit = domains.length === 1 ? `a ${domains[0]} champion` : domains.length > 1 ? `spanning ${domains.join(", ")}` : "";
  const setBit = setNames.length === 1 ? ` in ${setNames[0]}` : setNames.length > 1 ? ` across ${setNames.join(", ")}` : "";
  const factBit = domainBit ? `${cardCount} printings — ${domainBit}${setBit}. ` : "";
  // The SHORT rung: same facts, set list dropped. A champion printed across
  // three sets spends ~40 characters naming them, which is the first thing worth
  // losing when the description will not fit.
  const shortFactBit = domainBit ? `${cardCount} printings — ${domainBit}. ` : "";
  // Stepped down like card/[id]/page.tsx and sets/[set]/page.tsx: the previous
  // single fixed string had no length guard at all — every one of the 87
  // champion pages rendered over 60 chars and 43 over 65, part of Bing's 397
  // "Title too long" warnings.
  //
  // QUERY ORDER, 2026-11-26 (Search Console, 28 days to 23 Nov): the search
  // these hubs actually get is "<champion> riftbound" — "kennen riftbound" 90
  // impressions at position 5.0 and "seraphine riftbound" 122 at 5.5, both with
  // ZERO clicks, under the old "<name> Prices — Riftbound Champion Cards" title.
  // The title now opens with the searcher's own two words in their order, then
  // says what the page has: the champion's Legend (only when this champion's
  // own rows include one — never asserted) and prices. "Prices" stays in every
  // rung but the last.
  const hasLegend = rows?.some((r) => r.type === "Legend") ?? false;
  const titleCandidates = [
    ...(hasLegend ? [`${champ.name} Riftbound Cards — Legend & Prices`] : []),
    `${champ.name} Riftbound Cards — Prices & Printings`,
    `${champ.name} Riftbound Cards & Prices`,
    `${champ.name} Riftbound Cards`,
  ];
  const title =
    titleCandidates.find((t) => `${t} | RiftCompare`.length <= 60) ?? titleCandidates[titleCandidates.length - 1];
  // STEPPED DOWN, exactly like the title ladder above and for the same reason —
  // except this one was missing. The title was capped at 60 after Bing raised
  // 397 "Title too long" warnings; the description beside it never got the same
  // treatment and has no guard at all. Both article routes cut `excerpt` at 155
  // on a word boundary, and Google cuts a <meta name="description"> at about the
  // same point, so anything longer ships with its last sentence amputated.
  //
  // MEASURED, not assumed: only a single-domain, single-set champion fits. Two
  // sets or two domains and the set list alone pushes it over — Jayce rendered
  // at 170 characters and Ahri at 182, so the "cheapest way to build <name>"
  // close, which is the only part that asks for the click, was the half being
  // cut. The rungs drop the set list first, then the whole fact clause, then the
  // close; the champion's name and "live prices" survive to the last rung.
  // Only quote the market shown on the page and only when the complete
  // set fits in the grid. The original copy remains available on feed failure.
  const quotes = rows && rows.length <= 60 && DEFAULT_COUNTRY === "US"
    ? championPrices(rows, c => c.lowestPriceCentsUs).map(x => `${x.type} from ${formatMoney(x.cents, "USD")}`)
    : [];
  const descCandidates = [
    ...(quotes.length ? [`${champ.name} Riftbound cards. ${quotes.join(", ")} before postage. Compare ${cardCount} printings by set and check US store prices.`] : []),
    `Every Riftbound ${champ.name} card, priced. ${factBit}Compare live prices across stores to find the cheapest way to build ${champ.name}.`,
    `Every Riftbound ${champ.name} card, priced. ${shortFactBit}Compare live prices across stores to find the cheapest way to build ${champ.name}.`,
    `Every Riftbound ${champ.name} card, priced. ${shortFactBit}Compare live prices across every store we track.`,
    `Every Riftbound ${champ.name} card, priced. Compare live prices across stores to find the cheapest way to build ${champ.name}.`,
    `Every Riftbound ${champ.name} card with live prices from every store we track.`,
  ];
  const description = descCandidates.find((d) => d.length <= 155) ?? descCandidates[descCandidates.length - 1];

  return {
    title: { absolute: `${title} | RiftCompare` },
    description,
    // pageAlternates(), not a bare object — see the identical fix + reasoning
    // on card/[id]/page.tsx (same bug, same lib/seo.ts helper).
    alternates: pageAlternates(`/champions/${champ.slug}`),
    ...(cardCount >= 0 && cardCount < CHAMPION_THIN_THRESHOLD ? { robots: { index: false, follow: true } } : {}),
    keywords: [
      `${champ.name} riftbound`,
      `riftbound ${champ.name} cards`,
      `${champ.name} riftbound deck`,
      `${champ.name} riftbound price`,
    ],
    openGraph: siteOpenGraph({ title, description, url: `/champions/${champ.slug}` }),
  };
}

export default async function ChampionPage({ params }: { params: { slug: string } }) {
  const champ = championBySlug(params.slug);
  if (!champ) notFound();

  const country = DEFAULT_COUNTRY;
  const field = priceField(country);
  const currency = COUNTRIES[country].currency;
  const where = championCardWhere(champ);
  // Sister-site link map (lib/riftboundstocks.ts): started now, awaited at
  // render; never rejects, null when unreachable.
  const rbsLinks = getRiftboundStocksLinks();

  // A DB OUTAGE MUST NOT LOOK LIKE "this champion has no cards". Those two
  // states are indistinguishable if the error is swallowed into an empty array,
  // and the consequences are opposite: a genuinely card-less champion should
  // 404, but a transient outage that 404s bakes all 82 champion pages as
  // permanent-looking 404s into the deploy (and a real Neon P1001 during a
  // Vercel build is not hypothetical — it happened). So the failure is caught
  // explicitly and flagged, and only a CONFIRMED empty result 404s.
  // Declared as a thunk so the result type is inferred from the actual `select`
  // (cardTileSelect) rather than widening to the full Card model.
  const fetchCards = () =>
    prisma.card.findMany({
      where,
      orderBy: [{ [field]: { sort: "desc", nulls: "last" } }, { setCode: "asc" }, { collectorNumber: "asc" }],
      take: 60,
      select: cardTileSelect(country),
    });
  let cards: Awaited<ReturnType<typeof fetchCards>> = [];
  let dbReachable = true;
  try {
    cards = await fetchCards();
  } catch (e) {
    dbReachable = false;
    console.error(`champions/${champ.slug}: card query failed, rendering without the grid:`, e);
  }

  if (dbReachable && cards.length === 0) notFound();

  // Price stats from the cards we actually rendered — never a separate query
  // that could disagree with the grid. Nulls excluded rather than zero-filled.
  const priced = cards
    .map((c) => (c as unknown as Record<string, number | null>)[field])
    .filter((p): p is number => p != null);
  const cheapest = priced.length ? Math.min(...priced) : null;
  const dearest = priced.length ? Math.max(...priced) : null;
  const buildCost = priced.length ? priced.reduce((a, b) => a + b, 0) : null;

  // Sets this champion appears in, and the Legend printings specifically.
  const sets = Array.from(new Set(cards.map((c) => c.setName)));
  const legends = cards.filter((c) => c.type === "Legend");

  // Keep the collector grid intact. A player can jump straight to an affordable
  // printing of either type using the same market and prices as the stats.
  const entryPrices = championPrices(cards, card => (card as unknown as Record<string, number | null>)[field]);

  // Real per-champion domain distribution, straight from the rendered card set —
  // not a synergy claim we can't back, just an honest tally of which domain(s)
  // this champion's printings actually belong to. Gives every champion page
  // genuinely different prose instead of the same template with a name swapped.
  const domainCounts = new Map<string, number>();
  for (const c of cards) domainCounts.set(c.domain, (domainCounts.get(c.domain) ?? 0) + 1);
  const domainsByCount = Array.from(domainCounts.entries()).sort((a, b) => b[1] - a[1]);

  // Editorial intro built from this champion's OWN live pool — count, price
  // range, where the value sits, which cards matter, and what that means for
  // someone buying. The audit sampled champion hubs at a median of 164 unique
  // editorial words with a floor of 71, which across 82 URLs is a thin-content
  // pattern rather than a handful of stragglers. See lib/content/
  // collection-narrative.ts and docs/adsense-remediation.md § Phase 7c.
  const siteMedianCents = await getSiteMedianCents(country);
  const intro = buildCollectionNarrative({
    kind: "champion",
    label: champ.name,
    currency,
    place: COUNTRIES[country].place,
    members: cards.map((c) => ({
      name: c.name,
      priceCents: (c as unknown as Record<string, number | null>)[field] ?? null,
      setCode: c.setCode,
      rarity: c.rarity,
      collectorNumber: c.collectorNumber,
    })),
    setCodes: Array.from(new Set(cards.map((c) => c.setCode))),
    siteMedianCents,
  });

  const trail = [
    { name: "Champions", href: "/champions" },
    { name: champ.name, href: `/champions/${champ.slug}` },
  ];
  const itemListLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Riftbound ${champ.name} cards`,
    url: `${SITE_URL}/champions/${champ.slug}`,
    numberOfItems: cards.length,
    itemListElement: cards.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      url: `${SITE_URL}/card/${c.slug ?? c.id}`,
    })),
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Breadcrumbs below already emits its own matching BreadcrumbList — only
          the champion's card ItemList belongs in this block. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListLd) }} />

      <div>
        <Breadcrumbs trail={trail} />
        <div className="db-head">
        <div className="db-words">
        <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
          {champ.name} Riftbound cards — all printings &amp; live prices
        </h1>
        {entryPrices.length > 0 && (
          <section aria-label="Lowest prices by card type" className="mt-3 max-w-3xl text-sm">
            <p className="text-slate-400">Lowest listed prices in {COUNTRIES[country].place} before postage</p>
            {entryPrices.map(({ card, cents, type }) => (
              <Link key={type} href={`/card/${card.slug ?? card.id}`} prefetch={false}
                className="flex min-h-11 items-center justify-between gap-3 border-b border-ink-700 py-2 text-brand-400 hover:underline">
                <span>{type} · {card.name} ({card.setCode} {card.collectorNumber})</span>
                <strong className="shrink-0 text-white">{formatMoney(cents, currency)} →</strong>
              </Link>
            ))}
          </section>
        )}
        <div className="mt-3 max-w-3xl space-y-2.5 text-sm leading-relaxed text-slate-400">
          <p>
            Every Riftbound card featuring <strong className="text-slate-200">{champ.name}</strong> —{" "}
            {cards.length} printing{cards.length === 1 ? "" : "s"} across {sets.length}{" "}
            {sets.length === 1 ? "set" : "sets"} ({sets.join(", ")})
            {legends.length > 0 && `, including ${legends.length} Legend printing${legends.length === 1 ? "" : "s"}`}.
          </p>
        </div>
        </div>
        <DatabaseFan cards={cards} />
        </div>
      </div>
      <RegionLine />
      <InlineAds at="top" pageType="champions" />

      {/* Price stats — the commercial angle riftdecks shows in its snippet, but
          computed from our own multi-store data rather than a single reference. */}
      {cheapest != null && dearest != null && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Printings tracked" value={String(cards.length)} />
          <Stat label="Cheapest printing" value={formatMoney(cheapest, currency)} accent />
          <Stat label="Most valuable" value={formatMoney(dearest, currency)} />
          {buildCost != null && (
            <Stat label={priced.length === cards.length ? "One of each" : "Priced printings only"} value={formatMoney(buildCost, currency)} />
          )}
        </div>
      )}

      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 className="text-xl font-extrabold text-white">Every {champ.name} printing</h2>
          <Link href={`/browse?q=${encodeURIComponent(champ.name)}`} className="btn-ghost text-xs shrink-0">
            Sort &amp; filter in Browse →
          </Link>
        </div>
        <div className="card-wall grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
          {cards.map((c) => (
            <CardTile key={c.id} card={c} />
          ))}
        </div>
        <RbsChampionLink href={rbsChampionUrl(await rbsLinks, champ.slug)} name={champ.name} />
      </section>

      {/* The day's figures in words: under the printings since 2026-12-25, so the cards open the page. */}
      <section aria-label={`About ${champ.name} cards`}>
        <div className="max-w-3xl space-y-2.5 text-sm leading-relaxed text-slate-400">
          {intro.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        {domainsByCount.length > 0 && (
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
            {domainsByCount.length === 1 ? (
              <>Every tracked {champ.name} printing is a <strong className="text-slate-200">{domainsByCount[0][0]}</strong> card.</>
            ) : (
              <>
                {champ.name}&apos;s printings span {domainsByCount.length} domains —{" "}
                {domainsByCount.map(([d, n], i) => (
                  <span key={d}>
                    {i > 0 && (i === domainsByCount.length - 1 ? " and " : ", ")}
                    <strong className="text-slate-200">{d}</strong> ({n})
                  </span>
                ))}
                {" "}— so a deck built around {champ.name} can pull from any of them.
              </>
            )}
          </p>
        )}
      </section>

      {/* After the printings, for a visitor collecting or pricing this
          champion (2026-09-30, "The sign-up slider is gone"). Signed-out only,
          a client island: the page stays ISR. */}
      <InlineSignupPrompt
        surface="inline_champion"
        title={`Collecting ${champ.name}?`}
        body={`A free account tracks what your collection is worth, with profit and loss, for every card you own, and watches as many cards as you like for price drops by email.`}
      />

      {/* This champion's own articles — any whose tags name them — topped up
          with the guides behind /champions (lib/content/related-guides.ts
          guidesForChampion). After the cards, and before the section below
          because that one carries the eBay search: our writing leads the
          commercial block (2026-09-26, "Blog and tools, joined up"). */}
      <RelatedGuides guides={guidesForChampion(champ)} className="card-surface p-5" />

      <section className="card-surface p-6">
        <h2 className="text-xl font-extrabold text-white">Cheapest way to build {champ.name}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
          {cheapest != null ? (
            <>
              The cheapest {champ.name} printing currently listed is {formatMoney(cheapest, currency)}. Because each
              printing is its own product with its own price, the base print is usually far cheaper than the
              alternate-art or Signature version of the same card — open any card above to compare every store
              side by side, cheapest first by item price with the delivered total where the store publishes its
              postage, or use the{" "}
              <Link href="/tools/best-basket" className="text-brand-400 hover:underline">best-basket tool</Link> to
              buy several at once for the least.
            </>
          ) : (
            <>
              No {champ.name} printing has a live price in this market yet. Prices appear here as stores list them —
              check the <Link href="/browse" className="text-brand-400 hover:underline">full database</Link> in the
              meantime.
            </>
          )}
        </p>
        {/* The buy path for this champion. Inside the "cheapest way to build"
            card rather than after it, because both branches of the paragraph
            above lead here and neither could previously act on it: when a
            printing IS priced this is the marketplace option beside the store
            comparison, and when none is — the branch directly above, which is
            common on an 87-page programmatic surface where most champions have
            only a handful of printings — it is the ONLY thing on the page a
            reader can actually buy from. Carries its own disclosure, and unlike
            the ad units renders for Premium too (see EbayBuyCta's header). */}
        <EbayBuyCta query={champ.name} className="mt-4" />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-white">Other champions</h2>
        <div className="flex flex-wrap gap-2">
          {CHAMPIONS.filter((c) => c.slug !== champ.slug)
            .slice(0, 24)
            .map((c) => (
              <Link key={c.slug} href={`/champions/${c.slug}`} className="chip border border-ink-700 px-3 py-1.5 text-sm hover:border-brand-500">
                {c.name}
              </Link>
            ))}
          <Link href="/champions" className="chip border border-ink-700 px-3 py-1.5 text-sm hover:border-brand-500">
            All champions →
          </Link>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="card-surface p-4">
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`num mt-1 text-lg font-bold ${accent ? "text-accent" : "text-white"}`}>{value}</div>
    </div>
  );
}

/** Every printing's US price history on RiftboundStocks, our sister site (2026-09-28, DECISIONS.md). */
function RbsChampionLink({ href, name }: { href: string | null; name: string }) {
  if (!href) return null;
  return (
    <p className="mt-3 text-xs text-slate-500">
      US price history from TCGplayer for every {name} printing:{" "}
      <a href={href} target="_blank" rel="noopener" className="tap-link font-semibold text-brand-400 hover:underline">
        {name} on RiftboundStocks ↗
      </a>
    </p>
  );
}
