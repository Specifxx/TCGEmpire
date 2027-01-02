// Riftbound's big events, typed by hand from Riot's and the organisers' own pages (read 2 January 2027). Add one only with
// the page that says it; an event leaves the page by itself the day after it ends.
import type { MajorEvent } from "@/lib/events/kit";

const RIOT = "https://playriftbound.com/en-us/news/organizedplay/riftbound-premier-play-early-2027-events";

export const MAJOR_EVENTS: MajorEvent[] = [
  { name: "Riftbound Regional Madrid", start: "2027-02-05", end: "2027-02-07", city: "Madrid", country: "ES", venue: "IFEMA Madrid", url: "https://www.tixr.com/groups/riftboundeu/events/riftbound-regional-madrid-216312" },
  { name: "Riftbound Regional Philadelphia", start: "2027-02-12", end: "2027-02-14", city: "Philadelphia", country: "US", venue: "Pennsylvania Convention Center", url: "https://www.tixr.com/groups/riftboundus/events/riftbound-regional-philadelphia-216831" },
  { name: "Riftbound Regional Auckland", start: "2027-03-05", end: "2027-03-07", city: "Auckland", country: "NZ", venue: "Auckland Showgrounds", url: RIOT },
  { name: "Riftbound Continental Dallas", start: "2027-03-26", end: "2027-03-28", city: "Dallas", country: "US", venue: "Kay Bailey Hutchison Convention Center", url: RIOT },
  { name: "Riftbound Regional Louisville", start: "2027-05-14", end: "2027-05-16", city: "Louisville", country: "US", venue: "Kentucky Exposition Center", url: RIOT },
  { name: "Riftbound Regional Düsseldorf", start: "2027-05-21", end: "2027-05-23", city: "Düsseldorf", country: "DE", venue: "Congress Center Düsseldorf", url: RIOT },
  { name: "Riftbound Continental Melbourne", start: "2027-06-11", end: "2027-06-13", city: "Melbourne", country: "AU", venue: "Melbourne Showgrounds", url: RIOT },
  { name: "Riftbound Regional Lyon", start: "2027-06-25", end: "2027-06-27", city: "Lyon", country: "FR", venue: "Eurexpo Lyon", url: RIOT },
  { name: "Riftbound Continental London", start: "2027-08-13", end: "2027-08-15", city: "London", country: "GB", venue: "ExCeL London", url: RIOT },
  { name: "Riftbound Continental Toronto", start: "2027-12-10", end: "2027-12-12", city: "Toronto", country: "CA", venue: "Enercare Centre", url: RIOT },
];
