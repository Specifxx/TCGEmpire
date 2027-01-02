"use client";

// Local events, the same file on every single-game site: the visitor's region first, then state, kind and a search box.
// The site's own look and its region come from ./adapter. Every price is the shop's own, in its own currency; rows are in
// date order, never ranked by price or by who pays us (nobody does here).
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { SITE_TAG, track, useVisitorRegion } from "./adapter";
import { CX } from "./look";
import { dayLabel, dayOf, fromDay, KIND_NAMES, priceLabel, REGION_NAMES, REGION_ORDER, ticketUrl, timeLabel, toIcs, type EventGroup, type EventKind, type Region, type Session } from "@/lib/events/kit";

const PAGE = 20;
const KINDS: EventKind[] = ["prerelease", "release", "competitive", "play", "learn"];
const KIND_CHIPS: Record<EventKind, string> = { prerelease: "Prereleases", release: "Release events", competitive: "Championships", play: "Weekly play", learn: "Learn to play" };
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function EventsBoard({ groups, today, prereleaseWord = "Prereleases" }: { groups: EventGroup[]; today: string; prereleaseWord?: string }) {
  const visitor = useVisitorRegion();
  const [picked, setPicked] = useState<Region | null>(null);
  const [area, setArea] = useState("");
  const [kind, setKind] = useState<EventKind | "">("");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [day, setDay] = useState(today);
  // The page may have been drawn hours ago: yesterday's nights go as soon as the visitor's own clock says so.
  useEffect(() => {
    const now = new Date();
    const local = dayOf(new Date(now.getTime() - now.getTimezoneOffset() * 60_000));
    if (local > today) setDay(local);
  }, [today]);

  const live = useMemo(() => fromDay(groups, day), [groups, day]);
  const counts = useMemo(() => Object.fromEntries(REGION_ORDER.map((r) => [r, live.filter((g) => g.region === r).length])) as Record<Region, number>, [live]);
  const regions = REGION_ORDER.filter((r) => counts[r] > 0);
  const region = picked ?? (counts[visitor] ? visitor : regions[0]);
  const here = useMemo(() => live.filter((g) => g.region === region), [live, region]);
  const areas = useMemo(() => [...new Set(here.map((g) => g.area).filter(Boolean))].sort(), [here]);
  const words = useDeferredValue(fold(q).trim());
  const inArea = here.filter((g) => (!area || g.area === area) && (!words || words.split(/\s+/).every((w) => fold(`${g.name} ${g.shop} ${g.place}`).includes(w))));
  const kinds = KINDS.filter((k) => here.some((g) => g.kind === k));
  const rows = inArea.filter((g) => !kind || g.kind === kind);
  const reset = () => setShown(PAGE);
  if (!region) return null;

  const chip = (on: boolean) => `${CX.chip} ${on ? CX.chipOn : CX.chipOff}`;
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Region">
        {regions.map((r) => (
          <button key={r} type="button" aria-pressed={r === region} className={chip(r === region)} onClick={() => { setPicked(r); setArea(""); setKind(""); reset(); track("events_region", { region: r }); }}>
            {REGION_NAMES[r]} <span className="tabular-nums opacity-70">{counts[r]}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); reset(); }} placeholder="City, shop or event" aria-label="Search events by city, shop or name" className={`${CX.input} min-w-0 flex-1`} />
        {areas.length > 1 && (
          <select value={area} onChange={(e) => { setArea(e.target.value); reset(); }} aria-label={region === "EU" ? "Country" : region === "CA" ? "Province" : region === "UK" ? "Nation" : "State"} className={`${CX.input} sm:w-56`}>
            <option value="">{region === "EU" ? "Every country" : region === "CA" ? "Every province" : region === "UK" ? "Everywhere in the UK" : "Every state"}</option>
            {areas.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        )}
      </div>
      {kinds.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Kind of event">
          <button type="button" aria-pressed={!kind} className={chip(!kind)} onClick={() => { setKind(""); reset(); }}>All</button>
          {kinds.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} className={chip(kind === k)} onClick={() => { setKind(k); reset(); track("events_kind", { kind: k }); }}>
              {k === "prerelease" ? prereleaseWord : KIND_CHIPS[k]}
            </button>
          ))}
        </div>
      )}
      {rows.length ? (
        <ul className={`mt-4 ${CX.list}`}>
          {rows.slice(0, shown).map((g) => <Row key={g.id} g={g} />)}
        </ul>
      ) : (
        <p className={`mt-4 ${CX.soft}`}>Nothing matches. Try a bigger city nearby, or clear the search.</p>
      )}
      {rows.length > shown && (
        <button type="button" className={`mt-4 ${CX.button}`} onClick={() => setShown((n) => n + PAGE * 2)}>Show more ({rows.length - shown})</button>
      )}
    </div>
  );
}

const MORE = 4;
function Row({ g }: { g: EventGroup }) {
  const [all, setAll] = useState(false);
  const next = g.sessions[0];
  const rest = g.sessions.slice(1);
  const t = new Date(`${next.d}T00:00:00Z`);
  const href = (s: Session) => ticketUrl(g.base, s.h, SITE_TAG);
  const click = () => track("event_ticket_click", { shop: g.shop, kind: g.kind, region: g.region });
  const price = next.open ? priceLabel(next, g.currency) : "";
  return (
    <li className={`flex gap-3 sm:gap-4 ${CX.row}`}>
      <div className={`w-12 shrink-0 text-center ${CX.date}`} aria-hidden>
        <div className="text-[11px] font-semibold uppercase">{t.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })}</div>
        <div className={`text-2xl font-bold leading-none tabular-nums ${CX.strong}`}>{t.getUTCDate()}</div>
        <div className="text-[11px] font-semibold uppercase">{t.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })}</div>
      </div>
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-semibold leading-snug ${CX.strong}`}>{g.name}</p>
        <p className={`mt-0.5 text-sm ${CX.soft}`}>{g.shop}{g.place ? ` · ${g.place}` : ""}</p>
        <p className={`mt-0.5 text-xs ${CX.faint}`}>
          <span className="sr-only">{dayLabel(next.d, g.region)}. </span>
          {[next.t ? timeLabel(next.t) : "Time on the ticket page", g.kind === "play" ? "" : KIND_NAMES[g.kind]].filter(Boolean).join(" · ")}
        </p>
        {rest.length > 0 && (
          <p className={`mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs ${CX.faint}`}>
            <span>Also</span>
            {(all ? rest : rest.slice(0, MORE)).map((s) => (
              <a key={`${s.d}${s.t}`} href={href(s)} target="_blank" rel="noopener nofollow" onClick={click} className={`${CX.link} ${s.open ? "" : "line-through opacity-70"}`}>
                {dayLabel(s.d, g.region)}{s.t && s.t !== next.t ? ` ${timeLabel(s.t)}` : ""}{s.open ? "" : <span className="sr-only"> (sold out)</span>}
              </a>
            ))}
            {!all && rest.length > MORE && <button type="button" className={CX.link} onClick={() => setAll(true)}>{rest.length - MORE} more</button>}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
        {next.open ? price && <span className={`text-sm font-semibold tabular-nums ${CX.strong}`}>{price}</span> : <span className={`text-sm ${CX.faint}`}>Sold out</span>}
        <a href={href(next)} target="_blank" rel="noopener nofollow" onClick={click} className={CX.ticket} aria-label={`${next.open ? "Tickets" : "Details"}: ${g.name} at ${g.shop}`}>{next.open ? "Tickets" : "Details"}</a>
        <CalendarButton uid={`${g.id}|${next.d}@${SITE_TAG}`} title={`${g.name} at ${g.shop}`} start={next.d} time={next.t} place={[g.shop, g.place].filter(Boolean).join(", ")} url={`${g.base.replace(/\/$/, "")}/products/${next.h}`} />
      </div>
    </li>
  );
}

/** Saves one event to the visitor's own calendar. The file is made in the browser. */
export function CalendarButton(e: { uid: string; title: string; start: string; end?: string; time?: string | null; place: string; url: string }) {
  return (
    <button
      type="button"
      className={`text-xs ${CX.link}`}
      aria-label={`Add to calendar: ${e.title}`}
      onClick={() => {
        const href = URL.createObjectURL(new Blob([toIcs(e, new Date())], { type: "text/calendar" }));
        const a = document.createElement("a");
        a.href = href;
        a.download = "event.ics";
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 10_000);
        track("event_calendar", { title: e.title.slice(0, 80) });
      }}
    >
      + Calendar
    </button>
  );
}
