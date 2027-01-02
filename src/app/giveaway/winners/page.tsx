import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import Link from "next/link";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";
import { GiveawayWinners } from "@/components/giveaway/GiveawayWinners";

// The network winners hub (owner, 2026-12-15: "a centralized way ... on all of our websites, even RiftCompare, you have the giveaway of
// all our giveaway winners, and it has links to all the other websites"). Every site's winners and every giveaway open now, read in the
// browser from the CDN-held /api/giveaway/winners (no site filter). A winner shows by name only once they claim and say yes; before that,
// the prize, the site and "Prize on its way". Links to our other sites live on this one page only and are nofollow.
export const revalidate = 21600;

export const metadata: Metadata = {
  title: "Giveaway winners across our card sites",
  description: "Every winner of our free trading card giveaways on RiftCompare, DexCompare, MTG Compare, YGO Compare, OP Compare and TCG Prices, drawn from a public random number, and the giveaways open now.",
  alternates: pageAlternates("/giveaway/winners"),
  openGraph: siteOpenGraph({ title: "Giveaway winners", description: "Every winner of our free card giveaways, and the ones open now.", url: "/giveaway/winners" }),
};

export default function GiveawayWinnersPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">Free giveaways · worldwide</p>
      <h1 className="mt-1 text-3xl font-extrabold leading-tight sm:text-4xl">Giveaway winners</h1>
      <p className="mt-2 opacity-90">
        Every winner from our card sites, drawn from a public random number anyone can check. Winners are named only if they say yes when they claim;
        otherwise you see the prize and the site.
      </p>
      <p className="mt-2 text-sm">
        <Link href="/giveaway" prefetch={false} className="underline">
          Enter RiftCompare&apos;s giveaway →
        </Link>
      </p>
      <InlineAds at="top" pageType="giveaway-winners" className="mt-4" />
      <GiveawayWinners url="/api/giveaway/winners" network here="https://riftcompare.com" className="mt-6" />
    </main>
  );
}
