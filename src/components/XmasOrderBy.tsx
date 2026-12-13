import { TCGPLAYER_GIFT_CARD_URL, XMAS_ORDER_ADVICE, XMAS_OTHER_MARKETS, XMAS_SEND_DATES, shortDay, xmasDeliveryLive } from "@/lib/xmas-delivery";
import { impactUrl } from "@/lib/affiliate";

// Christmas delivery box (owner, 2026-12-14: last-minute gift draw). The carriers' own last send dates for every market
// we price (lib/xmas-delivery.ts), then what to do if they have passed. Server HTML on the Christmas-tagged posts only,
// from 1 to 24 December; gone by itself after. Never a promise that a store will deliver in time.
export function XmasOrderBy({ className = "mt-5" }: { className?: string }) {
  if (!xmasDeliveryLive()) return null;
  return (
    <section id="order-by" data-xmas-order-by className={`card-surface p-4 sm:p-5 ${className}`} aria-labelledby="order-by-h">
      <h2 id="order-by-h" className="text-lg font-extrabold text-white">Will it arrive by Christmas? Last send dates</h2>
      <p className="mt-1 max-w-2xl text-sm text-slate-400">{XMAS_ORDER_ADVICE}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {XMAS_SEND_DATES.map((c) => (
          <div key={c.market} className="rounded-lg border border-ink-800 p-3">
            <p className="text-sm font-bold text-white">
              {c.place} <span className="font-normal text-slate-400">· {c.carrier}</span>
            </p>
            <ul className="mt-1.5 space-y-1 text-sm text-slate-300">
              {c.dates.map((d) => (
                <li key={d.service} className="flex flex-wrap justify-between gap-x-3">
                  <span>{d.service}{d.note ? <span className="text-slate-500"> ({d.note})</span> : null}</span>
                  <b className="tabular-nums text-white">{shortDay(d.date)}</b>
                </li>
              ))}
            </ul>
            {c.footnote && <p className="mt-1.5 text-xs text-slate-500">{c.footnote}</p>}
            <a href={c.source} rel="nofollow noopener" target="_blank" className="mt-1 inline-block text-xs text-slate-500 underline">
              {c.carrier}&apos;s dates
            </a>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">{XMAS_OTHER_MARKETS}</p>
      <h3 className="mt-4 text-sm font-bold text-white">Too late to post?</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-300">
        <li>Filter the price list to stores in your own country: they post fastest, and a store near you may let you collect in person. Ask the store before you pay.</li>
        <li>
          A digital gift card arrives by email, and you can schedule it for Christmas morning:{" "}
          <a href={impactUrl(TCGPLAYER_GIFT_CARD_URL, "rc-xmas-giftcard")} rel="sponsored noopener" target="_blank" className="underline">
            TCGplayer gift card
          </a>{" "}
          <span className="text-xs text-slate-500">(Ad · spent on tcgplayer.com, which ships mainly in the US)</span>.
        </li>
      </ul>
    </section>
  );
}
