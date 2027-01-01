import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { cardHref } from "@/lib/card-url";
import { cardImageSrc } from "@/lib/card-image-url";
import { REVEAL_KIND_LABEL, daySources, isOfficialKind, revealDayLabel, type RevealDay } from "@/lib/reveals/legacy";
import { LEGACY_SIGNATURES_SLUG, isNumberedCard, revealCountLine, revealCounts, revealShelves, type RevealItem } from "@/lib/reveals/legacy-items";
import { revealImageSrc } from "@/lib/reveals/legacy-live";
import { rulesParts } from "@/lib/rules-text";
import { LEGACY_CARD_TEXT_HEADING, LEGACY_SCHEDULE_HEADING, LEGACY_SET_CODE, nextLegacyDate } from "@/lib/sets/legacy";
import { headingId } from "@/lib/toc";

// The spoilers post opens with the cards (2026-12-22, DECISIONS.md). People land on it from "riftbound legacy spoilers" to SEE
// the cards, and the first one was 4,386 px down on a phone, over five screens, while every site that ranks above us opens with
// the pictures. So: the pictures first, newest day first, three across on a phone; the words after them.
//
// Plain links and 300 px copies, no quick view: a tap opens the card's page. A card newer than this release has no page yet, so
// its picture goes to its text further down. Server-rendered, no script.

// Past this many cards the older days fold, so the newest reveals and the article under them stay within reach.
const OPEN_CARDS = 60;
const EAGER_IMAGES = 6;

const anchorOf = (i: RevealItem) => `card-${i.key.toLowerCase().replace(/\*/g, "s").replace(/[^a-z0-9]+/g, "-")}`;

function imageOf(i: RevealItem): string {
  if (i.entry.image.startsWith("/legacy-spoilers/")) return revealImageSrc(i.entry, "thumb");
  return (i.tile && cardImageSrc(i.tile)) || revealImageSrc(i.entry, "thumb");
}

/** The card's own page, or, for a card newer than this release, its text on the spoilers post (`textPage` from any other page). */
export function revealHref(i: RevealItem, textPage = ""): string {
  return i.tile ? cardHref(i.tile) : `${textPage}#${anchorOf(i)}`;
}

/** The cards, three across on a phone. `first` is how many pictures the page draws before these: only the first six load at once. */
export function RevealGrid({ items, first = 0, showKind = false, textPage }: { items: RevealItem[]; first?: number; showKind?: boolean; textPage?: string }) {
  return (
    <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
      {items.map((i, n) => {
        const at = first + n;
        return (
          <li key={i.key} className="min-w-0">
            <Link href={revealHref(i, textPage)} prefetch={false} className="group block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageOf(i)}
                alt={`${i.entry.name}, Riftbound Legacy ${LEGACY_SET_CODE}-${i.collectorNumber}`}
                width={300}
                height={419}
                {...(at < EAGER_IMAGES
                  ? { loading: "eager" as const, ...(at < 3 ? { fetchPriority: "high" as const } : {}) }
                  : { loading: "lazy" as const, decoding: "async" as const })}
                className="aspect-[744/1039] w-full rounded-lg bg-ink-900 object-contain ring-1 ring-ink-700 group-hover:ring-brand-500"
              />
              <span className="mt-1 block text-xs font-semibold leading-tight text-slate-200 group-hover:text-white">{i.entry.name}</span>
              <span className="num block text-[11px] text-slate-400">
                {i.collectorNumber}
                {showKind && !isOfficialKind(i.entry.kind) && ` · ${REVEAL_KIND_LABEL[i.entry.kind]}`}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Shelf({ day, items, first }: RevealDay<RevealItem> & { first: number }) {
  // Say which cards are our own captures only on a day that mixes them with Riot's posts; the credit line covers the rest.
  const mixed = new Set(items.map((i) => isOfficialKind(i.entry.kind))).size > 1;
  return (
    <div className="mt-4">
      <h3 className="text-base font-bold text-white">
        {revealDayLabel(day)}{" "}
        <span className="font-normal text-slate-400">
          · {items.length} {items.length === 1 ? "card" : "cards"}
        </span>
      </h3>
      <RevealGrid items={items} first={first} showKind={mixed} />
      <ul className="mt-2 space-y-0.5 text-xs text-slate-400">
        {daySources(items.map((i) => i.entry)).map((s) => (
          <li key={`${s.shownBy}${s.source.url}${s.imageVia?.url ?? ""}`}>
            Shown by {s.shownBy} (
            <a href={s.source.url} rel="nofollow noopener" target="_blank" className="underline underline-offset-2 hover:text-slate-200">
              {s.source.name}
            </a>
            )
            {s.imageVia && (
              <>
                , pictures via{" "}
                <a href={s.imageVia.url} rel="nofollow noopener" target="_blank" className="underline underline-offset-2 hover:text-slate-200">
                  {s.imageVia.name}
                </a>
              </>
            )}
            .
          </li>
        ))}
      </ul>
    </div>
  );
}

/** `children` sits after the newest day: the pre-order line, which a long gallery would otherwise push out of reach. */
export function LegacyRevealLead({ items, children }: { items: RevealItem[]; children?: ReactNode }) {
  if (items.length === 0) return children ? <>{children}</> : null;
  const days = revealShelves(items);
  let shown = 0;
  const placed = days.map((d) => {
    const first = shown;
    shown += d.items.length;
    return { ...d, first };
  });
  const open = placed.filter((d, n) => n === 0 || d.first < OPEN_CARDS);
  const folded = placed.slice(open.length);
  const foldedCards = folded.reduce((sum, d) => sum + d.items.length, 0);

  return (
    <section aria-labelledby="legacy-reveals-lead-h" id="legacy-reveals" className="mt-5">
      <h2 id="legacy-reveals-lead-h" className="text-xl font-extrabold text-white">
        Every Legacy card revealed so far
      </h2>
      <p className="mt-1 text-sm text-slate-300">
        <strong className="num text-white">{items.length} cards</strong>, newest first: {revealCountLine(revealCounts(items))}.{" "}
        {nextLegacyDate()} Tap a card for its page.
      </p>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm">
        {children && (
          <a href="#legacy-box-prices" className="tap-link font-semibold text-brand-400 underline-offset-2 hover:underline">
            Box prices ↓
          </a>
        )}
        <a href={`#${headingId(LEGACY_CARD_TEXT_HEADING)}`} className="tap-link font-semibold text-brand-400 underline-offset-2 hover:underline">
          Card text ↓
        </a>
        <a href={`#${headingId(LEGACY_SCHEDULE_HEADING)}`} className="tap-link font-semibold text-brand-400 underline-offset-2 hover:underline">
          Preview dates ↓
        </a>
        <Link href={`/blog/${LEGACY_SIGNATURES_SLUG}`} prefetch={false} className="tap-link font-semibold text-brand-400 underline-offset-2 hover:underline">
          Signature cards →
        </Link>
      </p>

      {open.map((d, n) => (
        <Fragment key={d.day}>
          <Shelf {...d} />
          {n === 0 && children}
        </Fragment>
      ))}
      {folded.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold text-brand-400">
            Show the {foldedCards} earlier cards ({revealDayLabel(folded[folded.length - 1].day)} to {revealDayLabel(folded[0].day)})
          </summary>
          {folded.map((d) => (
            <Shelf key={d.day} {...d} />
          ))}
        </details>
      )}

      <p className="mt-4 text-xs text-slate-500">
        Card art and text © Riot Games, shown for news and reference under Riot&apos;s fan content terms and credited to the public
        post or stream each card came from. Seen a reveal we have not?{" "}
        <Link href="/feedback" prefetch={false} className="underline underline-offset-2 hover:text-slate-300">
          Tell us
        </Link>
        .
      </p>
    </section>
  );
}

function RulesText({ text }: { text: string }) {
  return (
    <span className="mt-1 block whitespace-pre-line text-sm text-slate-300">
      {rulesParts(text).map((p, n) =>
        p.href ? (
          <Link key={n} href={p.href} prefetch={false} className="font-semibold text-brand-400 underline-offset-2 hover:underline">
            {p.text}
          </Link>
        ) : p.keyword ? (
          <strong key={n} className="text-slate-100">
            {p.text}
          </strong>
        ) : (
          <Fragment key={n}>{p.text}</Fragment>
        ),
      )}
    </span>
  );
}

/** "Champion Unit, Freljord · 7 energy · 8 Might · Fury · Rare", from what is printed on the card. */
function factLine({ entry, facts: f }: RevealItem): string {
  if (!f) return entry.typeLine ?? "";
  return [
    entry.typeLine ?? f.type,
    f.energyCost != null ? `${f.energyCost} energy` : null,
    f.might != null ? `${f.might} Might` : null,
    entry.domains?.join(" and ") ?? (f.domain !== "Colorless" ? f.domain : null),
    f.rarity,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Every revealed card's text, drawn from the same rows as the gallery so it can never fall behind it (it replaced a table typed
 * by hand). A Showcase print of a card already in the list, and a rune, has no text of its own to add, so it is named at the end.
 */
export function LegacyRevealText({ items }: { items: RevealItem[] }) {
  const ordered = revealShelves(items).flatMap((d) => d.items);
  const numbered = new Set(ordered.filter((i) => isNumberedCard(i.collectorNumber) && i.facts?.text).map((i) => i.entry.name));
  const listed = ordered.filter((i) => i.facts?.text && (isNumberedCard(i.collectorNumber) || !numbered.has(i.entry.name)));
  const rest = ordered.filter((i) => !listed.includes(i));
  if (listed.length === 0) return null;
  return (
    <div className="not-prose my-5">
      <ul className="divide-y divide-ink-800 border-y border-ink-800">
        {listed.map((i) => (
          <li key={i.key} id={anchorOf(i)} className="flex scroll-mt-24 gap-3 py-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageOf(i)}
              alt=""
              aria-hidden="true"
              width={300}
              height={419}
              loading="lazy"
              decoding="async"
              className="aspect-[744/1039] h-auto w-16 shrink-0 self-start rounded bg-ink-900 object-contain"
            />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-white">
                {i.tile ? (
                  <Link href={cardHref(i.tile)} prefetch={false} className="underline-offset-2 hover:underline">
                    {i.entry.name}
                  </Link>
                ) : (
                  i.entry.name
                )}{" "}
                <span className="num text-xs font-normal text-slate-400">
                  {LEGACY_SET_CODE}-{i.collectorNumber}
                </span>
              </p>
              <p className="text-xs text-slate-400">{factLine(i)}</p>
              <RulesText text={i.facts!.text!} />
              {i.entry.note && <p className="mt-1 text-xs text-slate-400">{i.entry.note}</p>}
            </div>
          </li>
        ))}
      </ul>
      {rest.length > 0 && (
        <p className="mt-3 text-sm text-slate-400">
          Also shown:{" "}
          {rest.map((i, n) => (
            <Fragment key={i.key}>
              {n > 0 && ", "}
              {i.tile ? (
                <Link href={cardHref(i.tile)} prefetch={false} id={anchorOf(i)} className="text-slate-300 underline-offset-2 hover:underline">
                  {i.entry.name}
                </Link>
              ) : (
                <span id={anchorOf(i)}>{i.entry.name}</span>
              )}{" "}
              <span className="num text-xs">({i.collectorNumber})</span>
            </Fragment>
          ))}
          .
        </p>
      )}
    </div>
  );
}
