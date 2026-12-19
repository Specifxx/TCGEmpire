import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WinnersList } from "@/components/WinnersList";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { formatMoney } from "@/lib/format";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { cardImageForOg } from "@/lib/card-image-url";
import { editionIndexable, editionName, editionPath, editions, getEdition, isEditionIso, BASIS_CURRENCY, MIN_PCT } from "@/lib/winners";

// /winners-losers/<yyyy-mm-dd>: one week's named post (owner, 2026-12-19: the MTGStocks habit loop; lib/winners.ts). The date is
// the week's Thursday. Not a Thursday, or newer than the history: 404. A Thursday the history no longer holds: an honest empty
// state, noindex, never a 404 (URL freeze). A week with under EDITION_MIN_MOVES moves is noindex (core update rules). ISR a day:
// the history changes only with a release, and getEdition caches itself per (week, history version). Never lower this.
export const revalidate = 86400;

const SHORT = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function check(week: string) {
  if (!isEditionIso(week)) notFound();
  const all = editions();
  if (all.length && week > all[0]) notFound();
  return all;
}

export async function generateMetadata({ params }: { params: { week: string } }): Promise<Metadata> {
  check(params.week);
  const e = await getEdition(params.week);
  const name = editionName(params.week);
  const title = `Riftbound winners & losers, ${name.toLowerCase()}`;
  const lead = e.winners[0] ?? e.losers[0];
  const image = lead ? cardImageForOg(lead.card) : null;
  const description = e.held
    ? `The Riftbound cards whose price rose and fell most in the ${name.toLowerCase()}: ${e.winners.length} winners, ${e.losers.length} losers, from the price RiftCompare records each day.`
    : "This week is older than the price history RiftCompare keeps.";
  return {
    title: { absolute: `${title} | RiftCompare` },
    description,
    alternates: { canonical: `${SITE_URL}${editionPath(params.week)}` },
    // A real card photo as the link preview (the guide-thumbnail rule, owner 2026-12-18): the week's biggest mover.
    openGraph: { title, description, url: `${SITE_URL}${editionPath(params.week)}`, ...(image ? { images: [{ url: image, alt: lead!.card.name }] } : {}) },
    ...(e.held && editionIndexable(e) ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function WinnersWeek({ params }: { params: { week: string } }) {
  const all = check(params.week);
  const e = await getEdition(params.week);
  const name = editionName(params.week);
  const at = all.indexOf(params.week);
  const newer = at > 0 ? all[at - 1] : null;
  const older = at >= 0 && at + 1 < all.length ? all[at + 1] : null;
  const ld = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: `Riftbound winners & losers: ${name}`,
    datePublished: `${params.week}T22:00:00Z`,
    dateModified: `${params.week}T22:00:00Z`,
    url: `${SITE_URL}${editionPath(params.week)}`,
    author: { "@type": "Organization", name: "RiftCompare", url: SITE_URL },
    publisher: { "@type": "Organization", name: "RiftCompare", url: SITE_URL },
  };
  return (
    <div className="flex flex-col gap-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <div>
        <nav className="mb-3 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-slate-300">Home</Link>
          <span>/</span>
          <Link href="/winners-losers" className="hover:text-slate-300">Winners &amp; losers</Link>
          <span>/</span>
          <span className="text-slate-300">{name}</span>
        </nav>
        <h1 className="text-2xl font-extrabold text-white sm:text-3xl">Riftbound winners &amp; losers: {name.toLowerCase()}</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-400">
          {e.held ? (
            <>
              Of {e.compared.toLocaleString("en")} Riftbound cards priced on both {SHORT(e.from)} and {SHORT(e.iso)}, these moved most, {MIN_PCT}% or more
              either way. Each price is the cheapest in-stock across the stores we track in Australia, the US, the UK and Singapore that day, converted to US
              dollars. It says what prices did, not why or where they go next.
            </>
          ) : (
            <>This week is older than the price history RiftCompare keeps, so its moves can no longer be shown.</>
          )}
        </p>
      </div>

      {e.held && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card-surface p-4">
            <h2 className="text-lg font-bold text-white">Winners</h2>
            <p className="mb-2 text-xs text-slate-500">Biggest rises, {SHORT(e.from)} to {SHORT(e.iso)}</p>
            {e.winners.length ? <WinnersList items={e.winners} up /> : <p className="text-sm text-slate-400">No card rose by {MIN_PCT}% or more this week.</p>}
          </section>
          <section className="card-surface p-4">
            <h2 className="text-lg font-bold text-white">Losers</h2>
            <p className="mb-2 text-xs text-slate-500">Biggest falls, {SHORT(e.from)} to {SHORT(e.iso)}</p>
            {e.losers.length ? <WinnersList items={e.losers} up={false} /> : <p className="text-sm text-slate-400">No card fell by {MIN_PCT}% or more this week.</p>}
          </section>
        </div>
      )}

      {e.held && (e.winners[0] || e.losers[0]) && (
        <p className="max-w-3xl text-sm text-slate-400">
          {e.winners[0] && (
            <>
              Biggest winner: <strong className="text-slate-200">{e.winners[0].card.name}</strong>, {formatMoney(e.winners[0].move.before, BASIS_CURRENCY)} to{" "}
              {formatMoney(e.winners[0].move.after, BASIS_CURRENCY)} (+{e.winners[0].move.pct}%).{" "}
            </>
          )}
          {e.losers[0] && (
            <>
              Biggest loser: <strong className="text-slate-200">{e.losers[0].card.name}</strong>, {formatMoney(e.losers[0].move.before, BASIS_CURRENCY)} to{" "}
              {formatMoney(e.losers[0].move.after, BASIS_CURRENCY)} ({e.losers[0].move.pct}%).
            </>
          )}
        </p>
      )}

      <nav className="flex flex-wrap gap-3" aria-label="Other weeks">
        {older && (
          <Link href={editionPath(older)} prefetch={false} className="btn-ghost">
            ← {editionName(older)}
          </Link>
        )}
        {newer && (
          <Link href={editionPath(newer)} prefetch={false} className="btn-ghost">
            {editionName(newer)} →
          </Link>
        )}
        <Link href="/winners-losers" prefetch={false} className="btn-ghost">Every week</Link>
        <Link href="/movers" prefetch={false} className="btn-ghost">Price movers, last 7 days</Link>
      </nav>

      {/* The same list by email every Friday (the weekly email; components/NewsletterSignup.tsx). */}
      <NewsletterSignup
        siteName={SITE_NAME}
        source="winners-losers"
        variant="card"
        heading="Get each week's winners & losers by email"
        cta="Email me the movers"
        done="Done: you'll get the movers digest each week."
      />
    </div>
  );
}
