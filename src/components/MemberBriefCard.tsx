import Link from "next/link";
import { cardHref } from "@/lib/card-url";
import { cardDisplayName } from "@/lib/card-name";
import { formatMoney } from "@/lib/format";
import { hrefFor } from "@/lib/deal-finder-href";
import type { MemberBrief } from "@/lib/member-brief";
import type { Movers } from "@/lib/portfolio-movers";

/** "Found for you" on a Premium member's dashboard (lib/member-brief.ts). Renders nothing when there is nothing to say. */
export function MemberBriefCard({ brief, movers, currency }: { brief: MemberBrief; movers: Movers; currency: string }) {
  const money = (cents: number) => formatMoney(cents, currency);
  const moved = [...movers.up, ...movers.down];
  if (!brief.drops.length && !brief.deals.length && !moved.length) return null;
  return (
    <section aria-labelledby="member-brief-h" className="card-surface mt-6 p-5" data-member-brief>
      <h2 id="member-brief-h" className="text-lg font-extrabold text-white">
        Found for you
      </h2>
      <div className="mt-3 grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {brief.drops.length > 0 && (
          <Part title="Cheaper than when you started watching" href="/watching" more="My watchlist">
            {brief.drops.map((d) => (
              <Row key={d.cardId} href={cardHref({ id: d.cardId, slug: d.slug })} name={d.name} note={d.storeName ? `at ${d.storeName}` : null}>
                <span className="text-white">{money(d.nowCents)}</span> <span className="text-up">↓ {d.pct}%</span>
              </Row>
            ))}
          </Part>
        )}
        {brief.deals.length > 0 && (
          <Part
            title={brief.dealsAreMine ? "Cards you watch, under TCGplayer market" : "Today's biggest gaps under TCGplayer market"}
            href={hrefFor({ view: "tcg", buy: null, sort: "saving", page: 1, mine: brief.dealsAreMine ? "watch" : null })}
            more="Deal Finder"
          >
            {brief.deals.map((d) => (
              <Row
                key={d.card.id}
                href={cardHref(d.card)}
                name={cardDisplayName(d.card.name, d.card)}
                note={`at ${d.buyStoreName}${d.postageIncluded ? ", postage included" : ""}`}
              >
                <span className="text-white">{money(d.buyCents)}</span> <span className="text-up">{Math.round(d.belowPct)}% under</span>
              </Row>
            ))}
          </Part>
        )}
        {moved.length > 0 && (
          <Part title="Moved most in your binder, 7 days" href="/portfolio" more="My binder">
            {moved.map((m) => (
              <Row
                key={`${m.holding.cardId}-${m.holding.condition}-${m.holding.isFoil}`}
                href={cardHref({ id: m.holding.cardId, slug: m.holding.slug })}
                name={m.holding.name}
                note={`${m.holding.setCode} · ${m.holding.collectorNumber}`}
              >
                <span className="text-white">{money(m.holding.valueCents)}</span>{" "}
                <span className={m.pct > 0 ? "text-up" : "text-down"}>
                  {m.pct > 0 ? "↑" : "↓"} {Math.abs(m.pct)}%
                </span>
              </Row>
            ))}
          </Part>
        )}
      </div>
    </section>
  );
}

function Part({ title, href, more, children }: { title: string; href: string; more: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <h3 className="text-xs font-semibold text-slate-400">{title}</h3>
      <ul className="mt-1 divide-y divide-ink-800">{children}</ul>
      <Link href={href} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-400 hover:underline">
        {more} →
      </Link>
    </div>
  );
}

function Row({ href, name, note, children }: { href: string; name: string; note: string | null; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} prefetch={false} className="group flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
        <span className="min-w-0">
          <span className="block truncate font-semibold text-slate-200 group-hover:text-white" title={name}>
            {name}
          </span>
          {note && <span className="block truncate text-xs text-slate-500">{note}</span>}
        </span>
        <span className="num shrink-0 text-right font-semibold">{children}</span>
      </Link>
    </li>
  );
}
