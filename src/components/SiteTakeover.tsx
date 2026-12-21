"use client";
// RiftCompare's takeover pop-up (owner, 2026-12-16: "Riftcompare now gets pop ups too"; the rules are lib/takeover-kit.ts, shared
// with the other sites). Rift was the no-pop-up control of the 11-16 Dec tests; from now on it runs both programmes, TCGplayer and
// eBay 50/50, and keeps 10% of browsers as a holdout that never sees it, so buy_click (tko_arm) can still show the pop-up's NET
// effect on earnings (on Dex it took about a third of the page's other buy clicks).
//   Tiles are SEALED only, cases first, then boxes, then bundles (owner, 2026-12-18: "boxes and not cards … cases are
//   important"; lib/takeover-sealed.ts, /api/takeover-picks, CDN-held per market, no eBay call).
//   • TCGplayer arm: TCGplayer's own US listing of each product, US$ shown ≈ in the visitor's currency; sub id rc-<page>-tcg_takeover.
//   • eBay arm: the eBay listing the sealed import holds for the visitor's market, else a tagged eBay search for that product;
//     EPN customid takeover_<market>.
import { useCountryMaybe } from "./CountryProvider";
import { NoPopupsForPremium } from "./NoPopupsForPremium";
import { TakeoverKit, type KitConfig, type KitTile } from "./TakeoverKit";
import { CORE_QUIET } from "@/lib/core-quiet";
import { affiliateUrl, ebaySearchUrl, impactUrl } from "@/lib/affiliate";
import { adPriceFromUsd } from "@/lib/fx";
import { currencyOf, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { TCG_SEARCH } from "./PhoneDockAds";
import type { KitStore } from "@/lib/takeover-kit";
import type { SealedTile } from "@/lib/takeover-sealed";
import { firePremiumClickBeacon, trackEvent } from "@/lib/analytics";
import { POPUP_UPSELL_SURFACE } from "@/lib/popup-upsell";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { DealsBubble, type BubbleTile } from "./DealsBubble";
import { bubblePathAllowed, bubbleStore, isPhoneWidth, countBubbleView, pb1Live, db1Id, db1Live, type BubbleStore, type Db1Arm } from "@/lib/deals-bubble";
import { db1Arm, db1Click, db1Page, db1Return } from "@/lib/db1";
import { kitArm, kitLive } from "@/lib/takeover-kit";
import { pb1Arm, pb1Click, pb1Page, pb1Return } from "@/lib/pb1";
import { isTcgHref } from "@/lib/tcg-glow";
import { redealOnce } from "@/lib/takeover-redeal";

export const SITE_TAKEOVER_ON = false; // OFF (owner, 2026-12-20: pop-ups hurt the sites; reversible)
/** 20% never see it (10% until 19 Dec 2026; raised with the k3 tone-down so the net effect on buy clicks and return visits
 *  reads sooner): the measuring stick for net earnings (owner's coordinator note, 2026-12-16). */
export const TAKEOVER_HOLDOUT = 0.2;

/** TCGplayer and eBay 50/50 AGAIN from 20 Dec 2026 (owner's card, 20 Dec: "Yes, 50/50 eBay and TCGplayer", after Rift's eBay clicks fell
 *  to 1-2 a day under the TCGplayer-only pop-up of 19 Dec). Timing (k3) and the sealed-only tiles are unchanged. */
export const RIFT_STORES: readonly KitStore[] = ["tcgplayer", "ebay"];

type Picks = { tcg: SealedTile[]; ebay: SealedTile[] };
const picks = new Map<string, Promise<Picks>>();
/** Sealed only, cases first (owner, 2026-12-18): /api/takeover-picks, one CDN-held answer per market. */
function loadPicks(country: string) {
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

/** Boxes, cases and bundles only: never a single card (owner, 2026-12-18). */
export function riftTakeoverTiles(d: Picks, store: KitStore, country: string, path: string): KitTile[] {
  if (store === "tcgplayer") {
    return d.tcg
      .filter((p) => p.url && p.imageUrl && p.priceCents)
      .map((p) => ({ key: p.key, href: affiliateUrl(p.url, "tcg_takeover", path), image: p.imageUrl, name: p.name, price: adPriceFromUsd(p.priceCents!, currencyOf(country as Country)) }));
  }
  const src = `takeover_${country.toLowerCase()}`;
  return d.ebay
    .filter((p) => p.imageUrl)
    .map((p) => ({
      key: p.key,
      href: p.url ? affiliateUrl(p.url, src, path) : ebaySearchUrl(country, p.name, src),
      image: p.imageUrl,
      name: p.name,
      price: p.url && p.priceCents ? formatMoney(p.priceCents, currencyOf(country as Country)) : null,
    }));
}

/** The bubble's rows: TCGplayer's listing of each sealed product, tagged `tcg_bubble` (the pop-up's are `tcg_takeover`). */
function bubbleTiles(d: Picks, country: string, path: string): BubbleTile[] {
  return d.tcg
    .filter((p) => p.url && p.imageUrl && p.priceCents)
    .map((p) => ({ key: p.key, href: affiliateUrl(p.url, "tcg_bubble", path), image: p.imageUrl, name: p.name, price: adPriceFromUsd(p.priceCents!, currencyOf(country as Country)) }));
}

/** The bubble's eBay half (owner, 2026-12-21, card "Add eBay picks to the new deals bubble, half and half with TCGplayer?" -> "Yes,
 *  50/50 eBay and TCGplayer"): the takeover's own eBay picks, sealed, cases first: the held listing of each product (its price, ours from
 *  the Browse pass) or its tagged search, under `bubble_<country>` (the pop-up's are `takeover_<country>`). */
function bubbleEbayTiles(d: Picks, country: string, path: string): BubbleTile[] {
  const src = `bubble_${country.toLowerCase()}`;
  return d.ebay
    .filter((p) => p.imageUrl)
    .map((p) => ({
      key: p.key,
      href: p.url ? affiliateUrl(p.url, src, path) : ebaySearchUrl(country, p.name, src),
      image: p.imageUrl,
      name: p.name,
      price: p.url && p.priceCents ? formatMoney(p.priceCents, currencyOf(country as Country)) : null,
    }));
}

/**
 * pb1 (lib/deals-bubble.ts, lib/pb1.ts; owner, 2026-12-19): on a phone the holdout did not take, half the browsers get the deals bubble
 * INSTEAD of the pop-up. Desktop, the holdout and the other half are exactly as before. Counts the visit's pages for both arms (the
 * exposure is the 2nd page) and the pop-up's tile clicks (plain tagged links, not OutboundLink) as the visit's paid TCGplayer clicks.
 *
 * db1 (lib/deals-bubble.ts, lib/db1.ts; owner, 2026-12-21): while NO takeover runs, the bubble on its own, phones and desktop, against
 * nothing: half the browsers (a coin per device) get it from the visit's 2nd page, the other half (hold) get nothing. Both arms count
 * the visit's pages; outside the app only.
 */
function RiftTakeover() {
  const country = useCountryMaybe()?.country ?? "US";
  const path = usePathname() || "/";
  const [mode, setMode] = useState<"kit" | "bubble" | "db1" | null>(null);
  const [view, setView] = useState(0);
  const [db1, setDb1] = useState<{ id: string; arm: Db1Arm } | null>(null);
  const [store, setStore] = useState<BubbleStore>("tcgplayer");

  useEffect(() => {
    try {
      redealOnce(localStorage);
    } catch {
      /* storage refused */
    }
    pb1Return();
    db1Return();
    const now = Date.now();
    if (!kitLive(now, SITE_TAKEOVER_ON, CORE_QUIET, process.env.NEXT_PUBLIC_TAKEOVER)) {
      if (!db1Live(now) || document.documentElement.matches(".capacitor-native")) return setMode("kit");
      const id = db1Id(window.innerWidth);
      const arm = db1Arm(id, now);
      if (!arm) return setMode("kit");
      setDb1({ id, arm });
      // Which store fills the bubble: half eBay, half TCGplayer (owner, 2026-12-21), drawn only for a browser that gets one.
      if (arm === "bubble") setStore(bubbleStore());
      return setMode("db1");
    }
    if (!kitLive(now, SITE_TAKEOVER_ON, CORE_QUIET, process.env.NEXT_PUBLIC_TAKEOVER) || !pb1Live(now) || !isPhoneWidth(window.innerWidth) || document.documentElement.matches(".capacitor-native")) {
      setMode("kit");
      return;
    }
    if (kitArm(RIFT_STORES, TAKEOVER_HOLDOUT) === "hold") return setMode("kit");
    const arm = pb1Arm(now);
    if (arm === "bubble") document.documentElement.dataset.tko = "bubble";
    setMode(arm === "bubble" ? "bubble" : "kit");
    // The pop-up's tiles: a paid click for the test, TCGplayer only when the tile is (the kit's links are plain <a>, outside OutboundLink).
    const tileClick = (e: Event) => {
      const a = (e.target as Element | null)?.closest?.("[data-takeover] a[href]");
      if (a) pb1Click(true, isTcgHref(a.getAttribute("href")));
    };
    document.addEventListener("click", tileClick, true);
    document.addEventListener("auxclick", tileClick, true);
    return () => {
      document.removeEventListener("click", tileClick, true);
      document.removeEventListener("auxclick", tileClick, true);
    };
  }, []);

  useEffect(() => {
    if (mode !== "db1" || !db1) return;
    const v = countBubbleView();
    if (bubblePathAllowed(path)) db1Page(db1.id, db1.arm, v);
    setView(v);
  }, [mode, db1, path]);

  useEffect(() => {
    if (mode === null || mode === "db1") return;
    if (!kitLive(Date.now(), SITE_TAKEOVER_ON, CORE_QUIET, process.env.NEXT_PUBLIC_TAKEOVER) || !pb1Live(Date.now()) || !isPhoneWidth(window.innerWidth)) return;
    const v = countBubbleView();
    pb1Page(v);
    setView(v);
  }, [mode, path]);

  if (mode === null) return null;
  if (mode === "db1") {
    if (db1?.arm !== "bubble" || !bubblePathAllowed(path) || !view) return null;
    return (
      <DealsBubble
        key={`${path}:${store}`}
        site="rc"
        siteName="RiftCompare"
        what="sealed Riftbound"
        store={store}
        converted={store === "tcgplayer" && country !== "US"}
        allHref={store === "ebay" ? ebaySearchUrl(country, "Riftbound sealed", `bubble_${country.toLowerCase()}`) : impactUrl(TCG_SEARCH, "rc-bubble-tcg_all")}
        view={view}
        load={() => loadPicks(country).then((d) => (store === "ebay" ? bubbleEbayTiles(d, country, path) : bubbleTiles(d, country, path)))}
        onEvent={(k, v) => trackEvent("bubble", { k, v: `${v}:${db1.id}` })}
        onPick={() => db1Click(true, store === "tcgplayer")}
      />
    );
  }
  if (mode === "bubble") {
    if (!bubblePathAllowed(path) || !view) return null;
    return (
      <DealsBubble
        key={path}
        site="rc"
        siteName="RiftCompare"
        what="sealed Riftbound"
        converted={country !== "US"}
        allHref={impactUrl(TCG_SEARCH, "rc-bubble-tcg_all")}
        view={view}
        load={() => loadPicks(country).then((d) => bubbleTiles(d, country, path))}
        onEvent={(k, v) => trackEvent("bubble", { k, v })}
        onPick={() => pb1Click(true, true)}
      />
    );
  }
  return <RiftKit country={country} />;
}

function RiftKit({ country }: { country: string }) {
  const cfg: KitConfig = {
    on: SITE_TAKEOVER_ON,
    quiet: CORE_QUIET,
    // TCGplayer only 19-20 Dec 2026 (owner, 18 Dec: "the pop-up ads should be more focused around TCG player"); 50/50 again from
    // 20 Dec (owner's card), RIFT_STORES above. The 16-18 Dec split here: TCGplayer tiles clicked by 20 of 570 browsers shown, eBay by
    // 7 of 513, paid clickers per arm level (17 vs 21); network takeover tags 12-18 Dec TCGplayer A$191.56, eBay A$29.98.
    stores: RIFT_STORES,
    holdout: TAKEOVER_HOLDOUT,
    siteName: "RiftCompare",
    what: "Riftbound",
    converted: country !== "US",
    allHref: (s) =>
      s === "ebay"
        ? ebaySearchUrl(country, "Riftbound", `takeover_${country.toLowerCase()}`)
        : impactUrl(TCG_SEARCH, "rc-takeover-tcg_all"),
    // One Premium covers RiftCompare and every sister site (owner, 2026-12-17); the surface rides into checkout and Stripe.
    premium: { href: "/premium", onClick: () => firePremiumClickBeacon(POPUP_UPSELL_SURFACE) },
  };
  return <TakeoverKit cfg={cfg} load={(s, path) => loadPicks(country).then((d) => riftTakeoverTiles(d, s, country, path))} />;
}

/** Never for Premium members (owner, 2026-12-13). */
export function SiteTakeover() {
  return (
    <NoPopupsForPremium>
      <RiftTakeover />
    </NoPopupsForPremium>
  );
}
