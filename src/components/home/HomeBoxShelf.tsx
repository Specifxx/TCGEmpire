"use client";

import { productThumb } from "@/lib/card-image-url";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useCountry } from "@/components/CountryProvider";
import { OutboundLink } from "@/components/OutboundLink";
import { affiliateUrl } from "@/lib/affiliate";
import { buyButtonClass } from "@/lib/buy-button-class";
import { COUNTRIES, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { hb1Nav, hb1Seen } from "@/lib/home-box";
import type { ShelfTile } from "@/lib/home-box-pick";

/**
 * The box-first home's shelf (hb1, lib/home-box-boot.ts): booster boxes and cases, the next set's pre-orders first, then
 * released sets newest first, in the visitor's own market. Mounted for every home visitor: it counts the visit and the
 * visitor's first move to another page, and draws the shelf for every visitor since 2026-12-18 (arm "all", no coin). Browser only; its height is
 * reserved by globals.css (`html[data-hb="box"] .hb-slot`), so nothing on the page moves when it draws.
 */
export function HomeBoxShelf({ shelves, market }: { shelves: Partial<Record<Country, ShelfTile[]>>; market?: Country }) {
  // A region home (/au, /uk...) shows its own market; "/" follows the visitor's.
  const visitor = useCountry().country;
  const country = market ?? visitor;
  const [box, setBox] = useState(false);

  useEffect(() => {
    const arm = hb1Seen();
    setBox((arm === "all" || arm === "box") && document.documentElement.getAttribute("data-hb") === "box");
    if (!arm) return;
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link) return;
      try {
        const u = new URL(link.href, location.href);
        if (u.host === location.host && u.pathname !== location.pathname) hb1Nav();
      } catch {
        return;
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  const tiles = shelves[country] ?? [];
  // A market with nothing to show gives its reserved space back.
  useEffect(() => {
    if (!box) return;
    if (tiles.length) document.documentElement.removeAttribute("data-hb-empty");
    else document.documentElement.setAttribute("data-hb-empty", "1");
  }, [box, tiles.length]);
  return (
    <section data-place="home-box" className="hb-slot container-app" aria-label="Cases and booster boxes">
      {box && tiles.length > 0 && (
        <div className="card-surface h-full px-4 py-4">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-bold text-white">Cases and booster boxes, newest first</h2>
            <Link href="/sealed" prefetch={false} className="shrink-0 text-sm font-semibold text-brand-400 hover:underline">
              All sealed →
            </Link>
          </div>
          <ul className="hb-row flex gap-3 overflow-x-auto pb-2">
            {tiles.map((t, i) => (
              <li key={t.slug} className="flex w-48 shrink-0 flex-col rounded-xl border border-ink-700 bg-ink-900/40 p-3">
                <Link href={`/sealed/${t.slug}`} prefetch={false} className="block">
                  <div className="relative mb-2 flex h-28 items-center justify-center">
                    {t.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={productThumb(t.imageUrl)} alt="" aria-hidden="true" width={112} height={112} loading="lazy" className="h-28 w-28 object-contain" />
                    ) : null}
                    <span className="absolute left-0 top-0 rounded bg-ink-800 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-200">
                      {t.preorder ? `Pre-order · ${t.kind}` : t.kind}
                    </span>
                  </div>
                  <p className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-tight text-white hover:text-brand-400">{t.name}</p>
                </Link>
                <p className="mt-1 text-xs text-slate-400">
                  <span className="num text-base font-bold text-white">{formatMoney(t.priceCents, COUNTRIES[country].currency)}</span> at {t.retailerName}
                </p>
                <p className="text-[11px] text-slate-500">{t.storeCount > 1 ? `${t.storeCount} stores, compare them` : "1 store"}</p>
                <OutboundLink
                  href={affiliateUrl(t.url, t.retailer, "/")}
                  retailer={t.retailer}
                  country={country}
                  kind="sealed"
                  pageType="homepage"
                  surface="home_box"
                  inStock
                  price={t.priceCents / 100}
                  positionInList={i + 1}
                  className={`${buyButtonClass(t.retailer)} mt-2 justify-center text-sm`}
                >
                  Buy →
                </OutboundLink>
                {t.paid && (
                  <OutboundLink
                    href={affiliateUrl(t.paid.url, t.paid.retailer, "/")}
                    retailer={t.paid.retailer}
                    country={country}
                    kind="sealed"
                    pageType="homepage"
                    surface="home_box_paid"
                    inStock
                    price={t.paid.priceCents / 100}
                    positionInList={i + 1}
                    className="mt-1 text-center text-xs text-slate-300 hover:text-white hover:underline"
                  >
                    {t.paid.retailerName} {formatMoney(t.paid.priceCents, COUNTRIES[country].currency)} <span className="text-[10px] text-slate-500">Ad</span>
                  </OutboundLink>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-slate-400">
            After singles?{" "}
            <Link href="/browse" prefetch={false} className="font-semibold text-brand-400 hover:underline">
              Browse every card →
            </Link>
          </p>
        </div>
      )}
    </section>
  );
}
