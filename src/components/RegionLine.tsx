"use client";
// A small region switch for the places a visitor reads prices: under a list page's title, above an item's price rows, in the quick view and in the
// footer (owner, 2027-01-02: "there should be some more small areas that helps the users switch regions in our websites").
// It calls the header switcher's own setCountry, so the page reprices in place, the pick is remembered and region_changed is counted once. The
// regions are the site's own COUNTRY_LIST: one added or dropped needs no change here. The server's HTML always says the default market, as the
// rest of the shared page does; the browser moves it to the visitor's.
import { COUNTRY_LIST, INTL_ENABLED, type Country } from "@/lib/country";
import { useCountryMaybe } from "./CountryProvider";
import { Flag } from "./Flag";

/** The flag and name of the market, with the browser's own menu laid over them: 44px to a finger, 32px to the eye. */
export function RegionSelect({ place }: { place: string }) {
  const ctx = useCountryMaybe();
  // No provider above it (a hub's intro drawn alone): nothing to switch.
  if (!INTL_ENABLED || !ctx) return null;
  const { country, setCountry } = ctx;
  const current = COUNTRY_LIST.find((c) => c.code === country) ?? COUNTRY_LIST[0];
  return (
    <label data-region-select={place} title="Change region" className="relative inline-flex h-8 max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-ink-700 bg-ink-900 px-2.5 text-xs font-semibold normal-case tracking-normal text-slate-200 transition-colors focus-within:border-slate-400 hover:border-slate-500">
      <Flag code={current.code} />
      {current.label}
      <svg viewBox="0 0 20 20" className="h-3 w-3 text-slate-400" aria-hidden="true">
        <path d="M5 7.5 10 12.5 15 7.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <select
        aria-label="Change region"
        value={country}
        onChange={(e) => {
          const to = e.target.value as Country;
          try {
            (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag?.("event", "region_line", { to, place });
          } catch {
            /* analytics is best-effort */
          }
          setCountry(to);
        }}
        className="absolute inset-x-0 -inset-y-1.5 w-full cursor-pointer text-base opacity-0"
      >
        {COUNTRY_LIST.map((c) => (
          <option key={c.code} value={c.code}>
            {c.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** "Your region 🇺🇸 United States ▾" on a list and in the footer, "Prices for" above an item's rows. */
export function RegionLine({ place = "list", className = "mt-4" }: { place?: "list" | "prices" | "quickview" | "footer"; className?: string }) {
  const ctx = useCountryMaybe();
  if (!INTL_ENABLED || !ctx) return null;
  return (
    <div data-region-line={place} className={`flex min-h-8 items-center gap-2 text-sm text-slate-400 ${className}`}>
      <span>{place === "prices" || place === "quickview" ? "Prices for" : "Your region"}</span>
      <RegionSelect place={place} />
    </div>
  );
}
