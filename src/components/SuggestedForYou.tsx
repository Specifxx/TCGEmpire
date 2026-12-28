"use client";
// RiftCompare's tiles for "Suggested for you" (components/SuggestPanel.tsx; rules in lib/suggest-panel.ts, owner 2026-12-27 and 28:
// every visitor who isn't Premium, TCGplayer and eBay together). The sealed picks of /api/takeover-picks (CDN-held per market, no eBay
// call), the sets this visitor opened first (a card's page names its set in its address), never the product whose page this is.
// TCGplayer: its own US listing, always in US$. eBay: the listing the sealed import holds on the visitor's own eBay with its price, else
// a tagged eBay search with no price of ours.
import { usePathname } from "next/navigation";
import { affiliateUrl, ebaySearchUrl } from "@/lib/affiliate";
import { trackEvent } from "@/lib/analytics";
import { currencyOf, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { adPriceUsd } from "@/lib/fx";
import { loadSealedPicks } from "@/lib/sealed-picks";
import { mixStores, suggestOrder, withoutThisPage } from "@/lib/suggest-panel";
import type { SealedTile } from "@/lib/takeover-sealed";
import { useCountryMaybe } from "./CountryProvider";
import { NoPopupsForPremium } from "./NoPopupsForPremium";
import { SuggestPanel, useSuggest } from "./SuggestPanel";

/** One prompt a visit: RiftCompare's older prompts keep the same session key. */
function claim(): boolean {
  try {
    const held = sessionStorage.getItem("rc_prompt_slot");
    if (held && held !== "suggest") return false;
    sessionStorage.setItem("rc_prompt_slot", "suggest");
    return true;
  } catch {
    return false;
  }
}

function Suggested() {
  const country = useCountryMaybe()?.country ?? "US";
  const path = usePathname() || "/";
  const s = useSuggest(path);
  if (!s) return null;
  const src = `suggest_${country.toLowerCase()}`;
  return (
    <SuggestPanel
      key={`${path}:${country}`}
      site="rc"
      path={path}
      view={s.view}
      claim={claim}
      load={async () => {
        const d = await loadSealedPicks(country);
        // Boxes and bundles first, cases after them: whoever looks at a US$100 box is not shown a US$650 case first.
        const isCase = (p: { key: string }) => /-case$/.test(p.key);
        const order = (rows: SealedTile[]) => {
          const pool = withoutThisPage(rows.filter((p) => p.imageUrl).map((p) => ({ ...p, slug: p.key, set: p.key.split("-")[0] })), path);
          const boxes = suggestOrder(pool.filter((p) => !isCase(p)), s.seen);
          return { personal: boxes.personal, items: [...boxes.items, ...suggestOrder(pool.filter(isCase), s.seen).items] };
        };
        const tcg = order(d.tcg.filter((p) => p.url && p.priceCents));
        // eBay's own listings before the bare searches.
        const mine = order(d.ebay);
        const ebay = [...mine.items.filter((p) => p.url), ...mine.items.filter((p) => !p.url)];
        return {
          personal: tcg.personal || mine.personal,
          items: mixStores(tcg.items, ebay).map((p) => ({
            key: p.key,
            store: p.store,
            href: p.store === "tcgplayer" ? affiliateUrl(p.url!, "tcg_suggest", path) : p.url ? affiliateUrl(p.url, src, path) : ebaySearchUrl(country, p.name, src),
            image: p.imageUrl,
            name: p.name,
            price: !p.url || !p.priceCents ? null : p.store === "tcgplayer" ? adPriceUsd(p.priceCents) : formatMoney(p.priceCents, currencyOf(country as Country)),
          })),
        };
      }}
      onEvent={(k, v) => trackEvent("suggest", { k, v })}
    />
  );
}

/** Never for Premium members (owner, 2026-12-13): see NoPopupsForPremium. */
export function SuggestedForYou() {
  return (
    <NoPopupsForPremium>
      <Suggested />
    </NoPopupsForPremium>
  );
}
