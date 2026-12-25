"use client";

import Link from "next/link";
import { useCountry } from "@/components/CountryProvider";
import { InlineAds } from "@/components/InlineAds";
import { COUNTRIES, type Country } from "@/lib/country";
import type { BoxingPush } from "@/lib/boxing-push";

// The Boxing Day band (owner, 2026-12-25: "boxing day deals need to be more fancy and more ads to maximise our earning potential"):
// a bold red band with the visitor's market's real numbers from today's Top Deals (how many store prices sit under TCGplayer's
// market price, the biggest gap in the top of that list), a link to /boxing-day, then the eBay and TCGplayer tiles, labelled Ad,
// read under the page type "boxing-home". In the page, never over it: no pop-up, nothing fixed, no "was" price.

export type BoxingStats = Record<Country, { total: number; best: number | null }>;

export function BoxingDayBand({ push, stats, className = "" }: { push: BoxingPush; stats: BoxingStats; className?: string }) {
  const { country } = useCountry();
  const s = stats[country] ?? stats.US;
  const where = COUNTRIES[country]?.adjective ?? "US";
  return (
    <section aria-label={`${push.label} deals`} data-boxing-deals="" className={`boxing-deals ${className}`}>
      <div className="boxing-band">
        <p className="boxing-kicker">
          {push.label} {push.year} · Riftbound
        </p>
        {/* A <p>, not a heading: the page's h2 outline stays as it was. */}
        <p className="boxing-h">{push.label} deals</p>
        {s.total > 0 ? (
          <p className="boxing-line">
            <b>
              {s.total} {s.total === 1 ? "price" : "prices"}
            </b>{" "}
            at {where} stores under TCGplayer&apos;s market price today{s.best ? (
              <>
                , up to <b>{s.best}% under</b>
              </>
            ) : null}
            . Compare before you spend those gift cards.
          </p>
        ) : (
          <p className="boxing-line">Every store&apos;s price in one look. Compare before you spend those gift cards.</p>
        )}
        <Link href="/boxing-day" prefetch={false} className="boxing-cta">
          See every {push.label} deal →
        </Link>
      </div>
      <div className="boxing-body">
        <InlineAds pageType="boxing-home" boxing />
      </div>
    </section>
  );
}
