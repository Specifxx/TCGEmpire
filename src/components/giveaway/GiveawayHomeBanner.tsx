import Link from "next/link";
import { currentGiveaway, giveawayState, sydneyDate, weightsOf } from "@/lib/giveaway";

// The home page's giveaway banner, right under the hero (owner, 2026-11-22; lib/giveaway-prompt.ts). Server-rendered from
// the render's date, so a cached home page can show it for up to a day after the close; the /giveaway page itself says
// when entries have closed. While a round is open it invites entries; for a month after a round closes with no new one open
// it points at the Winners spotlight instead (owner, 2026-12-03: winners "in the spotlight").
const WINNER_WINDOW_MS = 30 * 86_400_000;

export function GiveawayHomeBanner({ now = new Date() }: { now?: Date }) {
  const G = currentGiveaway(now);
  const state = giveawayState(G, now);
  if (state === "closed") {
    if (now.getTime() - Date.parse(G.closesAt) > WINNER_WINDOW_MS) return null;
    return (
      <section aria-label="Giveaway winner" className="home-give rounded-2xl border border-gold/30 bg-gold/10 p-4 sm:p-5" data-giveaway-banner>
        <Link href="/giveaway#winners" prefetch={false} className="flex items-center gap-4">
          <span className="text-4xl" aria-hidden="true">
            🏆
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold uppercase tracking-wide text-gold">Giveaway closed · drawn {G.drawOn}</span>
            <span className="mt-0.5 block text-lg font-bold leading-snug sm:text-xl">Meet the winner of {G.prizeShort}</span>
            <span className="mt-0.5 block text-sm opacity-80">Drawn from a public random number anyone can check. The next giveaway is announced on the page.</span>
          </span>
          <span className="hidden flex-none rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-black sm:inline">See the winner →</span>
        </Link>
      </section>
    );
  }
  if (state !== "open") return null;
  // The open round, big and right under the hero on every home ("/" and the region homes, phone and computer; owner, 2026-12-15:
  // "I didn't see it on the homepage anymore ... it's a really expensive card, so we want to put it on the front page").
  const w = weightsOf(G);
  const x = (n: number) => `×${Math.round(n / w.entry)}`;
  const chips = [
    ["Premium", x(w.entry + w.bonus)],
    ["Instagram share", x(w.igShare)],
    ["Each friend", x(w.referral)],
    ["Discord", x(w.discord)],
    ...(w.igFollow > 0 ? [["Instagram follow", x(w.igFollow)]] : []),
  ];
  return (
    <section aria-label="Giveaway" className="home-give" data-giveaway-banner>
      <Link href="/giveaway" prefetch={false} className="flex items-center gap-4 rounded-2xl border border-gold/40 bg-gold/10 p-4 sm:gap-6 sm:p-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={G.imageUrl} alt="" aria-hidden="true" width={96} height={134} loading="eager" className="h-[112px] w-20 flex-none rounded-lg shadow-xl sm:h-[134px] sm:w-24" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-wide text-gold">
            Free giveaway · worldwide · closes {sydneyDate(G.closesAt).replace(/ 20\d\d$/, "")}
          </span>
          <span className="mt-0.5 block text-xl font-extrabold leading-snug sm:text-2xl">{G.title}</span>
          <span className="mt-1 block text-sm opacity-80">Free with a RiftCompare account. Multiply your tickets:</span>
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {chips.map(([label, mult]) => (
              <span key={label} className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${label === "Premium" ? "border-gold bg-gold text-black" : "border-gold/40"}`}>
                {label} {mult}
              </span>
            ))}
          </span>
        </span>
        <span className="hidden flex-none rounded-lg bg-gold px-5 py-2.5 text-sm font-semibold text-black sm:inline">Enter free →</span>
      </Link>
      <Link href="/giveaway" prefetch={false} className="mt-2 block rounded-lg bg-gold px-4 py-2.5 text-center text-sm font-semibold text-black sm:hidden">
        Enter free →
      </Link>
      {/* Proof the giveaways are real (owner, 2026-12-16): the six December draws, each with its public drand round. Same site, no nofollow needed. */}
      <p className="mt-2 text-center text-xs opacity-80 sm:text-left">
        December&apos;s six giveaways were all drawn from a public random number.{" "}
        <Link href="/giveaway/winners" prefetch={false} className="underline">
          See the winners and the proof
        </Link>
      </p>
    </section>
  );
}
