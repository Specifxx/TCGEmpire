"use client";

import { productThumb } from "@/lib/card-image-url";
import Link from "next/link";
import { useCountry } from "@/components/CountryProvider";
import { OutboundLink } from "@/components/OutboundLink";
import { affiliateUrl, isPaidLink } from "@/lib/affiliate";
import { buyButtonClass } from "@/lib/buy-button-class";
import type { SetBox } from "@/lib/card-box-pick";
import { COUNTRIES, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { caseCount } from "@/lib/sealed-rank";

/**
 * Boxes and cases programme, W6 (DECISIONS.md 2026-12-18): a guide about one set gets "Open the set" after its first section:
 * the set's case first (one line, with the per-box price only when the case's own title states the count), then the booster box
 * with its paid row as the button and the cheapest store named. Same data as cb1 on card pages (lib/card-box-load.ts), so no new
 * read. `bx-only`: the programme's 20% holdout never sees it. A market without an open box draws nothing.
 */
export function GuideSetBox({ boxes, setName }: { boxes: Partial<Record<Country, SetBox>>; setName: string }) {
  const { country } = useCountry();
  const b = boxes[country] ?? null;
  if (!b) return null;
  const cur = COUNTRIES[country].currency;
  const url = affiliateUrl(b.button.url, b.button.retailer, "/");
  const paid = isPaidLink(url);
  const n = b.caseLink ? caseCount(b.caseLink.name) : null;
  return (
    <section data-place="guide-box" className="bx-only card-surface my-6 px-4 py-3" aria-label={`Open ${setName}`}>
      <p className="text-xs uppercase tracking-wide text-slate-400">Open the set</p>
      {b.caseLink ? (
        <p className="mt-1 text-sm text-slate-300">
          <Link href={`/sealed/${b.caseLink.slug}`} prefetch={false} data-tier="case" className="font-semibold text-white hover:text-brand-400 hover:underline">
            {b.caseLink.name}
          </Link>{" "}
          from <span className="num font-semibold text-slate-100">{formatMoney(b.caseLink.priceCents, cur)}</span>
          {n ? (
            <>
              {" "}
              · {n} boxes, <span className="num">{formatMoney(Math.floor(b.caseLink.priceCents / n), cur)}</span> a box
            </>
          ) : null}
        </p>
      ) : null}
      <div className="mt-2 flex items-center gap-3">
        {b.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={productThumb(b.imageUrl, 200)} alt="" aria-hidden="true" width={56} height={56} loading="lazy" className="h-14 w-14 shrink-0 object-contain" />
        ) : null}
        <div className="min-w-0 flex-1">
          <Link href={`/sealed/${b.slug}`} prefetch={false} className="line-clamp-1 text-sm font-semibold text-white hover:text-brand-400 hover:underline">
            {b.name}
            {b.preorder ? " (pre-order)" : ""}
          </Link>
          <p className="text-xs text-slate-400">
            {b.cheapest.priceCents < b.button.priceCents ? (
              <>
                From <span className="num font-semibold text-slate-200">{formatMoney(b.cheapest.priceCents, cur)}</span> at {b.cheapest.retailerName} ·{" "}
              </>
            ) : null}
            <Link href={`/sealed/${b.slug}`} prefetch={false} className="text-brand-400 hover:underline">
              {b.storeCount > 1 ? `compare ${b.storeCount} stores` : "see the box"} →
            </Link>
          </p>
        </div>
        <span data-tier="box" className="contents">
          <OutboundLink
            href={url}
            retailer={b.button.retailer}
            country={country}
            kind="sealed"
            pageType="article"
            surface="guide_box"
            inStock
            price={b.button.priceCents / 100}
            className={`${buyButtonClass(b.button.retailer)} shrink-0 flex-col justify-center px-3 text-center text-sm leading-tight`}
          >
            <span className="num font-bold">{formatMoney(b.button.priceCents, cur)}</span>
            <span className="text-[11px] font-normal">
              {b.button.retailerName}
              {paid ? " · Ad" : ""}
            </span>
          </OutboundLink>
        </span>
      </div>
    </section>
  );
}
