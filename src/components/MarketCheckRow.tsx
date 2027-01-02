"use client";

// A marketplace's row with no price on it (owner, 2027-01-02: "EVEN IF THERE ISNT A PRICE - THE TOP THREE ROWS SHOULD BE 1. TCGPLAYER,
// 2. EBAY, 3. AMAZON - AND IF THERE IS NO PRICE JUST MAKE THE BUTTON SAY "CHECK ON XXX""). A tagged search and nothing else: no price, no
// stock, no rank, no API call. Drawn by the card page, both quick views and the sealed page, in the priced rows' own layout.
import type { Country } from "@/lib/country";
import { COUNTRIES } from "@/lib/country";
import { buyButtonClass, checkButtonLabel } from "@/lib/buy-button-class";
import { CartAddButton } from "@/components/cart/CartAddButton";
import { OutboundLink } from "./OutboundLink";
import type { ComponentProps } from "react";
import { PaidLinkTag } from "./AffiliateDisclosure";

type Shop = "tcgplayer" | "ebay" | "amazon";

export function MarketCheckRow({
  shop,
  label,
  note,
  href,
  country,
  title,
  image,
  cardId,
  sealed = false,
  pageType,
  surface,
  retailer,
  size = "compact",
}: {
  shop: Shop;
  /** The row's name: "TCGplayer", "eBay US", "Amazon US". */
  label: string;
  note: string;
  /** Affiliate-tagged search. */
  href: string;
  country: Country;
  title: string;
  image?: string | null;
  cardId?: string;
  sealed?: boolean;
  pageType: string;
  surface: ComponentProps<typeof OutboundLink>["surface"];
  /** The analytics name of the click (kept from the rows this one replaces). */
  retailer: string;
  size?: "compact" | "page";
}) {
  const page = size === "page";
  return (
    <li data-market-check={shop} className={page ? "flex flex-wrap items-center gap-x-3 gap-y-2 p-3 sm:flex-nowrap sm:p-4" : "flex flex-wrap items-center gap-x-3 gap-y-2 py-2 md:flex-nowrap"}>
      {page && <div className="w-5 shrink-0 sm:w-6" />}
      <div className="min-w-0 flex-1">
        <span className={page ? "block truncate font-semibold text-white" : "block truncate text-sm font-semibold text-white"}>{label}</span>
        <p className="mt-0.5 text-xs text-slate-500">
          {note} <PaidLinkTag />
        </p>
      </div>
      <div className={page ? "order-last flex w-full basis-full items-stretch gap-2 sm:order-none sm:w-auto sm:basis-auto" : "order-last flex w-full basis-full items-stretch gap-2 md:order-none md:w-auto md:basis-auto"}>
        <CartAddButton href={href} productUrl={href} storeName={label} title={title} detail="Search results" priceCents={0} currency={COUNTRIES[country].currency} image={image ?? null} className="text-slate-300" />
        <OutboundLink
          href={href}
          retailer={retailer}
          country={country}
          kind={sealed ? "sealed" : undefined}
          cardId={cardId}
          cardName={title}
          pageType={pageType}
          surface={surface}
          className={`${buyButtonClass(shop)} flex-1 justify-center whitespace-nowrap ${page ? "sm:flex-none xl:min-w-[11.25rem]" : "px-3 py-1.5 text-xs md:flex-none"}`}
        >
          {checkButtonLabel(shop)}
        </OutboundLink>
      </div>
    </li>
  );
}
