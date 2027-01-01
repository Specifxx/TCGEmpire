"use client";
// RiftCompare's "last looked at" bar (components/LastLooked.tsx; rules in lib/last-looked.ts, owner 2027-01-01). The product comes from
// what the quick view or product page already drew (useLooked below): no request of its own, no eBay call, no estimate.
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { affiliateUrl, ebaySearchUrl } from "@/lib/affiliate";
import { trackEvent } from "@/lib/analytics";
import { COUNTRIES, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { adPriceUsd } from "@/lib/fx";
import { dropLooked, noteLooked, type LookedItem } from "@/lib/last-looked";
import { useCountryMaybe } from "./CountryProvider";
import { LastLooked } from "./LastLooked";
import { NoPopupsForPremium } from "./NoPopupsForPremium";
import { OutboundLink } from "./OutboundLink";

export interface Looked {
  key: string;
  name: string;
  image: string | null;
  /** Its page here. */
  page: string;
  kind: "single" | "sealed";
  country: Country;
  /** This product's own listing on the visitor's eBay; null: none held, the button is a search. */
  ebay: { url: string; priceCents: number } | null;
  /** What to search for when there is none. */
  ebayQuery: string;
  /** TCGplayer's own page for it; no price when it holds only a market price or another finish. */
  tcg: { url: string; priceCents: number | null } | null;
}

// On the US site "$" is US$ already.
const local = (price: string, country: Country) => (country === "US" ? price.replace(/^US\$/, "$") : price);

/** TCGplayer's page under this bar's own tag; a link that was tagged before it got here goes as it is. */
const tcgHref = (url: string, page: string) => (/^https:\/\/(?:www\.)?tcgplayer\.com\//.test(url) ? affiliateUrl(url, "tcg_looked", page) : url);

/** Pure. */
export function lookedItem(l: Looked): LookedItem {
  const source = `looked_${l.country.toLowerCase()}`;
  return {
    key: l.key,
    name: l.name,
    image: l.image ?? "",
    page: l.page,
    kind: l.kind,
    ebay: l.ebay
      ? { href: affiliateUrl(l.ebay.url, source, l.page), price: local(formatMoney(l.ebay.priceCents, COUNTRIES[l.country].currency), l.country) }
      : { href: ebaySearchUrl(l.country, l.ebayQuery, source), price: null },
    tcgplayer: l.tcg ? { href: tcgHref(l.tcg.url, l.page), price: l.tcg.priceCents == null ? null : local(adPriceUsd(l.tcg.priceCents), l.country) } : null,
  };
}

/** When the visitor last clicked through to a shop: what they had open then needs no reminder. */
let lastBuy = 0;

/** A quick view or product page calls this with its product; null while its prices load. */
export function useLooked(l: Looked | null): void {
  const opened = useRef(0);
  const item = l ? JSON.stringify(lookedItem(l)) : null;
  useEffect(() => {
    opened.current = Date.now();
  }, []);
  useEffect(() => {
    if (item && lastBuy < opened.current) noteLooked(JSON.parse(item) as LookedItem);
  }, [item]);
}

function Bar() {
  const country = useCountryMaybe()?.country ?? "US";
  const path = usePathname() || "/";
  useEffect(() => {
    const onBuy = () => {
      lastBuy = Date.now();
      // The bar's own link must still be there when the browser follows it.
      window.setTimeout(dropLooked, 300);
    };
    window.addEventListener("buyclick", onBuy);
    return () => window.removeEventListener("buyclick", onBuy);
  }, []);
  return (
    <LastLooked
      site="rc"
      path={path}
      renderLink={(t, l, className, children) => (
        <OutboundLink href={l.href} retailer={l.shop} country={country} kind={t.kind} cardName={t.name} pageType="last_looked" surface="last_looked" className={className}>
          {children}
        </OutboundLink>
      )}
      onEvent={(k, v) => trackEvent("looked", { k, v })}
    />
  );
}

/** Never for Premium members (owner, 2026-12-13): see NoPopupsForPremium. */
export function LastLookedBar() {
  return (
    <NoPopupsForPremium>
      <Bar />
    </NoPopupsForPremium>
  );
}
