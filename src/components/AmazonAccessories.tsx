"use client";
// Card-care picks on the visitor's Amazon under a price list (lib/amazon-accessories.ts, owner 2026-12-14). One compact row of
// chips, scrolling sideways on a phone; no price anywhere, a "Paid link" label and the Associates statement. Renders nothing
// outside the US, the UK and Canada, or before 16 Dec 02:00 UTC. The market is the visitor's own (CountryProvider), so the
// CDN copy of the page stays one per card.
import { useCountryMaybe } from "./CountryProvider";
import { OutboundLink } from "./OutboundLink";
import { PaidLinkTag } from "./AffiliateDisclosure";
import { ACCESSORY_PICKS, accessoryUrl, accessoryXmas, showsAccessories, type AccessoryPlacement } from "@/lib/amazon-accessories";
import { AMAZON_STATEMENT, amazonFor } from "@/lib/amazon";
import type { Country } from "@/lib/country";

export function AmazonAccessories({ pageType, kind = "single", className = "", country: fixed, now, placement = "page" }: { pageType: "card_detail" | "sealed" | "quickview"; kind?: "single" | "sealed"; className?: string; country?: Country; now?: number; placement?: AccessoryPlacement }) {
  const ctx = useCountryMaybe();
  const country = fixed ?? ctx?.country ?? null;
  const at = now ?? Date.now();
  if (!country || !showsAccessories(country, at)) return null;
  const a = amazonFor(country);
  const picks = ACCESSORY_PICKS.flatMap((p) => {
    const href = accessoryUrl(country, p, at, placement);
    return href ? [{ p, href }] : [];
  });
  if (!a || !picks.length) return null;
  const xmas = accessoryXmas(at);
  return (
    <aside aria-label={xmas ? "Stocking stuffers for collectors" : "Protect your pulls"} className={`card-surface px-4 py-3 ${className}`} data-amazon-accessories={placement} data-place={placement}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-sm font-semibold text-white">{xmas ? "Stocking stuffers for collectors" : kind === "single" ? "Protect this card" : "Opening it? Protect your pulls"}</p>
        <p className="text-xs text-slate-400">Sleeves, holders and binders on {a.label}</p>
        <PaidLinkTag className="ml-auto" />
      </div>
      <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
        {picks.map(({ p, href }) => (
          <li key={p.key} className="shrink-0">
            <OutboundLink
              href={href}
              retailer={`amazon_accessory_${country.toLowerCase()}`}
              country={country}
              kind={kind}
              pageType={pageType}
              surface={placement === "quickview" ? "amazon_accessory_qv" : "amazon_accessory"}
              cardId={`accessory:${p.key}`}
              className="chip min-h-10 whitespace-nowrap border border-dashed border-ink-600 text-sm text-slate-200 hover:border-brand-500 hover:bg-ink-800"
            >
              {p.label} <span className="text-slate-500">↗</span>
            </OutboundLink>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[11px] text-slate-500">{AMAZON_STATEMENT}</p>
    </aside>
  );
}
