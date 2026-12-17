import Link from "next/link";
import { CardTile } from "@/components/CardTile";
import type { RevealTile } from "@/lib/radiance-reveals";
import {
  LEGACY_REVEALS,
  REVEAL_KIND_HELP,
  REVEAL_KIND_LABEL,
  daySources,
  groupByRevealDay,
  isOfficialKind,
  revealDayLabel,
  revealKey,
  type RevealEntry,
  type RevealKind,
} from "@/lib/reveals/legacy";
import { LEGACY_SET_CODE, LEGACY_TOTAL_CARDS } from "@/lib/sets/legacy";

// The Legacy spoiler gallery (2026-12-17): every revealed Legacy card, newest
// reveal day first, each one badged Official / Stream capture / Event photo and
// credited to whoever showed it, with a link to the source. It is the
// Radiance-era gallery that out-listed Riot's own: cards captured from streams
// and events land here (and get their own card page) the day they are shown,
// long before Riot's card gallery lists them.
//
// Sources: the reveal log (lib/reveals/legacy.ts) joined by set + number to the
// Card rows (lib/radiance-reveals.ts getLegacyRevealTiles). A logged card whose
// row has not reached the database yet (it rides the next release) shows its
// image without a link; a database card with no log entry came from Riot's
// official gallery import and is badged Official on its import day.

const OFFICIAL_GALLERY: RevealEntry["source"] = {
  name: "Riot's card gallery",
  url: "https://playriftbound.com/en-us/card-gallery/",
};

interface Item {
  key: string;
  collectorNumber: string;
  revealedAt: string;
  entry: RevealEntry;
  tile?: RevealTile;
}

function KindBadge({ kind }: { kind: RevealKind }) {
  const official = isOfficialKind(kind);
  return (
    <span
      title={REVEAL_KIND_HELP[kind]}
      className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${
        official ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"
      }`}
    >
      {REVEAL_KIND_LABEL[kind]}
    </span>
  );
}

export function buildRevealItems(tiles: RevealTile[]): Item[] {
  const byKey = new Map(tiles.map((t) => [revealKey(t.setCode, t.collectorNumber), t]));
  const items: Item[] = LEGACY_REVEALS.map((e) => {
    const key = revealKey(e.setCode, e.collectorNumber);
    return { key, collectorNumber: e.collectorNumber, revealedAt: e.revealedAt, entry: e, tile: byKey.get(key) };
  });
  const logged = new Set(items.map((i) => i.key));
  for (const t of tiles) {
    const key = revealKey(t.setCode, t.collectorNumber);
    if (logged.has(key)) continue;
    const at = t.createdAt ? new Date(t.createdAt).toISOString() : new Date().toISOString();
    items.push({
      key,
      collectorNumber: t.collectorNumber,
      revealedAt: at,
      tile: t,
      entry: {
        externalId: t.id,
        setCode: t.setCode,
        collectorNumber: t.collectorNumber,
        name: t.name,
        revealedAt: at,
        kind: "official",
        shownBy: "Riot Games, in its official card gallery",
        source: OFFICIAL_GALLERY,
        image: t.imageThumbUrl ?? t.imageUrl ?? "",
      },
    });
  }
  return items;
}

export function LegacyRevealGallery({
  tiles,
  headingId = "legacy-reveal-gallery-h",
  compact = false,
}: {
  tiles: RevealTile[] | null;
  headingId?: string;
  /** In an article: the newest two reveal days, then a link to the full gallery. */
  compact?: boolean;
}) {
  if (!tiles) return null; // after release day, or the read failed: the set page's own list takes over
  const items = buildRevealItems(tiles);
  if (items.length === 0) return null;
  const days = groupByRevealDay(items);
  const shown = compact ? days.slice(0, 2) : days;
  const mainSet = items.filter((i) => /^\d+\/\d+$/.test(i.collectorNumber) && parseInt(i.collectorNumber, 10) <= LEGACY_TOTAL_CARDS).length;
  const captured = items.filter((i) => !isOfficialKind(i.entry.kind)).length;
  const newest = days[0]?.day;

  return (
    <section aria-labelledby={headingId} className="card-surface p-5" id="legacy-reveals">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className="text-xl font-extrabold text-white">
          Every Legacy card revealed so far
        </h2>
        <p className="num text-sm text-slate-300">
          <strong className="text-white">{items.length}</strong> printings · {mainSet} of {LEGACY_TOTAL_CARDS} set numbers
          {newest && <> · newest {revealDayLabel(newest)}</>}
        </p>
      </div>
      <p className="mt-2 text-sm text-slate-400">
        Newest reveals first. Each card is badged by where it was shown:{" "}
        <KindBadge kind="official" /> means Riot posted it itself; <KindBadge kind="stream" /> and{" "}
        <KindBadge kind="event" /> are cards we captured from a livestream, stage or show floor before Riot&apos;s own card
        gallery lists them ({captured} so far). Their text and art can still change. Every card links its source.
      </p>

      {shown.map(({ day, items: dayItems }) => {
        const notes = dayItems.filter((i) => i.entry.note);
        return (
          <div key={day} className="mt-6">
            <h3 className="text-base font-bold text-white">
              {revealDayLabel(day)} <span className="font-normal text-slate-400">· {dayItems.length} {dayItems.length === 1 ? "card" : "cards"}</span>
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]">
              {dayItems.map((i) => (
                <div key={i.key} className="flex flex-col gap-1.5">
                  {i.tile ? (
                    <CardTile card={i.tile} />
                  ) : (
                    <figure className="overflow-hidden rounded-lg border border-ink-700 bg-ink-900">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={i.entry.image} alt={`${i.entry.name}, Legacy ${i.collectorNumber}`} loading="lazy" width={600} height={838} className="h-auto w-full" />
                      <figcaption className="p-2 text-xs text-slate-300">
                        <span className="font-semibold text-white">{i.entry.name}</span> · LGC {i.collectorNumber}
                      </figcaption>
                    </figure>
                  )}
                  <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-400">
                    <KindBadge kind={i.entry.kind} />
                  </div>
                </div>
              ))}
            </div>
            <ul className="mt-3 space-y-1 text-xs text-slate-400">
              {daySources(dayItems.map((i) => i.entry)).map((s) => (
                <li key={`${s.source.url}${s.imageVia?.url ?? ""}`}>
                  Shown by {s.shownBy} (
                  <a href={s.source.url} rel="nofollow noopener" target="_blank" className="underline-offset-2 hover:underline">
                    source: {s.source.name}
                  </a>
                  ){s.imageVia && (
                    <>
                      . Card images via{" "}
                      <a href={s.imageVia.url} rel="nofollow noopener" target="_blank" className="underline-offset-2 hover:underline">
                        {s.imageVia.name}
                      </a>
                    </>
                  )}
                  .
                </li>
              ))}
              {notes.map((i) => (
                <li key={`note-${i.key}`}>
                  <strong className="text-slate-300">{i.entry.name}</strong>: {i.entry.note}
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      <p className="mt-5 text-sm">
        {compact && days.length > shown.length ? (
          <Link href="/sets/legacy#legacy-reveals" className="font-semibold text-brand-300 underline-offset-2 hover:underline">
            Every earlier Legacy reveal, day by day →
          </Link>
        ) : (
          <Link href={`/sets/legacy/gallery`} className="font-semibold text-brand-300 underline-offset-2 hover:underline">
            Browse and filter all {LEGACY_SET_CODE} cards in the gallery →
          </Link>
        )}
      </p>
      <p className="mt-2 text-xs text-slate-500">
        Card art and text © Riot Games. Shown for news and reference under Riot&apos;s fan content terms, credited to the
        public post or stream each card came from. Seen a reveal we have not? Tell us through the{" "}
        <Link href="/feedback" className="underline-offset-2 hover:underline">feedback page</Link>.
      </p>
    </section>
  );
}
