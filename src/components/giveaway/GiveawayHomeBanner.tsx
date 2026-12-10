import Link from "next/link";
import { currentGiveaway, giveawayState, sydneyDate, startShown } from "@/lib/giveaway";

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
  return (
    <section aria-label="Giveaway" className="home-give rounded-2xl border border-gold/30 bg-gold/10 p-4 sm:p-5" data-giveaway-banner>
      <Link href="/giveaway" prefetch={false} className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={G.imageUrl} alt="" aria-hidden="true" width={64} height={89} loading="lazy" className="h-[89px] w-16 flex-none rounded-md" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-wide text-gold">
            Free giveaway · worldwide · closes {sydneyDate(G.closesAt).replace(/ 20\d\d$/, "")}
          </span>
          <span className="mt-0.5 block text-lg font-bold leading-snug sm:text-xl">{G.title}</span>
          <span className="mt-0.5 block text-sm opacity-80">Free with a RiftCompare account. {startShown()} points free, +5 every day you check in, +25 for each friend you invite.</span>
        </span>
        <span className="hidden flex-none rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-black sm:inline">Enter free →</span>
      </Link>
      <Link href="/giveaway" prefetch={false} className="mt-3 block rounded-lg bg-gold px-4 py-2 text-center text-sm font-semibold text-black sm:hidden">
        Enter free →
      </Link>
    </section>
  );
}
