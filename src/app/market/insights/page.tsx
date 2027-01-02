import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { MarketSwitcher } from "@/components/MarketSwitcher";
import { InsightsGate } from "@/components/InsightsGate";
import { COUNTRIES, DEFAULT_COUNTRY, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { cardHref } from "@/lib/card-url";
import { sealedPath } from "@/lib/sealed-slug";
import { getSealedGroups } from "@/lib/sealed-import";
import { beatsBaseline, HORIZON, LOOKBACK, RISE, THIN_DAYS, wilson, type SignalKind, type Tally } from "@/lib/insights";
import { readInsights, type InsightKind, type InsightRow, type InsightsFile } from "@/lib/insights-file";

// /market/insights: Market Insights (owner, 2026-12-17: "projections … like what actual real-life traders do"), a Premium tool,
// ported from MTG Compare (DECISIONS.md 2026-12-17 "Market Insights on Rift"). Signals about where a card's or sealed product's
// cheapest STORE price may go next (lib/insights.ts), each beside its own walk-forward back-test on this market's history, and
// the scored log of every call. Store prices only (lib/store-history.ts: never TCGplayer, eBay or Amazon, whose terms forbid
// modelling their prices). The numbers are prepared once per import (scripts/build-insights.ts → lib/insights-file.ts), so
// this page reads two small files and, for sealed names, the cached sealed loader. Every visitor sees the back-tests and three
// rows a list; members every row and the screen (components/InsightsGate.tsx). Noindex: a tool, not a search page.
// ?market= like /market, so dynamic.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Market Insights: where Riftbound prices may go next | RiftCompare" },
  description:
    "Riftbound singles and sealed under their 28-day store price, where stores are running low, and what ran up, each signal with its back-tested hit rate and a public scoreboard. Store prices only. Not financial advice.",
  robots: { index: false, follow: true },
  alternates: { canonical: "/market/insights" },
};

function parseMarket(v?: string): Country {
  const up = (v ?? "").toUpperCase();
  return up in COUNTRIES ? (up as Country) : DEFAULT_COUNTRY;
}

const KIND: Record<SignalKind, { title: string; claim: string }> = {
  dip: {
    title: "Under its 28-day level",
    claim: `The 7-day median of the cheapest store price is ${Math.round(RISE * 100)}%+ under the same median ${LOOKBACK} days earlier, with 2+ stores in stock.`,
  },
  thin: {
    title: "Stock thinning",
    claim: `30%+ fewer stores have it in stock than ${THIN_DAYS} days ago (at least 2 fewer, from 3 or more).`,
  },
  spike: {
    title: "Ran up in 28 days",
    claim: `The 7-day median of the cheapest store price is 15%+ over the same median ${LOOKBACK} days earlier. Moves this big go both ways.`,
  },
};

const pct = (k: number, n: number) => (n ? Math.round((k / n) * 100) : 0);

function Evidence({ kind, t, all, periods, place }: { kind: SignalKind; t: Tally; all: Tally; periods: number; place: string }) {
  if (!t.n || periods < 1) return <p className="mt-1 text-sm text-slate-500">Back-test: not enough history in {place} yet.</p>;
  const [lo, hi] = wilson(t.rose, t.n);
  const base = pct(all.rose, all.n);
  const good = beatsBaseline({ horizon: HORIZON, periods, all, by: { dip: t, thin: t, spike: t } }, kind);
  return (
    <p className="mt-1 max-w-3xl text-sm text-slate-300">
      <span className={`mr-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${good ? "bg-emerald-500/15 text-emerald-300" : "bg-slate-500/15 text-slate-400"}`}>
        {good ? (kind === "spike" ? "Back-test: rose less often" : "Back-test: beat the baseline") : "Back-test: not proven here"}
      </span>
      The cheapest store price rose {Math.round(RISE * 100)}%+ within {HORIZON} days for <strong className="text-white">{pct(t.rose, t.n)}%</strong> of {t.n} past calls (likely range{" "}
      {lo}-{hi}%), against <strong className="text-white">{base}%</strong> of everything priced; {pct(t.fell, t.n)}% of calls fell {Math.round(RISE * 100)}%+ instead (
      {pct(all.fell, all.n)}% of everything). {periods} weekly {periods === 1 ? "period" : "periods"}.
    </p>
  );
}

type Item = { key: string; href: string; name: string; sub: string | null; thumb: string | null; group: string | null; row: InsightRow };

function Row({ kind, item, currency }: { kind: SignalKind; item: Item; currency: string }) {
  const s = item.row;
  return (
    <li>
      <Link href={item.href} prefetch={false} className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-ink-800">
        {item.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.thumb} alt="" aria-hidden="true" width={28} height={39} loading="lazy" decoding="async" className="h-9 w-7 shrink-0 rounded-sm object-cover" />
        ) : (
          <span className="h-9 w-7 shrink-0 rounded-sm bg-ink-800" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-white">{item.name}</span>
          <span className="block truncate text-[11px] text-slate-500">
            {item.sub ? `${item.sub} · ` : ""}
            {s.stores} {s.stores === 1 ? "store" : "stores"} in stock
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="num block text-sm font-bold text-white">{formatMoney(s.now, currency)}</span>
          <span className={`num block text-[11px] font-semibold ${kind === "dip" ? "text-down" : kind === "spike" ? "text-up" : "text-amber-300"}`}>
            {kind === "thin" ? `${s.storesBefore} → ${s.stores} stores` : `${s.pct > 0 ? "+" : "−"}${Math.abs(s.pct)}% vs ${formatMoney(s.before, currency)}`}
          </span>
        </span>
      </Link>
    </li>
  );
}

async function itemsFor(kind: InsightKind, rows: InsightRow[], market: Country): Promise<Item[]> {
  if (kind === "cards")
    return rows
      .filter((r) => r.name)
      .map((r) => ({ key: r.id, href: cardHref({ id: r.id, slug: r.slug ?? null }), name: r.name!, sub: [r.set, r.num ? `#${r.num}` : null].filter(Boolean).join(" ") || null, thumb: r.thumb ?? null, group: r.set ?? null, row: r }));
  let groups: Awaited<ReturnType<typeof getSealedGroups>> = [];
  try {
    groups = await getSealedGroups(market);
  } catch {
    groups = [];
  }
  const byKey = new Map(groups.map((g) => [g.groupKey, g]));
  return rows.flatMap((r) => {
    const g = byKey.get(r.id);
    return g ? [{ key: r.id, href: sealedPath(r.id), name: g.name, sub: g.productType, thumb: g.imageUrl, group: g.productType, row: r }] : [];
  });
}

async function KindBlock({ kind, file, market }: { kind: InsightKind; file: InsightsFile | null; market: Country }) {
  const c = COUNTRIES[market];
  const label = kind === "cards" ? "Singles" : "Sealed";
  const m = file?.markets[market];
  if (!file || !m)
    return (
      <section className="mt-10">
        <h2 className="text-xl font-extrabold text-white">{label}</h2>
        <p className="mt-2 text-sm text-slate-400">Not enough store history in {c.place} yet.</p>
      </section>
    );
  const idx = m.index.at(-1);
  const scored = (["dip", "thin", "spike"] as const).reduce((n, k) => n + m.calls.by[k].n, 0);
  const blocks = await Promise.all(
    (["dip", "thin", "spike"] as const).map(async (k) => ({ k, items: await itemsFor(kind, m.lists[k], market) })),
  );
  return (
    <section className="mt-10" id={kind}>
      <h2 className="text-xl font-extrabold text-white">{label}</h2>
      <div className="mt-3 grid max-w-3xl grid-cols-3 gap-2 text-center">
        {(["dip", "thin", "spike"] as const).map((k) => (
          <a key={k} href={`#${kind}-${k}`} className="card-surface px-2 py-3 hover:border-ink-600">
            <div className="num text-2xl font-extrabold text-white">{m.counts[k]}</div>
            <div className="mt-1 text-[11px] text-slate-400">{KIND[k].title}</div>
          </a>
        ))}
      </div>
      {idx && (
        <p className="mt-2 text-sm text-slate-400">
          Typical move of the cheapest store price over {LOOKBACK} days, across {idx.n} {kind === "cards" ? "cards" : "products"} with 2+ stores:{" "}
          <strong className={`num ${idx.pct < 0 ? "text-down" : idx.pct > 0 ? "text-up" : "text-slate-200"}`}>
            {idx.pct > 0 ? "+" : ""}
            {idx.pct}%
          </strong>
          .
        </p>
      )}
      {blocks.map(({ k, items }) => (
        <div key={k} id={`${kind}-${k}`} className="mt-6 max-w-3xl scroll-mt-24">
          <h3 className="text-base font-bold text-white">{KIND[k].title}</h3>
          <p className="text-sm text-slate-400">{KIND[k].claim}</p>
          <Evidence kind={k} t={m.test.by[k]} all={m.test.all} periods={m.test.periods} place={c.place} />
          <div className="mt-3">
            {items.length ? (
              <InsightsGate
                rows={items.map((it) => <Row key={it.key} kind={k} item={it} currency={c.currency} />) as ReactNode[]}
                groups={items.map((it) => it.group)}
                noun={kind === "cards" ? "cards" : "products"}
              />
            ) : (
              <p className="text-sm text-slate-500">Nothing in {c.place} meets this signal today.</p>
            )}
          </div>
        </div>
      ))}
      <div className="card-surface mt-6 max-w-3xl p-4 text-sm text-slate-300">
        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Scoreboard</div>
        {scored ? (
          <ul className="mt-2 grid gap-1">
            {(["dip", "thin", "spike"] as const).map((k) => {
              const t = m.calls.by[k];
              return (
                <li key={k}>
                  <strong className="text-white">{KIND[k].title}:</strong>{" "}
                  {t.n ? `${pct(t.rose, t.n)}% of ${t.n} calls rose ${Math.round(RISE * 100)}%+, ${pct(t.fell, t.n)}% fell ${Math.round(RISE * 100)}%+.` : "no calls scored yet."}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-slate-400">The log started on 17 December 2026; each call is scored {HORIZON} days after it was made.</p>
        )}
        {m.calls.open > 0 && <p className="mt-1 text-slate-500">{m.calls.open} calls are still inside their {HORIZON}-day window.</p>}
      </div>
    </section>
  );
}

export default async function InsightsPage({ searchParams }: { searchParams: { market?: string } }) {
  const market = parseMarket(searchParams.market);
  const c = COUNTRIES[market];
  const cards = readInsights("cards");
  const sealed = readInsights("sealed");
  const through = cards?.through ?? sealed?.through ?? null;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <nav className="mb-3 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-slate-300">Home</Link>
        <span>/</span>
        <Link href="/market" className="hover:text-slate-300">RiftCompare Index</Link>
        <span>/</span>
        <span className="text-slate-300">Market Insights</span>
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold uppercase tracking-wide text-slate-300">Premium · Market Insights</div>
          <h1 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">Where Riftbound prices may go next in {c.place}</h1>
        </div>
        <MarketSwitcher value={market} basePath="/market/insights" />
      </div>
      <InlineAds at="top" pageType="market-insights" className="mt-4" />
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-400">
        Three signals read every day from {c.adjective} independent stores&rsquo; own prices and stock, each shown with how it did when we replayed it on this market&rsquo;s
        history. Store prices only, in {c.currency}: never TCGplayer, eBay or Amazon.
      </p>
      <p className="mt-3 max-w-3xl rounded-xl border border-ink-700 bg-ink-900 px-4 py-3 text-sm text-slate-300">
        <strong className="text-white">Not financial advice.</strong> These are statistics about past prices and they can be wrong: even the best signal here misses most of the
        time. Buy what you want to play or keep.
      </p>
      <p className="mt-2 text-xs text-slate-500">
        {through ? `${cards?.days ?? sealed?.days} days of daily store snapshots, the latest ${through}.` : "The daily store snapshots are not available right now."} Free: the top{" "}
        3 of each list. Premium: every row and the screen.
      </p>

      <KindBlock kind="cards" file={cards} market={market} />
      <KindBlock kind="sealed" file={sealed} market={market} />

      <section className="mt-12 max-w-3xl space-y-3 text-sm text-slate-400">
        <h2 className="text-xl font-extrabold text-white">How it works</h2>
        <p>
          Every day RiftCompare records the cheapest in-stock price at independent stores in each market and how many stores have each card or product in stock. Signals use the
          7-day median of that price, so one store&rsquo;s listing or sell-out does not set them off, and moves of 3x or more are left out as mismatched listings.
        </p>
        <p>
          The back-test replays the same rules on past days using only what was known on each day, then checks the price {HORIZON} days later, one week apart so no week counts
          twice. The baseline is everything priced that day. Store history starts on 9 October 2026, so the ranges are wide; they narrow as the weeks add up. Every day&rsquo;s calls
          are also written to a public log the day they are made (data/price-history/insights in our public repository) and scored {HORIZON} days later, misses included.
        </p>
        <p>
          What it cannot see: reprints, new set announcements, tournament results and spoilers. Prices exclude shipping. See also{" "}
          <Link href="/movers" prefetch={false} className="font-semibold text-slate-300 hover:underline">
            today&rsquo;s movers
          </Link>{" "}
          and{" "}
          <Link href="/market" prefetch={false} className="font-semibold text-slate-300 hover:underline">
            the RiftCompare Index
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
