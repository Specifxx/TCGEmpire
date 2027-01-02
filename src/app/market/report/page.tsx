import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import Link from "next/link";
import { loadMarketReport, longDay, reportLead } from "@/lib/market-report";
import { MOVE_MIN_STORES } from "@/lib/market-moves";
import { formatMoney } from "@/lib/format";
import { cardHref } from "@/lib/card-url";
import { SITE_URL } from "@/lib/site";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CopyCredit } from "@/components/CopyCredit";
import { getFamilyFeeds } from "@/lib/family";
import { clusterSisters, familyMoney } from "@/lib/family-network";

// The monthly market report (DECISIONS.md, "Becoming the cited price outside the US", 2026-10-26; its figures 2027-01-01): how far
// single-card prices moved in every market, side by side, on one page a journalist, creator or store can quote. TCGplayer's numbers
// are US numbers; this is the page for everyone else. Each market's figures are its own independent shops' (lib/market-moves.ts), read
// from one small file written by the import, so a day here costs nothing. Never lower this below 86400 (CLAUDE.md, slow content).
export const revalidate = 86400;

const MONTH = (d: Date) => d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export async function generateMetadata(): Promise<Metadata> {
  const month = MONTH(new Date());
  const title = `Riftbound Market Report, ${month}: Prices in Every Market`;
  return {
    title: { absolute: `${title} | RiftCompare` },
    description: `How Riftbound card prices moved this month in the US, Australia, the UK, Europe, Canada and Singapore: the typical 7 and 30-day change at independent shops and the biggest movers in each market. Free to cite.`,
    alternates: pageAlternates("/market/report"),
    openGraph: siteOpenGraph({ title, url: "/market/report" }),
  };
}

function pct(n: number | null): string {
  if (n == null) return "–";
  return `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;
}
function tone(n: number | null): string {
  if (n == null || n === 0) return "text-slate-400";
  return n > 0 ? "text-up" : "text-down";
}

export default async function MarketReportPage() {
  const family = await getFamilyFeeds("1d");
  const report = loadMarketReport();
  const { markets, day } = report ?? { markets: [], day: null };
  const month = MONTH(day ?? new Date());
  const url = `${SITE_URL}/market/report`;
  const datasetLd = day && {
    "@context": "https://schema.org",
    "@type": "Dataset",
    "@id": `${url}#dataset`,
    name: `Riftbound market report, ${month}`,
    description: `How far Riftbound single-card prices moved in ${markets.length} markets over 7 and 30 days, from each market's own independent card shops: the median change, and how many cards rose or fell.`,
    url,
    creator: { "@type": "Organization", name: "RiftCompare", "@id": `${SITE_URL}/#org`, url: SITE_URL },
    license: `${url}#quote`,
    isAccessibleForFree: true,
    temporalCoverage: `${markets.map((m) => (m.moves.d30 ?? m.moves.d7)!.from).sort()[0]}/${day.toISOString().slice(0, 10)}`,
    dateModified: day.toISOString().slice(0, 10),
    spatialCoverage: markets.map((m) => m.info.label),
    variableMeasured: ["Median 7-day price change", "Median 30-day price change", "Cards compared", "Cards up", "Cards down"],
    distribution: { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${url}.csv` },
  };

  return (
    <div className="mx-auto max-w-4xl">
      {datasetLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(datasetLd) }} />}
      <Breadcrumbs
        trail={[
          { name: "Market", href: "/market" },
          { name: "Monthly report", href: "/market/report" },
        ]}
      />
      <h1 className="font-display text-3xl font-extrabold text-white">Riftbound market report, {month}</h1>
      <InlineAds at="top" pageType="market-report" className="mt-4" />
      {report && (
        <p data-answer className="mt-2 max-w-3xl leading-relaxed text-slate-200">
          {reportLead(report)}
        </p>
      )}
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
        Each country&apos;s figures come from its own shops, in its own currency: the cheapest in-stock price of every single worth
        about 5 or more that at least {MOVE_MIN_STORES} independent shops had in stock on both days. Typical means the median: half the cards moved
        more, half less. TCGplayer, eBay and other marketplaces are left out.
      </p>

      {markets.length === 0 ? (
        <p className="card-surface mt-6 p-5 text-sm text-slate-400">The report is being rebuilt. Check back tomorrow.</p>
      ) : (
        <>
          <div className="card-surface mt-6 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <thead>
                <tr className="border-b border-ink-800 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th scope="col" className="px-4 py-3 font-semibold">Market</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">7 days</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">30 days</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Up / down (30d)</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Cards compared</th>
                </tr>
              </thead>
              <tbody>
                {markets.map(({ info, moves: { d7, d30 } }) => (
                  <tr key={info.code} className="border-b border-ink-800 last:border-0">
                    <th scope="row" className="px-4 py-3 text-left font-semibold text-white">
                      <Link href={`/market?market=${info.code}`} className="hover:underline">
                        {info.label}
                      </Link>
                    </th>
                    <td className={`num px-4 py-3 text-right ${tone(d7?.pct ?? null)}`}>{pct(d7?.pct ?? null)}</td>
                    <td className={`num px-4 py-3 text-right ${tone(d30?.pct ?? null)}`}>{pct(d30?.pct ?? null)}</td>
                    <td className="num px-4 py-3 text-right text-slate-300">
                      {d30 ? <><span className="text-up">{d30.up}</span> / <span className="text-down">{d30.down}</span></> : "–"}
                    </td>
                    <td className="num px-4 py-3 text-right text-slate-300">{d30?.cards ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Up and down count cards that moved 1% or more. A shop opening a cheaper listing counts as a fall, as it does for a buyer.{" "}
            <a href="/market/report.csv" className="text-brand-400 hover:underline">Download this table (CSV)</a>
          </p>

          <h2 className="mt-10 text-xl font-extrabold text-white">Biggest movers this week, by market</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {markets.map(({ info, moves }) => {
              const rows = [...moves.risers, ...moves.fallers];
              return (
                <section key={info.code} className="card-surface p-4">
                  <h3 className="font-bold text-white">{info.label}</h3>
                  <ul className="mt-2 space-y-1 text-sm">
                    {rows.map((c) => (
                      <li key={c.id} className="flex items-baseline justify-between gap-3">
                        <Link href={cardHref(c)} className="min-w-0 truncate text-slate-300 hover:text-white hover:underline">
                          {c.name} <span className="text-xs text-slate-500">{c.set} {c.num}</span>
                        </Link>
                        <span className="num shrink-0 text-right">
                          <span className="text-slate-400">{formatMoney(c.now, info.currency)}</span>{" "}
                          <span className={tone(c.pct)}>{pct(c.pct)}</span>
                        </span>
                      </li>
                    ))}
                    {rows.length === 0 && <li className="text-slate-500">No moves to report this week.</li>}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}

      {/* The family section (DECISIONS.md "Sites that grow each other", 2026-11-02): one row per card-game
          sister, linking its own monthly report, with its best US store deal today from its public feed
          (lib/family.ts, the day-long cache: this page is held a day). A linkable page that sends authority
          to every sister, so the outreach can cite one report for the whole family. */}
      <section className="mt-10" aria-labelledby="family-markets">
        <h2 id="family-markets" className="text-xl font-extrabold text-white">Other card game markets</h2>
        <p className="mt-1 text-sm text-slate-400">
          Our sister sites track other card games the same way, store by store. Each has its own price report.
        </p>
        <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {clusterSisters("rift", "cards").map((site) => {
            const feed = family.find((f) => f.site === site.id);
            const deals = feed?.items.filter((i) => i.kind === "deal" && i.region === "US") ?? [];
            const top = deals[0];
            return (
              <li key={site.id} className="card-surface p-4 text-sm">
                <a href={`${site.url}${site.report ?? ""}`} target="_blank" rel="noopener" className="font-bold text-brand-400 hover:underline">
                  {site.topic} {site.report ? "price report" : "prices"}
                </a>{" "}
                <span className="text-slate-500">on {site.name}</span>
                {top ? (
                  <p className="mt-1 text-slate-400">
                    Best US store deal today: {top.title}, <span className="num text-slate-200">{familyMoney(top.cents, top.currency)}</span> ({top.savingPct}% under the {top.refLabel}).
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <CopyCredit className="mt-10" text={`RiftCompare, Riftbound market report, ${month}: ${url}`} />

      <section id="quote" className="card-surface mt-4 p-5 text-sm leading-relaxed text-slate-400">
        <h2 className="font-bold text-white">Quote these numbers</h2>
        <p className="mt-2">
          Anyone may quote this report, or reuse its <a href="/market/report.csv" className="text-brand-400 hover:underline">table</a>, with a link to it.
          Developers and Discord bots can read the same prices from the free{" "}
          <Link href="/api/docs" className="text-brand-400 hover:underline">price API</Link>, and stores and creators can
          show a live price on their own site with an <Link href="/embed" className="text-brand-400 hover:underline">embed</Link>.
          One number for the whole game is the <Link href="/market" className="text-brand-400 hover:underline">RiftCompare Index</Link>; how we
          read prices is in the <Link href="/methodology" className="text-brand-400 hover:underline">methodology</Link>.
        </p>
      </section>
    </div>
  );
}
