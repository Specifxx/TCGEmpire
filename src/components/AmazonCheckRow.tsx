"use client";
// The unpriced "Check on Amazon" row (owner, 2026-11-17: "even if there are no Amazon prices available, we should have an option to check
// on Amazon in our price rows"). The 2026-11-12 rule (Amazon row only with a real price) took Amazon clicks to zero and the 2026-11-16 line
// under the list was too quiet. An affiliated row at the TOP of the sealed list (owner, 2026-11-17: under eBay, with the other affiliate rows), on the page and in the quick view, labelled "Ad"/paid, only for a
// product Amazon sells (the caller's amazonSellsSealed), and on the page only once the price lookup says there is no live price (with one,
// AmazonLiveSlot's priced row shows). The shared tag; never ranked, the best price, a deal or an alert.
import { useEffect, useState } from "react";
import type { Country } from "@/lib/country";
import { MarketCheckRow } from "./MarketCheckRow";

export function AmazonCheckRow({ country, slug, name, label, href, lookup, image }: { country: Country; slug: string; name: string; label: string; href: string; lookup: boolean; image?: string | null }) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    if (!lookup) return;
    let on = true;
    fetch(`/api/amazon/sealed/${encodeURIComponent(slug)}?c=${encodeURIComponent(country)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { status?: string; url?: string; price?: string; at?: string } | null) => {
        const live = j?.status === "ok" && j.url && j.price && j.at && Date.now() - Date.parse(j.at) < 24 * 3600_000;
        if (on) setShow(!live);
      })
      .catch(() => null);
    return () => {
      on = false;
    };
  }, [country, slug, lookup]);
  if (!show) return null;
  return <MarketCheckRow shop="amazon" label={label} note="See what Amazon has for this product." href={href} country={country} title={name} image={image} sealed pageType="sealed" surface="amazon_also" retailer="amazon_sealed" />;
}
