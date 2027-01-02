"use client";

import { STREAK_CAP } from "@/lib/streak";
import { BONUS_190_FROM, bonusShown } from "@/lib/giveaway";
import { rememberEbayMark } from "@/lib/ebay-bonus-tag";
import { useEffect, useState, type ReactNode } from "react";

// The giveaway entry panel (owner, 2026-11-22: "a point system ... as nice and aesthetic and usable and user friendly as possible").
// Portable on purpose: it knows nothing about sessions or tokens. RiftCompare passes calls to /api/giveaway, the sister sites
// (a byte-for-byte copy in their repos) calls to riftcompare.com/api/sister-giveaway. Points rules: lib/giveaway.ts.

export type Me = {
  state: "upcoming" | "open" | "closed";
  signedIn: boolean;
  emailVerified?: boolean;
  entered?: boolean;
  points?: number;
  breakdown?: { entry: number; bonus: number; bonusVia: string | null; checkin: number; referral: number; contribution?: number; discord?: number; share?: number; igFollow?: number; igSteps?: number; ebay?: number; referralsCounted: number; starCounted?: number };
  /** What each way of earning is worth this round (RiftCompare lib/giveaway.ts weightsOf); older APIs send none: WEIGHTS below. */
  weights?: Weights;
  /** The Instagram handle the entrant said follows us this round. */
  igFollow?: { handle: string } | null;
  /** The round's Instagram post: follow, like and tag a friend (RiftCompare lib/giveaway-ig.ts); null or absent without one. */
  igSteps?: { post: string; points: number; name: string; status: string | null; reason: string | null } | null;
  /** The eBay purchase bonus (RiftCompare lib/ebay-bonus.ts); null or absent where it isn't on for this account. */
  ebay?: EbayBonus | null;
  /** The entrant's own shared posts (lib/giveaway.ts SHARE_POINTS); older APIs send none. */
  shares?: { host: string; kind: string; status: string; reason: string | null }[];
  checkins?: number;
  checkedInToday?: boolean;
  streak?: number;
  /** "streak" rounds (lib/streak.ts) score 1, 2, 3 ... a day; "flat" rounds 5 a day. Older APIs send neither: flat. */
  checkinRule?: "flat" | "streak";
  checkinToday?: number;
  checkinTomorrow?: number;
  premium?: boolean;
  showName?: boolean;
  tickets?: { from: number; to: number; total: number } | null;
  inviteUrl?: string;
  referralPoints?: number;
  starReferralPoints?: number;
  starFriendCheckins?: number;
  error?: string;
};

export interface EbayBonus {
  points: number;
  max: number;
  holdDays: number;
  mark: string | null;
  until: string;
  preview: boolean;
  purchases: EbayPurchase[];
}
export interface EbayPurchase {
  day: string;
  status: "pending" | "confirmed" | "returned";
  countsFrom: string;
}
const dayText = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** One purchase in words: "✓ Bought 1 Dec 2026: +50 points". */
export function purchaseLine(p: EbayPurchase, points: number): string {
  if (p.status === "confirmed") return `✓ Bought ${dayText(p.day)}: +${points} points`;
  if (p.status === "returned") return `✗ Bought ${dayText(p.day)}: returned or cancelled, no points`;
  return `⏳ Bought ${dayText(p.day)}: +${points} from about ${dayText(p.countsFrom)}, once eBay confirms it wasn't returned`;
}

export interface PanelApi {
  load: () => Promise<Me>;
  act: (action: Action, extra?: Record<string, unknown>) => Promise<Me>;
  /** Called once the account has entered (the corner card stands down). */
  onEntered?: () => void;
}

type Action = "enter" | "checkin" | "claim-bonus" | "show-name" | "discord" | "share" | "ig-follow";

export type Weights = {
  entry: number;
  checkinMax: number;
  igFollow: number;
  discord: number;
  referral: number;
  starReferral: number;
  igShare: number;
  social: number;
  maxShares: number;
  siteLink: number;
  bonus: number;
};
// The owner's ladder (2026-12-15), as multiples of being a member: check-in 1x a day, Instagram follow 2x, Discord 3x, friend 10x,
// Instagram share 10x (both raised 18 Dec), Premium 20x. The API sends the round's own numbers; these are only the fallback.
export const WEIGHTS: Weights = { entry: 10, checkinMax: 10, igFollow: 20, discord: 30, referral: 100, starReferral: 200, igShare: 100, social: 30, maxShares: 3, siteLink: 100, bonus: 190 };
export const OUR_INSTAGRAM = "riftcompare";
const IG_URL = `https://www.instagram.com/${OUR_INSTAGRAM}/`;

const fmt = (n: number) => n.toLocaleString("en-AU");
const times = (pts: number, w: Weights) => `×${Math.round((pts / w.entry) * 10) / 10}`;

// Joining our Discord hub is worth DISCORD_POINTS (RiftCompare lib/giveaway.ts, 2026-12-07). The member runs /giveaway in the hub;
// the bot's button opens this page with a signed code in the #fragment. It is kept in this browser (it outlives a sign-in round trip)
// and redeemed once the account has entered. The code proves the hub membership: nothing here can claim the points without it.
export const DISCORD_HUB = "https://discord.gg/G2xbDSmD75";
export const DISCORD_POINTS = 30;
const DISCORD_KEY = "gw-discord-code";
function keptDiscordCode(): string | null {
  try {
    const h = new URLSearchParams(location.hash.replace(/^#/, "")).get("discord");
    if (h) {
      localStorage.setItem(DISCORD_KEY, h);
      history.replaceState(null, "", location.pathname + location.search);
    }
    return localStorage.getItem(DISCORD_KEY);
  } catch {
    return null;
  }
}
function dropDiscordCode() {
  try {
    localStorage.removeItem(DISCORD_KEY);
  } catch {
    /* fine */
  }
}

export function GiveawayPanel({
  api,
  signIn,
  premiumHref,
  watchHint,
  ebayHref,
  closesText,
  after,
}: {
  api: PanelApi;
  /** Shown under an entrant's points: the site's next steps (its Discord and Telegram deal hub). */
  after?: ReactNode;
  /** What a signed-out visitor sees: the site's own sign-in button. */
  signIn: ReactNode;
  premiumHref?: string;
  /** "watch any card's price" in this site's words. */
  watchHint: ReactNode;
  /** This site's own tagged eBay search, for the purchase bonus card. */
  ebayHref?: string;
  closesText: string;
}) {
  const [me, setMe] = useState<Me | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState("");
  const [ig, setIg] = useState("");
  const [copied, setCopied] = useState(false);
  const [copiedComment, setCopiedComment] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api
      .load()
      .then((m) => {
        if (!live) return;
        setMe(m);
        if (m.entered) api.onEntered?.();
      })
      .catch(() => live && setMe({ state: "open", signedIn: false }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(action: Action, extra: Record<string, unknown> = {}, note?: string) {
    setBusy(action);
    setError(null);
    try {
      const before = me?.points ?? 0;
      const m = await api.act(action, extra);
      if (m.error) setError(m.error);
      else {
        setMe(m);
        if (m.entered) api.onEntered?.();
        const gained = (m.points ?? 0) - before;
        if (gained > 0) setFlash(note ?? `+${gained} points`);
        if (action === "enter") {
          try {
            (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag?.("event", "giveaway_enter", {});
          } catch {
            /* analytics never blocks */
          }
        }
      }
    } catch {
      setError("Couldn't save that. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  // A /giveaway code from the Discord hub: redeemed once this account has entered (the server checks it and allows it once a round).
  useEffect(() => {
    if (!me?.entered || me.state !== "open") return;
    const code = keptDiscordCode();
    if (!code) return;
    if ((me.breakdown?.discord ?? 0) > 0) return dropDiscordCode();
    dropDiscordCode();
    void run("discord", { discordCode: code }, `+${me.weights?.discord ?? DISCORD_POINTS} points for joining our Discord`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.entered, me?.state]);

  // This account's mark for eBay links, kept only while it is signed in, entered and the round is open (lib/ebay-bonus-tag.ts).
  useEffect(() => {
    if (me && !me.error) rememberEbayMark(me.signedIn ? me.ebay?.mark : null, me.ebay?.until);
  }, [me]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2400);
    return () => clearTimeout(t);
  }, [flash]);

  async function copyInvite() {
    if (!me?.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(me.inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the link is on screen to copy by hand */
    }
  }

  const shell = "gw-panel relative mt-5 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5";
  if (!me) return <div className={shell} style={{ minHeight: 148 }} aria-busy="true" />;
  if (me.state === "upcoming") return <div className={shell}>Entries open soon.</div>;
  const err = error && (
    <p className="mt-3 text-sm text-red-400" role="alert">
      {error}
    </p>
  );

  if (!me.signedIn) {
    if (me.state === "closed") return <div className={shell}>Entries have closed. The winner is drawn live from a public random number and shown on this page.</div>;
    return (
      <div className={shell}>
        <p className="text-lg font-semibold">Enter free in about 20 seconds</p>
        <p className="mt-1 text-sm opacity-80">Sign in with Google or an email link, then press Enter. Your account is all you need, now and for every giveaway after.</p>
        <div className="mt-4">{signIn}</div>
      </div>
    );
  }
  if (!me.emailVerified)
    return <div className={shell}>Please confirm your email address first (check your inbox for our message), then come back and press Enter. We need it to reach the winner.</div>;

  if (!me.entered) {
    if (me.state === "closed") return <div className={shell}>Entries have closed. Thanks for looking: the next giveaway opens soon.</div>;
    return (
      <div className={shell}>
        <p className="text-lg font-semibold">You&apos;re one tap away</p>
        <p className="mt-1 text-sm opacity-80">
          Entering gives you <b>{(me.weights ?? WEIGHTS).entry} points</b>
          {me.premium ? (
            <>
              , and as a Premium member you get <b>{fmt((me.weights ?? WEIGHTS).entry + bonusShown())}</b> straight away (×{Math.round(((me.weights ?? WEIGHTS).entry + bonusShown()) / (me.weights ?? WEIGHTS).entry)})
            </>
          ) : null}
          . Every point is a ticket in the draw, and then you can multiply them.
        </p>
        <button type="button" onClick={() => run("enter", {}, "You're in!")} disabled={!!busy} className="btn-primary mt-4 w-full sm:w-auto">
          {busy ? "Entering…" : "Enter the giveaway"}
        </button>
        {err}
      </div>
    );
  }

  const streakRule = me.checkinRule === "streak";
  const ciToday = me.checkinToday ?? (streakRule ? 1 : 5);
  const ciTomorrow = me.checkinTomorrow ?? (streakRule ? 2 : 5);
  const b = me.breakdown ?? { entry: 10, bonus: 0, bonusVia: null, checkin: 0, referral: 0, referralsCounted: 0 };
  const points = me.points ?? 0;
  const parts = [
    { label: "Entry", v: b.entry, cls: "bg-brand-500" },
    { label: b.bonusVia === "premium" ? "Premium" : "Bonus", v: b.bonus, cls: "bg-gold" },
    { label: "Check-ins", v: b.checkin, cls: "bg-sky-400" },
    { label: "Friends", v: b.referral, cls: "bg-fuchsia-400" },
    { label: "Instagram", v: (b.igFollow ?? 0) + (b.igSteps ?? 0), cls: "bg-pink-400" },
    { label: "Discord", v: b.discord ?? 0, cls: "bg-[#818cf8]" },
    { label: "Shares", v: b.share ?? 0, cls: "bg-orange-400" },
    { label: "eBay", v: b.ebay ?? 0, cls: "bg-blue-400" },
    { label: "Community", v: b.contribution ?? 0, cls: "bg-emerald-400" },
  ].filter((p) => p.v > 0);
  const open = me.state === "open";
  const steps = me.igSteps ?? null;
  const stepsDone = (b.igSteps ?? 0) > 0;
  const comment = steps ? `@yourfriend RiftCompare: ${steps.name || "your username"}` : "";
  const w = me.weights ?? WEIGHTS;
  const sharesNow = me.shares ?? [];
  const igShared = sharesNow.some((x) => x.host === "instagram.com" && x.status !== "refused");
  const sharing = Date.now() >= Date.parse(BONUS_190_FROM);
  const go = (id: string) => () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" });
  // The ladder (owner, 2026-12-15: "show members clearly how to earn each multiplier and what they have now").
  const ladder = [
    { id: "", label: "Be a member", x: times(w.entry, w), pts: `+${w.entry}`, done: true, have: "✓ You're in" },
    ...(steps ? [{ id: "gw-igpost", label: "Follow, like and tag a friend", x: times(steps.points, w), pts: `+${steps.points}`, done: stepsDone, have: stepsDone ? "✓ Yours" : "How" }] : []),
    { id: "gw-checkin", label: "Daily check-in", x: `up to ${times(w.checkinMax, w)} a day`, pts: `+${ciToday} today`, done: !!me.checkedInToday, have: me.checkedInToday ? "✓ Done today" : "Check in" },
    ...(w.igFollow > 0 ? [{ id: "gw-ig", label: "Follow us on Instagram", x: times(w.igFollow, w), pts: `+${w.igFollow}`, done: !!me.igFollow, have: me.igFollow ? `✓ @${me.igFollow.handle}` : "Add" }] : []),
    { id: "gw-discord", label: "Join our Discord", x: times(w.discord, w), pts: `+${w.discord}`, done: (b.discord ?? 0) > 0, have: (b.discord ?? 0) > 0 ? "✓ Yours" : "Join" },
    { id: "invite", label: "Invite a friend", x: `${times(w.referral, w)} each`, pts: `+${w.referral} each`, done: b.referralsCounted > 0, have: b.referralsCounted > 0 ? `✓ ${b.referralsCounted} so far` : "Copy link" },
    ...(sharing ? [{ id: "gw-share", label: "Share it on your Instagram", x: times(w.igShare, w), pts: `+${w.igShare}`, done: igShared, have: igShared ? "✓ Counted" : "Add post" }] : []),
    ...(me.ebay ? [{ id: "gw-ebay", label: "Buy on eBay", x: `${times(me.ebay.points, w)} each`, pts: `+${me.ebay.points} each`, done: (b.ebay ?? 0) > 0, have: (b.ebay ?? 0) > 0 ? `✓ +${b.ebay}` : "How" }] : []),
    { id: "gw-bonus", label: "Premium", x: times(w.entry + w.bonus, w), pts: `+${w.bonus}`, done: b.bonus > 0, have: b.bonus > 0 ? (b.bonusVia === "premium" ? "✓ Premium" : "✓ Free bonus") : "Get it" },
  ];

  return (
    <div className={shell} role="status">
      {flash && (
        <span className="gw-flash pointer-events-none absolute right-4 top-3 rounded-full bg-gold px-3 py-1 text-sm font-bold text-black" aria-live="polite">
          {flash}
        </span>
      )}
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide opacity-70">{open ? "Your points" : "Your final points"}</p>
          <p className="mt-0.5 text-4xl font-extrabold tabular-nums">{fmt(points)}</p>
        </div>
        <p className="text-right text-sm opacity-80">
          {fmt(points)} {points === 1 ? "ticket" : "tickets"} in the draw
          {me.tickets && (
            <>
              <br />
              <span className="font-semibold">
                #{fmt(me.tickets.from)} to #{fmt(me.tickets.to)} of {fmt(me.tickets.total)}
              </span>
            </>
          )}
        </p>
      </div>
      {/* Where the points came from: one bar, one colour a source. */}
      <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
        {parts.map((p) => (
          <span key={p.label} className={`${p.cls} h-full`} style={{ width: `${(100 * p.v) / Math.max(points, 1)}%` }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-80">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span className={`inline-block h-2 w-2 rounded-full ${p.cls}`} aria-hidden="true" />
            {p.label} {fmt(p.v)}
          </li>
        ))}
      </ul>

      {open && (
        <div className="mt-4 rounded-xl border border-gold/30 p-3">
          <p className="text-sm font-semibold">Multiply your tickets</p>
          <ol className="mt-2 divide-y divide-white/10 text-sm">
            {ladder.map((r) => (
              <li key={r.label} className="flex items-center gap-2 py-1.5">
                <span className={`w-16 flex-none font-extrabold tabular-nums ${r.label === "Premium" ? "text-gold text-base" : ""}`}>{r.x.replace(/^up to /, "")}</span>
                <span className="min-w-0 flex-1">
                  {r.label}
                  <span className="opacity-60"> · {r.pts}</span>
                </span>
                {r.done || !r.id ? (
                  <span className="flex-none text-xs opacity-80">{r.have}</span>
                ) : (
                  <button type="button" onClick={go(r.id)} className="flex-none rounded-md border border-white/20 px-2 py-0.5 text-xs font-semibold hover:bg-white/10">
                    {r.have}
                  </button>
                )}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs opacity-70">
            ×1 is what being a member earns ({w.entry} tickets). Premium&apos;s ×{Math.round((w.entry + w.bonus) / w.entry)} is free too: watch any price or claim the free bonus below.
          </p>
        </div>
      )}

      {open && (
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
          {/* The round's Instagram post: all the steps, one bonus, added by the weekly check (owner, 2027-01-02) */}
          {steps && (
            <div id="gw-igpost" className="scroll-mt-24 rounded-xl border border-pink-400/50 p-3 sm:col-span-2">
              <p className="font-semibold">
                Our Instagram post · <span className="text-pink-400">+{steps.points}</span> <span className="opacity-70">({times(steps.points, w)})</span>
              </p>
              {stepsDone ? (
                <p className="mt-0.5 text-sm opacity-80">✓ Yours. Keep the follow, the like and the comment until the draw: we check the winner&apos;s.</p>
              ) : (
                <>
                  <p className="mt-0.5 text-sm opacity-80">
                    Do all of it on{" "}
                    <a href={steps.post} target="_blank" rel="noopener" className="underline">
                      this post
                    </a>
                    : follow @{OUR_INSTAGRAM}, like the post, and comment with a friend tagged and your RiftCompare username. We check every Monday, so your
                    tickets arrive then.
                  </p>
                  {steps.reason && <p className="mt-1 text-sm text-pink-400">{steps.reason}</p>}
                  <div className="mt-2 flex items-center gap-2">
                    <code className="min-w-0 flex-1 break-words rounded-lg bg-black/30 px-2 py-2 text-xs">{comment}</code>
                    <button
                      type="button"
                      onClick={() =>
                        navigator.clipboard.writeText(comment).then(
                          () => setCopiedComment(true),
                          () => {}, // the comment is on screen to copy by hand
                        )
                      }
                      className="shrink-0 rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold hover:bg-white/10"
                    >
                      {copiedComment ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <a href={steps.post} target="_blank" rel="noopener" className="mt-2 block w-full rounded-lg bg-pink-400 px-3 py-2 text-center text-sm font-semibold text-black hover:brightness-110">
                    Open the post on Instagram
                  </a>
                </>
              )}
            </div>
          )}

          {/* Daily check-in */}
          <div id="gw-checkin" className="scroll-mt-24 rounded-xl border border-white/10 p-3">
            <p className="font-semibold">Daily check-in · +{ciToday}</p>
            <p className="mt-0.5 text-sm opacity-80">
              {me.checkedInToday ? `Done for today. Come back tomorrow for ${ciTomorrow} more.` : streakRule ? `Each day in a row is worth one more point, up to ${STREAK_CAP} a day. Miss a day and it starts again at 1.` : "Tap once a day while the giveaway is open."}
              {(me.streak ?? 0) > 1 && <> {me.streak}-day streak.</>}
            </p>
            <button
              type="button"
              onClick={() => run("checkin")}
              disabled={!!busy || me.checkedInToday}
              className={`mt-2 w-full rounded-lg px-3 py-2 text-sm font-semibold ${me.checkedInToday ? "cursor-default bg-white/5 opacity-60" : "bg-sky-400 text-black hover:brightness-110"}`}
            >
              {me.checkedInToday ? "✓ Checked in today" : busy === "checkin" ? "Checking in…" : `Check in · +${ciToday}`}
            </button>
          </div>

          {/* The bonus: Premium automatically, free by a watch or a claim */}
          <div id="gw-bonus" className="scroll-mt-24 rounded-xl border border-white/10 p-3">
            <p className="font-semibold">
              Premium bonus · +{bonusShown()} <span className="text-gold">({times(w.entry + bonusShown(), w)})</span>
            </p>
            {b.bonus > 0 ? (
              <p className="mt-0.5 text-sm opacity-80">
                ✓ Yours{b.bonusVia === "premium" ? " as a Premium member" : b.bonusVia === "watch" ? " for watching a price" : ""}.
              </p>
            ) : (
              <>
                <p className="mt-0.5 text-sm opacity-80">
                  Free: {watchHint}, or claim it here. {premiumHref ? <a href={premiumHref} className="underline">Premium</a> : "Premium"} members get it automatically.
                </p>
                <button type="button" onClick={() => run("claim-bonus")} disabled={!!busy} className="mt-2 w-full rounded-lg bg-gold px-3 py-2 text-sm font-semibold text-black hover:brightness-110">
                  {busy === "claim-bonus" ? "Claiming…" : `Claim the free bonus · +${bonusShown()}`}
                </button>
              </>
            )}
          </div>

          {/* Follows us on Instagram: the entrant's own word, checked by hand on the winner (Instagram can't list followers) */}
          {w.igFollow > 0 && (
            <div id="gw-ig" className="scroll-mt-24 rounded-xl border border-white/10 p-3">
              <p className="font-semibold">
                Follow us on Instagram · +{w.igFollow} <span className="opacity-70">({times(w.igFollow, w)})</span>
              </p>
              {me.igFollow ? (
                <p className="mt-0.5 text-sm opacity-80">✓ @{me.igFollow.handle}. We check the winner follows before the prize is posted.</p>
              ) : (
                <>
                  <p className="mt-0.5 text-sm opacity-80">
                    Follow{" "}
                    <a href={IG_URL} target="_blank" rel="noopener" className="underline">
                      @{OUR_INSTAGRAM}
                    </a>
                    , then type your username. Instagram doesn&apos;t let us see followers automatically, so we check the winner&apos;s by hand; not following voids a win.
                  </p>
                  <form
                    className="mt-2 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!ig.trim()) return;
                      void run("ig-follow", { igHandle: ig.trim() }, `+${w.igFollow} points for following us`).then(() => setIg(""));
                    }}
                  >
                    <input
                      value={ig}
                      onChange={(e) => setIg(e.target.value)}
                      placeholder="@yourname"
                      autoCapitalize="none"
                      autoCorrect="off"
                      aria-label="Your Instagram username"
                      className="min-w-0 flex-1 rounded-lg border border-white/15 bg-transparent px-3 py-2 text-base"
                    />
                    <button type="submit" disabled={busy === "ig-follow"} className="rounded-lg bg-pink-400 px-3 py-2 text-sm font-semibold text-black hover:brightness-110">
                      {busy === "ig-follow" ? "Adding…" : "Add"}
                    </button>
                  </form>
                </>
              )}
            </div>
          )}

          {/* Joined our Discord hub: proved by the hub's /giveaway command */}
          <div id="gw-discord" className={`scroll-mt-24 rounded-xl border border-white/10 p-3 ${w.igFollow > 0 ? "" : "sm:col-span-2"}`}>
            <p className="font-semibold">
              Join our Discord · +{w.discord} <span className="opacity-70">({times(w.discord, w)})</span>
            </p>
            {(b.discord ?? 0) > 0 ? (
              <p className="mt-0.5 text-sm opacity-80">✓ Yours, thanks for being in the server.</p>
            ) : (
              <>
                <p className="mt-0.5 text-sm opacity-80">
                  Join TCG Deals &amp; Restocks, our free Discord, then type <code>/giveaway</code> in any room there and tap this giveaway&apos;s button. Your {w.discord}{" "}
                  points land here. Once per giveaway.
                </p>
                <a href={DISCORD_HUB} target="_blank" rel="noopener" className="mt-2 block w-full rounded-lg bg-[#818cf8] px-3 py-2 text-center text-sm font-semibold text-black hover:brightness-110">
                  {busy === "discord" ? "Adding your points…" : "Join the Discord"}
                </a>
              </>
            )}
          </div>

          {/* Shared posts (owner, 2026-12-10): SHARE_POINTS a social post, LINK_POINTS a nofollow link from the entrant's own site */}
          {sharing && (
            <div id="gw-share" className="scroll-mt-24 rounded-xl border border-white/10 p-3 sm:col-span-2">
              <p className="font-semibold">
                Share it · <span className="text-pink-400">+{w.igShare} on your Instagram ({times(w.igShare, w)})</span>, +{w.social} elsewhere
              </p>
              <p className="mt-0.5 text-sm opacity-80">
                Post this giveaway on your own Instagram (a post or reel, tag @{OUR_INSTAGRAM} and say #giveaway): +{w.igShare}. On X, TikTok, Threads, Bluesky,
                YouTube or Facebook with a link and #giveaway: +{w.social} a platform. Up to {w.maxShares} platforms. Wrote about it on your own blog or forum? A
                rel=&quot;nofollow&quot; link to us is +{w.siteLink}, once. Paste the link to your public post below. Reddit posts don&apos;t count, and a fake post
                voids a win.
              </p>
              {sharesNow.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm">
                  {sharesNow.map((x, i) => (
                    <li key={i}>
                      {x.status === "refused" ? "✗" : "✓"} {x.host}
                      {x.status === "refused" ? `: ${x.reason ?? "not counted"}` : x.status === "trust" ? " (counted; checked by hand if you win)" : " (counted)"}
                    </li>
                  ))}
                </ul>
              )}
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!shareUrl.trim()) return;
                  void run("share", { shareUrl: shareUrl.trim() }).then(() => setShareUrl(""));
                }}
              >
                <input
                  type="url"
                  inputMode="url"
                  value={shareUrl}
                  onChange={(e) => setShareUrl(e.target.value)}
                  placeholder="https://… your post"
                  aria-label="Link to your post about the giveaway"
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-transparent px-3 py-2 text-base"
                />
                <button type="submit" disabled={busy === "share"} className="rounded-lg bg-orange-400 px-3 py-2 text-sm font-semibold text-black hover:brightness-110">
                  {busy === "share" ? "Checking…" : "Add"}
                </button>
              </form>
            </div>
          )}

          {/* The eBay purchase bonus: only where RiftCompare says it is on for this account */}
          {me.ebay && (
            <div id="gw-ebay" className="scroll-mt-24 rounded-xl border border-white/10 p-3 sm:col-span-2">
              <p className="font-semibold">
                Buy on eBay · +{me.ebay.points} each <span className="opacity-70">({times(me.ebay.points, w)})</span>
                {me.ebay.preview && <span className="ml-2 text-xs font-normal opacity-70">Test account only, waiting for eBay&apos;s approval</span>}
              </p>
              <p className="mt-0.5 text-sm opacity-80">
                Buy anything on eBay after tapping an eBay link on this site while you&apos;re signed in: +{me.ebay.points} whatever the price, up to{" "}
                {me.ebay.max} purchases a giveaway. The points arrive once eBay confirms the purchase and {me.ebay.holdDays} days have passed. Returned or
                cancelled orders get nothing. Points are only tickets, never money, and you never need to buy: every free way here stays open.
              </p>
              {me.ebay.purchases.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm">
                  {me.ebay.purchases.map((p, i) => (
                    <li key={i}>{purchaseLine(p, me.ebay!.points)}</li>
                  ))}
                </ul>
              )}
              {ebayHref && (
                <a href={ebayHref} target="_blank" rel="sponsored noopener" className="mt-2 block w-full rounded-lg bg-blue-400 px-3 py-2 text-center text-sm font-semibold text-black hover:brightness-110">
                  Shop on eBay
                </a>
              )}
              <p className="mt-1 text-xs opacity-70">Ad: we earn a commission from eBay. eBay doesn&apos;t sponsor or run this giveaway.</p>
            </div>
          )}

          {/* Invite friends (#invite: the ladder and the strips link here) */}
          <div id="invite" className="scroll-mt-24 rounded-xl border border-white/10 p-3 sm:col-span-2">
            <p className="font-semibold">
              Invite friends · +{me.referralPoints ?? w.referral} each <span className="opacity-70">({times(me.referralPoints ?? w.referral, w)})</span>,{" "}
              <span className="text-fuchsia-400">+{me.starReferralPoints ?? 100}</span> for a star friend
            </p>
            <p className="mt-0.5 text-sm opacity-80">
              +{me.referralPoints ?? w.referral} for each friend who makes a free account with your link and confirms their email (up to 10). They become a
              star friend, worth {me.starReferralPoints ?? 100}, when they take Premium or check in on {me.starFriendCheckins ?? 3} days. So far:{" "}
              {b.referralsCounted} {b.referralsCounted === 1 ? "friend" : "friends"}
              {(b.starCounted ?? 0) > 0 && <>, {b.starCounted} ⭐</>}.
            </p>
            {me.inviteUrl && (
              <div className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-black/30 px-2 py-2 text-xs">{me.inviteUrl}</code>
                <button type="button" onClick={copyInvite} className="shrink-0 rounded-lg bg-fuchsia-400 px-3 py-2 text-sm font-semibold text-black hover:brightness-110">
                  {copied ? "Copied" : "Copy link"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={me.showName !== false} disabled={!!busy || !open} onChange={(e) => run("show-name", { showName: e.target.checked })} />
          Show my first name on the leaderboard
        </label>
        <span className="opacity-70">{open ? `Closes ${closesText}` : "Entries closed"}</span>
      </div>
      {after && <div className="mt-4 border-t border-white/10 pt-3 text-sm">{after}</div>}
      {err}
    </div>
  );
}
