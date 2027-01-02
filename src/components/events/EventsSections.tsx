// The events page's server-drawn parts, the same file on every single-game site: big events, and the city list.
import { CX } from "./look";
import { CalendarButton } from "./EventsBoard";
import { REGION_NAMES, cityIndex, countryName, dayLabel, dayOf, groupEvents, isStale, rangeLabel, upcomingMajors, type EventGroup, type EventsFile, type MajorEvent } from "@/lib/events/kit";
import { EventsBoard } from "./EventsBoard";

export function MajorEvents({ events }: { events: MajorEvent[] }) {
  return (
    <ul className={CX.list}>
      {events.map((e) => (
        <li key={`${e.name}${e.start}`} className={`flex items-start gap-3 sm:gap-4 ${CX.row}`}>
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-semibold leading-snug ${CX.strong}`}>{e.name}</p>
            <p className={`mt-0.5 text-sm ${CX.soft}`}>{rangeLabel(e.start, e.end)} · {e.city}, {countryName(e.country)}</p>
            {(e.venue || e.note) && <p className={`mt-0.5 text-xs ${CX.faint}`}>{[e.venue, e.note].filter(Boolean).join(" · ")}</p>}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <a href={e.url} target="_blank" rel="noopener" className={CX.ticket} aria-label={`Details: ${e.name}`}>Details</a>
            <CalendarButton uid={`${e.name}|${e.start}`} title={e.name} start={e.start} end={e.end} place={[e.venue, e.city, countryName(e.country)].filter(Boolean).join(", ")} url={e.url} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Every city with an event, in the page's own HTML whatever region the visitor is in. */
export function CityIndex({ groups }: { groups: EventGroup[] }) {
  return (
    <div className="space-y-2">
      {cityIndex(groups).map(({ region, cities }) => (
        <details key={region} className={CX.details}>
          <summary className={`cursor-pointer text-sm font-semibold ${CX.strong}`}>{REGION_NAMES[region]} ({cities.length} {cities.length === 1 ? "city" : "cities"})</summary>
          <ul className={`mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3 ${CX.soft}`}>
            {cities.map((c) => <li key={c.place}>{c.place}: {c.count} {c.count === 1 ? "date" : "dates"}, next {dayLabel(c.next, region)}</li>)}
          </ul>
        </details>
      ))}
    </div>
  );
}

/** What a site says about its own game; everything else on the page is the same everywhere. */
export type EventsText = {
  /** "Riftbound" */
  game: string;
  /** The game's word for a prerelease: "Pre-Rifts". */
  prerelease: string;
  majorsTitle: string;
  /** The publisher's own event finder: linked, never copied. */
  finder: { label: string; href: string } | null;
  /** Where a shop asks to be listed. */
  listHref: string;
};

/** Under the title and the ads: local events, the page's own extra (children), big events, cities, and where else to look. */
export function EventsBody({ file, majors, text, children }: { file: EventsFile; majors: MajorEvent[]; text: EventsText; children?: React.ReactNode }) {
  const now = new Date();
  const today = dayOf(now);
  const groups = isStale(file, now) ? [] : groupEvents(file, today);
  const coming = upcomingMajors(majors, today);
  return (
    <>
      {groups.length > 0 && (
        <section className="mt-8" aria-labelledby="local">
          <h2 id="local" className={CX.h2}>At local shops</h2>
          <EventsBoard groups={groups} today={today} prereleaseWord={text.prerelease} />
          <p className={`mt-3 text-xs ${CX.faint}`}>Shops checked {dayLabel(file.updated.slice(0, 10))}. The city is the shop&apos;s own; some have several locations, so check the ticket page before you travel.</p>
        </section>
      )}
      {children}
      {coming.length > 0 && (
        <section className="mt-10" aria-labelledby="big">
          <h2 id="big" className={CX.h2}>{text.majorsTitle}</h2>
          <MajorEvents events={coming} />
        </section>
      )}
      {groups.length > 0 && (
        <section className="mt-10" aria-labelledby="cities">
          <h2 id="cities" className={CX.h2}>{text.game} events by city</h2>
          <CityIndex groups={groups} />
        </section>
      )}
      <section className={`mt-10 text-sm leading-relaxed ${CX.soft}`} aria-labelledby="more">
        <h2 id="more" className={CX.h2}>Not seeing your shop?</h2>
        <p>
          We list shops that sell event tickets online. Many take sign-ups at the counter
          {text.finder ? (<>, and the <a href={text.finder.href} target="_blank" rel="noopener" className={CX.link}>{text.finder.label}</a> has those</>) : ", so ask yours"}.
          {" "}Run a shop? <a href={text.listHref} className={CX.link}>Send us your site</a> and your events are listed free.
        </p>
      </section>
    </>
  );
}

/** The line under the title, and how many shops it counts. */
export function eventsIntro(file: EventsFile, what: string, now = new Date()): string {
  const groups = isStale(file, now) ? [] : groupEvents(file, dayOf(now));
  return groups.length ? `${what} at ${new Set(groups.map((g) => g.shop)).size} shops, from their own ticket pages.` : "The big events coming up, and where to find one at your local shop.";
}
