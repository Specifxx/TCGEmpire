"use client";
// RiftCompare's tiles for "Suggested for you" (components/SuggestPanel.tsx; rules and test sg1 in lib/suggest-panel.ts and lib/sg1.ts,
// owner 2026-12-27). The sealed picks of /api/takeover-picks (CDN-held per market, no eBay call), the sets this visitor opened first
// (a card's page names its set in its address), never the product whose page this is. US: TCGplayer's own US listing in US$. Elsewhere:
// the listing the sealed import holds on the visitor's own eBay with its price, else a tagged eBay search with no price of ours.
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { affiliateUrl, ebaySearchUrl } from "@/lib/affiliate";
import { trackEvent } from "@/lib/analytics";
import { currencyOf, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { adPriceUsd } from "@/lib/fx";
import { sg1Arm, sg1Click, sg1Page, sg1Return } from "@/lib/sg1";
import { suggestOrder, withoutThisPage } from "@/lib/suggest-panel";
import type { SealedTile } from "@/lib/takeover-sealed";
import { useCountryMaybe } from "./CountryProvider";
import { NoPopupsForPremium } from "./NoPopupsForPremium";
import { SuggestPanel, useSuggest } from "./SuggestPanel";

type Picks = { tcg: SealedTile[]; ebay: SealedTile[] };
const picks = new Map<string, Promise<Picks>>();
function loadPicks(country: string): Promise<Picks> {
  let p = picks.get(country);
  if (!p) {
    p = fetch(`/api/takeover-picks?c=${encodeURIComponent(country)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => ({ tcg: (d?.tcg ?? []) as SealedTile[], ebay: (d?.ebay ?? []) as SealedTile[] }))
      .catch(() => ({ tcg: [], ebay: [] }));
    picks.set(country, p);
  }
  return p;
}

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
  const s = useSuggest(path, { arm: sg1Arm, seen: sg1Page });
  useEffect(() => sg1Return(), []);
  if (!s) return null;
  const ebay = country !== "US";
  const src = `suggest_${country.toLowerCase()}`;
  return (
    <SuggestPanel
      key={`${path}:${country}`}
      site="rc"
      store={ebay ? "ebay" : "tcgplayer"}
      path={path}
      view={s.view}
      claim={claim}
      load={async () => {
        const d = await loadPicks(country);
        const rows = (ebay ? d.ebay : d.tcg.filter((p) => p.url && p.priceCents)).filter((p) => p.imageUrl).map((p) => ({ ...p, slug: p.key, set: p.key.split("-")[0] }));
        // Boxes and bundles first, cases after them: whoever looks at a US$100 box is not shown a US$650 case first.
        const isCase = (p: { key: string }) => /-case$/.test(p.key);
        const pool = withoutThisPage(rows, path);
        const boxes = suggestOrder(pool.filter((p) => !isCase(p)), s.seen);
        const personal = boxes.personal;
        const items = [...boxes.items, ...suggestOrder(pool.filter(isCase), s.seen).items];
        return {
          personal,
          items: items.map((p) => ({
            key: p.key,
            href: !ebay ? affiliateUrl(p.url!, "tcg_suggest", path) : p.url ? affiliateUrl(p.url, src, path) : ebaySearchUrl(country, p.name, src),
            image: p.imageUrl,
            name: p.name,
            price: !p.url || !p.priceCents ? null : ebay ? formatMoney(p.priceCents, currencyOf(country as Country)) : adPriceUsd(p.priceCents),
          })),
        };
      }}
      onPick={() => sg1Click(true, !ebay)}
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
