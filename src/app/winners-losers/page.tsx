import type { Metadata } from "next";
import Link from "next/link";
import { WinnersList } from "@/components/WinnersList";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { cardImageForOg } from "@/lib/card-image-url";
import { editionIndexable, editionName, editionPath, editions, getEdition } from "@/lib/winners";

// /winners-losers: every week's named post, newest first, with the latest week's top three each way (lib/winners.ts). ISR a day,
// like /movers: the history changes only with a release. Never lower this.
export const revalidate = 86400;

export async function generateMetadata(): Promise<Metadata> {
  const latest = editions()[0];
  const e = latest ? await getEdition(latest) : null;
  const lead = e?.winners[0] ?? e?.losers[0];
  const image = lead ? cardImageForOg(lead.card) : null;
  const title = "Riftbound winners & losers, every week";
  const description = "Each week's Riftbound cards whose price rose and fell most, from the price RiftCompare records each day. A new week every Friday.";
  return {
    title: { absolute: `${title} | RiftCompare` },
    description,
    alternates: { canonical: `${SITE_URL}/winners-losers` },
    openGraph: { title, description, url: `${SITE_URL}/winners-losers`, ...(image ? { images: [{ url: image, alt: lead!.card.name }] } : {}) },
    ...(e && editionIndexable(e) ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function WinnersIndex() {
  const all = editions();
  const e = all[0] ? await getEdition(all[0]) : null;
  return (
    <div className="flex flex-col gap-8">
      <div>
        <nav className="mb-3 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-slate-300">Home</Link>
          <span>/</span>
          <span className="text-slate-300">Winners &amp; losers</span>
        </nav>
        <h1 className="text-2xl font-extrabold text-white sm:text-3xl">Riftbound winners &amp; losers</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-400">
          Every Friday, the Riftbound cards whose price rose and fell most in the week to Thursday, from the cheapest in-stock price we record each day
          across Australia, the US, the UK and Singapore. Nothing estimated, no predictions. The rolling last seven days are on{" "}
          <Link href="/movers" className="text-brand-400 hover:underline">price movers</Link>.
        </p>
      </div>
      {e && e.held ? (
        <section>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold text-white">{editionName(e.iso)}</h2>
            <Link href={editionPath(e.iso)} prefetch={false} className="text-sm font-semibold text-brand-400 hover:underline">
              Read the week →
            </Link>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card-surface p-4">
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-400">Winners</h3>
              <WinnersList items={e.winners.slice(0, 3)} up />
            </div>
            <div className="card-surface p-4">
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-400">Losers</h3>
              <WinnersList items={e.losers.slice(0, 3)} up={false} />
            </div>
          </div>
        </section>
      ) : (
        <p className="text-sm text-slate-400">The first week fills in once there are eight days of price snapshots.</p>
      )}
      {all.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold text-white">Every week</h2>
          <ul className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
            {all.map((d) => (
              <li key={d}>
                <Link href={editionPath(d)} prefetch={false} className="font-semibold text-brand-400 hover:underline">
                  {editionName(d)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <NewsletterSignup siteName={SITE_NAME} source="winners-losers" variant="card" heading="Get each week's winners & losers by email" cta="Email me the movers" done="Done: you'll get the movers digest each week." />
    </div>
  );
}
