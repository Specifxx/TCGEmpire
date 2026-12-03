import { GiveawayCountdown } from "./GiveawayCountdown";

// "Next giveaway" block (owner, 2026-12-03: "a coming soon for the next giveaway, with a timer ... the next giveaway should start as
// soon as possible"). The next round opens the moment the current one closes, so the timer counts down to that moment and the
// prize is shown now. `prizeShort` alone (no image) is the teaser for a prize chosen but not named in full yet.
export function GiveawayNext({
  prizeShort,
  title,
  imageUrl,
  opensAt,
  opensText,
  closesText,
}: {
  prizeShort: string;
  title?: string;
  imageUrl?: string;
  opensAt: string;
  opensText: string;
  closesText: string;
}) {
  return (
    <section className="rounded-2xl border border-sky-400/30 bg-sky-400/[0.06] p-4 sm:p-5" aria-label="Next giveaway" data-next-giveaway>
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        {imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt={title ?? prizeShort} width={72} height={100} loading="lazy" className="h-[100px] w-[72px] flex-none rounded-md" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">Coming next · opens {opensText}</p>
          <h2 className="mt-1 text-xl font-bold leading-snug">{title ?? `Next giveaway: ${prizeShort}`}</h2>
          <p className="mt-1 text-sm opacity-80">
            The next giveaway starts the moment this one closes, so there is no gap: it runs until {closesText}. Your account carries over; nothing to set up.
          </p>
        </div>
        <div className="flex flex-none flex-col items-start gap-1 text-sm sm:items-end">
          <span className="opacity-75">Opens in</span>
          <GiveawayCountdown closesAt={opensAt} fallback={opensText} label="Opens in" doneText="Open now" />
        </div>
      </div>
    </section>
  );
}
