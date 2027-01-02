import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isGiveawayTeamEmail } from "@/lib/admin-emails";
import { prisma } from "@/lib/db";
import { GIVEAWAYS, GIVEAWAY_SITES, giveawayState, giveawayFunnel, sydneyDay, sydneyMonth, sitePath, MAX_REFERRALS } from "@/lib/giveaway";
import { giveawayEntrants, topSharers, type Entrant } from "@/lib/giveaway-server";
import { GiveawayAdminAction } from "@/components/giveaway/GiveawayAdminAction";
import { GiveawayIgAction } from "@/components/giveaway/GiveawayIgAction";
import { igAdmin, type IgAdmin } from "@/lib/giveaway-ig-server";
import { IG_STEPS_KIND, IG_STEPS_POINTS } from "@/lib/giveaway-ig";
import { GiveawayProofAction } from "@/components/giveaway/GiveawayProofAction";
import { adminWinnerRows } from "@/lib/giveaway-proof";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Giveaways", robots: { index: false, follow: false } };

// /admin/giveaway (admin only; owner, 2026-11-19: "an admin page so I can see who's entered the giveaway"). Every
// entrant with their account email, points and why, the totals, entries per day (Sydney), a CSV of the lot, and after the close
// the published drand draw, the winner's claim (their postal address, to post the prize) and a "mark posted" button (owner,
// 2026-11-22). Uncached, per request; emails and addresses never leave this page and its CSV.
const WHY: Record<Entrant["reason"], string> = { premium: "Premium", watch: "Price watch", claim: "Free bonus", base: "Entry only" };
const when = (d: Date) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(d);

function why(e: Entrant): string {
  const bits = [WHY[e.reason]];
  if (e.checkins > 0) bits.push(`${e.checkins} check-in${e.checkins === 1 ? "" : "s"}`);
  if (e.referrals > 0) bits.push(`${e.referrals} friend${e.referrals === 1 ? "" : "s"}${e.referrals > MAX_REFERRALS ? ` (cap ${MAX_REFERRALS}; 10 before 18 Dec)` : ""}`);
  if (e.site && e.site !== "rift") bits.push(`via ${e.site}`);
  if (!e.showName) bits.push("name hidden");
  return bits.join(" · ");
}

export default async function GiveawayAdminPage() {
  const user = await getCurrentUser();
  if (!user?.isAdmin) notFound();
  const now = new Date();
  const sections = await Promise.all(
    GIVEAWAYS.map(async (g) => {
      const rows = await giveawayEntrants(g, isGiveawayTeamEmail).catch(() => null);
      const draws = await prisma.giveawayDraw.findMany({ where: { giveaway: g.key }, orderBy: { attempt: "asc" } }).catch(() => []);
      const claim = await prisma.giveawayClaim.findFirst({ where: { giveaway: g.key }, orderBy: { createdAt: "desc" } }).catch(() => null);
      // The winners' shared posts (lib/giveaway.ts SHARE_POINTS): any taken on trust is checked by hand before the prize is posted.
      const shares = draws.length
        ? await prisma.giveawayShare
            .findMany({ where: { giveaway: g.key, userId: { in: draws.map((d) => d.winnerId) }, status: { in: ["ok", "trust"] } }, select: { userId: true, url: true, status: true, kind: true } })
            .catch(() => [])
        : [];
      return { g, state: giveawayState(g, now), rows, draws, claim, shares, ig: await igAdmin(g).catch(() => null) };
    }),
  );
  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <h1 className="text-2xl font-bold">Giveaways</h1>
      <WinnerProofs rows={await adminWinnerRows().catch(() => [])} />
      <TopSharers now={now} />
      {sections.map(({ g, state, rows, draws, claim, shares, ig }) => {
        const valid = rows?.filter((r) => !r.admin) ?? [];
        const entries = valid.reduce((s, r) => s + r.weight, 0);
        const perDay = new Map<string, number>();
        for (const r of valid) perDay.set(sydneyDay(r.enteredAt), (perDay.get(sydneyDay(r.enteredAt)) ?? 0) + 1);
        const newestFirst = [...(rows ?? [])].reverse();
        const funnel = giveawayFunnel(valid, g);
        const pct = (n: number) => (funnel.entrants ? `${Math.round((100 * n) / funnel.entrants)}% of entrants` : "");
        return (
          <section key={g.key} className="mt-6 rounded-xl border border-white/10 p-4">
            <h2 className="font-semibold">
              {GIVEAWAY_SITES[g.site].name}: {g.title}
            </h2>
            <p className="text-sm opacity-80">
              {state} · closes {when(new Date(g.closesAt))} Sydney · draw {g.drawOn}
            </p>
            {rows === null ? (
              <p className="mt-3">Entries unavailable (the database didn&apos;t answer).</p>
            ) : (
              <>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat label="Entrants" value={valid.length} />
                  <Stat label="Points (tickets) in the draw" value={entries} />
                  <Stat label="With the 40 bonus" value={valid.filter((r) => r.reason !== "base").length} />
                  <Stat label="Team (excluded)" value={(rows?.length ?? 0) - valid.length} />
                </div>

                {/* Owner, 20 Nov 2026: judged as an acquisition campaign (accounts, watches, returns, referrals), not entries. */}
                <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide opacity-70">Did it bring people in?</h3>
                <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat label={`New accounts · ${pct(funnel.newAccounts)}`} value={funnel.newAccounts} />
                  <Stat label={`Signed up on /giveaway · ${pct(funnel.fromGiveawayPage)}`} value={funnel.fromGiveawayPage} />
                  <Stat label={`Watching a price · ${pct(funnel.watching)}`} value={funnel.watching} />
                  <Stat label={`Came back another day · ${pct(funnel.cameBack)}`} value={funnel.cameBack} />
                  <Stat label={`Invited a friend who joined · ${pct(funnel.referrers)}`} value={funnel.referrers} />
                  <Stat label="Confirmed friends joined" value={funnel.confirmedReferrals} />
                  <Stat label={`Active after the close · ${state === "closed" ? pct(funnel.activeAfterClose) : "reads after the close"}`} value={funnel.activeAfterClose} />
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <a href={`/api/admin/giveaway?giveaway=${encodeURIComponent(g.key)}`} className="btn-primary" download>
                    Download CSV
                  </a>
                  <a href={`${GIVEAWAY_SITES[g.site].url}${sitePath(g)}`} className="text-sm underline">
                    Public page and leaderboard
                  </a>
                </div>

                {ig && <InstagramPost giveaway={g.key} post={g.igPost!} ig={ig} drawn={draws.length > 0} />}

                <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide opacity-70">New entrants per day (Sydney)</h3>
                <ul className="mt-2 flex flex-wrap gap-2 text-sm">
                  {[...perDay.entries()].reverse().map(([day, n]) => (
                    <li key={day} className="rounded-md border border-white/10 px-2 py-1">
                      {day}: <strong>{n}</strong>
                    </li>
                  ))}
                  {perDay.size === 0 && <li className="opacity-70">No entries yet.</li>}
                </ul>

                <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide opacity-70">Entrants, newest first</h3>
                {/* Phone: one card per entrant. */}
                <ul className="mt-2 space-y-2 sm:hidden">
                  {newestFirst.map((r) => (
                    <li key={r.userId} className={`rounded-lg border border-white/10 p-3 text-sm ${r.admin ? "opacity-50" : ""}`}>
                      <div className="flex justify-between gap-2">
                        <strong className="truncate">{r.name}</strong>
                        <span className="shrink-0 font-semibold">{r.weight} pts</span>
                      </div>
                      <div className="truncate opacity-80">{r.email}</div>
                      <div className="opacity-70">
                        {when(r.enteredAt)} · {r.country ?? "?"} · {why(r)}
                        {r.admin ? " · team" : ""}
                      </div>
                    </li>
                  ))}
                </ul>
                {/* Wider screens: a table. */}
                <div className="mt-2 hidden overflow-x-auto sm:block">
                  <table className="w-full text-left text-sm">
                    <thead className="opacity-70">
                      <tr>
                        <th className="py-2 pr-3">Name</th>
                        <th className="py-2 pr-3">Email</th>
                        <th className="py-2 pr-3">Entered (Sydney)</th>
                        <th className="py-2 pr-3">Country</th>
                        <th className="py-2 pr-3">Points</th>
                        <th className="py-2">Why</th>
                      </tr>
                    </thead>
                    <tbody>
                      {newestFirst.map((r) => (
                        <tr key={r.userId} className={`border-t border-white/10 ${r.admin ? "opacity-50" : ""}`}>
                          <td className="py-2 pr-3">{r.name}</td>
                          <td className="py-2 pr-3">{r.email}</td>
                          <td className="whitespace-nowrap py-2 pr-3">{when(r.enteredAt)}</td>
                          <td className="py-2 pr-3">{r.country ?? "?"}</td>
                          <td className="py-2 pr-3 font-semibold">{r.weight}</td>
                          <td className="py-2">
                            {why(r)}
                            {r.admin ? " · team, excluded" : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide opacity-70">Draw and prize</h3>
                {draws.length === 0 ? (
                  state === "closed" ? (
                    <div className="mt-2 space-y-2 text-sm">
                      <p className="opacity-80">The draw runs by itself within six hours of the close (drand round after {when(new Date(g.closesAt))}). Or run it now:</p>
                      <GiveawayAdminAction giveaway={g.key} action="draw" label="Run the draw now" />
                    </div>
                  ) : (
                    <p className="mt-2 text-sm opacity-80">
                      Drawn automatically after entries close, from the first public drand number after the close. The winner gets an email with a claim
                      link; you get an email and an inbox notice, then the address appears here.
                    </p>
                  )
                ) : (
                  <ul className="mt-2 space-y-2 text-sm">
                    {draws.map((d) => (
                      <li key={d.id} className="rounded-lg border border-white/10 p-3">
                        <strong>{d.attempt === 0 ? "Draw" : `Redraw ${d.attempt}`}</strong>: ticket #{d.ticket} of {d.totalTickets} · {d.publicName}
                        {d.country ? ` (${d.country})` : ""} · {d.status}
                        {d.status === "pending" ? ` · claim by ${when(d.claimBy)}` : ""}
                        {d.shippedAt ? ` · posted ${when(d.shippedAt)}` : ""}
                        <span className="block opacity-60">drand round {d.drandRound}, drawn {when(d.drawnAt)}</span>
                        {shares.filter((x) => x.userId === d.winnerId).map((x) => (
                          <span key={x.url} className="block">
                            {x.kind === "follow"
                              ? "Says they follow @riftcompare (check this account is in the follower list before posting the prize; not following = the win is void): "
                              : x.kind === IG_STEPS_KIND
                                ? "Has the Instagram post bonus (check this account follows us, liked the post and still has its comment before posting the prize): "
                              : `Shared post (${x.status === "trust" ? "check by hand before posting the prize: a fake one voids the win" : "read and linked us"}): `}
                            <a href={x.url} rel="noopener noreferrer nofollow" target="_blank" className="underline">{x.url}</a>
                          </span>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}
                {claim && (
                  <div className="mt-3 rounded-lg border border-gold/40 bg-gold/[0.06] p-3 text-sm">
                    <p className="font-semibold">Post the prize to</p>
                    <address className="mt-1 whitespace-pre-line not-italic">
                      {[claim.fullName, claim.line1, claim.line2, [claim.city, claim.region, claim.postcode].filter(Boolean).join(" "), claim.country]
                        .filter(Boolean)
                        .join("\n")}
                    </address>
                    {claim.phone && <p className="mt-1">Phone: {claim.phone}</p>}
                    {claim.note && <p className="mt-1 opacity-80">Note: {claim.note}</p>}
                    <p className="mt-1 opacity-80">Prize: {g.prize}</p>
                    {draws.some((d) => d.status === "claimed") && (
                      <div className="mt-2">
                        <GiveawayAdminAction giveaway={g.key} action="shipped" label="Mark as posted" />
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        );
      })}
    </main>
  );
}

// The round's Instagram post (lib/giveaway-ig.ts): who has the bonus, and whose comment could not be matched to one entry.
const WAIT = { "no-tag": "tagged nobody", "no-username": "no RiftCompare username we know", unclear: "could be more than one entrant" } as const;
function InstagramPost({ giveaway, post, ig, drawn }: { giveaway: string; post: string; ig: IgAdmin; drawn: boolean }) {
  return (
    <div id="instagram" className="mt-6 rounded-lg border border-white/10 p-3 text-sm">
      <h3 className="font-semibold">
        Instagram post · +{IG_STEPS_POINTS} each ·{" "}
        <a href={post} target="_blank" rel="noopener" className="underline">
          open it
        </a>
      </h3>
      <p className="mt-1 opacity-80">
        {ig.report ? `Comments last read ${when(new Date(ig.report.at))}: ${ig.report.comments} from ${ig.report.commenters} people.` : "The comments have not been read yet."} The
        comment is checked by the weekly job. Follows and likes are not in Instagram&apos;s API: look at the post&apos;s likes and our followers, then press one button a
        row.
      </p>
      <ul className="mt-2 space-y-2">
        {ig.rows.map((r) => (
          <li key={r.username} data-ig={r.username} data-status={r.status} className="flex flex-wrap items-center gap-2">
            <span>
              @{r.username} · {r.name} · <b>{r.status === "ok" ? "all steps checked" : r.status === "trust" ? "follow and like not checked yet" : "not counted"}</b>
              {r.reason ? ` (${r.reason})` : ""}
            </span>
            {!drawn && <GiveawayIgAction giveaway={giveaway} username={r.username} />}
          </li>
        ))}
      </ul>
      {!!ig.report?.waiting.length && (
        <details className="mt-3">
          <summary className="cursor-pointer">{ig.report.waiting.length} commented but not matched</summary>
          <ul className="mt-1 list-disc pl-5">
            {ig.report.waiting.map((w) => (
              <li key={w.username}>
                @{w.username}: {WAIT[w.why]}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-white/10 p-3">
      <div className="text-2xl font-bold">{value.toLocaleString("en-AU")}</div>
      <div className="text-xs opacity-70">{label}</div>
    </div>
  );
}

// Winner proof (lib/giveaway-proof.ts, 2026-12-16): a photo and an honest review a winner chose to send after their prize was posted.
// Checked by hand before anything shows. Approve or hide each one; hiding is for a real problem only (a personal detail, a link, a
// photo of something else), never because a review is critical. The invite is optional and only sent by hand.
function WinnerProofs({ rows }: { rows: Awaited<ReturnType<typeof adminWinnerRows>> }) {
  return (
    <section className="mt-6 rounded-xl border border-white/10 p-4" aria-labelledby="proof-h">
      <h2 id="proof-h" className="font-semibold">
        Winner proof
      </h2>
      <p className="mt-1 text-sm opacity-80">
        Optional for each winner. Approve a photo only if it shows the prize with no address, label or other personal detail. Approve honest reviews whatever
        the rating: never hide one just because it is critical. Hidden stays hidden. The public sees an approved one within six hours.
      </p>
      {rows.length === 0 && <p className="mt-3 text-sm opacity-70">No winner of a claimed or posted prize yet.</p>}
      <ul className="mt-3 space-y-4">
        {rows.map((r) => (
          <li key={`${r.giveaway}:${r.userId}`} className="rounded-lg border border-white/10 p-3 text-sm">
            <p className="font-semibold">
              {r.site} · {r.prize} {r.posted ? "· posted" : "· claimed, not posted yet"}
            </p>
            {r.proof ? (
              <div className="mt-2 space-y-2">
                <p className="opacity-80">
                  Status: <b>{r.proof.status}</b>
                  {r.proof.rating ? ` · ${r.proof.rating} of 5` : ""}
                  {r.proof.showName ? " · wants first name shown" : " · no name"}
                </p>
                {r.proof.photo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.proof.photo} alt="The winner's photo of the prize" className="max-h-64 rounded-md border border-white/10" />
                )}
                {r.proof.review && <blockquote className="border-l-2 border-white/20 pl-3 opacity-90">{r.proof.review}</blockquote>}
              </div>
            ) : (
              <p className="mt-2 opacity-70">No proof sent yet.</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {r.proof && r.proof.status !== "approved" && <GiveawayProofAction giveaway={r.giveaway} userId={r.userId} action="proof-approve" label="Approve" />}
              {r.proof && r.proof.status !== "hidden" && <GiveawayProofAction giveaway={r.giveaway} userId={r.userId} action="proof-hide" label="Hide" />}
              <GiveawayProofAction giveaway={r.giveaway} userId={r.userId} action="proof-invite" label="Send the optional invite" />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Top sharer of the month (lib/giveaway.ts SHARER_PRIZE): this month and last month, top 10 with account ids, so the team can email
// last month's winner within 7 days and post the pack. Check the winner's friends look real before posting.
async function TopSharers({ now }: { now: Date }) {
  const last = new Date(sydneyMonth(now).start.getTime() - 86_400_000);
  const months = await Promise.all([now, last].map((d) => topSharers(isGiveawayTeamEmail, d, { limit: 10, withIds: true }).catch(() => null)));
  return (
    <section className="mt-6 rounded-xl border border-white/10 p-4 text-sm">
      <h2 className="font-semibold">Top sharer of the month</h2>
      {months.map((m, k) =>
        m ? (
          <div key={k} className="mt-2">
            <p className="opacity-80">
              {m.month} {k === 0 ? "(so far)" : "(email the winner within 7 days of the month's end)"}
              {!m.started && " · not started"}
            </p>
            <ol className="ml-5 list-decimal">
              {m.top.map((t) => (
                <li key={t.userId}>
                  {t.name} · {t.friends} new member{t.friends === 1 ? "" : "s"} · <code>{t.userId}</code>
                </li>
              ))}
            </ol>
          </div>
        ) : null,
      )}
    </section>
  );
}
