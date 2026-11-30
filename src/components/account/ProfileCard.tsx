"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AVATAR_ART, AVATAR_PRESETS, Avatar, type AvatarPick } from "./avatars";

// THE PROFILE (owner, 2026-11-30: "the profile needs to be an actual profile"). The top of /profile: the member's picture and
// community name, when they joined, their badges and what they have done for the community, and an "Edit profile" panel for the
// name and the picture (lib/avatars.ts, lib/handles.ts). The card sites draw the same profile from the same account
// (components/account/ProfileCard.tsx there). It opens only when the member presses Edit: nothing opens by itself.

export type ProfileData = {
  handle: string | null;
  photo: string | null;
  avatarPick: AvatarPick;
  memberSince: string | null;
  activeDays: number;
  kinds: Record<string, number>;
  totalPoints: number;
  monthPoints: number;
  dailyCap: number;
};

async function post(path: string, body: Record<string, unknown>) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { ok: r.ok, j: (await r.json().catch(() => ({}))) as Record<string, unknown> };
}

const sinceLine = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("en-AU", { month: "long", year: "numeric" });
};

type Badge = { key: string; label: string; how: string; got: boolean };

/** Earned from what the account has done; the ones not earned yet show greyed with how to earn them. */
export function badgesFor(p: ProfileData, premium: boolean): Badge[] {
  const k = (x: string) => p.kinds[x] ?? 0;
  const joined = p.memberSince ? new Date(p.memberSince).getTime() : NaN;
  return [
    { key: "founder", label: "Founding member", how: "Joined before 2027", got: joined < Date.UTC(2027, 0, 1) },
    { key: "hunter", label: "Deal hunter", how: "Vote on 10 deals", got: k("hot") + k("cold") >= 10 },
    { key: "watchdog", label: "Watchdog", how: "Flag 5 deals that sold out", got: k("flag") >= 5 },
    { key: "puller", label: "Pull logger", how: "Log what you pulled", got: k("pull") >= 1 },
    { key: "regular", label: "Regular", how: "Visit on 7 different days", got: p.activeDays >= 7 },
    { key: "premium", label: "Premium", how: "Become a Premium member", got: premium },
  ];
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-ink-800 px-3 py-2.5 text-center">
      <div className="text-lg font-bold text-white tabular-nums leading-tight sm:text-xl">{value}</div>
      <div className="text-[10px] font-semibold uppercase leading-tight tracking-wide text-slate-400 sm:text-[11px]">{label}</div>
    </div>
  );
}

export function ProfileCard({ displayName, email, premium: member, photoFallback, actions }: { displayName: string; email: string; premium: boolean; photoFallback: string | null; actions?: ReactNode }) {
  const info = { who: displayName };
  const [p, setP] = useState<ProfileData | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [pick, setPick] = useState<AvatarPick>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    post("/api/community/me", {})
      .then(({ ok, j }) => {
        if (!ok || !j.ok) return setFailed(true);
        const d: ProfileData = {
          handle: typeof j.handle === "string" ? j.handle : null,
          photo: typeof j.photo === "string" ? j.photo : photoFallback,
          avatarPick: (typeof j.avatarPick === "string" ? j.avatarPick : null) as AvatarPick,
          memberSince: typeof j.memberSince === "string" ? j.memberSince : null,
          activeDays: Number(j.activeDays) || 0,
          kinds: (j.kinds && typeof j.kinds === "object" ? j.kinds : {}) as Record<string, number>,
          totalPoints: Number(j.totalPoints) || 0,
          monthPoints: Number(j.monthPoints) || 0,
          dailyCap: Number(j.dailyCap) || 5,
        };
        setP(d);
        setDraft(d.handle ?? "");
        setPick(d.avatarPick);
      })
      .catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!p) return;
    setBusy(true);
    setMsg(null);
    try {
      let next = p;
      if (draft.trim().replace(/^@/, "").toLowerCase() !== (p.handle ?? "")) {
        const { ok, j } = await post("/api/community/handle", { handle: draft });
        if (!ok || !j.ok) return setMsg({ ok: false, text: typeof j.error === "string" ? j.error : "Couldn't save your name. Try again." });
        next = { ...next, handle: typeof j.handle === "string" ? j.handle : null };
      }
      if (pick !== p.avatarPick) {
        const { ok, j } = await post("/api/community/avatar", { pick: pick ?? "" });
        if (!ok || !j.ok) return setMsg({ ok: false, text: typeof j.error === "string" ? j.error : "Couldn't save your picture. Try again." });
        next = { ...next, avatarPick: (typeof j.avatarPick === "string" ? j.avatarPick : null) as AvatarPick };
      }
      setP(next);
      setEditing(false);
      setMsg({ ok: true, text: "Saved. Your profile is the same on every one of our card sites." });
    } catch {
      setMsg({ ok: false, text: "Couldn't save. Try again." });
    } finally {
      setBusy(false);
    }
  }

  const name = p?.handle ? `@${p.handle}` : displayName;
  const since = sinceLine(p?.memberSince ?? null);
  const badges = p ? badgesFor(p, member) : [];
  const contributions = p ? Object.values(p.kinds).reduce((a, b) => a + b, 0) : 0;
  const shownPick = editing ? pick : p?.avatarPick ?? null;

  return (
    <section id="profile" className="card-surface scroll-mt-24 overflow-hidden" aria-labelledby="profile-h">
      <div className="h-16 bg-gradient-to-r from-brand-600 to-brand-400 sm:h-20" />
      <div className="-mt-9 flex flex-col items-start gap-3 px-5 sm:-mt-10 sm:flex-row sm:items-end sm:gap-4 sm:px-6">
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="group relative shrink-0 rounded-[28%] border-4 border-ink-900 shadow-xl"
          aria-label="Change your profile picture"
        >
          <Avatar pick={shownPick} photo={p ? p.photo : photoFallback} who={p?.handle || displayName} size={80} />
          <span aria-hidden className="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full border-2 border-ink-900 bg-brand-500 text-xs text-white transition group-hover:scale-110">✎</span>
        </button>
        <div className="w-full min-w-0 flex-1 pb-1">
          <h1 id="profile-h" className="truncate text-2xl font-extrabold text-white sm:text-3xl">{name}</h1>
          <p className="text-sm text-slate-400">
            {email}
            {since ? ` · Member since ${since}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 pb-1">
          {member ? (
            <span className="chip bg-gold/15 text-gold">★ Premium</span>
          ) : (
            <span className="chip bg-ink-800 text-slate-300">Free account</span>
          )}
          {!editing && (
            <button type="button" onClick={() => setEditing(true)} className="btn-ghost min-h-8 px-3 py-1 text-xs">
              Edit profile
            </button>
          )}
          {actions}
        </div>
      </div>

      {editing && p && (
        <form onSubmit={save} className="mx-5 mt-4 rounded-xl border border-ink-700 p-4 sm:mx-6">
          <label className="block text-sm font-semibold" htmlFor="profile-name">Community name</label>
          <p className="text-xs text-slate-400">Shown on the deals you vouch for and on the monthly Top deal hunters. Letters, numbers and _.</p>
          <span className="mt-2 flex items-center rounded-lg border border-ink-700 bg-ink-950 px-3 focus-within:ring-2 focus-within:ring-brand-500">
            <span className="text-slate-400" aria-hidden>@</span>
            <input id="profile-name" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={21} placeholder="pick_a_name" autoComplete="off" className="min-w-0 flex-1 bg-transparent py-2 pl-1 text-white focus-visible:outline-none" />
          </span>

          <p className="mt-4 text-sm font-semibold">Picture</p>
          <div className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-7" role="radiogroup" aria-label="Profile picture">
            {p.photo && (
              <button type="button" role="radio" aria-checked={pick === "photo" || (pick === null && !!p.photo)} onClick={() => setPick("photo")} className={`rounded-[30%] p-0.5 ring-2 ring-offset-2 ring-offset-ink-900 transition ${pick === "photo" || pick === null ? "ring-brand-500" : "ring-transparent hover:ring-ink-600"}`} title="Your account photo">
                <Avatar pick="photo" photo={p.photo} who={info.who} size={48} fluid />
              </button>
            )}
            {!p.photo && (
              <button type="button" role="radio" aria-checked={pick === null} onClick={() => setPick(null)} className={`rounded-[30%] p-0.5 ring-2 ring-offset-2 ring-offset-ink-900 transition ${pick === null ? "ring-brand-500" : "ring-transparent hover:ring-ink-600"}`} title="Your initial">
                <Avatar pick={null} who={draft || info.who} size={48} fluid />
              </button>
            )}
            {AVATAR_PRESETS.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={pick === id} onClick={() => setPick(id)} title={AVATAR_ART[id].label} className={`rounded-[30%] p-0.5 ring-2 ring-offset-2 ring-offset-ink-900 transition ${pick === id ? "ring-brand-500" : "ring-transparent hover:ring-ink-600"}`}>
                <Avatar pick={id} who="" size={48} fluid />
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="btn-primary min-h-10 px-5">{busy ? "Saving…" : "Save profile"}</button>
            <button type="button" onClick={() => { setEditing(false); setDraft(p.handle ?? ""); setPick(p.avatarPick); setMsg(null); }} className="btn-ghost min-h-10 px-4">Cancel</button>
          </div>
        </form>
      )}
      <p role="status" aria-live="polite" className={`px-5 text-sm sm:px-6 ${msg ? "mt-3" : ""} ${msg?.ok ? "text-brand-300" : "text-red-400"}`}>{msg?.text ?? ""}</p>

      {p && (
        <>
          <div className="mt-4 grid grid-cols-3 gap-2 px-5 sm:px-6">
            <Stat value={p.totalPoints.toLocaleString("en-AU")} label="Points" />
            <Stat value={contributions.toLocaleString("en-AU")} label="Times helped" />
            <Stat value={p.activeDays.toLocaleString("en-AU")} label="Days active" />
          </div>
          <div className="px-5 pb-5 pt-4 sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Badges</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {badges.map((b) => (
                <li key={b.key} title={b.got ? b.label : `${b.label}: ${b.how}`} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${b.got ? "border-brand-500/40 bg-brand-500/15 text-brand-300" : "border-dashed border-ink-700 text-slate-500"}`}>
                  <span aria-hidden>{b.got ? "★" : "○"}</span>
                  {b.label}
                  {!b.got && <span className="sr-only">: not yet. {b.how}</span>}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-400">
              Vote on deals, flag sold-out ones, answer the collector pulse and log your pulls to earn points (up to {p.dailyCap} a day). This month: {p.monthPoints} {p.monthPoints === 1 ? "point" : "points"}.
            </p>
          </div>
        </>
      )}
      {!p && !failed && <div className="mt-4 h-24 animate-pulse px-5 pb-5 sm:px-6" aria-busy="true"><div className="h-full rounded-xl bg-ink-800" /></div>}
      {failed && <p className="px-5 pb-5 pt-3 text-sm text-slate-400 sm:px-6">Your profile couldn&apos;t load just now. Your alerts and collection below still work.</p>}
    </section>
  );
}
