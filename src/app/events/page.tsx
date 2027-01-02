import type { Metadata } from "next";
import Link from "next/link";
import eventsFile from "../../../data/events.json";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { InlineAds } from "@/components/InlineAds";
import { EventsBody, eventsIntro } from "@/components/events/EventsSections";
import { MAJOR_EVENTS } from "@/content/major-events";
import { dayOf, majorsJsonLd, upcomingMajors, type EventsFile } from "@/lib/events/kit";
import { ldJson } from "@/lib/jsonld";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";
import { nextDatedRelease, preorderRouteForSet, releaseDateLabel } from "@/lib/release-calendar";
import { SITE_NAME } from "@/lib/site";

// Riftbound events near the visitor (owner, 2027-01-02: "showing events ... happening like locally within the region").
// The shops' own ticket pages, read every morning, and Riot's big events. DECISIONS.md, 2027-01-02.
export const revalidate = 21600;

const FILE = eventsFile as unknown as EventsFile;
const TITLE = "Riftbound Events Near You: Pre-Rifts, Nexus Nights, Regionals";
const DESCRIPTION = "Riftbound events at local shops in the US, Canada, UK, Europe, Australia and Singapore, with dates, prices and ticket links. Updated every day.";

export const metadata: Metadata = {
  title: { absolute: `${TITLE} | ${SITE_NAME}` },
  description: DESCRIPTION,
  alternates: pageAlternates("/events"),
  openGraph: siteOpenGraph({ title: TITLE, description: DESCRIPTION, url: "/events" }),
};

export default function EventsPage() {
  const now = new Date();
  const next = nextDatedRelease(now);
  const preorders = next ? preorderRouteForSet(next.code) : null;

  return (
    <div className="mx-auto max-w-4xl">
      <Breadcrumbs trail={[{ name: "Events", href: "/events" }]} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(majorsJsonLd(upcomingMajors(MAJOR_EVENTS, dayOf(now)), "Riftbound")) }} />
      <h1 className="font-display text-3xl font-extrabold text-white sm:text-4xl">Riftbound events near you</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-300">
        {eventsIntro(FILE, "Pre-Rifts, Nexus Nights and tournaments", now)}
      </p>
      <InlineAds at="top" pageType="events" className="mt-6" />

      <EventsBody
        file={FILE}
        majors={MAJOR_EVENTS}
        text={{ game: "Riftbound", prerelease: "Pre-Rifts", majorsTitle: "Regionals and Continentals", finder: { label: "official Riftbound event finder", href: "https://playriftbound.com/events" }, listHref: "/stores/suggest" }}
      >
        {next && preorders && (
          <p className="mt-8 rounded-xl border border-ink-800 bg-ink-900 p-4 text-sm text-slate-300">
            {next.name} is out {releaseDateLabel(next.date)}. <Link href={preorders} className="font-semibold text-brand-400 hover:underline">Compare {next.name} pre-order prices</Link>
          </p>
        )}
      </EventsBody>
    </div>
  );
}
