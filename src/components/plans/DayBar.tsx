"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- one file on every site; a plain <a> also never prefetches (cost rules) */

import { useEffect, useState, type ReactNode } from "react";
import { ACCOUNT_HREF, SIGN_IN_HREF, afterClaim, askLoyalty, track, useAccount } from "./day-bar-adapter";
import { planClick } from "./plan-adapter";
import { silverTerms, useStartSilver } from "./trial-start";

// A DAY OF PREMIUM FOR COMING BACK (owner, 2026-12-30: "there should be like a progress bar towards like 1 day of premium, and they
// can claim it"). One slim row: how far along, today's check-in, and the claim. The same file on every site with accounts; only
// day-bar-adapter.ts differs. The points and the rules live with the account service; this draws them.
// - It never opens, floats or moves anything. The row the page is served with is the signed-out one, and every state is as tall.
// - Nothing happens until it is pressed: no check-in by itself.
// - One request an hour at most (the answer is kept in this browser). Points are for coming back and helping, never for pressing
//   an eBay, Amazon or TCGplayer link.

export interface DayState {
  streak: number;
  checkedInToday: boolean;
  today: number;
  tomorrow: number;
  lifetime: number;
  level: { name: string; min: number };
  next: { name: string; min: number } | null;
  toNext: number;
  /** null for a member whose plan already includes Premium. */
  goal: { reward: string; points: number; have: number; left: number; visits: number; ready: boolean; opens: string | null } | null;
  premiumUntil: string | null;
  /** What checkout would give this member while a free day is on, or after one this week: the free days, a plain plan, or nothing. */
  offer?: "trial" | "plan" | null;
}

const KEY = "pl-daily";
const CHANGED = "pl-daily-changed";
const FRESH_MS = 60 * 60 * 1000;
/** The day every site counts by (Sydney). */
const sydneyDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());

type Kept = { who: string; at: number; day: string; s: DayState };
function readDay(who: string): Kept | null {
  try {
    const k = JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null;
    return k && k.who === who && k.s ? k : null;
  } catch {
    return null;
  }
}
/** Keep the newest answer, so the next page and the header's dot need no request. */
export function keepDay(who: string, s: DayState): void {
  try {
    const { streak, checkedInToday, today, tomorrow, lifetime, level, next, toNext, goal, premiumUntil, offer } = s;
    const slim: DayState = { streak, checkedInToday, today, tomorrow, lifetime, level, next, toNext, goal: goal ?? null, premiumUntil: premiumUntil ?? null, offer: offer ?? null };
    localStorage.setItem(KEY, JSON.stringify({ who, at: Date.now(), day: sydneyDay(), s: slim } satisfies Kept));
    window.dispatchEvent(new Event(CHANGED));
  } catch {
    /* private mode */
  }
}

/** A small dot on the account link while today's check-in is waiting. From this browser's own copy: it asks for nothing. `pin` puts it
 *  on the link's corner, so a tight header row keeps its width. */
export function CheckInDot({ pin = false }: { pin?: boolean }) {
  const who = useAccount();
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!who) return setOn(false);
    const look = () => {
      const k = readDay(who);
      setOn(!!k && (k.day !== sydneyDay() || !k.s.checkedInToday));
    };
    look();
    window.addEventListener(CHANGED, look);
    return () => window.removeEventListener(CHANGED, look);
  }, [who]);
  return on ? <span className={`pl-daily-dot${pin ? " is-pin" : ""}`} data-checkin-dot><span className="pl-sr"> (today&apos;s check-in is waiting)</span></span> : null;
}

const when = (iso: string) => {
  const d = new Date(iso);
  // A pass can run for weeks, and a weekday alone would name the wrong one.
  if (d.getTime() - Date.now() > 6 * 24 * FRESH_MS) return d.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  return d.toLocaleString("en-GB", { weekday: "short", hour: "numeric", minute: "2-digit", hour12: true });
};
const date = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });

/** What the row says under its title. */
export function dayLine(s: DayState): string {
  const g = s.goal;
  if (!g) return s.next ? `${s.toNext} more points to ${s.next.name}.` : "Thank you for being here every day.";
  if (s.premiumUntil) return `On until ${when(s.premiumUntil)}.`;
  if (g.opens) return `Next one opens ${date(g.opens)}.`;
  if (g.ready) return "It's yours to claim.";
  return g.visits === 1 ? "One more check-in to go." : `${g.visits} more check-ins to go.`;
}

// ASK THE REGULARS (owner, 2027-01-01: "Go with all of this"). About thirty people check in most days, and nobody asks them anything. Once
// today's check-in is done, the small line under the bar is a link to the feedback form, until they open it. Same row, same height.
const ASKED = "pl-daily-asked";
const REGULAR_POINTS = 50;
export const isRegular = (s: Pick<DayState, "checkedInToday" | "streak" | "lifetime">) => s.checkedInToday && (s.streak >= 5 || s.lifetime >= REGULAR_POINTS);

// A FREE DAY LEADS SOMEWHERE (owner, 2027-01-02: "I like the retention idea ... But we also want to try to get more people to pay for
// premium"). While the day is on, the row names its end and offers to keep it; once it is over, one quiet link stays until the next one
// opens. Today's check-in always comes first, and no more free time is given than before.
const KEEP = "nudge:free-day";

/** Keep what the free day opened: straight to checkout. */
function KeepIt() {
  const { busy, error, start } = useStartSilver(KEEP);
  const press = () => {
    try {
      // The kept answer is from before they bought, so the next page asks again.
      localStorage.removeItem(KEY);
    } catch {
      /* private mode */
    }
    start();
  };
  return (
    <>
      <button type="button" className="is-main" disabled={busy} onClick={press}>{busy ? "Opening…" : "Keep it"}</button>
      {error && <span role="alert" className="pl-sr">{error}</span>}
    </>
  );
}

export function DayRow({ s, inside = false, busy, note, ask, onCheckIn, onClaim }: {
  s: DayState | null;
  /** On the member's own Premium page, which has its own button to keep the plan. */
  inside?: boolean;
  busy: "checkin" | "redeem" | null;
  note: string | null;
  ask?: ReactNode;
  onCheckIn: () => void;
  onClaim: () => void;
}) {
  const g = s?.goal ?? null;
  const on = !inside && g && s?.premiumUntil && s.offer ? s.premiumUntil : null;
  const keep = on && s?.checkedInToday && !g?.ready;
  const over = !inside && !s?.premiumUntil && g?.opens && s?.offer === "trial" ? g.opens : null;
  const line = !s ? "" : keep ? `Keep it: ${silverTerms(s.offer === "trial")}.` : on && g?.opens ? `Next one opens ${date(g.opens)}.` : over ? <>Next one opens {date(over)}. <a href="/premium" onClick={() => planClick(KEEP)}>Or try 7 days free</a></> : null;
  const pct = !s ? 0 : g ? Math.round((g.have / g.points) * 100) : s.next ? Math.min(100, Math.round(((s.lifetime - s.level.min) / Math.max(1, s.next.min - s.level.min)) * 100)) : 100;
  return (
    <>
      <div className="pl-daily-text">
        <p className="pl-daily-top">
          <b>{on ? <a href="/premium">Premium until {when(on)}</a> : !s || g ? "A free day of Premium" : `${s.streak} day streak`}</b>
          {g && !on && !over && <span>{g.have} of {g.points} points</span>}
          {s && !g && <span>{s.level.name}</span>}
        </p>
        <span className="pl-daily-bar" role="progressbar" aria-label={g ? "Points toward a day of Premium" : "Points toward the next level"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></span>
        <p className="pl-daily-line" role="status">{note ?? line ?? ask ?? dayLine(s!)}</p>
      </div>
      <div className="pl-daily-act">
        {g?.ready && <button type="button" className="is-main" disabled={!!busy} onClick={onClaim}>{busy === "redeem" ? "Opening…" : "Claim it"}</button>}
        {s && (s.checkedInToday
          ? keep ? <KeepIt /> : !g?.ready && <span className="pl-daily-done">Checked in<small>+{s.tomorrow} tomorrow</small></span>
          : <button type="button" className={g?.ready ? "" : "is-main"} disabled={!!busy} onClick={onCheckIn}>{busy === "checkin" ? "One moment…" : `Check in +${s.today}`}</button>)}
      </div>
    </>
  );
}

export function DayBar({ place, className = "" }: { place: "home" | "account" | "premium" | "member"; className?: string }) {
  const who = useAccount();
  const [s, setS] = useState<DayState | null>(null);
  const [busy, setBusy] = useState<"checkin" | "redeem" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // "out": no account in this browser, or the account service says to sign in again. "off": it could not answer.
  const [gone, setGone] = useState<"out" | "off" | null>(null);

  useEffect(() => {
    if (!who) return;
    const k = readDay(who);
    if (k && k.day === sydneyDay() && Date.now() - k.at < FRESH_MS) return setS(k.s);
    let live = true;
    void askLoyalty({}).then((r) => {
      if (!live) return;
      if (r.state) {
        setS(r.state);
        keepDay(who, r.state);
      } else setGone(r.signedOut ? "out" : "off");
    });
    return () => {
      live = false;
    };
  }, [who]);

  const [asked, setAsked] = useState(true);
  useEffect(() => {
    try {
      setAsked(!!localStorage.getItem(ASKED));
    } catch {
      /* private mode: not asked */
    }
  }, []);

  if (gone === "off") return null;
  if (!who || gone === "out") {
    return (
      <section className={`pl pl-daily ${className}`} aria-label="A free day of Premium" data-day-bar={place}>
        <div className="pl-daily-text">
          <p className="pl-daily-top"><b>Earn a free day of Premium</b></p>
          <span className="pl-daily-bar" aria-hidden="true"><i style={{ width: 0 }} /></span>
          <p className="pl-daily-line">Check in 7 days in a row.</p>
        </div>
        <div className="pl-daily-act">
          <a className="is-main" href={SIGN_IN_HREF} rel="nofollow" onClick={() => track("loyalty_start", { place })}>Start</a>
        </div>
      </section>
    );
  }

  const act = async (action: "checkin" | "redeem") => {
    setBusy(action);
    setNote(null);
    const r = await askLoyalty(action === "redeem" ? { action, reward: s?.goal?.reward } : { action });
    if (r.state) {
      setS(r.state);
      keepDay(who, r.state);
      track(action === "redeem" ? "loyalty_claim" : "loyalty_checkin", { place, streak: r.state.streak });
      if (action === "redeem") await afterClaim();
    } else setNote(r.error);
    setBusy(null);
  };
  const opened = () => {
    track("regular_ask", { place });
    try {
      localStorage.setItem(ASKED, "1");
    } catch {
      /* asked again tomorrow */
    }
  };
  const ask = !asked && s && isRegular(s) && !s.goal?.ready ? <a href="/feedback?from=regular" style={{ textDecoration: "underline", textUnderlineOffset: 2 }} onClick={opened}>What should we build next?</a> : undefined;
  return (
    <section className={`pl pl-daily ${className}`} aria-label="Your daily check-in" data-day-bar={place}>
      <DayRow s={s} inside={place === "member"} busy={busy} note={note} ask={ask} onCheckIn={() => void act("checkin")} onClaim={() => void act("redeem")} />
      {place === "home" && s && <a className="pl-daily-more" href={ACCOUNT_HREF}>How points work</a>}
    </section>
  );
}
