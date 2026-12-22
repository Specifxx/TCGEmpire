import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { RevealGrid, revealHref } from "@/components/sets/LegacyRevealLead";
import {
  LEGACY_SPOILERS_SLUG,
  chaseItems,
  chaseRows,
  otherChaseLine,
  printKind,
  revealCounts,
  type ChaseTier,
  type RevealItem,
} from "@/lib/reveals/legacy-items";
import { LEGACY_CHASE_PRICES_HEADING, LEGACY_CHASE_TABLE_HEADING, LEGACY_LEGENDS_TOTAL, nextLegacyDate } from "@/lib/sets/legacy";
import { headingId } from "@/lib/toc";

// The two live parts of the Legacy Signature page (2026-12-22, DECISIONS.md): the chase cards shown so far, and which Legend has
// which print. Both read the reveal log the spoilers post reads (lib/reveals/legacy-live.ts), so a Signature is on this page
// minutes after it is committed. Server-rendered, no script.

const SPOILERS = `/blog/${LEGACY_SPOILERS_SLUG}`;

const SHELVES: { tier: ChaseTier; heading: string }[] = [
  { tier: "signature", heading: "Signature cards" },
  { tier: "overnumbered", heading: "Overnumbered cards" },
  { tier: "special", heading: "Special cards" },
  { tier: "altart", heading: "Alternate arts" },
  { tier: "rune", heading: "Alternate-art runes" },
];
// Past this many Signatures and overnumbered cards, the alternate arts and runes fold: the table and the prices come after them.
const OPEN_CARDS = 12;

/** `children` sits after the first shelf: the pre-order line. */
export function LegacyChaseLead({ items, children }: { items: RevealItem[]; children?: ReactNode }) {
  const chase = chaseItems(items);
  const counts = revealCounts(chase);
  const other = otherChaseLine(counts);
  let drawn = 0;
  const shelves = SHELVES.map(({ tier, heading }) => {
    const cards = chase.filter((i) => printKind(i.collectorNumber) === tier);
    const first = drawn;
    drawn += cards.length;
    return { tier, heading, cards, first, folds: counts.signature + counts.overnumbered > OPEN_CARDS && (tier === "altart" || tier === "rune") };
  }).filter((s) => s.cards.length > 0);

  return (
    <section aria-labelledby="legacy-chase-h" className="mt-5">
      <h2 id="legacy-chase-h" className="text-xl font-extrabold text-white">
        Legacy Signatures shown so far
      </h2>
      <p className="mt-1 text-sm text-slate-300">
        {counts.signature > 0 ? (
          <>
            <strong className="num text-white">
              {counts.signature} {counts.signature === 1 ? "Signature" : "Signatures"}
            </strong>
            {other && `, plus ${other}`}.
          </>
        ) : (
          <>
            <strong className="text-white">None yet.</strong>
            {other && ` Shown so far: ${other}.`}
          </>
        )}{" "}
        {nextLegacyDate()}
      </p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <a href={`#${headingId(LEGACY_CHASE_TABLE_HEADING)}`} className="tap-link font-semibold text-brand-400 underline-offset-2 hover:underline">
          Legend by Legend ↓
        </a>
        <a href={`#${headingId(LEGACY_CHASE_PRICES_HEADING)}`} className="tap-link font-semibold text-brand-400 underline-offset-2 hover:underline">
          What past Signatures cost ↓
        </a>
      </p>

      {shelves.map((s, n) => (
        <Fragment key={s.tier}>
          {s.folds ? (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-semibold text-brand-400">
                {s.heading} ({s.cards.length})
              </summary>
              <RevealGrid items={s.cards} first={s.first} textPage={SPOILERS} />
            </details>
          ) : (
            <div className="mt-4">
              <h3 className="text-base font-bold text-white">
                {s.heading} <span className="num font-normal text-slate-400">· {s.cards.length}</span>
              </h3>
              <RevealGrid items={s.cards} first={s.first} textPage={SPOILERS} />
            </div>
          )}
          {n === 0 && children}
        </Fragment>
      ))}
      {shelves.length === 0 && children}

      <p className="mt-4 text-xs text-slate-500">
        Card art © Riot Games, shown for news and reference under Riot&apos;s fan content terms. The public post or stream each card came
        from is named on{" "}
        <Link href={SPOILERS} prefetch={false} className="underline underline-offset-2 hover:text-slate-300">
          the full list of revealed cards
        </Link>
        .
      </p>
    </section>
  );
}

function PrintCell({ item }: { item?: RevealItem }) {
  if (!item) return <span className="text-slate-500">Not yet</span>;
  return (
    <Link href={revealHref(item, SPOILERS)} prefetch={false} className="num font-semibold text-brand-400 underline-offset-2 hover:underline">
      {item.collectorNumber}
    </Link>
  );
}

/** One row a Legend, and one for any other card with an overnumbered or signed print. The markup of an article's own tables. */
export function LegacyChaseTable({ items }: { items: RevealItem[] }) {
  const { rows, unnamed } = chaseRows(items);
  return (
    <>
      <div className="my-5 overflow-x-auto rounded-xl border border-ink-700">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="bg-ink-850">
              {["Card", "Overnumbered", "Signature"].map((h) => (
                <th key={h} scope="col" className="border-b border-ink-700 px-3 py-2 font-semibold text-white">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="odd:bg-ink-900/40">
                <td className="border-b border-ink-800 px-3 py-2 align-top text-slate-300">
                  {r.base ? (
                    <Link href={revealHref(r.base, SPOILERS)} prefetch={false} className="font-semibold text-brand-400 underline-offset-2 hover:underline">
                      {r.label}
                    </Link>
                  ) : (
                    r.label
                  )}
                </td>
                <td className="border-b border-ink-800 px-3 py-2 align-top">
                  <PrintCell item={r.overnumbered} />
                </td>
                <td className="border-b border-ink-800 px-3 py-2 align-top">
                  <PrintCell item={r.signature} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {unnamed > 0 && (
        <p className="mb-4 text-sm text-slate-400">
          {LEGACY_LEGENDS_TOTAL - unnamed} of the {LEGACY_LEGENDS_TOTAL} Legends have been named. The other {unnamed} join the table when Riot shows them.
        </p>
      )}
    </>
  );
}
