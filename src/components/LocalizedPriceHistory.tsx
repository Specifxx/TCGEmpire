"use client";

import { useEffect, useMemo, useState } from "react";
import { useCountry } from "@/components/CountryProvider";
import { GatedPriceChart } from "@/components/GatedPriceChart";
import { currencyOf, type Country } from "@/lib/country";
import { gbpCentsToEur } from "@/lib/fx";
import { computeMarket, type MarketRow } from "@/lib/market-rows";
import type { PricePoint } from "@/lib/price-history";
import { useMe } from "@/lib/use-me";

// Steam-style localized price history using REAL per-market data — genuinely
// tracked for AU/US/UK/SG, and historySource()-derived (a currency conversion
// of US/UK's own tracked series, applied server-side in getPriceHistory) for
// CA/EU, so this component shows the visitor's OWN market history either way
// without needing to know which — client-fetched so the /card route stays
// cookie-free ISR. SSR renders the DEFAULT_COUNTRY baseline (so crawlers get a
// real series); after mount we swap to the visitor's market and re-fetch on
// every country switch. The API is CDN-cached per (card,market). (Unrelated to
// the separate showEur/gbpCentsToEur path below, which is a UK-market
// visitor's own OPT-IN display-currency preference, not a market's data.)
export function LocalizedPriceHistory({
  cardId,
  initialPoints,
  initialMarket = [],
  initialOlderFrom = null,
  initialCountry,
  rows,
}: {
  cardId: string;
  /** The free window: the last FREE_HISTORY_DAYS (lib/history-access.ts). */
  initialPoints: PricePoint[];
  /** TCGplayer's US market price per day in the same market's currency (the dashed line), the same window. */
  initialMarket?: PricePoint[];
  /** When the series older than the free window starts, or null if there is none. */
  initialOlderFrom?: number | null;
  initialCountry: Country;
  /** Every market's listings — same data CardPriceMetrics/CardPriceComparison
   *  compute from, so "Now" below can read the identical live cheapest price
   *  instead of the daily-import snapshot the history series is built from.
   *  Optional so QuickView's compact chart (no full rows payload) keeps
   *  working unaffected. */
  rows?: MarketRow[];
}) {
  const { country, isEurDisplay } = useCountry();
  const [points, setPoints] = useState<PricePoint[]>(initialPoints);
  const [market, setMarket] = useState<PricePoint[]>(initialMarket);
  const [loaded, setLoaded] = useState<Country>(initialCountry);
  const [loading, setLoading] = useState(false);
  // The free week for everyone; a member's press on a longer range reads the whole series (./history/full, GatedPriceChart).
  const me = useMe();
  const member = me.loaded && me.premium;
  const [older, setOlder] = useState<number | null>(initialOlderFrom);

  useEffect(() => {
    if (country === loaded) return;
    let cancelled = false;
    setLoading(true);
    const base = `/api/card/${encodeURIComponent(cardId)}/history`;
    fetch(`${base}?country=${country}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d && Array.isArray(d.points)) {
          setPoints(d.points);
          setMarket(Array.isArray(d.market) ? d.market : []);
          setLoaded(country);
          setOlder(typeof d.olderFrom === "number" ? d.olderFrom : null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [country, loaded, cardId]);

  // Label with the currency of the data currently shown (not the pending selection),
  // so numbers and currency never disagree mid-fetch. Real history is only ever
  // tracked in the market's native currency (GBP for UK) — a European shopper
  // sees it converted to EUR here, same reference-only conversion as the live price.
  const showEur = loaded === "UK" && loaded === country && isEurDisplay;
  const currency = showEur ? "EUR" : currencyOf(loaded);
  const chartPoints = useMemo(() => (showEur ? points.map((p) => ({ ...p, v: gbpCentsToEur(p.v) })) : points), [points, showEur]);
  const marketPoints = useMemo(() => (showEur ? market.map((p) => ({ ...p, v: gbpCentsToEur(p.v) })) : market), [market, showEur]);

  // Only trust the live figure once the chart has actually caught up to this
  // market (loaded === country) — mid-fetch, `chartPoints` is still the OLD
  // market's series, and computeMarket(rows, country) would already be in
  // the NEW market's currency, a mismatch worse than the one this exists to
  // fix. Same raw-cents-in-the-market's-native-currency convention as
  // `points`, so it gets the identical GBP→EUR conversion when showEur.
  const liveLowestCents = useMemo(() => {
    if (!rows || loaded !== country) return null;
    const lowest = computeMarket(rows, country).lowest;
    if (lowest == null) return null;
    return showEur ? gbpCentsToEur(lowest) : lowest;
  }, [rows, country, loaded, showEur]);

  return (
    <section className="card-surface mt-6 p-5">
      <h2 className="flex items-center gap-2 font-bold text-white">
        Price history{" "}
        <span className="text-xs font-normal text-slate-500">
          ({currency} · lowest price{loading ? " · updating…" : ""}
          {showEur && " · converted from GBP"})
        </span>
      </h2>
      <div className="mt-3">
        <GatedPriceChart
          points={chartPoints}
          reference={marketPoints}
          referenceLabel={loaded === "US" && !showEur ? "TCGplayer market" : "TCGplayer market (converted)"}
          currency={currency}
          nowOverrideCents={liveLowestCents}
          rawCardHistory
          older={older}
          fullSrc={`/api/card/${encodeURIComponent(cardId)}/history/full?country=${loaded}`}
          map={showEur ? gbpCentsToEur : undefined}
        />
      </div>
      {member ? (
        <p className="mt-3 text-xs text-slate-400">
          <a
            href={`/api/card/${encodeURIComponent(cardId)}/history.csv?country=${loaded}`}
            className="font-semibold text-brand-400 hover:underline"
            download
          >
            Download price history (CSV)
          </a>
        </p>
      ) : null}
    </section>
  );
}
