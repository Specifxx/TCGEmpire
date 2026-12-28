"use client";

import type { PricePoint } from "@/lib/price-history";
import { PriceChart } from "./PriceChart";
import { Skeleton } from "./ui/Skeleton";

/** A quick view's compact price history, above the price rows (owner, 2026-12-28). Its height is held while the points load; with
 *  fewer than two recorded days there is nothing to draw, so nothing is. */
export function QuickHistory({
  points,
  where,
  ...chart
}: {
  /** null while loading. */
  points: PricePoint[] | null;
  /** The market, or what the line is ("US$ market price"). */
  where: string;
  currency: string;
  reference?: PricePoint[];
  referenceLabel?: string;
  nowOverrideCents?: number | null;
  rawCardHistory?: boolean;
}) {
  if (points && points.length < 2) return null;
  return (
    <div className="min-w-0" data-quick-history aria-busy={points === null}>
      <div className="mb-1 text-xs font-semibold text-slate-400">
        Price history <span className="font-normal">· {where}</span>
      </div>
      {points === null ? <Skeleton className="h-[8.75rem] w-full sm:h-[10.875rem]" /> : <PriceChart points={points} compact {...chart} />}
    </div>
  );
}
