"use client";

import { StoreVote } from "./StoreVote";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { sendCardView } from "@/lib/card-views";
import { CardTileData } from "./CardTile";
import { CardImage } from "./CardImage";
import { DomainBadge, RarityBadge, VariantBadge, OvernumberedBadge, PromoBadge, SignatureBadge, CrystalRoseBadge } from "./Badge";
import { PriceWatchButton } from "./PriceWatchButton";
import { BanNotice } from "./BanNotice";
import { isFallbackRetailer, displayRarity, isUltimate, isOvernumbered, isSignature, isCrystalRose, normaliseCondition, CONDITIONS, cardmarketRetailerFor, hasNoRetailChannel, isPreorderSetCode } from "@/lib/constants";
import { COUNTRIES, INTL_ENABLED } from "@/lib/country";
import { quickOffer } from "@/lib/quick-offer";
import { loadQuickPrices } from "@/lib/quick-prices";
import { cardApi, cardFetch, warmCard } from "@/lib/quick-card-request";
import { QuickOfferBox } from "./QuickOfferBox";
import { tcgReferenceRows } from "@/lib/tcg-reference";
import { TcgMarketPrice } from "./TcgMarketPrice";
import { CardmarketPrice } from "./CardmarketPrice";
import { cardHref } from "@/lib/card-url";
import { qv0Seen, qv0Skips } from "@/lib/qv-holdout";
import { useRouter } from "next/navigation";
import { QUANTITY_CAP } from "@/lib/collection-cost";
import { cardDisplayName, cardSearchName } from "@/lib/card-name";
import { effectiveShippingCents, shippingPolicyUrl } from "@/lib/retailers";
import { bestTreatment } from "@/lib/best-price";
import { BestPriceTag, BestPriceNote } from "./BestPriceTag";
import { FETCH_PINNED, affiliateUrl, ebayLabel, ebaySearchUrl as buildEbaySearchUrl, isPaidLink, riftboundEbayQuery } from "@/lib/affiliate";
import { F1FoldRows } from "./F1Fold";
import { OutboundLink } from "./OutboundLink";
import { CartAddButton } from "@/components/cart/CartAddButton";
import type { FetchRows } from "@/lib/fetchtcg";
import { StoreCodeChip } from "./StoreCodeChip";
import { FeaturedListingBox } from "./FeaturedListingBox";
import { featuredListingFor } from "@/lib/featured-listings";
import { ReportPriceButton } from "./ReportPriceButton";
import { EbayAdCarouselLive, type AdListing } from "./EbayAdCarouselLive";
import { EbayTabs, type EbayTab } from "./EbayTabs";
import { EbayGradedLive, type GradedRow } from "./EbayGradedLive";
import { AffiliateDisclosure, PaidLinkTag } from "./AffiliateDisclosure";
import { AmazonAccessories } from "./AmazonAccessories";
import { formatMoney, timeAgo } from "@/lib/format";
import { buyButtonClass, buyButtonLabel } from "./CardMarketSection";
import { useCountry } from "./CountryProvider";
import { PriceChart } from "./PriceChart";
import type { PricePoint } from "@/lib/price-history";
import { lastKnownLabel, lastKnownPrice, lastKnownTitle, type LastKnownPrice } from "@/lib/last-known-price";
import { hasAnyMarketPrice, pinMarketplaces } from "@/lib/market-rows";
import { nativeUsdCents, nativeUsdShip } from "@/lib/native-price";
import { ShareButton } from "@/components/ShareButton";
import { Dialog } from "./ui/Dialog";
import { Spinner } from "./ui/Skeleton";
import { pushRecentCard } from "@/lib/recently-viewed";
import { cardImageSrc } from "@/lib/card-image-url";
import { PriceDropAlertCta } from "./PriceDropAlertCta";
import { FreeLimitPanel } from "./FreeLimitPanel";
import { FREE_LIMIT_STATUS, parseFreeLimit, type FreeLimitBody } from "@/lib/free-limits";
import { visitStep } from "@/lib/visit-signals";

interface RetailerPrice {
  id: string;
  retailer: string;
  retailerName: string;
  priceCents: number;
  shippingCents: number | null;
  condition: string | null;
  url: string;
  inStock: boolean;
  country: string;
  isFoil: boolean;
  lastSeen?: string;
}

const Ctx = createContext<{ open: (card: CardTileData) => void }>({ open: () => {} });
export const useQuickView = () => useContext(Ctx);

// `providers` comes from the root layout's enabledProviders(), which reads env
// only (no cookies), so passing it down keeps the layout static.
export function QuickViewProvider({
  children,
  providers = [],
}: {
  children: React.ReactNode;
  providers?: ("google" | "discord")[];
}) {
  const [card, setCard] = useState<CardTileData | null>(null);
  // A plain link's card while its data is on the way: the pop-up opens on the click with what the link itself shows.
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const waitingRef = useRef<Waiting | null>(null);
  const wait = useCallback((w: Waiting | null) => {
    waitingRef.current = w;
    setWaiting(w);
  }, []);
  const pushedRef = useRef(false);
  const openedAtRef = useRef(0);
  // The last card shown, kept around through a close so the panel still has
  // something to render WHILE Dialog's exit transition plays — `card` itself
  // goes null the instant close() runs, but the fade-out needs a frame or two
  // of real content behind it, not a blank panel.
  const lastCardRef = useRef<CardTileData | null>(null);
  if (card) lastCardRef.current = card;
  const displayCard = card ?? lastCardRef.current;

  // Open the modal AND give it a shareable address: the URL bar becomes /card/slug
  // (via history, no navigation = no slow page load), so users can copy/share it,
  // the browser Back button closes the modal, and visiting that URL directly still
  // renders the full card page.
  const router = useRouter();
  const open = useCallback((c: CardTileData) => {
    openedAtRef.current = performance.now();
    // qv0 (lib/qv-holdout-boot.ts, 29 Dec 2026 to 12 Jan 2027): the visit's first tap is counted in both arms; the "off" arm goes to
    // the card's own page instead of the pop-up.
    qv0Seen();
    if (qv0Skips()) {
      router.push(cardHref(c));
      return;
    }
    wait(null);
    setCard(c);
    const url = cardHref(c);
    if (typeof window !== "undefined" && window.location.pathname !== url) {
      window.history.pushState({ quickView: true }, "", url);
      pushedRef.current = true;
    }
    // Fired from every CardTile on the site, so this is a genuinely high-volume
    // event by design — it's the main engagement signal for "which cards do
    // people actually stop to look at", distinct from search/view counts
    // (which mix quickview opens with full page loads and API traffic).
    trackEvent("quickview_open", { card: c.slug ?? c.id });
    visitStep("qv");
    // The other writer of the recently-viewed rail — see CardViewBeacon for
    // the card page's own call and why imageSrc must go through the helper.
    pushRecentCard({
      id: c.id,
      slug: c.slug,
      name: c.name,
      setCode: c.setCode,
      collectorNumber: c.collectorNumber,
      imageSrc: cardImageSrc(c),
    });
  }, [router, wait]);

  const close = useCallback(() => {
    wait(null);
    setCard(null);
    if (pushedRef.current) {
      pushedRef.current = false;
      window.history.back(); // restore the previous URL
    }
  }, [wait]);

  // Owner, 2026-11-17: the quick view opens from EVERY card link, not only the tiles that wrap CardQuickLink. A plain /card/<slug>
  // link is caught in the capture phase (before Next's Link would navigate), its default is stopped, and once the click has been
  // handled everywhere: if nothing called open() meanwhile (a tile's own handler does), the pop-up opens at once with the link's own
  // name and picture (2026-12-25: it used to stay shut until the server answered), the card is read from /api/card/<slug> and drawn;
  // if that read fails the browser goes to the card's page as it always did.
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const t = e.target as Element | null;
      if (!t?.closest || t.closest("button")) return;
      const a = t.closest("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download") || a.closest("[role=dialog]")) return;
      const href = a.getAttribute("href") ?? "";
      const m = /^\/card\/([^/?#]+)\/?$/.exec(href);
      if (!m || window.location.pathname.replace(/\/$/, "") === href.replace(/\/$/, "")) return;
      // qv0 "off": count the tap, then let the link navigate to the card's page as it would without a quick view.
      if (qv0Skips()) return void qv0Seen();
      e.preventDefault();
      const at = performance.now();
      setTimeout(() => {
        if (openedAtRef.current >= at) return; // the link's own handler opened it
        const w = waitingFor(a, href);
        wait(w);
        warmCard(m[1]);
        cardFetch(cardApi(m[1]))
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error("card"))))
          .then((d: CardTileData) => {
            if (!d?.id) throw new Error("card");
            // Closed, or another card opened, while it was on the way.
            if (waitingRef.current === w) open(d);
          })
          .catch(() => waitingRef.current === w && window.location.assign(href));
      }, 0);
    };
    // A mouse that rests on a card link asks for its prices, so most pop-ups open with them (as on DexCompare and MTG Compare).
    let rest: ReturnType<typeof setTimeout> | undefined;
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(rest);
      const href = (e.target as Element | null)?.closest?.("a[href^='/card/']")?.getAttribute("href") ?? "";
      const m = /^\/card\/([^/?#]+)\/?$/.exec(href);
      if (m && !qv0Skips()) rest = setTimeout(() => warmCard(m[1]), REST_MS);
    };
    document.addEventListener("click", onDocClick, true);
    document.addEventListener("pointerover", onOver, { passive: true });
    return () => {
      clearTimeout(rest);
      document.removeEventListener("click", onDocClick, true);
      document.removeEventListener("pointerover", onOver);
    };
  }, [open, wait]);

  // Back/forward button: just close the modal (the URL has already changed).
  useEffect(() => {
    const onPop = () => {
      pushedRef.current = false;
      wait(null);
      setCard(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [wait]);

  return (
    <Ctx.Provider value={{ open }}>
      {children}
      <Dialog open={!!card || !!waiting} onClose={close} size="3xl" z="overlay" labelledBy="quickview-title">
        {/* Keyed by card so switching cards remounts the modal (resets
            collection state, prices and chart instead of leaking them across
            cards) — displayCard, not card, so the key stays stable through
            the close animation instead of unmounting mid-fade. */}
        {!card && waiting && <QuickViewWaiting waiting={waiting} onClose={close} />}
        {displayCard && !(waiting && !card) && <QuickViewModal key={displayCard.id} card={displayCard} onClose={close} providers={providers} />}
      </Dialog>
    </Ctx.Provider>
  );
}

/** How long a mouse rests on a card link before its prices are asked for: a pointer crossing the grid asks for nothing. */
const REST_MS = 70;

interface Waiting {
  href: string;
  name: string;
  img: string | null;
}

/** What a plain card link shows: its picture and its name (the picture's description, or a short text). */
function waitingFor(a: HTMLAnchorElement, href: string): Waiting {
  const img = a.querySelector("img");
  const text = (a.textContent ?? "").replace(/\s+/g, " ").trim();
  return { href, name: img?.alt.split(" — ")[0] || (text.length <= 80 ? text : ""), img: img?.currentSrc || img?.src || null };
}

/** The pop-up in the moment before a plain link's card has loaded: the same shell, so nothing moves when the card arrives. */
function QuickViewWaiting({ waiting, onClose }: { waiting: Waiting; onClose: () => void }) {
  return (
    <div className="h-[88vh] overflow-hidden rounded-2xl border border-ink-700 bg-ink-900 shadow-2xl">
      <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-20 tap-icon  rounded-full bg-ink-950/80 text-slate-300 hover:text-white">
        ✕
      </button>
      <div className="grid max-h-[88vh] content-start gap-0 overflow-y-auto sm:grid-cols-[260px_1fr]">
        <div className="bg-ink-950/40 p-3 pr-14 max-sm:flex max-sm:items-center max-sm:gap-3 sm:p-4">
          <div className="aspect-[5/7] w-20 shrink-0 overflow-hidden rounded-xl bg-ink-800 sm:mx-auto sm:w-full">
            {/* eslint-disable-next-line @next/next/no-img-element -- the picture the link already shows, from the browser's own cache */}
            {waiting.img && <img src={waiting.img} alt="" aria-hidden="true" className="h-full w-full object-cover" />}
          </div>
          <a href={waiting.href} className="btn-primary flex min-h-11 w-full justify-center text-sm max-sm:min-w-0 max-sm:flex-1 max-sm:text-center sm:mt-3">
            See full page: price history and details →
          </a>
        </div>
        <div className="flex min-w-0 flex-col p-4 max-sm:pt-1 sm:p-5">
          <h2 id="quickview-title" className="break-words pr-10 text-lg font-extrabold text-white sm:text-xl">{waiting.name || "Card prices"}</h2>
          <p role="status" className="mt-4 flex items-center gap-2 text-sm text-slate-400">
            <Spinner /> Loading prices…
          </p>
        </div>
      </div>
    </div>
  );
}

function QuickViewModal({
  card,
  onClose,
  providers,
}: {
  card: CardTileData;
  onClose: () => void;
  providers: ("google" | "discord")[];
}) {
  const [prices, setPrices] = useState<RetailerPrice[] | null>(null);
  // A failed price request (HTTP error, bad body, timeout, network) is its own state, never "nothing in stock"
  // (lib/quick-prices.ts). `attempt` bumps on Retry.
  const [priceError, setPriceError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [adListings, setAdListings] = useState<AdListing[]>([]);
  const [graded, setGraded] = useState<GradedRow[]>([]);
  const [ebayCheckedAt, setEbayCheckedAt] = useState<string | null>(null);
  const [history, setHistory] = useState<PricePoint[] | null>(null);
  const [marketHistory, setMarketHistory] = useState<PricePoint[]>([]);
  // The history series' newest recorded day for the market it was fetched for
  // (the history route's `lastKnown`), so a late response for another market is
  // never shown under this one. Display-only: see lib/last-known-price.ts.
  const [fetchRows, setFetchRows] = useState<FetchRows | null>(null);
  const [recorded, setRecorded] = useState<{ country: string; price: LastKnownPrice | null } | null>(null);
  const [coll, setColl] = useState<"idle" | "saving" | "added" | "full" | "signin" | "error">("idle");
  const [collFoil, setCollFoil] = useState(false);
  // The free portfolio limit, when "Add to collection" hit it (lib/free-limits.ts).
  const [collLimit, setCollLimit] = useState<FreeLimitBody | null>(null);
  // Which eBay tab the visitor has picked, null until they pick one. Controlled
  // for the same reason EbayCardPanelLive is — see that file's header: `graded`
  // arrives from a fetch, so the uncontrolled default would already have seeded
  // itself from the only tab that existed at first render (Listings), and a
  // chase card whose only live copies in this market are slabs would open on
  // the generic "search eBay" CTA as if we had found nothing.
  const [ebayTab, setEbayTab] = useState<string | null>(null);
  const href = cardHref(card);
  const { country, currency, fmt, price } = useCountry();
  const lowest = price(card);

  async function addToCollection() {
    setColl("saving");
    try {
      const res = await fetch("/api/collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId: card.id, isFoil: collFoil }),
      });
      if (res.status === 401) return setColl("signin");
      // A new card on a free account at its portfolio limit: nothing was
      // added, and the upgrade panel shows under this button.
      if (res.status === FREE_LIMIT_STATUS) {
        const limit = parseFreeLimit(await res.json().catch(() => null));
        if (limit) {
          trackEvent("free_limit_hit", { kind: "portfolio", card_id: card.id });
          setCollLimit(limit);
          return setColl("idle");
        }
      }
      // Already at the per-row cap: nothing was added, so don't say it was.
      if (res.status === 409 && (await res.json().catch(() => null))?.full) return setColl("full");
      if (!res.ok) return setColl("error");
      setColl("added");
      trackEvent("collection_add", { card_id: card.id, is_foil: collFoil });
    } catch {
      setColl("error");
    }
  }

  // Record the view (popularity signal) — fire-and-forget, once per card per
  // day in this browser (lib/card-views.ts): re-opening the same card, or
  // opening it from a search pick that already counted, does not count again.
  // The modal is keyed by card id, so this runs once per card.
  useEffect(() => {
    sendCardView(card.slug ?? card.id, "view", card.id);
  }, [card.id, card.slug]);

  // The listings. With intl on, /api/card returns every market and the rows are filtered by country below, so a market
  // switch re-filters instead of re-fetching; with intl off the server answers for the visitor's own market, so the
  // market is part of the request's identity. A failure is shown as a failure with a retry (never as "nothing in
  // stock"), a hung request is cut after 12 s, and a superseded request is aborted and ignored.
  const priceMarket = INTL_ENABLED ? "" : country;
  useEffect(() => {
    const controller = new AbortController();
    const ref = card.slug ?? card.id;
    setPriceError(false);
    setPrices(null);
    loadQuickPrices<RetailerPrice, AdListing, GradedRow>(cardApi(ref), { signal: controller.signal, fetchImpl: cardFetch }).then((res) => {
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setPriceError(true);
        return;
      }
      const d = res.data;
      setPrices(d.retailerPrices);
      setAdListings(d.ebayAdListings);
      setGraded(d.ebayGradedListings);
      setEbayCheckedAt(d.ebayCheckedAt);
      setFetchRows(d.fetchRows);
    });
    return () => controller.abort();
  }, [card.id, card.slug, attempt, priceMarket]);

  useEffect(() => {
    let alive = true;
    const ref = card.slug ?? card.id;
    // A different card (or market) is a different tab question; the previous
    // card's pick must not carry over.
    setEbayTab(null);
    // Region-specific price history (its own currency), keyed by URL for clean caching.
    fetch(`/api/card/${ref}/history?country=${country}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        setHistory(d.points ?? []);
        setMarketHistory(Array.isArray(d.market) ? d.market : []);
        const lk = d.lastKnown;
        setRecorded({
          country,
          price: lk && typeof lk.cents === "number" && typeof lk.day === "string" ? { cents: lk.cents, day: lk.day } : null,
        });
      })
      .catch(() => { if (alive) { setHistory([]); setMarketHistory([]); } });
    return () => {
      alive = false;
    };
  }, [card.id, card.slug, country]);

  // Rank by ITEM price — the cheapest card price is the "lowest price". Known postage
  // (eBay) is shown for transparency but must not change which listing is cheapest;
  // it only breaks ties. Unknown postage shows "at checkout" (never fabricated).
  const countryRows = (prices ?? []).filter((p) => p.inStock && p.country === country);
  // Converted reference prices (TCGplayer-UK/AU/SG, Cardmarket) are never shown as a
  // buyable "store" here, even when they're the only source for this market — they
  // aren't real local retailers, so presenting them as one is misleading (mirrors
  // lib/market-rows.ts's computeMarket, which the full card page uses).
  const inStock = countryRows
    .filter((p) => !isFallbackRetailer(p.retailer))
    .map((p) => {
      const ship = effectiveShippingCents(p.shippingCents); // number | null (null = unknown)
      // The card's own path as `loc` (2026-09-26, "Pushing eBay clicks" in
      // DECISIONS.md): without it affiliateUrl fell back to SITE_URL, so every
      // paid click from this popup's rows reached EPN's customid (and
      // TCGplayer's sharedid) as "-home" while the card page's identical rows
      // said "-card". Built once per row, like the card page's
      // MarketRow.buyHref, so the Paid-link tag and the button can never test
      // two different URLs.
      return { ...p, ship, delivered: p.priceCents + (ship ?? 0), buyHref: affiliateUrl(p.url, p.retailer, href), usd: nativeUsdCents(p, prices ?? []), usdShip: nativeUsdShip(p, ship) };
    })
    .sort((a, b) => a.priceCents - b.priceCents || a.delivered - b.delivered);

  // Fetch TCG (AU only), a paid row (Ad tag) under the pinned eBay and TCGplayer rows, exactly as on the card page (CardMarketSection); the full page lists it
  // even when no other store has stock, so this popup must too (owner, 2026-11-16: Defy in Australia said "nothing in
  // stock" beside a page that showed Fetch).
  const fetchHere = country === "AU" && fetchRows ? fetchRows.rows : [];
  // The headline's offer: the lowest item price among the same rows the comparison lists, Fetch included in Australia
  // (lib/quick-offer.ts), linked through the same affiliate URL as its own row.
  const offer = priceError ? null : quickOffer(inStock, fetchHere, (u) => affiliateUrl(u, "fetchtcg", href));
  const fetchLis = fetchHere.map((r) => { const fhref = affiliateUrl(r.url, "fetchtcg", href); return (
                    <li key={`fetchtcg-${r.finish}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 md:flex-nowrap">
                      <div className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-1.5"><span className="min-w-0 truncate text-sm font-semibold text-white">Fetch TCG</span><span className="chip shrink-0 bg-ink-800 text-[9px] text-slate-400">Ad</span></span>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                          {r.finish === "Foil" && <span className="font-semibold text-gold">✦ Foil</span>}
                          <span>{normaliseCondition(r.condition) ? CONDITIONS[normaliseCondition(r.condition)!].label : r.condition}</span>
                          <span className="text-up">● In stock</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold text-white">{fmt(r.priceCents)}</div>
                        <div className="text-[10px] text-slate-500">+ postage</div>
                      </div>
                      <div className="order-last flex w-full basis-full items-stretch gap-2 md:order-none md:w-auto md:basis-auto">
                        <CartAddButton
                          href={fhref}
                          productUrl={r.url}
                          storeName="Fetch TCG"
                          title={cardDisplayName(card.name, card)}
                          detail={[r.condition, r.finish === "Foil" ? "Foil" : null].filter(Boolean).join(" · ") || null}
                          priceCents={r.priceCents}
                          currency="AUD"
                          image={cardImageSrc(card)}
                          className="text-slate-300"
                        />
                        <OutboundLink
                          href={fhref}
                          retailer="fetchtcg"
                          country={country}
                          cardId={card.id}
                          cardName={cardDisplayName(card.name, card)}
                          price={r.priceCents / 100}
                          pageType="card_detail"
                          inStock
                          variant={r.finish === "Foil" ? "foil" : "nonfoil"}
                          condition={r.condition}
                          surface="modal"
                          className="btn-buy flex-1 justify-center px-3 py-1.5 text-xs md:flex-none"
                        >
                          View on Fetch TCG →
                        </OutboundLink>
                      </div>
                    </li>
                  ); });

  // One entry per STORE for the report picker — in-stock and out-of-stock alike,
  // since "you list it as available and it isn't" is one of the issue types and
  // those are precisely the rows it applies to. Deduped by retailer: a store can
  // hold several rows (condition and foil are part of RetailerPrice's key) and
  // the picker asks which STORE is wrong, not which row.
  const reportable = (() => {
    const byRetailer = new Map<string, { listingId: string; retailer: string; retailerName: string }>();
    // NOT countryRows — that one is filtered to in-stock rows for the buy list.
    const all = (prices ?? []).filter((r) => r.country === country && !isFallbackRetailer(r.retailer));
    for (const p of all) {
      if (!byRetailer.has(p.retailer)) {
        byRetailer.set(p.retailer, { listingId: p.id, retailer: p.retailer, retailerName: p.retailerName });
      }
    }
    return [...byRetailer.values()];
  })();

  // TCGPLAYER REFERENCE PRICE. Asked for directly: the popup is where most
  // visitors actually compare prices, and it was the one surface carrying no
  // TCGplayer figure at all — the full card page has had this block for months.
  //
  // NOT a comparison row, and that distinction is a standing product rule rather
  // than a styling choice (constants.ts, "THE RULE"): TCGplayer's AU/UK/SG/CA
  // prices are its USD market price through an FX rate, so they must never sit in
  // the list above where they could undercut the real local stores this site
  // exists to compare. `inStock` still filters them out, untouched. This is the
  // labelled reference block, below the comparison, exactly as on the page.
  //
  // The selection rule is shared with CardMarketSection (lib/tcg-reference.ts)
  // instead of copied — see that file's header for the bug a second copy caused.
  // Costs no request: the USD row is already in the /api/card response the modal
  // fetches for the comparison list.
  const tcgRef = (() => {
    const ref = tcgReferenceRows(prices ?? [], country);
    if (!ref) return null;
    const src = ref.std ?? ref.foil;
    if (!src) return null;
    return {
      usdCents: ref.std?.priceCents ?? null,
      usdCentsFoil: ref.foil?.priceCents ?? null,
      // Raw url here, unlike the card page's pre-wrapped buyHref — same call the
      // comparison rows' buy buttons make.
      href: affiliateUrl(src.url, src.retailer),
      productUrl: src.url,
    };
  })();

  // CARDMARKET REFERENCE PRICE, UK/EU only. Same reasoning as the TCGplayer block
  // above and the same shape, added for the same reason: "I'd use the app to check
  // faster on CardMarket prices" (user, 2026-09-19) — and the popup IS the fast
  // path, the surface a browse-page visitor compares on without ever loading a
  // card page. It carried a TCGplayer figure and no Cardmarket one, which for a
  // European visitor is the less useful of the two.
  //
  // Which retailer key belongs to which market comes from constants.ts rather
  // than being inlined here; see cardmarketRetailerFor's own comment for the
  // duplication bug that rule exists to prevent.
  //
  // Unlike TCGplayer there is no "already shown natively" suppression to do:
  // Cardmarket is always a fallback retailer, so it is never a row in the list
  // above. Costs no request — the row is already in the /api/card response.
  const cardmarketRef = (() => {
    const retailer = cardmarketRetailerFor(country);
    if (!retailer) return null;
    const row = (prices ?? []).find((p) => p.retailer === retailer && p.country === country);
    if (!row) return null;
    return { priceCents: row.priceCents, href: affiliateUrl(row.url, row.retailer), isEu: country === "EU" };
  })();

  // eBay quota fallback — mirrors the full card page (src/app/card/[id]/page.tsx).
  // Whenever this market has no live eBay row for the card, offer an
  // affiliate-tagged eBay search — a thin market must never be a dead end.
  // (Domain/label come from lib/affiliate.ts, not a local copy — this map
  // used to lack a CA entry, silently dropping the fallback for CA visitors
  // specifically.)
  const ebayMkt = { label: ebayLabel(country) };
  const gradedHere = graded.filter((g) => g.country === country);
  // The same filter EbayAdCarouselLive applies before falling back to the
  // generic CTA — "the Listings tab has nothing of its own in this market".
  const adListingsHere = adListings.some((l) => l.country === country);
  const hasEbay = (prices ?? []).some((p) => p.retailer.startsWith("ebay") && p.inStock && p.country === country);
  // PRE-RELEASE CARDS (2026-09-26, "Pushing eBay clicks" in DECISIONS.md) —
  // spoiler traffic for an unreleased set opens this popup on cards no store
  // can sell yet. Every eBay path below then searches the plain card name, the
  // same query the card page uses: eBay ANDs every keyword, so our printing
  // words (Showcase, Overnumbered…) would otherwise have to appear in a
  // pre-order seller's title too. And the copy says nothing ships before
  // release, never "Buy … on eBay". riftboundEbayQuery puts "Riftbound" in
  // exactly once.
  const preRelease = isPreorderSetCode(card.setCode);
  const ebayCardQuery = preRelease ? card.name : cardSearchName(card.name, card);
  const ebaySearchUrl =
    prices !== null && !hasEbay
      ? buildEbaySearchUrl(country, riftboundEbayQuery(ebayCardQuery), "quickview")
      : null;

  return (
    <div className="max-h-[88vh] overflow-hidden rounded-2xl border border-ink-700 bg-ink-900 shadow-2xl">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 z-20 tap-icon  rounded-full bg-ink-950/80 text-slate-300 hover:text-white"
        >
          ✕
        </button>

        <div className="grid max-h-[88vh] gap-0 overflow-y-auto sm:grid-cols-[260px_1fr]">
          {/* Card image — shows instantly from the tile data. Capped on phones so the
              price comparison sits closer to the top (less scrolling on mobile). */}
          {/* Phones (2026-12-22): a thumbnail with the full-page button beside it, so the price rows start on the first screen. */}
          <div className="bg-ink-950/40 p-3 pr-14 max-sm:flex max-sm:items-center max-sm:gap-3 sm:p-4">
            <CardImage card={card} full sizes="(max-width: 640px) 80px, 320px" className="aspect-[5/7] w-20 shrink-0 sm:mx-auto sm:w-full" />
            {/* Plain anchor = a real navigation to the full page (the URL is already
                /card/slug via history, so this loads the full server-rendered page). */}
            <a href={href} data-quickview-fullpage className="btn-primary flex min-h-11 w-full justify-center text-sm max-sm:min-w-0 max-sm:flex-1 max-sm:text-center sm:mt-3">
              See full page: price history and details →
            </a>
          </div>

          {/* Details + live prices */}
          <div className="flex min-w-0 flex-col p-4 max-sm:pt-1 sm:p-5">
            <div className="flex flex-wrap items-center gap-1.5">
              <DomainBadge domain={card.domain} />
              <RarityBadge rarity={displayRarity(card)} />
              <span className="chip bg-ink-800 text-slate-300">{card.type}</span>
              <VariantBadge variant={card.variant} />
              <SignatureBadge show={isSignature(card.collectorNumber)} />
              <OvernumberedBadge show={isOvernumbered(card.collectorNumber) && !isUltimate(card.setCode, card.collectorNumber)} />
              <CrystalRoseBadge show={isCrystalRose(card.setCode, card.collectorNumber)} />
              <PromoBadge show={card.isPromo} />
            </div>
            {/* The title WRAPS and never ellipsises (2026-09-23; was `truncate`):
                the part that was cut is the printing qualifier — "(Showcase,
                Signature)" read "Showcas…" even at 1440 — and that is the only
                thing telling the Ahri printings apart. The row wraps too: the
                11rem basis lets the labelled Watch button drop under the title
                in the 640–767 band, where the details column is only ~346px
                (the modal goes side by side at sm), instead of squeezing the
                title to ~150px. Below sm the button is a 48px heart square.
                limitInline: at the free watchlist limit the upgrade panel
                wraps onto its own line here, inside the dialog, rather than
                as a popover the dialog's own layer would cover. */}
            <div className="mt-2 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
              <div className="min-w-0 flex-1 basis-44">
                <h2 id="quickview-title" className="break-words text-lg font-extrabold text-white sm:text-xl">{cardDisplayName(card.name, card)}</h2>
                <p className="font-mono text-xs text-slate-500">{card.setName} ({card.setCode}) · {card.collectorNumber}</p>
                <BanNotice name={card.name} compact />
              </div>
              <div className="flex shrink-0 items-start gap-2">
                <PriceWatchButton cardId={card.id} variant="responsive" limitInline />
                <ShareButton responsive name={cardDisplayName(card.name, card)} prices={inStock} path={href} medium="card" />
              </div>
            </div>

            {/* LAST KNOWN PRICE (2026-10-18, lib/last-known-price.ts): where this
                box would read "—", once the listings have loaded and show no
                market with the card in stock (and the tile's own per-market
                columns agree, so a failed listings fetch can never pass for
                "nothing in stock"), the history's newest recorded day for this
                market. Muted, never the accent, labelled in words. */}
            {(() => {
              if (priceError) return (
                <div role="alert" className="mt-3 rounded-lg bg-ink-950/50 p-3 text-sm text-slate-300">
                  <p>Couldn’t load store prices just now.</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className="btn-ghost min-h-11 text-sm" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
                    <a href={href} data-quickview-fullpage className="btn-ghost min-h-11 text-sm">Open the full card page →</a>
                  </div>
                </div>
              );
              if (offer) return <QuickOfferBox offer={offer} fmt={fmt} />;
              const known =
                lowest == null && !hasAnyMarketPrice(card) && prices != null && recorded?.country === country
                  ? lastKnownPrice({ slotIsEmpty: true, rows: prices, recorded: recorded.price })
                  : null;
              return known ? (
                <div className="mt-3 rounded-lg bg-ink-950/50 p-3" title={lastKnownTitle(known.day)}>
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">No live price</div>
                  <div className="text-2xl font-extrabold text-slate-400">{fmt(known.cents)}</div>
                  <div className="text-[11px] text-slate-500">{lastKnownLabel(known.day)}</div>
                </div>
              ) : (
                <div className="mt-3 rounded-lg bg-ink-950/50 p-3">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">Cheapest price</div>
                  <div className="text-2xl font-extrabold text-accent">
                    {lowest != null ? fmt(lowest) : "—"}
                  </div>
                </div>
              );
            })()}

            {/* The price comparison comes right after the price, before the eBay listings, the alert and the collection buttons
                (CSS order; phones 2026-12-22, every width since 2026-12-23: a laptop's first screen had no shop button either). With "View deal" gone, the first screen of the
                panel had no whole shop button on a phone. */}
            <div className="order-2">
            {/* The card page's featured listing, here too (owner, 2026-10-19;
                lib/featured-listings.ts). Labelled and above the comparison. */}
            {(() => {
              const featured = featuredListingFor(card.slug);
              return featured ? <FeaturedListingBox listing={featured} className="mt-3" pageType="quickview" /> : null;
            })()}

            {/* Always-present eBay buy-path — the widest singles inventory in every
                market and our commission source; sits above the local comparison.
                Real live listings (image/price/free-shipping) when we have cached
                ones for this market, falling back to the generic search CTA
                otherwise (same behaviour as the full card page's carousel). */}
            {/* Tabs appear only for what this card actually has in this market,
                so an ordinary card shows exactly the compact carousel it always
                did with no tab chrome (EbayTabs hides the tablist for one tab).
                Chase cards gain a Graded tab.

                marketCents is derived here from the card's own price column
                rather than sent by the API: `price(card)` is already the
                visitor-market figure the modal displays above, so deriving it
                guarantees the "× raw" multiple cites the same number the user
                is looking at. */}
            <EbayTabs
              className="mt-3"
              label={`eBay listings for ${card.name}`}
              active={ebayTab ?? (!adListingsHere && gradedHere.length > 0 ? "graded" : "listings")}
              onActiveChange={setEbayTab}
              tabs={[
                {
                  key: "listings",
                  label: "Listings",
                  // pageType "quickview" and its own EPN source (2026-09-26):
                  // the fallback CTA used to report as the site-wide
                  // "card-cta", and "quickview" alone is already the no-listing
                  // search further down.
                  content: (
                    <EbayAdCarouselLive
                      listings={adListings}
                      query={ebayCardQuery}
                      compact
                      bare
                      preRelease={preRelease}
                      source="quickview-panel"
                      pageType="quickview"
                    />
                  ),
                },
                ...(gradedHere.length > 0
                  ? [
                      {
                        key: "graded",
                        label: "Graded",
                        count: gradedHere.length,
                        content: (
                          <EbayGradedLive
                            listings={graded.map((g) => ({ ...g, marketCents: lowest ?? null }))}
                          />
                        ),
                      } satisfies EbayTab,
                    ]
                  : []),
              ]}
            />
            {/* One disclosure for the whole panel — every tab is affiliate-tagged
                and each inner component is rendered `bare` for that reason. */}
            <AffiliateDisclosure partner="ebay" tight />

            {/* The card page's one-click price-drop alert, compact (2026-09-25).
                Most card taps open this modal, not the card page, and on phones
                the heart above is an unlabelled icon that opens a second modal.
                Below the eBay tabs on purpose so the commission path keeps its
                place; ghost buttons only (see the collection row's comment).
                OAuth returns to the card page, where SignupWelcome completes
                the stashed watch. The heart stays. */}
            {/* `unpriced` mirrors the card page's rule (priceState.isEmpty &&
                !noRetailChannel): prices loaded, nothing in stock in this market,
                and not a never-at-retail printing that no store will ever list.
                `pending` holds the row's skeleton until the prices arrive, so it
                renders once, with the notice that will actually fire. */}
            {!priceError && <PriceDropAlertCta
              compact
              placement="quickview_alert"
              cardId={card.id}
              cardPath={href}
              providers={providers}
              unpriced={prices !== null && inStock.length === 0 && fetchHere.length === 0 && !hasNoRetailChannel(card.setCode)}
              preorder={isPreorderSetCode(card.setCode)}
              pending={prices === null}
            />}

            {/* Add to collection — track & value your whole collection in your profile */}
            <div className="mt-3 flex items-center gap-2">
              {coll === "signin" ? (
                <a rel="nofollow" href={`/login?next=${encodeURIComponent(cardHref(card))}&src=quickview`} className="btn-ghost flex-1 justify-center text-sm">Sign in to track your collection</a>
              ) : coll === "added" ? (
                <div className="flex flex-1 items-center justify-between rounded-lg border border-brand-500/30 bg-brand-500/10 px-3 py-2 text-sm">
                  <span className="font-semibold text-brand-300">✓ Added to your collection</span>
                  <button onClick={addToCollection} className="text-xs text-slate-300 hover:text-white">Add another +1</button>
                </div>
              ) : (
                <>
                  {/* btn-ghost, not btn-primary: the in-stock retailer buy buttons
                      above are the page's only primary (filled) CTA — this is a
                      secondary action and shouldn't compete with them visually. */}
                  <button onClick={addToCollection} disabled={coll === "saving" || coll === "full"} aria-busy={coll === "saving"} className="btn-ghost flex-1 justify-center gap-1.5 text-sm">
                    {coll === "saving" && <Spinner size="sm" />}
                    {coll === "saving" ? "Adding…" : coll === "error" ? "Try again" : coll === "full" ? `You already have ${QUANTITY_CAP}` : "＋ Add to collection"}
                  </button>
                  {/* The shared .btn base (2026-09-23) so the toggle gets the
                      same 44px / 48px-on-touch floor as the "Add to collection"
                      button beside it — it measured 65x36 next to a 48px one.
                      Its own px-3 and colour utilities still win over .btn;
                      aria-pressed says which state it is in. */}
                  <button
                    onClick={() => {
                      setCollFoil((f) => !f);
                      // The cap is per row, and foil is a different row.
                      if (coll === "full") setColl("idle");
                    }}
                    title="Mark as foil"
                    aria-pressed={collFoil}
                    className={`btn shrink-0 px-3 ${collFoil ? "bg-gold/20 text-gold ring-1 ring-gold/40" : "bg-ink-800 text-slate-400 hover:text-slate-200"}`}
                  >
                    ✦ Foil
                  </button>
                </>
              )}
            </div>
            {collLimit && (
              <FreeLimitPanel kind="portfolio" count={collLimit.count} onClose={() => setCollLimit(null)} className="mt-2" />
            )}

            </div>
            <div className="order-1 mt-2 sm:mt-4">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Price comparison</div>
              {priceError ? (
                <div className="py-4 text-sm text-slate-500">
                  <a href={href} data-quickview-fullpage className="btn-ghost min-h-11 text-sm">See every store on the full card page →</a>
                </div>
              ) : prices === null ? (
                <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
                  <Spinner size="sm" />
                  Loading live prices…
                </div>
              ) : inStock.length === 0 && fetchHere.length === 0 ? (
                <div className="py-4 text-sm text-slate-500">
                  <p>{tcgRef ? "No local store has it in stock right now." : "No in-stock listings right now."}</p>
                  {/* Never a dead end: a zero-stock modal still offers the
                      affiliate eBay search. An OutboundLink, like the fallback
                      further down (2026-09-26): as a bare <a> this was the one
                      eBay path in the modal that fired no buy_click, so the
                      clicks it earned were invisible to both analytics tools.
                      surface "ebay_fallback" and eBay blue (2026-09-26,
                      "Pushing eBay clicks"): the same placement as the card
                      page's no-eBay-row search, and the same colour as every
                      other eBay button (see buyButtonClass). pageType
                      "quickview", because surface "modal" was what told these
                      clicks apart from the card page's identical fallback. */}
                  {ebaySearchUrl && ebayMkt && (
                    <>
                      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <CartAddButton
                        href={ebaySearchUrl}
                        productUrl={ebaySearchUrl}
                        storeName={ebayMkt.label}
                        title={cardDisplayName(card.name, card)}
                        detail="Search results"
                        priceCents={0}
                        currency={COUNTRIES[country].currency}
                        image={cardImageSrc(card)}
                        className="text-slate-300"
                      />
                      <OutboundLink
                        href={ebaySearchUrl}
                        retailer="ebay_no_listing"
                        country={country}
                        cardId={card.id}
                        cardName={cardDisplayName(card.name, card)}
                        pageType="quickview"
                        surface="ebay_fallback"
                        className="btn-buy inline-flex text-xs"
                      >
                        Search {ebayMkt.label} →
                      </OutboundLink>
                      </div>
                      <AffiliateDisclosure partner="ebay" tight />
                    </>
                  )}
                </div>
              ) : (
                <ul className="divide-y divide-ink-800">
                  {/* eBay and TCGplayer first, the cheaper on top (pinMarketplaces, owner 2026-10-27); `i`
                      stays the PRICE rank, so "Cheapest" stays on the cheapest. f1 (lib/fold-test.ts): the pinned
                      rows and the first store after them always show; the rest folds in the test's "fold" arm. */}
                  {(() => {
                  const qvList = (() => {
                    const pin = pinMarketplaces(inStock);
                    const lead = (pin.tcgFirst ? [pin.tcgplayer, pin.ebay] : [pin.ebay, pin.tcgplayer]).filter((p): p is (typeof inStock)[number] => p != null);
                    // Fetch TCG pays us now (owner, 2026-12-14): its AU rows close the pinned block, under eBay and TCGplayer, as on the card page.
                    // Unpinned since 2026-12-16 (FETCH_PINNED false, owner: not until it earns): each Fetch row goes before the first store that costs more.
                    if (!FETCH_PINNED) {
                      const rowsOut: ({ p: (typeof inStock)[number]; pinned: boolean } | { fetch: number })[] = lead.map((p) => ({ p, pinned: true }));
                      const placed = new Set<number>();
                      for (const p of pin.rest) {
                        fetchHere.forEach((f, k) => { if (!placed.has(k) && p.priceCents > f.priceCents) { placed.add(k); rowsOut.push({ fetch: k }); } });
                        rowsOut.push({ p, pinned: false });
                      }
                      fetchHere.forEach((_, k) => { if (!placed.has(k)) rowsOut.push({ fetch: k }); });
                      return rowsOut.slice(0, 7);
                    }
                    return [...lead.map((p) => ({ p, pinned: true })), { fetch: true as const }, ...pin.rest.map((p) => ({ p, pinned: false }))].slice(0, 7);
                  })();
                  const qvFirstStore = qvList.findIndex((x) => "fetch" in x || !x.pinned);
                  const qvKeep = qvFirstStore < 0 ? qvList.length : qvFirstStore + 1;
                  const qvStores = inStock.length - inStock.filter((p) => p.retailer.startsWith("ebay") || p.retailer.startsWith("tcgplayer")).length + fetchHere.length;
                  const qvNodes = qvList.map((x) => {
                    if ("fetch" in x) return typeof x.fetch === "number" ? fetchLis[x.fetch] : fetchLis;
                    const { p, pinned } = x;
                    const i = inStock.indexOf(p);
                    // Owner, 2026-11-18: loud only on a paid cheapest row; a plain store gets a neutral tag and a note.
                    const bt = bestTreatment(i === 0 && inStock.length > 1, { ebay: p.retailer.startsWith("ebay"), source: p.retailer, paid: isPaidLink(p.buyHref) });
                    // Every row is the same size, eBay and TCGplayer included (owner, 2026-12-05: paid rows blend in as ordinary rows).
                    const big = false;
                    return (
                    <li key={p.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${big ? "py-3" : "py-2"} md:flex-nowrap`}>
                      {/* Wraps below md, with the buy button on its own
                          full-width line (2026-09-23): an inline button squeezed
                          store names to 51px at 390, and eBay's to 0px at 320.
                          md, not sm: the modal goes side by side at sm, so its
                          details column is only ~346px at 640–767, narrower
                          than a phone's, and with sm:flex-nowrap names there
                          measured 41–124px and truncated. The name row wraps
                          as well, so the shrink-0 "Cheapest" chip drops under a
                          long name instead of squeezing it to 0px. */}
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5 gap-y-0.5">
                          <span className="min-w-0 truncate text-sm font-semibold text-white">{p.retailerName}</span>
                          <StoreVote url={p.url} name={p.retailerName} className="shrink-0 text-slate-400" />
                          {bt === "loud" && (
                            <span className="chip shrink-0 bg-buy/20 text-[9px] font-bold uppercase tracking-wide text-brand-300">
                              Cheapest
                            </span>
                          )}
                          {bt === "plain" && <BestPriceTag className="shrink-0" />}
                        </div>
                        {bt === "plain" && <BestPriceNote has={{ ebay: inStock.some((x) => x.retailer.startsWith("ebay")) || Boolean(ebaySearchUrl && ebayMkt), tcgplayer: inStock.some((x) => x.retailer.startsWith("tcgplayer")) }} />}
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                          {p.isFoil && <span className="font-semibold text-gold">✦ Foil</span>}
                          {(() => {
                            const grade = normaliseCondition(p.condition);
                            return grade ? (
                              <span title={p.condition ? `Store listed as "${p.condition}"` : undefined}>{CONDITIONS[grade].label}</span>
                            ) : (
                              p.condition && <span>{p.condition}</span>
                            );
                          })()}
                          {p.lastSeen && <span>updated {timeAgo(p.lastSeen)}</span>}
                          {isPaidLink(p.buyHref) && <PaidLinkTag />}
                          <StoreCodeChip href={p.buyHref} className="text-[10px]" />
                        </div>
                      </div>
                      <div className="text-right">
                        <div className={`${big ? "text-lg font-extrabold" : "text-sm font-bold"} text-white`}>{p.usd != null ? formatMoney(p.usd, "USD") : fmt(p.priceCents)}</div>
                        {p.usd != null && <div className="text-[10px] text-slate-500">≈ {fmt(p.priceCents)}</div>}
                        <div className="text-[10px] text-slate-500">
                          {p.ship == null ? (
                            shippingPolicyUrl(p.retailer) ? (
                              <a href={shippingPolicyUrl(p.retailer)!} target="_blank" rel="sponsored nofollow noopener noreferrer" className="underline decoration-dotted hover:text-slate-300">
                                + postage ↗
                              </a>
                            ) : (
                              "+ postage"
                            )
                          ) : p.ship === 0 ? (
                            "free post"
                          ) : (
                            `≈ ${p.usd != null && p.usdShip != null ? formatMoney(p.usd + p.usdShip, "USD") : fmt(p.delivered)} del.`
                          )}
                        </div>
                      </div>
                      {/* The card page's "Add to cart" beside the buy button (owner, 2026-11-14: the quick view needs it
                          too); on phones both share the row's own full-width line. */}
                      <div className="order-last flex w-full basis-full items-stretch gap-2 md:order-none md:w-auto md:basis-auto">
                      <CartAddButton
                        href={p.buyHref}
                        productUrl={p.url}
                        storeName={p.retailerName}
                        title={cardDisplayName(card.name, card)}
                        detail={[p.condition, p.isFoil ? "Foil" : null].filter(Boolean).join(" · ") || null}
                        priceCents={p.usd ?? p.priceCents}
                        currency={p.usd != null ? "USD" : COUNTRIES[country].currency}
                        image={cardImageSrc(card)}
                        className="text-slate-300"
                      />
                      <OutboundLink
                        href={p.buyHref}
                        retailer={p.retailer}
                        country={country}
                        cardId={card.id}
                        cardName={cardDisplayName(card.name, card)}
                        price={p.priceCents / 100}
                        positionInList={i + 1}
                        pageType="card_detail"
                        inStock
                        variant={p.isFoil ? "foil" : "nonfoil"}
                        condition={p.condition}
                        surface="modal"
                        className={`${buyButtonClass(p.retailer)} flex-1 justify-center ${big ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs"} md:flex-none`}
                      >
                        {buyButtonLabel(p.retailer)}
                      </OutboundLink>
                      </div>
                    </li>
                    );
                  });
                  return <F1FoldRows rows={qvNodes} keep={qvKeep} others={Math.max(0, qvStores - 1)} total={qvList.length} />;
                  })()}
                </ul>
              )}
              {prices && inStock.length > 6 && (
                <a href={href} className="mt-2 block text-center text-xs text-brand-400 hover:underline">
                  See all {inStock.length} stores →
                </a>
              )}
              {/* Same control the full card page carries, on the surface most
                  people actually compare prices on — the popup is where a
                  browse-page visitor sees our number without ever loading the
                  card page, so a report link only on the page would miss them.
                  Reports the FULL fetched list, not the six rows rendered above:
                  the store with the wrong price may be the seventh. */}
              {reportable.length > 0 && (
                <div className="mt-2 text-center">
                  <ReportPriceButton
                    compact
                    subject={{ kind: "card", cardId: card.id, name: cardDisplayName(card.name, card) }}
                    listings={reportable}
                  />
                </div>
              )}
              {/* The comparison rows' buy buttons are affiliate-tagged wherever the
                  retailer is a partner (eBay, TCGplayer) — disclose right here,
                  under the list, not only in the page footer. */}
              {prices && inStock.length > 0 && <AffiliateDisclosure partner="both" tight />}
            </div>
            <div className="order-3">

            {/* Below the comparison, never inside it — see the tcgRef comment
                above. Renders its own affiliate disclosure (the default) rather
                than leaning on the list's: the disclosure above belongs to the
                rows above it, and this block can appear when that list is empty,
                which is in fact the case it matters most in. */}
            {/* Cardmarket first, above TCGplayer, exactly as on the card page —
                see CardMarketSection's note on that ordering. */}
            {cardmarketRef && (
              <CardmarketPrice
                priceCents={cardmarketRef.priceCents}
                // The MARKET's native currency, not useCountry()'s display
                // currency: the stored row is already GBP (UK) or EUR (EU), so
                // an EU-display visitor on the UK market would otherwise see a
                // GBP figure labelled in euro.
                currency={COUNTRIES[country].currency}
                href={cardmarketRef.href}
                isEu={cardmarketRef.isEu}
                compact
              />
            )}

            {tcgRef && (
              <TcgMarketPrice
                usdCents={tcgRef.usdCents}
                usdCentsFoil={tcgRef.usdCentsFoil}
                href={tcgRef.href}
                compact
                cartTitle={cardDisplayName(card.name, card)}
                productUrl={tcgRef.productUrl}
                image={cardImageSrc(card)}
              />
            )}

            {/* Shown whenever this market has no live eBay row for the card
                (`!hasEbay`) — which now includes every Common/Uncommon base
                print, since those are no longer searched on eBay at all (see
                eBayWorthSearching). They keep the buy path; only the listing
                data goes away. The old comment here claimed this appeared only
                for cards we failed to reach; the gate above has never checked
                that, and after the rarity change it is emphatically not true.

                Tracked rather than a bare anchor: this is the only eBay path
                those cards have, so its click rate is the evidence for whether
                skipping them was the right call.

                Same copy and colour as the card page's fallback (2026-09-26,
                "Pushing eBay clicks" in DECISIONS.md): eBay blue instead of
                the amber tint, and a sentence that says what the link is — a
                search, with no price or stock claimed. A pre-release card's
                line says nothing ships before release instead. pageType
                "quickview" for the reason given on the zero-stock link above. */}
            {ebaySearchUrl && ebayMkt && (
              <OutboundLink
                href={ebaySearchUrl}
                retailer="ebay_no_listing"
                country={country}
                cardId={card.id}
                cardName={cardDisplayName(card.name, card)}
                pageType="quickview"
                surface="ebay_fallback"
                className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-ink-800 p-3 transition-colors hover:border-ink-600"
              >
                <span className="min-w-0 flex-1 basis-44 text-xs text-slate-300">
                  <span className="block font-semibold text-white">Search {ebayMkt.label} for {cardDisplayName(card.name, card)}</span>
                  <span className="block">
                    {preRelease
                      ? "This set hasn't released yet — eBay sellers set their own dispatch dates, so check each listing."
                      : `We have no ${ebayMkt.label} price on file for this card right now — eBay sellers may still list it.`}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-slate-300">Search {ebayMkt.label} →</span>
              </OutboundLink>
            )}
            {ebaySearchUrl && ebayMkt && (
              <div className="mt-2 flex justify-start">
                <CartAddButton
                  href={ebaySearchUrl}
                  productUrl={ebaySearchUrl}
                  storeName={ebayMkt.label}
                  title={cardDisplayName(card.name, card)}
                  detail="Search results"
                  priceCents={0}
                  currency={COUNTRIES[country].currency}
                  image={cardImageSrc(card)}
                  className="text-slate-300"
                />
              </div>
            )}
            {ebaySearchUrl && ebayMkt && <AffiliateDisclosure partner="ebay" tight />}

            {/* Card-care picks on Amazon (owner, 2026-12-16: "more amazon links on riftcompare quickviews"): under every buy
                path, above the history, so the comparison stays first. Own sub-tag and surface (amazon_accessory_qv). */}
            <AmazonAccessories pageType="quickview" placement="quickview" className="mt-4" />

            {/* Price history — free for everyone, right in the preview (viewer's
                market). With <2 points (new markets still accumulating) PriceChart
                renders a "still collecting" note rather than the section vanishing. */}
            {history && (
              <div className="mt-5 border-t border-ink-800 pt-4">
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Price history <span className="font-normal normal-case text-slate-600">· {country}</span>
                </div>
                {/* nowOverrideCents: the same "Now disagrees with the header
                    cheapest price" fix as the full card page — history is a
                    daily import snapshot, inStock[0] is this modal's own
                    live cheapest row, already sorted price-ascending above. */}
                <PriceChart
                  points={history}
                  reference={marketHistory}
                  referenceLabel={country === "US" ? "TCGplayer market" : "TCGplayer market (converted)"}
                  currency={currency}
                  compact
                  nowOverrideCents={inStock[0]?.priceCents ?? null}
                  rawCardHistory
                />
              </div>
            )}

            {/* AI Tips is gated off every purchase surface (this modal has a
                buy button above) — same reasoning as the full card page. */}
            </div>
          </div>
        </div>
    </div>
  );
}
