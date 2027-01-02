import { InlineAds } from "@/components/InlineAds";
import { STREAK_CAP } from "@/lib/streak";
import { SHARER_FROM, SHARER_PRIZE, TASK_COLLECTION_MIN, TASK_POINTS } from "@/lib/giveaway";
import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";
import { pageAlternates, pageOpenGraph } from "@/lib/seo";
import {
  bonusShown,
  CHECKIN_POINTS,
  checkinRuleOf,
  CLAIM_REMINDER_DAYS,
  currentGiveaway,
  giveawayState,
  nextGiveawayFor,
  NEXT_TEASERS,
  sydneyDate,
  sydneyDateTime,
  sydneyZone,
  winnerTimeline,
  ENTRY_POINTS,
  CROWD_STEPS,
  CROWD_FROM,
  startShown,
  STAR_FRIEND_CHECKINS,
  BONUS_190_FROM,
  weightsOf,
  OUR_INSTAGRAM,
  OUR_INSTAGRAM_URL,
  type RoundWeights,
} from "@/lib/giveaway";
import { IG_STEPS_POINTS } from "@/lib/giveaway-ig";
import { EBAY_BONUS_RULES, EBAY_PURCHASE_POINTS, ebayBonusLive } from "@/lib/ebay-bonus";
import { GiveawayEnter } from "@/components/giveaway/GiveawayEnter";
import { BUY_CLICK_POINTS, CONTRIBUTION_POINTS, DAILY_CONTRIBUTION_CAP } from "@/lib/contributions";
import { GiveawayCountdown } from "@/components/giveaway/GiveawayCountdown";
import { GiveawayBoard } from "@/components/giveaway/GiveawayBoard";
import { GiveawayWinners } from "@/components/giveaway/GiveawayWinners";
import { GiveawayNext } from "@/components/giveaway/GiveawayNext";

// /giveaway: the current prize draw, its points and its official rules (lib/giveaway.ts; owner 2026-11-18, points 2026-11-22).
// Static: the entry state comes from /api/giveaway after mount, the board and winner from the CDN-held leaderboard.
// Six hours (the site floor): the page rolls to the next round and shows the winner within a few hours of the close.
export const revalidate = 21600;

export function generateMetadata(): Metadata {
  const G = currentGiveaway();
  const closes = sydneyDate(G.closesAt);
  return {
    title: `Riftbound Giveaway: ${G.title}`,
    description: `Free to enter, worldwide: ${G.title.replace(/^Win /, "win ")}. Earn points by checking in and inviting friends, watch the live leaderboard, and see the winner drawn from a public random number. Closes ${closes}.`,
    alternates: pageAlternates("/giveaway"),
    openGraph: pageOpenGraph({
      title: `${G.title} (free, worldwide)`,
      description: `Free to enter with a RiftCompare account, ships worldwide. Closes ${closes}.`,
      url: "/giveaway",
    }),
  };
}

// How to earn, as the owner's ladder (2026-12-15): multiples of being a member. December's rounds keep their published numbers.
const ways = (STREAK: boolean, w: RoundWeights, igPost?: string) => {
  const x = (n: number) => `×${Math.round((n / w.entry) * 10) / 10}`;
  const sharing = Date.now() >= Date.parse(BONUS_190_FROM);
  return [
    { pts: x(w.entry), sub: `+${w.entry}`, title: "Be a member", text: `Sign in free and press Enter: your first ${w.entry} tickets.`, tone: "text-brand-400" },
    ...(igPost
      ? [{ pts: x(IG_STEPS_POINTS), sub: `+${IG_STEPS_POINTS}`, title: "Follow, like and tag a friend", text: `All three on our Instagram post, with your RiftCompare username in the comment. We check every Monday.`, tone: "text-pink-400" }]
      : []),
    STREAK
      ? { pts: `up to ${x(STREAK_CAP)}`, sub: `+1 to +${STREAK_CAP} a day`, title: "Check in daily", text: `Day one is 1 point, each day in a row one more, up to ${STREAK_CAP} a day.`, tone: "text-sky-400" }
      : { pts: x(CHECKIN_POINTS), sub: `+${CHECKIN_POINTS} a day`, title: "Check in daily", text: "One tap a day while the giveaway is open. It adds up fast.", tone: "text-sky-400" },
    ...(w.igFollow > 0
      ? [{ pts: x(w.igFollow), sub: `+${w.igFollow}`, title: "Follow us on Instagram", text: `Follow @${OUR_INSTAGRAM} and add your username. We check the winner follows.`, tone: "text-pink-400" }]
      : []),
    { pts: x(w.discord), sub: `+${w.discord}`, title: "Join our Discord", text: "Join TCG Deals & Restocks and type /giveaway there. Once per giveaway.", tone: "text-indigo-400" },
    { pts: `${x(w.referral)} each`, sub: `+${w.referral} a friend`, title: "Invite friends", text: `Each friend who joins with your link and confirms their email, up to ${w.maxReferrals}. ${w.starReferral} for a friend who takes Premium or checks in on ${STAR_FRIEND_CHECKINS} days.`, tone: "text-fuchsia-400" },
    ...(sharing
      ? [{ pts: x(w.igShare), sub: `+${w.igShare}`, title: "Share it on your Instagram", text: `A post or reel on your own Instagram, tagging @${OUR_INSTAGRAM} with #giveaway. Other platforms +${w.social} each, up to ${w.maxShares}; a nofollow link from your own site +${w.siteLink}.`, tone: "text-orange-400" }]
      : []),
    { pts: x(w.entry + w.bonus), sub: `${w.entry + w.bonus} tickets`, title: "Premium", text: `Premium members get the +${w.bonus} bonus automatically. Free accounts get exactly the same by watching any price or claiming it.`, tone: "text-gold" },
    { pts: `+${CONTRIBUTION_POINTS.hot}`, sub: `up to ${DAILY_CONTRIBUTION_CAP} a day`, title: "Help the community", text: `Each deal you vote hot or cold or flag as gone, each collector pulse answer (+${CONTRIBUTION_POINTS.pull} for a pull log), signed in on any of our card sites.`, tone: "text-emerald-400" },
    { pts: `+${BUY_CLICK_POINTS}`, sub: "once a day", title: "Visit a store", text: "Signed in on RiftCompare, open an independent store's link from a price table. Once a day. Links to eBay, Amazon and TCGplayer never earn it.", tone: "text-sky-400" },
    ...(ebayBonusLive()
      ? [{ pts: `${x(EBAY_PURCHASE_POINTS)} each`, sub: `+${EBAY_PURCHASE_POINTS} a purchase`, title: "Buy on eBay", text: "Signed in, follow an eBay link here and buy anything. The points arrive once eBay confirms it and it wasn't returned.", tone: "text-blue-400" }]
      : []),
    { pts: `+${TASK_POINTS}`, sub: "once", title: "Finish your profile", text: "Pick a community name, picture, favourite game, collector type and cover on your profile. Once per giveaway.", tone: "text-violet-400" },
    { pts: `+${TASK_POINTS}`, sub: "once", title: "Start a collection", text: `Add ${TASK_COLLECTION_MIN} different cards to your collection. Once per giveaway.`, tone: "text-teal-400" },
  ];
};

export default function GiveawayPage() {
  const now = new Date();
  const G = currentGiveaway(now);
  const STREAK = checkinRuleOf(G) === "streak";
  const W = weightsOf(G);
  const WAYS = ways(STREAK, W, G.igPost);
  const open = giveawayState(G, now) === "open";
  const closesText = `${sydneyDateTime(G.closesAt)} Sydney time (${sydneyZone(G.closesAt)})`;
  const closesShort = sydneyDate(G.closesAt);
  const next = nextGiveawayFor("rift", now);
  const teaser = !next && NEXT_TEASERS.rift && Date.parse(NEXT_TEASERS.rift.opensAt) > now.getTime() ? NEXT_TEASERS.rift : null;
  const timeline = winnerTimeline(G);
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      {/* Hero: the prize, the clock and the entry panel. */}
      <section className="gw-hero relative overflow-hidden rounded-3xl border border-white/10 p-5 sm:p-8">
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 sm:grid-cols-[230px_minmax(0,1fr)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={G.imageUrl}
            alt={G.prize}
            width={230}
            height={321}
            className="gw-prize mx-auto h-auto w-[150px] rounded-xl shadow-2xl sm:w-[230px]"
            loading="eager"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">Giveaway · free to enter · worldwide</p>
            <h1 className="mt-1 text-3xl font-extrabold leading-tight sm:text-4xl">{G.title}</h1>
            <p className="mt-2 opacity-90">
              {G.prize}. Ships anywhere, on us. Every point you earn is one ticket in the draw.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
              <span className="opacity-75">Closes in</span>
              <GiveawayCountdown closesAt={G.closesAt} fallback={closesShort} />
            </div>
            <GiveawayEnter giveaway={G.key} cardHref={G.prizeHref} closesText={sydneyDateTime(G.closesAt).replace(/ 20\d\d,/, ",") + " Sydney"} />
            {G.cardSlug && (
              <p className="mt-3 text-sm opacity-75">
                See what this card costs at every store:{" "}
                <Link href={`/card/${G.cardSlug}`} className="underline">
                  {G.prizeShort.replace(/^an? /, "")} prices
                </Link>
                .
              </p>
            )}
          </div>
        </div>
      </section>
      <InlineAds at="top" pageType="giveaway" className="mt-4" />

      {/* The Winners spotlight: every closed round's winner by the name they chose (owner, 2026-12-03). */}
      <section id="winners" className="mt-10 scroll-mt-20" aria-labelledby="winners-h">
        <h2 id="winners-h" className="text-xl font-semibold">
          Winners spotlight
        </h2>
        <p className="mt-1 text-sm opacity-80">Every winner is drawn from a public random number and announced here by the name they chose.</p>
        <GiveawayWinners url="/api/giveaway/winners?site=rift" className="mt-3" />
        <p className="mt-3 text-sm">
          <Link href="/giveaway/winners" prefetch={false} className="font-semibold underline">
            Every winner from all our card sites, and their giveaways open now →
          </Link>
        </p>
      </section>

      {(next || teaser) && (
        <div className="mt-10">
          <GiveawayNext
            prizeShort={(next ?? teaser)!.prizeShort}
            title={next ? next.title : undefined}
            imageUrl={next?.imageUrl}
            opensAt={(next ?? teaser)!.opensAt}
            opensText={sydneyDateTime((next ?? teaser)!.opensAt)}
            closesText={sydneyDate((next ?? teaser)!.closesAt)}
          />
        </div>
      )}

      <section className="mt-10">
        <h2 className="text-xl font-semibold">How to multiply your tickets</h2>
        <p className="mt-1 text-sm opacity-80">×1 is what being a member earns ({W.entry} tickets). Everything else multiplies it.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {WAYS.map((w) => (
            <div key={w.title} className={`rounded-2xl border p-4 ${w.title === "Premium" ? "border-gold/50 bg-gold/10" : "border-white/10 bg-white/[0.03]"}`}>
              <p className={`text-2xl font-extrabold ${w.tone}`}>{w.pts}</p>
              <p className="text-xs opacity-70">{w.sub}</p>
              <p className="mt-1 font-semibold">{w.title}</p>
              <p className="mt-1 text-sm opacity-80">{w.text}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm opacity-75">
          Premium members start on {startShown()} points, and every free account can reach exactly the same {startShown()}: paying never
          buys more chances than free.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Leaderboard</h2>
        <p className="mt-1 text-sm opacity-80">The top 100 by points. Once entries close, the winner appears here with the winning ticket.</p>
        <GiveawayBoard url="/api/giveaway/leaderboard?site=rift" prize={G.prize} hideWinner />
      </section>

      <section className="mt-10 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-lg font-semibold">A fair draw you can check</h2>
          <p className="mt-1 text-sm leading-relaxed opacity-85">
            Each point is a numbered ticket. After entries close we take the next public random number from drand, the League of Entropy&apos;s beacon,
            which nobody (us included) can know in advance, and turn it into the winning ticket. The working is shown with the winner.
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-lg font-semibold">The next giveaway starts straight away</h2>
          <p className="mt-1 text-sm leading-relaxed opacity-85">
            A new round opens the moment each one closes, so there is always one to enter. Your account is all you need.
          </p>
        </div>
      </section>

      <section className="mt-10" aria-labelledby="timeline-h">
        <h2 id="timeline-h" className="text-xl font-semibold">
          What happens when it closes
        </h2>
        <p className="mt-1 text-sm opacity-80">
          The winner is contacted by email and has two months from the draw to claim. If they don&apos;t, the prize expires. We never draw a new winner. These are
          the real dates for this giveaway.
        </p>
        <ol className="mt-3 space-y-2">
          {timeline.map((t, i) => (
            <li key={i} className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm">
              <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-gold/20 text-xs font-bold text-gold">{i + 1}</span>
              <span>
                <b>{t.when}.</b> {t.what}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Official rules</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
          <li>
            <strong>Promoter.</strong> {SITE_NAME} (riftcompare.com), Sydney, Australia. Contact:{" "}
            <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
            .
          </li>
          <li>
            <strong>No purchase necessary.</strong> Entry is free. Premium members receive a {bonusShown()}-point bonus automatically; every free account
            can receive the same {bonusShown()} points, free, by watching the price of any card or sealed product or by pressing &quot;Claim the free
            bonus&quot;. Buying anything, by you or a friend you invite, never gives more points than free activity can.
          </li>
          {Date.now() >= Date.parse(BONUS_190_FROM) && (
            <li>
              <strong>Sharing.</strong> An entrant who posts about this giveaway can paste the link to their public post on this page. A post on X,
              TikTok, Threads, Bluesky, YouTube or Facebook that links to the giveaway or names our site and says #giveaway earns {W.social} points, and a
              post or reel on Instagram that tags @{OUR_INSTAGRAM} or names our site and says #giveaway earns {W.igShare}; once a platform, up to {W.maxShares}{" "}
              platforms. A post on the entrant&apos;s own blog, site or forum earns {W.siteLink} points once if its link to us
              is marked rel=&quot;nofollow&quot;, &quot;sponsored&quot; or &quot;ugc&quot;. We read each post once when it is pasted. A post we cannot read
              counts on trust and is checked by hand if it belongs to the winner: a fake, private or deleted post voids the win and the win is void and the prize is not awarded.
              Reddit posts, purchases and copied posts earn nothing, and tagging other people earns nothing{G.igPost ? " except on our own Instagram post (next rule)" : ""}. Sharing is free, like every other way to earn points.
            </li>
          )}
          {G.igPost && (
            <li>
              <strong>Our Instagram post.</strong> An entrant who follows @{OUR_INSTAGRAM}, likes{" "}
              <a className="underline" href={G.igPost} rel="noopener">
                this giveaway&apos;s post
              </a>{" "}
              and comments on it with a friend tagged and their {SITE_NAME} username earns {IG_STEPS_POINTS} points once, for all three together. We read the
              comments every week and once more after entries close, and add the points then; a comment we can&apos;t match to one entry earns nothing until it
              names the right username. One Instagram account per entry. Instagram doesn&apos;t give us a list of likes and followers to check by machine, so
              we look at them by hand, take the points back if a step is missing, and check the winner&apos;s before the prize is posted. Please tag someone who
              would want to know. We keep the Instagram username and use it only for this check. It is free, like every other way to earn points.
            </li>
          )}
          {ebayBonusLive() && (
            <li>
              <strong>eBay purchases.</strong> {EBAY_BONUS_RULES.join(" ")}
            </li>
          )}
          <li>
            <strong>Top sharer of the month.</strong> From {sydneyDate(SHARER_FROM)}, the entrant who brings the most new members to our sites in a
            calendar month (Sydney time) wins {SHARER_PRIZE}. A new member counts when they create a new account through the entrant&apos;s own invite
            link and confirm their email; each new member counts once, however many giveaways they join, and never for their own account. Visits and
            clicks do not count. A tie goes to whoever reached the tied number first. The winner is told by email within 7 days of the month&apos;s end
            and has 14 days to claim, or the prize goes to the next entrant on the list. Inviting is free. Please share only with people who would
            want it: posting the link as spam (in Reddit threads, other communities&apos; channels or messages to strangers) is not allowed, and
            accounts or members gained that way do not count.
          </li>
          <li>
            <strong>Who can enter.</strong> Anyone aged 18 or over (or the age of majority where they live, if that is higher), anywhere in the world,
            except where this draw is prohibited or restricted by law, where it is void. Not open to anyone involved in running {SITE_NAME}, or their
            household.
          </li>
          <li>
            <strong>How to enter.</strong> Between now and {closesText}, sign in to a free {SITE_NAME} account with a confirmed email address and press
            &quot;Enter the giveaway&quot; on this page. One account per person. Each account earns {ENTRY_POINTS} points for entering, a {bonusShown()}
            -point bonus (rule 2), {STREAK ? (
              <>
                1 point on the first day it checks in on this site while the giveaway is open (on this page or its Member rewards card), one
                more point for each day in a row after that, up to {STREAK_CAP} a day, starting again at 1 after a day without a check-in (one a
                day, by Sydney date),
              </>
            ) : (
              <>{CHECKIN_POINTS} points for each day it checks in on this page while the giveaway is open (one a day, by Sydney date),</>
            )}
            {W.discord} points once for joining our Discord server (shown by running /giveaway inside it),{" "}
            {W.igFollow > 0 ? (
              <>
                {W.igFollow} points once for following{" "}
                <a className="underline" href={OUR_INSTAGRAM_URL} rel="noopener">
                  @{OUR_INSTAGRAM}
                </a>{" "}
                on Instagram (the entrant gives their username; one username per entry; we check the winner&apos;s account follows us before the prize is
                posted, and a winner who does not forfeits the prize),{" "}
              </>
            ) : null}
            and {W.referral} points for each friend who creates a new account with its invite link during the giveaway and confirms their email, up
            to {W.maxReferrals} friends. A friend counts {W.starReferral} points instead of {W.referral} once they also have Premium or have checked in on {STAR_FRIEND_CHECKINS} days of this giveaway, so a friend&apos;s free activity counts exactly as much as a friend&apos;s purchase. While the giveaway is open, an account signed in on any of
            our card sites also earns community points: {CONTRIBUTION_POINTS.hot} for each deal it votes hot or cold or flags as gone, {CONTRIBUTION_POINTS.pulse} for
            each collector pulse answer and {CONTRIBUTION_POINTS.pull} for each pull log, each counted once, at most {DAILY_CONTRIBUTION_CAP} a day (Sydney date). Points made with more than one account by the same person, invites to your own or fake accounts, and points made
            by automated means are void, and we may remove them.
            {Date.parse(G.closesAt) > Date.parse(CROWD_FROM) ? (
              <>
                {" "}
                Crowd unlocks: once this giveaway has {CROWD_STEPS.map((c) => `${c.entrants} entrants (+${c.tickets} points for every entrant)`).join(", ")}, each unlock adding to the last, so every
                friend an entrant brings makes everyone&apos;s entry bigger. They are counted when the giveaway closes.
              </>
            ) : null}
          </li>
          <li>
            <strong>Prize.</strong> One {G.prize}. {G.prizeDetail} Approximate value: {G.approxValue}. No cash alternative. The prize is not
            transferable. Postage is paid by the promoter. Any import duty or tax in the winner&apos;s country is the winner&apos;s.
          </li>
          <li>
            <strong>Draw.</strong> On {G.drawOn}, every valid entrant&apos;s points become that many consecutive numbered tickets, in the order they
            entered. The winning ticket is the randomness of the first drand round published after entries close, read as a number, modulo the number of
            tickets, plus 1. So each point has the same chance, and an entrant&apos;s chance is their points divided by all points. The round, its
            randomness and the winning ticket are published on this page.
          </li>
          <li>
            <strong>Winner and the deadline.</strong> Within hours of the draw we email the winner at their account&apos;s address with a link to a private claim
            form. They confirm their email, choose how their name appears (a nickname, their community handle, or &quot;Anonymous winner&quot;) and give a
            postal address. They have two months from the draw to claim, and we send a reminder {CLAIM_REMINDER_DAYS.join(" and ")} days before the
            deadline. If they don&apos;t claim in time, or can&apos;t accept the prize, the prize expires. We do not draw another winner. We may still send
            the prize after that at our discretion, with no guarantee, and we say on this page if we do. We announce only the winner&apos;s chosen name,
            country and winning ticket, never an address or email.
          </li>
          <li>
            <strong>Privacy.</strong> We use your account and entry only to run this draw and contact the winner, and the winner&apos;s address only to
            post the prize; it is kept private, never published, and shared only with the courier. The public leaderboard shows the top 100 entrants by first name and last initial and their points, never an email; untick
            &quot;Show my first name&quot; to appear as &quot;Anonymous entrant&quot;. Entering does not sign you up to any marketing email. See our{" "}
            <Link className="underline" href="/privacy">
              privacy policy
            </Link>
            .
          </li>
          <li>
            <strong>Not sponsored.</strong> This draw is not sponsored, endorsed or run by Riot Games, Instagram, Meta, Reddit, drand or any store.
            Riftbound and its cards are Riot Games&apos; trademarks.
          </li>
          <li>
            <strong>Changes.</strong> If something outside our control stops the draw running fairly, we may change or cancel it and say so on this page.
            {W.igFollow > 0 && (
              <>
                {" "}
                On 15 December 2026 we added points for following us on Instagram and raised the points for friends, Discord and Instagram posts. Nothing went
                down, and they count for everyone who entered, from the start of this giveaway.
              </>
            )}
            {G.igPost && <> On 2 January 2027 we added {IG_STEPS_POINTS} points for the steps on our Instagram post. Nothing else changed.</>}
          </li>
        </ol>
      </section>
    </main>
  );
}
