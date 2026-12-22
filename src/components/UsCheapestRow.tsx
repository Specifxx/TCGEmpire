"use client";

import { productThumb } from "@/lib/card-image-url";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useCountry } from "@/components/CountryProvider";
import { OutboundLink } from "@/components/OutboundLink";
import { buyButtonClass } from "@/components/CardMarketSection";
import { affiliateUrl } from "@/lib/affiliate";
import { trackEvent } from "@/lib/analytics";
import { usRowArm, usRowLive, type UsRowArm, type UsRowPage, type UsRowPick } from "@/lib/us-row";

/**
 * "Cheapest in the US now": one buy line for US visitors, the US buy-row A/B (lib/us-row.ts). Browser only: nothing is in
 * the server HTML, no visitor outside the US market is put in an arm, and nothing runs before US_ROW_START.
 */
export function UsCheapestRow({ pick, page }: { pick: UsRowPick | null; page: UsRowPage }) {
  const { country } = useCountry();
  const [arm, setArm] = useState<UsRowArm | null>(null);

  useEffect(() => {
    if (!pick || country !== "US" || !usRowLive()) return;
    const a = usRowArm();
    setArm(a);
    trackEvent("us_row_seen", { arm: a, page });
    // The outcome for both arms: any outbound click on this page by an exposed visitor (buy_click has no room for the arm).
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link) return;
      try {
        if (new URL(link.href, location.href).host === location.host) return;
      } catch {
        return;
      }
      trackEvent("us_row_click", { arm: a, page });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pick, country, page]);

  if (!pick || arm !== "row") return null;
  const price = `$${(pick.priceCents / 100).toFixed(2)}`;
  return (
    <section className="card-surface flex items-center gap-3 px-4 py-3" aria-label="Cheapest in the US now" data-us-row>
      {pick.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={productThumb(pick.imageUrl, 200)} alt="" aria-hidden="true" width={48} height={48} loading="lazy" className="h-12 w-12 shrink-0 rounded object-contain" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-wide text-brand-400">Cheapest in the US now</p>
        <Link href={`/sealed/${pick.slug}`} prefetch={false} className="block truncate font-semibold text-white hover:text-brand-400">
          {pick.name}
        </Link>
        <p className="text-xs text-slate-400">
          <span className="num font-bold text-white">{price}</span> at {pick.retailerName}
          {pick.storeCount > 1 && <> · {pick.storeCount} US stores have it</>}
        </p>
      </div>
      <OutboundLink
        href={affiliateUrl(pick.url, pick.retailer, "/us-row")}
        retailer={pick.retailer}
        country="US"
        kind="sealed"
        pageType={page === "home" ? "homepage" : page}
        surface="us_row"
        inStock
        price={pick.priceCents / 100}
        className={`${buyButtonClass(pick.retailer)} shrink-0 justify-center`}
      >
        Buy →
      </OutboundLink>
    </section>
  );
}
