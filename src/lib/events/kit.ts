// Events kit: the same file on every single-game site (RiftCompare's copy is the original). Local events are the tickets
// shops sell on their own sites, read daily by Specifxx/tcgcompare (scripts/events.ts) and copied to data/events.json by
// scripts/events-sync.ts. Big events are typed by hand from the organiser's own page (content/major-events.ts). Pure code.

export type EventKind = "prerelease" | "release" | "competitive" | "learn" | "play";
export type EventRow = { s: string; d: string; t: string | null; n: string; k: EventKind; p: number | null; from?: true; open: boolean; h: string };
export type EventShop = { name: string; base: string; market: string; city: string | null; province: string | null; country: string; currency: string; read: string };
export type EventsFile = { game: string; updated: string; shops: Record<string, EventShop>; events: EventRow[] };

export type MajorEvent = {
  name: string;
  start: string;
  end: string;
  city: string;
  /** ISO 3166 alpha-2. */
  country: string;
  venue?: string;
  /** The organiser's own page: where the date was read, and where to go. */
  url: string;
  /** "Invite only" and the like. */
  note?: string;
};

export type Region = "US" | "CA" | "UK" | "AU" | "EU" | "SG";
export const REGION_NAMES: Record<Region, string> = { US: "United States", CA: "Canada", UK: "United Kingdom", AU: "Australia", EU: "Europe", SG: "Singapore" };
export const REGION_ORDER: Region[] = ["US", "CA", "UK", "AU", "EU", "SG"];
export const KIND_NAMES: Record<EventKind, string> = { prerelease: "Prerelease", release: "Release event", competitive: "Championship or qualifier", learn: "Learn to play", play: "Weekly play" };

const DAY = 86_400_000;
export const dayOf = (now: Date) => now.toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** One shop's run of the same event: its dates in order. */
export type Session = { d: string; t: string | null; p: number | null; from: boolean; open: boolean; h: string };
export type EventGroup = { id: string; shop: string; base: string; region: Region; place: string; area: string; currency: string; name: string; kind: EventKind; sessions: Session[] };

const COUNTRY_NAMES = new Intl.DisplayNames(["en"], { type: "region" });
export const countryName = (code: string): string => {
  try {
    return COUNTRY_NAMES.of(code) ?? code;
  } catch {
    return code;
  }
};
/** What a visitor narrows by: the state or province where a shop gives one, the country in Europe. */
function areaOf(s: EventShop): string {
  if (s.market === "EU") return countryName(s.country);
  return s.province ?? "";
}
const tidy = (s: string) => (s === s.toUpperCase() && s.length > 3 ? s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase()) : s);

/** Weeks ahead shown: shops list weekly nights months out, and nobody plans those. Bigger events keep their date. */
export const WEEKLY_DAYS = 42;

export function groupEvents(file: EventsFile, today: string): EventGroup[] {
  const groups = new Map<string, EventGroup>();
  const weeklyEnd = addDays(today, WEEKLY_DAYS);
  for (const e of file.events) {
    const shop = file.shops[e.s];
    if (!shop || e.d < today || !(shop.market in REGION_NAMES)) continue;
    if ((e.k === "play" || e.k === "learn") && e.d > weeklyEnd) continue;
    const id = `${e.s}|${e.k}|${e.n.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`;
    let g = groups.get(id);
    if (!g) {
      const city = shop.city ? tidy(shop.city) : null;
      groups.set(id, (g = { id, shop: shop.name, base: shop.base, region: shop.market as Region, place: [city, areaOf(shop)].filter(Boolean).join(", "), area: areaOf(shop), currency: shop.currency, name: e.n, kind: e.k, sessions: [] }));
    }
    if (!g.sessions.some((x) => x.d === e.d && x.t === e.t)) g.sessions.push({ d: e.d, t: e.t, p: e.p, from: !!e.from, open: e.open, h: e.h });
  }
  return [...groups.values()].sort(byNext);
}
export const byNext = (a: EventGroup, b: EventGroup) => a.sessions[0].d.localeCompare(b.sessions[0].d) || (a.sessions[0].t ?? "99").localeCompare(b.sessions[0].t ?? "99") || a.id.localeCompare(b.id);

/** The groups with only the days still to come, for a page drawn hours ago. */
export function fromDay(groups: EventGroup[], today: string): EventGroup[] {
  return groups
    .map((g) => (g.sessions[0].d >= today ? g : { ...g, sessions: g.sessions.filter((s) => s.d >= today) }))
    .filter((g) => g.sessions.length)
    .sort(byNext);
}

/** The local list is only shown while it is being read: after this many days it says nothing rather than something old. */
export const STALE_DAYS = 7;
export const isStale = (file: Pick<EventsFile, "updated">, now: Date) => now.getTime() - Date.parse(file.updated) > STALE_DAYS * DAY;

export const ticketUrl = (base: string, handle: string, site: string) => `${base.replace(/\/$/, "")}/products/${encodeURIComponent(handle)}?utm_source=${site}&utm_medium=events`;

const monthFirst = (r?: Region) => r === "US" || r === "CA";
export function dayLabel(d: string, region?: Region, weekday = true): string {
  const t = new Date(`${d}T00:00:00Z`);
  const [w, m] = [t.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }), t.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })];
  const day = monthFirst(region) ? `${m} ${t.getUTCDate()}` : `${t.getUTCDate()} ${m}`;
  return weekday ? `${w}${monthFirst(region) ? "," : ""} ${day}` : day;
}
export function timeLabel(t: string | null): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}
/** "5-7 Feb 2027", "30 Jan-1 Feb 2027". */
export function rangeLabel(start: string, end: string): string {
  const y = end.slice(0, 4);
  if (start === end) return `${dayLabel(start, undefined, false)} ${y}`;
  const same = start.slice(0, 7) === end.slice(0, 7);
  return `${same ? Number(start.slice(8)) : dayLabel(start, undefined, false)}-${dayLabel(end, undefined, false)} ${y}`;
}
/** The shop's own price in its own currency, never converted. */
export function priceLabel(s: Pick<Session, "p" | "from">, currency: string): string {
  if (s.p === null) return "";
  if (s.p === 0) return "No charge online";
  let out: string;
  try {
    out = new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: s.p % 1 ? 2 : 0 }).format(s.p);
  } catch {
    out = `${currency} ${s.p}`;
  }
  return s.from ? `From ${out}` : out;
}

/** Cities with something on, most events first: the list under the board, and what a search for "<game> events Toronto" finds. */
export function cityIndex(groups: EventGroup[]): { region: Region; cities: { place: string; count: number; next: string }[] }[] {
  return REGION_ORDER.flatMap((region) => {
    const cities = new Map<string, { place: string; count: number; next: string }>();
    for (const g of groups) {
      if (g.region !== region || !g.place || g.place === g.area) continue;
      const c = cities.get(g.place);
      if (c) c.count += g.sessions.length;
      else cities.set(g.place, { place: g.place, count: g.sessions.length, next: g.sessions[0].d });
    }
    return cities.size ? [{ region, cities: [...cities.values()].sort((a, b) => b.count - a.count || a.place.localeCompare(b.place)) }] : [];
  });
}

const EU = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE NO CH IS".split(" "));
export const regionOfCountry = (c: string): Region | null => (c === "GB" ? "UK" : c === "US" || c === "CA" || c === "AU" || c === "SG" ? c : EU.has(c) ? "EU" : null);
export const upcomingMajors = (all: MajorEvent[], today: string) => all.filter((e) => e.end >= today).sort((a, b) => a.start.localeCompare(b.start));

/** Event markup for the big events only: their venue is known. A shop's ticket page has its own. */
export function majorsJsonLd(events: MajorEvent[], game: string) {
  return events
    .filter((e) => e.venue)
    .map((e) => ({
      "@context": "https://schema.org",
      "@type": "Event",
      name: e.name,
      startDate: e.start,
      endDate: e.end,
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: { "@type": "Place", name: e.venue, address: { "@type": "PostalAddress", addressLocality: e.city, addressCountry: e.country } },
      url: e.url,
      description: `${e.name}, a ${game} event in ${e.city}, ${rangeLabel(e.start, e.end)}.`,
    }));
}

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const fold = (l: string) => l.match(/.{1,70}/gsu)!.join("\r\n ");
/** One calendar entry. A start with no time is an all-day entry: no hour is made up. Times are the shop's local time. */
export function toIcs(e: { uid: string; title: string; start: string; end?: string; time?: string | null; place: string; url: string }, stamp: Date): string {
  const flat = (d: string) => d.replace(/-/g, "");
  const when = e.time ? [`DTSTART:${flat(e.start)}T${e.time.replace(":", "")}00`] : [`DTSTART;VALUE=DATE:${flat(e.start)}`, `DTEND;VALUE=DATE:${flat(addDays(e.end ?? e.start, 1))}`];
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//events//EN", "BEGIN:VEVENT", `UID:${icsText(e.uid)}`, `DTSTAMP:${stamp.toISOString().replace(/[-:]/g, "").split(".")[0]}Z`, ...when, `SUMMARY:${icsText(e.title)}`, `LOCATION:${icsText(e.place)}`, `DESCRIPTION:${icsText(`Check the details before you go: ${e.url}`)}`, `URL:${e.url}`, "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
