import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AccountsExport, type ExportUser } from "@/components/admin/AccountsExport";
import { GrantPremiumForm } from "@/components/admin/GrantPremiumForm";
import { TierFloorForm } from "@/components/admin/TierFloorForm";
import { NOT_SEED_WHERE } from "@/lib/premium";
import { stripeEnabled } from "@/lib/stripe";
import { fetchAllSubscriptions, splitPremiumAccounts } from "@/lib/subscription-metrics";
import { DexTab } from "./DexTab";
import { SISTER_PREMIUM_SITES } from "@/lib/sister-premium";
import { loadWatchFunnel, pct, type FunnelRow } from "@/lib/watch-funnel";

export const dynamic = "force-dynamic";

// Admin-only — self-noindex (robots.ts doesn't block /admin) + gated below.
export const metadata: Metadata = {
  title: "Accounts",
  robots: { index: false, follow: false },
};

const TAKE = 500; // cap the list; use the search box to find older accounts.

export default async function AccountsAdminPage({
  searchParams,
}: {
  searchParams: { key?: string; q?: string; f?: string; site?: string };
}) {
  const token = process.env.ADMIN_TOKEN;
  const keyOk = !!token && searchParams.key === token;
  const me = await getCurrentUser();
  if (!(keyOk || me?.isAdmin)) notFound(); // don't reveal the page exists

  const sisterTab = SISTER_PREMIUM_SITES.find((s) => s.key === searchParams.site) ?? null;
  const q = (searchParams.q ?? "").trim();
  const FILTERS = ["paid", "plus", "premium", "verified", "active"] as const;
  const filter = (FILTERS as readonly string[]).includes(searchParams.f ?? "")
    ? (searchParams.f as (typeof FILTERS)[number])
    : null;
  const keySuffix = keyOk && !me?.isAdmin ? `&key=${encodeURIComponent(token!)}` : "";


  const tabKey = keyOk && !me?.isAdmin ? `key=${encodeURIComponent(token!)}` : "";
  const tabBar = (
    <div className="mt-3 flex gap-1.5">
      {([["", "RiftCompare"], ...SISTER_PREMIUM_SITES.map((s) => [s.key, s.name] as const)] as const).map(([k, label]) => {
        const qs = [k ? `site=${k}` : "", tabKey].filter(Boolean).join("&");
        const on = k === (sisterTab?.key ?? "");
        return (
          <Link
            key={label}
            href={`/admin/accounts${qs ? `?${qs}` : ""}`}
            className={`chip border px-3 py-1.5 text-xs font-semibold ${on ? "border-brand-500 bg-brand-500/15 text-brand-400" : "border-ink-700 text-slate-400 hover:border-brand-500/50"}`}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
  if (sisterTab) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <nav className="mb-2 flex items-center gap-1.5 text-xs text-slate-500">
          <Link href={`/admin${keySuffix ? `?key=${encodeURIComponent(token!)}` : ""}`} className="hover:text-slate-300">Admin</Link>
          <span>/</span>
          <span className="text-slate-300">Accounts</span>
        </nav>
        <h1 className="text-2xl font-bold text-white">Accounts</h1>
        {tabBar}
        <DexTab site={sisterTab.key} name={sisterTab.name} />
      </div>
    );
  }

  const now = new Date();
  const d7 = new Date(now.getTime() - 7 * 86400_000);
  const d30 = new Date(now.getTime() - 30 * 86400_000);

  let rows: {
    id: string;
    email: string;
    displayName: string;
    emailVerified: Date | null;
    passwordHash: string | null;
    googleId: string | null;
    discordId: string | null;
    isAdmin: boolean;
    premiumUntil: Date | null;
    premiumTier: string;
    premiumTierFloor: string | null;
    trialStartedAt: Date | null;
    lastActiveAt: Date | null;
    activeDays: number;
    lastLoginAt: Date | null;
    createdAt: Date;
  }[] = [];
  let totals = { all: 0, verified: 0, premium: 0, plus: 0, active7: 0, new7: 0, new30: 0 };
  // Signups-over-time + attribution, so "did last week's change move signups"
  // is answerable from this page instead of being two bare integers (7d/30d).
  let daily: { day: string; count: number }[] = [];
  let bySource: [string, number][] = [];
  let funnel: { weeks: FunnelRow[]; sources: FunnelRow[] } | null = null;
  // Paying vs trial vs promotional, of everyone with Plus or Premium on now. Null when
  // Stripe isn't configured or can't be read: the page says so rather than guessing.
  let premiumSplit: { paying: number; trial: number; promotional: number; capped: boolean } | null = null;
  let unclaimedAlertEmails = 0;
  let releaseAlertEmails = 0;
  let legacyMsrpEmails = 0;
  let error = false;
  try {
    // Never count synthetic seed accounts (dev-reset personas + the marketplace test
    // buyer) as users — they'd inflate the count and pollute the email export.
    const notSeed = NOT_SEED_WHERE;
    const search = q
      ? {
          OR: [
            { email: { contains: q, mode: "insensitive" as const } },
            { displayName: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {};
    // Quick filters. The tier ones are always ANDed with an ACTIVE premiumUntil:
    // premiumTier is a plain column with a "premium" default, so it says nothing
    // on its own — a free account that never paid still reads premiumTier
    // "premium". Active-entitlement-first is what makes the Plus/Premium split
    // here mean the same thing isPremium() means everywhere else.
    const active = { premiumUntil: { gt: now } };
    // EFFECTIVE tier, not the raw column: an account billed Plus but pinned to
    // Premium (a grandfathered $4.99 subscriber) has Premium access, so it must
    // count and filter as Premium here — otherwise this page disagrees with
    // what that person actually sees on the site. Mirrors effectiveTier().
    const billedPlus = { premiumTier: "plus" };
    const notRaised = { OR: [{ premiumTierFloor: null }, { premiumTierFloor: "plus" }] };
    const isEffPlus = { AND: [billedPlus, notRaised] };
    const effPlus = { AND: [active, isEffPlus] };
    const effPremium = { AND: [active, { NOT: isEffPlus }] };
    const quick =
      filter === "paid"
        ? active
        : filter === "plus"
          ? effPlus
          : filter === "premium"
            ? effPremium
            : filter === "verified"
              ? { emailVerified: { not: null } }
              : filter === "active"
                // ACTIVE means "used the site", not "authenticated". Sessions are
                // long-lived JWTs, so lastLoginAt could be months stale for a
                // daily visitor — see lib/activity.ts. lastLoginAt is kept in the
                // OR purely so accounts that predate activity tracking and have
                // not been back since still count.
                ? { OR: [{ lastActiveAt: { gte: d7 } }, { lastActiveAt: null, lastLoginAt: { gte: d7 } }] }
                : {};
    const where = { AND: [notSeed, search, quick] };
    const [list, all, verified, premium, plus, active7, new7, new30, recent30, anonEmails, releaseEmails, msrpEmails] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: TAKE,
        select: {
          id: true, email: true, displayName: true, emailVerified: true, passwordHash: true,
          googleId: true, discordId: true, isAdmin: true,
          premiumUntil: true, premiumTier: true, premiumTierFloor: true, trialStartedAt: true,
          lastActiveAt: true, activeDays: true, lastLoginAt: true, createdAt: true,
        },
      }),
      prisma.user.count({ where: notSeed }),
      prisma.user.count({ where: { AND: [notSeed, { emailVerified: { not: null } }] } }),
      prisma.user.count({ where: { AND: [notSeed, effPremium] } }),
      prisma.user.count({ where: { AND: [notSeed, effPlus] } }),
      prisma.user.count({
        where: {
          AND: [notSeed, { OR: [{ lastActiveAt: { gte: d7 } }, { lastActiveAt: null, lastLoginAt: { gte: d7 } }] }],
        },
      }),
      prisma.user.count({ where: { AND: [notSeed, { createdAt: { gte: d7 } }] } }),
      prisma.user.count({ where: { AND: [notSeed, { createdAt: { gte: d30 } }] } }),
      // Raw createdAt+signupSource for the last 30 days — bucketed by UTC day in
      // JS below rather than a raw SQL date_trunc, so this stays plain Prisma.
      prisma.user.findMany({
        where: { AND: [notSeed, { createdAt: { gte: d30 } }] },
        select: { createdAt: true, signupSource: true },
      }),
      // Distinct emails watching prices with NO account — the standing pool
      // claimAlertsForUser() adopts on signup. Shrinking = conversion working.
      //
      // COUNT(DISTINCT ...), not findMany({ distinct }): Prisma dedupes in the
      // CLIENT, so that form selects every matching row and ships it here just to
      // read .length. See the note on demandSnapshotDaysOrThrow() in lib/demand-snapshot.ts
      // — same bug, and it was the largest row-returning statement on the database.
      // Only the count is ever rendered, so only the count is fetched.
      prisma.$queryRaw<{ n: bigint }[]>`
        SELECT COUNT(DISTINCT email) AS n FROM "PriceAlert" WHERE "userId" IS NULL
      `,
      // Radiance release-alert signups (lib/release-alerts.ts), distinct
      // addresses. A count only, like the line above. .catch: the table is
      // created by the deploy's db push, so a page served before it exists
      // shows 0 rather than failing the whole dashboard.
      prisma.$queryRaw<{ n: bigint }[]>`
        SELECT COUNT(DISTINCT email) AS n FROM "SetReleaseAlert" WHERE "setCode" = 'RAD'
      `.catch(() => [{ n: BigInt(0) }]),
      // Launch fortnight gate (2026-12-21): Legacy "in stock under MSRP" signups,
      // 150 by 29 Jan 2027 rolls the signup out to the other four launches.
      prisma.$queryRaw<{ n: bigint }[]>`
        SELECT COUNT(DISTINCT email) AS n FROM "SetReleaseAlert" WHERE "setCode" = 'LGC' AND scope = 'msrp'
      `.catch(() => [{ n: BigInt(0) }]),
    ]);
    rows = list;
    totals = { all, verified, premium, plus, active7, new7, new30 };
    if (stripeEnabled()) {
      try {
        const [subs, holders] = await Promise.all([
          fetchAllSubscriptions(),
          prisma.user.findMany({ where: { AND: [notSeed, active] }, select: { stripeCustomerId: true }, take: 20_000 }),
        ]);
        premiumSplit = { ...splitPremiumAccounts(holders, subs.rows), capped: subs.capped };
      } catch (e) {
        console.error("[admin/accounts] premium split failed:", e);
      }
    }
    funnel = await loadWatchFunnel().catch(() => null);
    unclaimedAlertEmails = Number(anonEmails[0]?.n ?? 0);
    releaseAlertEmails = Number(releaseEmails[0]?.n ?? 0);
    legacyMsrpEmails = Number(msrpEmails[0]?.n ?? 0);
    // Bucket by UTC day, zero-filling so a quiet day renders as a gap, not a
    // shorter x-axis (30 entries, oldest first).
    const byDay = new Map<string, number>();
    for (const u of recent30) {
      const key = u.createdAt.toISOString().slice(0, 10);
      byDay.set(key, (byDay.get(key) ?? 0) + 1);
    }
    daily = Array.from({ length: 30 }, (_, i) => {
      const day = new Date(now.getTime() - (29 - i) * 86400_000).toISOString().slice(0, 10);
      return { day, count: byDay.get(day) ?? 0 };
    });
    const srcCounts = new Map<string, number>();
    for (const u of recent30) {
      const s = u.signupSource ?? "(untracked)";
      srcCounts.set(s, (srcCounts.get(s) ?? 0) + 1);
    }
    bySource = [...srcCounts.entries()].sort((a, b) => b[1] - a[1]);
  } catch {
    error = true;
  }

  const fmt = (d: Date | null) =>
    d ? new Date(d).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "—";
  const num = (n: number) => n.toLocaleString();

  const exportUsers: ExportUser[] = rows.map((u) => ({
    name: u.displayName,
    email: u.email,
    registered: fmt(u.createdAt),
    lastActive: fmt(u.lastActiveAt ?? u.lastLoginAt),
    activeDays: u.activeDays,
    verified: !!u.emailVerified,
    plan: !(u.premiumUntil && u.premiumUntil > now)
      ? "none"
      : u.premiumTier === "plus" && u.premiumTierFloor !== "premium"
        ? "plus"
        : "premium",
  }));

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <nav className="mb-2 flex items-center gap-1.5 text-xs text-slate-500">
        <Link href={`/admin${keySuffix ? `?key=${encodeURIComponent(token!)}` : ""}`} className="hover:text-slate-300">Admin</Link>
        <span>/</span>
        <span className="text-slate-300">Accounts</span>
      </nav>
      <h1 className="text-2xl font-bold text-white">Accounts</h1>
      {tabBar}
      <p className="mt-3 text-sm text-slate-400">Every registered account, newest first. Admin-only, excluded from search.</p>

      {/* Summary. Plus and Premium are counted separately rather than as one
          "paid" number: they're different revenue per head, so a rise in one and
          a fall in the other is the thing worth seeing, and a single total hides
          exactly that. */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
        <Stat label="Total users" value={num(totals.all)} />
        <Stat label="Email-verified" value={num(totals.verified)} />
        <Stat label="Plus (active)" value={num(totals.plus)} />
        <Stat label="Premium (active)" value={num(totals.premium)} />
        <Stat label="Active · 7d" value={num(totals.active7)} sub="used the site within a week" />
        <Stat
          label="Watching, no account"
          value={num(unclaimedAlertEmails)}
          sub="distinct alert emails — adopted on signup"
        />
        <Stat label="Radiance release alert" value={num(releaseAlertEmails)} sub="distinct emails signed up" />
        <Stat label="Legacy under-MSRP alert" value={num(legacyMsrpEmails)} sub="goal 150 by 29 Jan" />
      </div>

      {/* Plus + Premium split by where the days came from (owner, 2026-11-28). Paying
          is read from Stripe, not from premiumUntil, which promotions extend too. */}
      {!error && (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat
            label="Paying (Stripe)"
            value={premiumSplit ? num(premiumSplit.paying) : "—"}
            sub={premiumSplit ? `active subscription${premiumSplit.capped ? " · list capped" : ""}` : "Stripe not readable"}
          />
          <Stat label="On a trial" value={premiumSplit ? num(premiumSplit.trial) : "—"} sub="card on file, not charged yet" />
          <Stat
            label="Promotional"
            value={premiumSplit ? num(premiumSplit.promotional) : "—"}
            sub="3-day pass, free week, promo, rewards, grants"
          />
        </div>
      )}

      {/* Signups over time + where they came from. The bar strip answers "did
          last week's change move signups"; the source table answers "which
          sign-in surface converts" (User.signupSource, stamped by the OAuth
          callback from the CTA-set cookie — null for pre-instrumentation and
          direct-/login accounts). */}
      {!error && (
        <div className="mt-3 rounded-xl border border-ink-700 bg-ink-850 p-4">
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-[11px] uppercase tracking-wide text-slate-500">Signups · last 30 days</div>
            <div className="text-xs text-slate-400">
              <span className="num font-bold text-white">{num(totals.new30)}</span> total ·{" "}
              <span className="num font-bold text-white">{num(totals.new7)}</span> in 7d
            </div>
          </div>
          <div className="mt-3 flex h-16 items-end gap-[2px]" aria-hidden>
            {daily.map(({ day, count }) => {
              const max = Math.max(1, ...daily.map((d) => d.count));
              return (
                <div
                  key={day}
                  title={`${day}: ${count}`}
                  className={`flex-1 rounded-t ${count > 0 ? "bg-brand-500/80" : "bg-ink-700"}`}
                  style={{ height: count > 0 ? `${Math.max(12, (count / max) * 100)}%` : "3px" }}
                />
              );
            })}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-600">
            <span>{daily[0]?.day}</span>
            <span>{daily[daily.length - 1]?.day}</span>
          </div>
          {bySource.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {bySource.map(([src, count]) => (
                <span key={src} className="chip bg-ink-800 text-slate-400">
                  {src} · <span className="num font-bold text-slate-200">{num(count)}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* The watch funnel (2026-12-03): did the week's new accounts watch something, and did they come back? */}
      {funnel && funnel.weeks.length > 0 && (
        <div className="mt-5 rounded-xl border border-ink-700 bg-ink-850 p-4">
          <h2 className="text-sm font-bold text-white">Watch funnel: new accounts that watch something come back</h2>
          <p className="mt-1 text-xs text-slate-500">
            By signup week. &quot;Watched by day 7&quot; = a card alert or sealed watch in the account&apos;s first week; &quot;Back&quot; = active at least a day after signing up. Prompt views and clicks are the GA4 events signup_inline_view / signup_inline_click (surface = placement).
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="text-slate-500">
                <tr><th className="py-1 pr-3">Week of</th><th className="pr-3">Accounts</th><th className="pr-3">Watched by day 7</th><th className="pr-3">Back (watchers)</th><th className="pr-3">Back (no watch)</th></tr>
              </thead>
              <tbody>
                {funnel.weeks.map((w) => (
                  <tr key={w.key} className="border-t border-ink-700">
                    <td className="py-1 pr-3">{w.key}</td>
                    <td className="pr-3 num">{num(w.accounts)}</td>
                    <td className="pr-3 num">{num(w.watched7)} ({pct(w.watched7, w.accounts)})</td>
                    <td className="pr-3 num">{pct(w.returnedWatched, w.watched7)}</td>
                    <td className="pr-3 num">{pct(w.returnedUnwatched, w.accounts - w.watched7)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {funnel.sources.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="text-slate-500">
                  <tr><th className="py-1 pr-3">Signup source, 30 days</th><th className="pr-3">Accounts</th><th className="pr-3">Watched by day 7</th><th className="pr-3">Back</th></tr>
                </thead>
                <tbody>
                  {funnel.sources.map((s) => (
                    <tr key={s.key} className="border-t border-ink-700">
                      <td className="py-1 pr-3">{s.key}</td>
                      <td className="pr-3 num">{num(s.accounts)}</td>
                      <td className="pr-3 num">{pct(s.watched7, s.accounts)}</td>
                      <td className="pr-3 num">{pct(s.returned, s.accounts)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Manual premium grant — the remediation lever for a stranded paying
          account (see /api/admin/grant-premium). Passes the ?key= through when
          the page was opened by key link rather than an admin session. */}
      <div className="mt-5 space-y-4">
        <GrantPremiumForm adminKey={keyOk && !me?.isAdmin ? token : undefined} />
        <TierFloorForm adminKey={keyOk && !me?.isAdmin ? token : undefined} />
      </div>

      {/* Export */}
      {!error && rows.length > 0 && (
        <div className="mt-5 space-y-3 rounded-xl border border-ink-700 bg-ink-850 p-3">
          <AccountsExport users={exportUsers} />
          <p className="text-xs text-slate-500">
            Seed accounts (@tcgempire.au, test@test.com) are already hidden from this list and the export.
          </p>
        </div>
      )}

      {/* Quick filters */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {([
          [null, "All"],
          ["paid", "Any paid"],
          ["plus", "● Plus"],
          ["premium", "◆ Premium"],
          ["verified", "✓ Verified"],
          ["active", "Signed in · 7d"],
        ] as const).map(([f, label]) => {
          const p = new URLSearchParams();
          if (q) p.set("q", q);
          if (f) p.set("f", f);
          if (keyOk && !me?.isAdmin) p.set("key", token!);
          const qs = p.toString();
          const on = filter === f || (!filter && f === null);
          return (
            <Link
              key={label}
              href={`/admin/accounts${qs ? `?${qs}` : ""}`}
              className={`chip border px-3 py-1.5 text-xs font-semibold ${
                on ? "border-brand-500 bg-brand-500/15 text-brand-400" : "border-ink-700 text-slate-400 hover:border-brand-500/50"
              } ${f === "premium" && on ? "border-gold bg-gold/15 text-gold" : ""}`}
            >
              {label}
            </Link>
          );
        })}
      </div>

      {/* Search */}
      <form className="mt-3" action="/admin/accounts" method="get">
        {keyOk && !me?.isAdmin && <input type="hidden" name="key" value={token!} />}
        {filter && <input type="hidden" name="f" value={filter} />}
        <div className="flex gap-2">
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search email or name…"
            className="flex-1 rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-brand-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-500/40"
          />
          <button type="submit" className="btn-primary text-sm">Search</button>
          {q && (
            <Link href={`/admin/accounts${keyOk && !me?.isAdmin ? `?key=${encodeURIComponent(token!)}` : ""}`} className="btn-ghost text-sm">
              Clear
            </Link>
          )}
        </div>
      </form>

      {error ? (
        <div className="mt-6 rounded-xl border border-ink-700 bg-ink-850 p-8 text-center text-sm text-slate-400">
          Couldn&apos;t load accounts right now.
        </div>
      ) : rows.length === 0 ? (
        <div className="mt-6 rounded-xl border border-ink-700 bg-ink-850 p-8 text-center text-sm text-slate-400">
          {q ? `No accounts match “${q}”.` : "No accounts yet."}
        </div>
      ) : (
        <>
          <p className="mt-5 text-xs text-slate-500">
            Showing {num(rows.length)}
            {!q && totals.all > rows.length && <> of {num(totals.all)} (most recent {TAKE} — search to find older accounts)</>}.
          </p>
          <div className="mt-2 overflow-x-auto rounded-xl border border-ink-700 bg-ink-850">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-ink-700 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-2 font-medium">User</th>
                  <th className="px-3 py-2 font-medium">Registered</th>
                  <th className="px-3 py-2 font-medium">Last active</th>
                  <th className="px-3 py-2 font-medium">Verified</th>
                  <th className="px-3 py-2 font-medium">Sign-in</th>
                  <th className="px-3 py-2 font-medium">Plan</th>
                  <th className="px-3 py-2 font-medium">Flags</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => {
                  const methods = [
                    u.googleId ? "Google" : null,
                    u.discordId ? "Discord" : null,
                    u.passwordHash ? "Password" : null,
                  ].filter(Boolean) as string[];
                  const premiumActive = u.premiumUntil && u.premiumUntil > now;
                  // What the account can actually DO — the floor can raise it
                  // above what its Stripe price says. The billing tier is still
                  // surfaced below, since an admin looking at a grandfathered
                  // account needs to see both halves, not a merged answer.
                  const effective = u.premiumTierFloor === "premium" ? "premium" : u.premiumTier;
                  const isPlus = effective === "plus";
                  return (
                    <tr key={u.id} className="border-b border-ink-800 last:border-0 align-top hover:bg-ink-800/50">
                      <td className="px-3 py-2">
                        <div className="font-medium text-white">{u.displayName}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-300">{fmt(u.createdAt)}</td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {u.lastActiveAt ? (
                          <span className={u.lastActiveAt >= d7 ? "text-slate-200" : "text-slate-500"}>
                            {fmt(u.lastActiveAt)}
                            {u.activeDays > 0 ? (
                              <span className="ml-1.5 text-xs text-slate-600">{u.activeDays}d</span>
                            ) : null}
                          </span>
                        ) : u.lastLoginAt ? (
                          // Activity tracking starts at its deploy, so an account
                          // that hasn't been back since reads its last LOGIN
                          // instead — a genuine lower bound on when it was last
                          // used, marked so it isn't mistaken for the real thing.
                          <span
                            className="text-slate-600"
                            title="No activity recorded yet — showing last sign-in, which is a lower bound"
                          >
                            {fmt(u.lastLoginAt)} <span className="text-xs">(login)</span>
                          </span>
                        ) : (
                          <span className="text-slate-600" title="Never recorded — no sign-in or visit since tracking started">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {u.emailVerified ? (
                          <span className="text-brand-400">✓ {fmt(u.emailVerified)}</span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {methods.length ? (
                            methods.map((m) => <span key={m} className="chip bg-ink-800 text-slate-400">{m}</span>)
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {premiumActive ? (
                          <>
                            <span
                              className={`chip ${isPlus ? "bg-slate-500/20 text-slate-200" : "bg-gold/20 text-gold"}`}
                              title={`${isPlus ? "Plus" : "Premium"} until ${fmt(u.premiumUntil)}`}
                            >
                              {isPlus ? "Plus" : "Premium"} · {fmt(u.premiumUntil)}
                            </span>
                            {u.premiumTierFloor && (
                              <span
                                className="chip ml-1 bg-brand-500/15 text-brand-400"
                                title={`Grandfathered: billing says ${u.premiumTier}, floor pins this account to ${u.premiumTierFloor}`}
                              >
                                pinned · billed {u.premiumTier}
                              </span>
                            )}
                          </>
                        ) : u.premiumUntil ? (
                          <span className="chip bg-ink-800 text-slate-500">lapsed {fmt(u.premiumUntil)}</span>
                        ) : u.trialStartedAt ? (
                          <span className="chip bg-ink-800 text-slate-500">trial used</span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {u.isAdmin ? <span className="chip bg-brand-500/15 text-brand-300">admin</span> : <span className="text-slate-600">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-ink-700 bg-ink-850 p-4">
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="num mt-1 text-2xl font-extrabold text-white">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}
