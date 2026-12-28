"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CardTile, type CardTileData } from "./CardTile";
import { CardImage } from "./CardImage";
import { PriceWatchButton } from "./PriceWatchButton";
import { TargetPriceField } from "./TargetPriceField";
import { BulkTargets } from "./BulkTargets";
import { CheaperFindLine, type CheaperLine } from "./CheaperFindLine";
import { PremiumButton } from "./PremiumButton";
import { VariantBadge, OvernumberedBadge, SignatureBadge, CrystalRoseBadge, UltimateBadge } from "./Badge";
import { useCountry } from "./CountryProvider";
import { useWatchlist } from "@/lib/use-watchlist";
import { useMe } from "@/lib/use-me";
import { targetAlertLimit } from "@/lib/alert-limits";
import { freeLimitCounterText, showFreeLimitCounter } from "@/lib/free-limits";
import { honouredTargetIds } from "@/lib/target-price";
import { cardHref } from "@/lib/card-url";
import { cardDisplayName } from "@/lib/card-name";
import { watchBaseline } from "@/lib/watch-baseline";
import { tileStock } from "@/lib/market-rows";
import { isOvernumbered, isSignature, isCrystalRose, isUltimate } from "@/lib/constants";
import { EmptyState } from "./ui/EmptyState";
import { Skeleton, SkeletonTile } from "./ui/Skeleton";

// The body of /watching. (Not /watchlist — that path is a permanent redirect to
// the price-alerts explainer; see the route's own header for why.)
//
// THE REMOVE CONTROL IS THE TILE'S OWN HEART. There is no second "remove" button,
// because CardTile already renders PriceWatchButton and that button is now a real
// toggle. Clicking it unwatches, which updates the shared watched-Set, which
// filters the card out of the list below — no refetch, no router refresh, and no
// forked copy of CardTile (which takes only `card` and accepts no children).
interface WatchItem {
  id: string;
  cardId: string;
  market: string;
  lastPriceCents: number | null;
  // The price when the watch was created (null on rows older than the column).
  startPriceCents: number | null;
  // The member's "notify me at" price, in the watch's market currency.
  targetCents: number | null;
  // Set by an alert email's "Snooze 30 days": no email about this card until then.
  snoozedUntil?: string | null;
  createdAt: string;
  // An eBay or TCGplayer copy under the cheapest shop, when there is one (lib/cheaper-watch.ts).
  cheaper?: CheaperLine | null;
  card: CardTileData;
}

// "Watching from" and its %-change come from lib/watch-baseline.ts: the start
// price in the watch's own currency, the delta only for the viewer's market.

// TWO LAYOUTS, because the component is rendered in two very different widths.
//
// `grid` is the /watching page: max-w-5xl, room for three or four CardTiles.
//
// `list` is the header drawer (WatchlistDrawer), which is max-w-md — 448px, and
// about 408px of content once padded. It used to render the SAME grid, and that
// grid's columns are chosen by VIEWPORT breakpoints: on any desktop the viewport
// is past xl, so the drawer got four columns in 408px — tiles about 90px wide,
// names cut to "Baron Nashor…", prices clipped, and a variant badge wide enough
// to lie on top of the heart so the card could not be unwatched at all. The
// breakpoints cannot know they are inside a drawer; there is no container-query
// support in this project to let them. So the drawer gets its own shape: one
// wide row per card, the art large enough to recognise, the full name, the
// price at full size, and the heart in a column of its own that nothing else
// can occupy.
export function Watchlist({
  layout = "grid",
  onNavigate,
}: {
  layout?: "grid" | "list";
  /** Called when a row is followed to its card page — the drawer passes its own close. */
  onNavigate?: () => void;
} = {}) {
  const { country, price } = useCountry();
  const { watched } = useWatchlist();
  // The same shared /api/me the target fields read — no extra request.
  const { premium, tier, loaded: meLoaded } = useMe();
  const [items, setItems] = useState<WatchItem[] | null>(null);
  // Alert emails paused for this address (AlertMute) — null = unknown.
  const [paused, setPaused] = useState<boolean | null>(null);

  // Bumped when the one-tap targets change many rows at once: it is part of each field's key, because a field keeps its own
  // text and would otherwise go on showing the old (empty) one.
  const [bulkRound, setBulkRound] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/alerts/watchlist", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items?: WatchItem[]; paused?: boolean | null }) => {
        if (!cancelled) {
          setItems(d.items ?? []);
          setPaused(d.paused ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (items === null) {
    if (layout === "list") {
      return (
        <div className="flex flex-col gap-3" role="status" aria-label="Loading your watchlist">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card-surface flex gap-3 p-3">
              <Skeleton className="aspect-[5/7] w-24 shrink-0 rounded-md" />
              <div className="flex flex-1 flex-col gap-2 py-1">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="mt-auto h-6 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4" role="status" aria-label="Loading your watchlist">
        {Array.from({ length: 8 }).map((_, i) => (
          <SkeletonTile key={i} />
        ))}
      </div>
    );
  }

  // Once the shared set has loaded, it is the source of truth for what is still
  // watched — that is what makes an unwatch remove the tile instantly. Before it
  // loads, show everything the server sent rather than flashing an empty page.
  const visible = watched ? items.filter((it) => watched.has(it.cardId)) : items;
  // Targets in use across the whole watchlist, every market — the same count
  // the PATCH route enforces the Plus limit on. Updated in place on each save.
  const targetsUsed = visible.filter((it) => it.targetCents != null).length;
  // Distinct cards (a card watched in two markets is one), the free limit's unit.
  const watchedCards = new Set(visible.map((it) => it.cardId)).size;
  // Which of those targets the cron actually emails on: all of them, unless the
  // account holds more than its tier allows (a Premium member now on Plus, a
  // lapsed member on the free one) — then the oldest watches' targets, by the
  // cron's own rule. Recomputed on every save, so clearing one switches the
  // next one on here at once. A free account is tier null: its one target.
  const honoured = honouredTargetIds(visible, targetAlertLimit(premium ? tier : null));
  const targetActive = (it: WatchItem) => it.targetCents == null || honoured.has(it.id);
  const onTargetSaved = (id: string, cents: number | null) =>
    setItems((prev) => (prev ? prev.map((it) => (it.id === id ? { ...it, targetCents: cents } : it)) : prev));

  const onBulkTargets = (rows: { id: string; targetCents: number | null }[]) => {
    const next = new Map(rows.map((r) => [r.id, r.targetCents]));
    setItems((prev) => (prev ? prev.map((it) => (next.has(it.id) ? { ...it, targetCents: next.get(it.id) ?? null } : it)) : prev));
    setBulkRound((n) => n + 1);
  };

  if (visible.length === 0) {
    return (
      <EmptyState
        icon="heart"
        title="Nothing on watch yet"
        body="Tap the heart on any card and we'll email you when it hits a new low, naming the cheapest store — at most one email a week."
        primary={{ href: "/browse", label: "Card database →" }}
      />
    );
  }

  return (
    <>
      <PauseBanner paused={paused} onChange={setPaused} />
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <p className="text-sm text-slate-400">
          <span className="num font-semibold text-white">{visible.length}</span>{" "}
          {visible.length === 1 ? "card" : "cards"} · newest first
          {/* The quiet free-limit counter (lib/free-limits.ts): distinct
              cards, and only once a free account is close — never before.
              The upgrade itself is offered by the heart, at the 11th card. */}
          {meLoaded && showFreeLimitCounter("watchlist", watchedCards, premium) && (
            <span className="text-slate-500"> · {freeLimitCounterText("watchlist", watchedCards)}</span>
          )}
        </p>
        <p className="text-xs text-slate-500">Tap a card&apos;s heart to stop watching it</p>
      </div>
      {/* Buy this list (Premium; a free account gets its own delivered total
          as a preview). Best Basket reads the watchlist server-side for the
          viewer's market — nothing is passed in the URL. */}
      <Link
        href="/tools/best-basket?source=watchlist"
        prefetch={false}
        onClick={onNavigate}
        className="mb-4 inline-flex min-h-11 items-center text-sm font-semibold text-brand-400 hover:underline"
      >
        Price my watchlist, delivered →
      </Link>

      {/* One tap, a target on every card (Premium, lib/target-bulk.ts). Anyone else with two or more cards sees one line saying
          so; their own free target, on the card they choose, is the field on each card below. */}
      {layout === "grid" && meLoaded && (
        premium && tier === "premium" ? (
          <BulkTargets
            count={visible.length - targetsUsed}
            place="watching"
            onChange={onBulkTargets}
            className="card-surface mb-4 p-4"
          />
        ) : visible.length > 1 ? (
          <p className="card-surface mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 p-4 text-sm text-slate-300">
            <span>Get an email when any of your {visible.length} cards drops 5, 10, 15 or 20%. One tap sets them all.</span>
            <PremiumButton surface="gate:bulk-targets" className="btn-ghost min-h-11 text-sm">
              Set them all with Premium
            </PremiumButton>
          </p>
        ) : null
      )}

      {layout === "list" ? (
        <ul className="flex flex-col gap-3">
          {visible.map((it) => (
            <WatchRow
              key={it.id}
              item={it}
              onNavigate={onNavigate}
              targetsUsed={targetsUsed}
              targetActive={targetActive(it)}
              onTargetSaved={(cents) => onTargetSaved(it.id, cents)}
            />
          ))}
        </ul>
      ) : (
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        {visible.map((it) => {
          const { label, text, delta } = watchBaseline(it, country, price(it.card));
          return (
            // A three-row grid, not a plain block: CardTile's root is h-full
            // (so a row's tiles match heights), and in a plain block it took
            // the whole grid cell, pushing the baseline line and the "Notify me
            // at" field out of the cell and under the next row, the ad block
            // or the footer (QA, 2026-09-25). Here the tile fills only the
            // first, 1fr track; the lines below keep their own space.
            <div key={it.id} className="grid grid-rows-[1fr_auto_auto_auto]">
              <CardTile card={it.card} />
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                {text != null ? (
                  <span>
                    {label} <span className="num text-slate-400">{text}</span>
                  </span>
                ) : (
                  <span>no price when you started</span>
                )}
                {delta != null && delta !== 0 && (
                  <span className={`num font-semibold ${delta < 0 ? "text-up" : "text-down"}`}>
                    {delta < 0 ? "↓" : "↑"} {Math.abs(delta)}%
                  </span>
                )}
                {it.market !== country && <span className="chip px-1.5 py-0 text-[10px]">{it.market}</span>}
                <SnoozeNote until={it.snoozedUntil} />
              </div>
              <TargetPriceField
                key={bulkRound}
                cardId={it.cardId}
                cardName={cardDisplayName(it.card.name, it.card)}
                market={it.market}
                initialCents={it.targetCents}
                used={targetsUsed}
                active={targetActive(it)}
                onSaved={(cents) => onTargetSaved(it.id, cents)}
                className="mt-2"
              />
              <CheaperFindLine find={it.cheaper} market={it.market} cardId={it.cardId} cardName={cardDisplayName(it.card.name, it.card)} className="mt-2" />
            </div>
          );
        })}
      </div>
      )}
    </>
  );
}

// One watched card as a full-width row, for the drawer.
//
// THE HEART HAS A COLUMN OF ITS OWN. On a CardTile the heart floats over the
// art in a corner it shares with the variant badges, which is fine at tile
// widths and was fatal at 90px. Here it is a flex sibling of the row's link, so
// no badge, name or price can be laid on top of it at any width, and toggling
// it never follows the link. It is still PriceWatchButton — the same control as
// everywhere else, not a second "remove" button.
function WatchRow({
  item,
  onNavigate,
  targetsUsed,
  targetActive,
  onTargetSaved,
}: {
  item: WatchItem;
  onNavigate?: () => void;
  targetsUsed: number;
  targetActive: boolean;
  onTargetSaved: (cents: number | null) => void;
}) {
  const { country, fmt, price } = useCountry();
  const card = item.card;
  const now = price(card);
  const { label, text, delta } = watchBaseline(item, country, now);
  // Same market-matched count the tile uses; see CardTile and tileStock().
  const stock = tileStock(now, card.storeCounts?.[country] ?? card._count.retailerPrices, card);
  const name = cardDisplayName(card.name, card);
  const ultimate = isUltimate(card.setCode, card.collectorNumber);

  return (
    <li className="card-surface p-3 transition-colors hover:border-ink-600">
      <div className="flex items-start gap-3">
        <Link
          href={cardHref(card)}
          prefetch={false}
          onClick={onNavigate}
          className="flex min-w-0 flex-1 gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <div className="relative aspect-[5/7] w-24 shrink-0 overflow-hidden rounded-md bg-ink-900">
            <CardImage card={card} sizes="96px" className="h-full w-full" />
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h3 className="line-clamp-3 text-base font-semibold leading-snug text-white" title={name}>
              {name}
            </h3>
            <p className="text-xs text-slate-500">
              {card.setCode} · {card.collectorNumber}
            </p>
            {/* Inline and wrapping, not overlaid on the art — the badge that used
                to cover the heart now sits in the text column where it has room. */}
            <div className="flex flex-wrap gap-1 empty:hidden">
              <VariantBadge variant={card.variant} />
              <UltimateBadge show={ultimate} />
              <SignatureBadge show={isSignature(card.collectorNumber)} />
              <OvernumberedBadge show={isOvernumbered(card.collectorNumber) && !ultimate} />
              <CrystalRoseBadge show={isCrystalRose(card.setCode, card.collectorNumber)} />
            </div>

            <div className="mt-auto pt-1">
              {now != null ? (
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="num text-xl font-bold leading-tight text-accent">{fmt(now)}</span>
                  {stock.kind === "stores" && (
                    <span className="text-xs font-semibold text-brand-400">
                      {stock.count} {stock.count === 1 ? "store" : "stores"}
                    </span>
                  )}
                </p>
              ) : (
                <p className="text-sm font-medium text-slate-500">
                  {stock.kind === "elsewhere" ? "Stocked in another market" : "No price yet"}
                </p>
              )}
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                {text != null ? (
                  <span>
                    {label} <span className="num text-slate-400">{text}</span>
                  </span>
                ) : (
                  <span>no price when you started</span>
                )}
                {delta != null && delta !== 0 && (
                  <span className={`num font-semibold ${delta < 0 ? "text-up" : "text-down"}`}>
                    {delta < 0 ? "↓" : "↑"} {Math.abs(delta)}%
                  </span>
                )}
                {item.market !== country && <span className="chip px-1.5 py-0 text-[10px]">{item.market}</span>}
                <SnoozeNote until={item.snoozedUntil} />
              </p>
            </div>
          </div>
        </Link>

        <div className="shrink-0">
          <PriceWatchButton cardId={card.id} />
        </div>
      </div>
      <CheaperFindLine find={item.cheaper} market={item.market} cardId={card.id} cardName={name} className="mt-3" />
      {/* Below the row, outside its link: an input inside a link would follow
          the link on every tap. */}
      <TargetPriceField
        cardId={card.id}
        cardName={name}
        market={item.market}
        initialCents={item.targetCents}
        used={targetsUsed}
        active={targetActive}
        onSaved={(cents) => onTargetSaved(cents)}
        className="mt-3 border-t border-ink-800 pt-3"
      />
    </li>
  );
}

// "Emails snoozed until 25 Oct" — an alert email's per-card Snooze 30 days.
// The card is still checked; only its emails wait.
function SnoozeNote({ until }: { until?: string | null }) {
  if (!until) return null;
  const d = new Date(until);
  if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) return null;
  return (
    <span className="chip px-1.5 py-0 text-[10px]" title="Snoozed from an alert email: still checked, not emailed until then">
      emails snoozed until {d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
    </span>
  );
}

// "Pause alert emails" for the whole address (AlertMute), with the watchlist
// kept — the account-side twin of the email footer's link. Shown as a banner
// while paused; otherwise one quiet control. Hidden when the state is unknown.
function PauseBanner({ paused, onChange }: { paused: boolean | null; onChange: (p: boolean) => void }) {
  const [working, setWorking] = useState(false);
  if (paused == null) return null;
  const toggle = async () => {
    setWorking(true);
    try {
      const res = await fetch("/api/alerts/pause", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paused: !paused }),
      });
      if (res.ok) onChange(!paused);
    } finally {
      setWorking(false);
    }
  };
  if (paused) {
    return (
      <div className="card-surface mb-4 flex flex-wrap items-center justify-between gap-2 border-amber-500/40 p-3 text-sm text-slate-300">
        <span>
          <strong className="text-white">Alert emails paused.</strong> We still check every card here, but send no price-alert
          emails until you resume.
        </span>
        <button onClick={toggle} disabled={working} className="btn-primary min-h-11">
          {working ? "Resuming…" : "Resume"}
        </button>
      </div>
    );
  }
  return (
    <div className="mb-2 flex justify-end">
      <button onClick={toggle} disabled={working} className="min-h-11 text-xs text-slate-500 underline hover:text-slate-300">
        {working ? "Pausing…" : "Pause alert emails (keep this list)"}
      </button>
    </div>
  );
}
