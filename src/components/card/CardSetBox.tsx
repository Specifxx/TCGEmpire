"use client";

import { productThumb } from "@/lib/card-image-url";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useCountry } from "@/components/CountryProvider";
import { OutboundLink } from "@/components/OutboundLink";
import { affiliateUrl, isPaidLink } from "@/lib/affiliate";
import { buyButtonClass } from "@/lib/buy-button-class";
import { cb1Seen } from "@/lib/card-box";
import type { SetBox } from "@/lib/card-box-pick";
import { COUNTRIES, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";

/**
 * cb1, "open the set" (lib/card-box-boot.ts): under a card's price comparison, the card's own set's booster box in the visitor's
 * market, the paid row first as the button (owner's rule: paid rows first), the cheapest store named beside it, a link to the
 * box's comparison page, and the set's case as one line. Mounted on every card page: it counts the visit in both arms when the
 * visitor's market has an open box, and draws only in the "box" arm. Browser only; its height is reserved by globals.css
 * (`html[data-cb="box"] .cb-slot`), and a market with no box gives the space back.
 */
export function CardSetBox({ boxes, setName }: { boxes: Partial<Record<Country, SetBox>>; setName: string }) {
  const { country } = useCountry();
  const [box, setBox] = useState(false);
  const b = boxes[country] ?? null;

  useEffect(() => {
    if (!b) {
      document.documentElement.setAttribute("data-cb-empty", "1");
      return;
    }
    document.documentElement.removeAttribute("data-cb-empty");
    const arm = cb1Seen();
    setBox(arm === "box" && document.documentElement.getAttribute("data-cb") === "box");
  }, [b]);

  const cur = COUNTRIES[country].currency;
  const paid = b ? isPaidLink(affiliateUrl(b.button.url, b.button.retailer, "/")) : false;
  const cheaperElsewhere = b && b.cheapest.priceCents < b.button.priceCents;
  return (
    <section data-place="card-box" className="cb-slot mt-4" aria-label={`${setName} booster box`}>
      {box && b && (
        <div className="card-surface flex h-full items-center gap-3 px-4 py-3">
          {b.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={productThumb(b.imageUrl, 200)} alt="" aria-hidden="true" width={72} height={72} loading="lazy" className="h-[72px] w-[72px] shrink-0 object-contain" />
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-400">Chasing this card? Open the set{b.preorder ? " (pre-order)" : ""}</p>
            <Link href={`/sealed/${b.slug}`} prefetch={false} className="line-clamp-1 text-sm font-semibold text-white hover:text-brand-400 hover:underline">
              {b.name}
            </Link>
            <p className="text-xs text-slate-400">
              {cheaperElsewhere ? (
                <>
                  From <span className="num font-semibold text-slate-200">{formatMoney(b.cheapest.priceCents, cur)}</span> at {b.cheapest.retailerName} ·{" "}
                </>
              ) : null}
              <Link href={`/sealed/${b.slug}`} prefetch={false} className="text-brand-400 hover:underline">
                {b.storeCount > 1 ? `compare ${b.storeCount} stores` : "see the box"} →
              </Link>
              {b.caseLink ? (
                <>
                  {" · "}
                  <Link href={`/sealed/${b.caseLink.slug}`} prefetch={false} className="text-brand-400 hover:underline">
                    case from {formatMoney(b.caseLink.priceCents, cur)} →
                  </Link>
                </>
              ) : null}
            </p>
          </div>
          <OutboundLink
            href={affiliateUrl(b.button.url, b.button.retailer, "/")}
            retailer={b.button.retailer}
            country={country}
            kind="sealed"
            pageType="card_detail"
            surface="card_box"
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
        </div>
      )}
    </section>
  );
}
