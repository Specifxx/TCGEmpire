"use client";

import { useEffect, useMemo, useState, type ComponentProps } from "react";
import { useCountry } from "./CountryProvider";
import { PriceChart } from "./PriceChart";
import { SaleTail } from "./plans/sale";
import { TrialStart, useTrialOpen } from "./plans/trial-start";
import { formatDayUtc } from "@/lib/format";
import { DEFAULT_RANGE, isFreeRange, rangePoints, rangesFor, type HistoryRange } from "@/lib/history-access";
import type { PricePoint } from "@/lib/price-history";
import { PREMIUM_ANNUAL_AMOUNT, PREMIUM_PRICE_AMOUNT } from "@/lib/site";
import { trackUpgradeOpen, upgradeContext } from "@/lib/upgrade-intent";
import { useMe } from "@/lib/use-me";

const SURFACE = "gate:price-history";

type ChartProps = Omit<ComponentProps<typeof PriceChart>, "points" | "controls" | "under">;

/**
 * A product's price chart: 1D and 7D for everyone, 7D first; 30D, 3M and All for members (lib/history-access.ts; owner, 2026-12-30).
 * `points` is the free week; `fullSrc` is where a member's browser reads the rest, only when they press a longer range. A visitor's
 * press opens one quiet line in place that links to /premium. It never opens by itself. TCGplayer's line stays in the free week: its
 * terms do not let its data be sold.
 */
export function GatedPriceChart({
  points,
  older,
  fullSrc,
  map,
  reference,
  ...chart
}: ChartProps & {
  points: PricePoint[];
  /** When the part of the series past the free week starts; null for none (no padlock then). */
  older: number | null;
  fullSrc?: string;
  /** Applied to the full series too (a European's £ prices drawn in €). */
  map?: (v: number) => number;
}) {
  const me = useMe();
  const { country } = useCountry();
  const member = me.loaded && me.premium;
  const trial = useTrialOpen();
  const [range, setRange] = useState<HistoryRange>(DEFAULT_RANGE);
  const [asked, setAsked] = useState(false);
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState<{ src: string; points: PricePoint[] } | null>(null);
  const all = full && full.src === fullSrc ? full.points : null;
  useEffect(() => {
    setRange(DEFAULT_RANGE);
    setAsked(false);
    setFailed(false);
  }, [fullSrc]);

  const paid = !isFreeRange(range);
  const shown = useMemo(() => {
    if (!paid) return range === "1D" ? points.slice(-2) : points;
    if (!all) return points;
    return rangePoints(map ? all.map((p) => ({ ...p, v: map(p.v) })) : all, range);
  }, [paid, all, points, range, map]);

  const press = (key: HistoryRange) => {
    setFailed(false);
    if (isFreeRange(key)) {
      setAsked(false);
      return setRange(key);
    }
    if (!member || !fullSrc) {
      if (!asked) trackUpgradeOpen(upgradeContext(SURFACE, country, me.user != null));
      return setAsked(true);
    }
    setRange(key);
    if (all) return;
    fetch(fullSrc)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { points?: PricePoint[] }) => (Array.isArray(d.points) ? setFull({ src: fullSrc, points: d.points }) : Promise.reject(new Error("no points"))))
      .catch(() => setFailed(true));
  };

  const pills = (
    <div className="flex gap-1" role="group" aria-label="Chart range">
      {rangesFor(fullSrc ? older : null).map((r) => {
        const locked = !member && !isFreeRange(r.key);
        return (
          <button
            key={r.key}
            type="button"
            aria-pressed={range === r.key}
            aria-label={`${r.aria}${locked ? ", with Premium" : ""}`}
            onClick={() => press(r.key)}
            className={`inline-flex min-h-11 items-center rounded-md px-3 text-[11px] font-semibold [@media(pointer:fine)]:min-h-0 [@media(pointer:fine)]:px-2 [@media(pointer:fine)]:py-1 ${range === r.key ? "bg-brand-500/20 text-brand-300" : "text-slate-400 hover:text-slate-200"}`}
          >
            {r.key}
            {locked ? (
              <svg aria-hidden="true" viewBox="0 0 16 16" className="ml-1 h-2.5 w-2.5 shrink-0 opacity-70" fill="currentColor">
                <path d="M11 6V4.5a3 3 0 0 0-6 0V6H4a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1Zm-4.5 0V4.5a1.5 1.5 0 0 1 3 0V6h-3Z" />
              </svg>
            ) : null}
          </button>
        );
      })}
    </div>
  );

  const offer = asked ? (
    <div role="status" data-history-offer="" className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-ink-700 px-3 py-2.5 text-sm">
      <span className="min-w-0 flex-1 basis-56">
        <strong className="font-semibold text-white">See the full price history{older != null ? ` since ${formatDayUtc(older)}` : ""}.</strong>{" "}
        <span className="text-slate-400">
          Part of Premium: {trial ? "7 days free, then " : ""}US{PREMIUM_PRICE_AMOUNT} a month or US{PREMIUM_ANNUAL_AMOUNT} a year, cancel any time.<SaleTail />
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <TrialStart surface={SURFACE} href="/premium?from=price_history" className="btn-ghost min-h-10 px-4 font-semibold" />
        <button type="button" className="min-h-10 font-semibold text-slate-400 underline-offset-2 hover:underline" onClick={() => setAsked(false)}>
          Not now
        </button>
      </span>
    </div>
  ) : null;

  return (
    <div data-price-history="">
      <PriceChart {...chart} points={shown} reference={paid ? undefined : reference} controls={pills} under={offer} />
      {failed || (paid && !all) ? (
        <p className="mt-1 text-xs text-slate-400" role="status">
          {failed ? "The full history could not be read just now. Try again in a minute." : "Reading the full history…"}
        </p>
      ) : null}
    </div>
  );
}
