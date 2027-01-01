import Link from "next/link";
import { prisma } from "@/lib/db";
import { banDate, banIsUpcoming } from "@/lib/banlist";
import { getLiveBans } from "@/lib/fast-news/live";
import { cardArtThumb, cardImageSrc, cardImageSrcSet } from "@/lib/card-image-url";
import { formatMoney } from "@/lib/format";
import { COUNTRIES, DEFAULT_COUNTRY, priceField } from "@/lib/country";
import { currentSlug, withSlugAliases } from "@/lib/card-slug-renames";

// Every currently banned Riftbound card as a compact table — the FIRST thing
// under the ban-list guide's H1. DECISIONS.md, "Search snippets: answers in the
// title, from data", 2026-09-24. Rows are lib/banlist.ts's plus any wave read since (fast-news/live.ts); thumbnails and
// prices are the live card rows.
//
// COST: one findMany over 13 slugs (unique index), five columns, on a page
// that is ISR for 24 hours. Prices are the default market's, labelled as such,
// because this page has no per-visitor market on the server. Fails open: a
// database error still renders every ban, without thumbnails or prices.
export async function BanListTable() {
  const { cards, updated } = await getLiveBans();
  const field = priceField(DEFAULT_COUNTRY);
  const { currency } = COUNTRIES[DEFAULT_COUNTRY];
  type Row = { slug: string | null; imageUrl: string | null; imageThumbUrl: string | null } & Record<string, unknown>;
  const rows = (await prisma.card
    .findMany({
      where: { slug: { in: withSlugAliases(cards.map((b) => b.slug)) } },
      select: { slug: true, imageUrl: true, imageThumbUrl: true, [field]: true },
    })
    .catch(() => [])) as unknown as Row[];
  // Renamed slugs match under either name (lib/card-slug-renames.ts).
  const bySlug = new Map(rows.map((r) => [currentSlug(r.slug ?? ""), r]));

  return (
    <section aria-labelledby="banlist-table-h" className="card-surface mt-5 overflow-hidden" data-banlist-table>
      <h2 id="banlist-table-h" className="sr-only">
        Every banned Riftbound card
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-ink-800 bg-ink-900/60 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-2 py-2 font-semibold sm:px-3">Card</th>
              {/* Format and date share a cell so the whole table fits a 360px
                  phone without a sideways scroll hiding the price. */}
              <th scope="col" className="px-2 py-2 font-semibold sm:px-3">Banned in · date</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold sm:px-3">Price ({currency})</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-800">
            {cards.map((b) => {
              const r = bySlug.get(currentSlug(b.slug));
              const img = r ? cardImageSrc(r) : null;
              const price = r ? (r[field] as number | null) : null;
              return (
                <tr key={b.slug}>
                  <td className="px-2 py-1.5 sm:px-3">
                    <Link prefetch={false} href={`/card/${b.slug}`} className="flex items-center gap-2.5 text-[13px] font-semibold sm:text-sm text-slate-100 hover:text-brand-300">
                      {img ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={cardArtThumb(img)} srcSet={cardImageSrcSet(img) ?? undefined} sizes="28px" alt={b.name} aria-hidden="true" width={28} height={39} loading="lazy" className="h-[39px] w-7 shrink-0 rounded-sm object-cover" />
                      ) : (
                        <span aria-hidden className="h-[39px] w-7 shrink-0 rounded-sm bg-ink-800" />
                      )}
                      {b.name}
                    </Link>
                  </td>
                  <td className="px-2 py-1.5 sm:px-3">
                    <span className="block whitespace-nowrap text-slate-300">
                      {b.formats.length === 2 ? "Standard + 2v2" : `${b.formats[0]} only`}
                    </span>
                    <span className="block whitespace-nowrap text-xs text-slate-500">{banIsUpcoming(b) ? "from " : ""}{banDate(b.effective)}</span>
                  </td>
                  <td className="num whitespace-nowrap px-2 py-1.5 text-right font-semibold text-white sm:px-3">
                    {price != null ? formatMoney(price, currency) : <span className="text-slate-600">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-ink-800 px-3 py-2 text-xs text-slate-400" data-banlist-updated>
        Updated {banDate(updated)} · {cards.length} cards banned (
        {cards.filter((b) => b.formats.includes("Standard")).length} in Standard,{" "}
        {cards.filter((b) => b.formats.includes("2v2")).length} in 2v2)
      </p>
    </section>
  );
}
