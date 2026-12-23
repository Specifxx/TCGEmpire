import { getPriceMovers, type Mover } from "@/lib/price-history";
import { COUNTRIES, DEFAULT_COUNTRY } from "@/lib/country";
import { cardDisplayName } from "@/lib/card-name";
import { snapshotDateLabel } from "@/lib/rising-snapshot";
import { ogArt, ogImage } from "@/lib/og/kit-og";
import { MovesPicture, ogMoney, type MoveRow } from "@/lib/og/moves-og";

// /movers' link picture (owner, 2026-11-18: "we need more shareable artefacts"): the week's three biggest rises and three biggest
// drops with their cards, the same lists and basis as the page. Drawn at each release and once a day, like the page.
export const runtime = "nodejs";
export const revalidate = 86400;
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";
export const alt = "This week's biggest Riftbound price rises and drops, with their cards, on RiftCompare";

async function rows(movers: Mover[]): Promise<MoveRow[]> {
  const { currency } = COUNTRIES[DEFAULT_COUNTRY];
  const top = movers.slice(0, 3);
  const arts = await ogArt(top.map((m) => m.card), 300);
  return top.map((m, i) => ({
    id: m.card.id,
    name: cardDisplayName(m.card.name, m.card),
    art: arts[i],
    pct: m.pct,
    before: ogMoney(m.refCents, currency),
    now: ogMoney(m.nowCents, currency),
  }));
}

export default async function Image() {
  // The same call as the page, so the two share one cached answer and can never disagree.
  const { spiking, plummeting } = await getPriceMovers(DEFAULT_COUNTRY, 50, { preSwitch: true }).catch(() => ({ spiking: [], plummeting: [] }));
  const [up, down] = await Promise.all([rows(spiking), rows(plummeting)]);
  const newest = Math.max(0, ...[...spiking, ...plummeting].map((m) => m.points[m.points.length - 1]?.t ?? 0));
  return ogImage(
    <MovesPicture
      title="Riftbound price movers"
      sub={newest ? `7 days to ${snapshotDateLabel(new Date(newest))}` : "This week's rises and drops"}
      left={{ title: "Biggest rises", tone: "up", rows: up, empty: "No rise of note this week." }}
      right={{ title: "Biggest drops", tone: "down", rows: down, empty: "No drop of note this week." }}
      foot="Cheapest tracked price against a week ago, cards US$3 and up. Checked daily."
      path="riftcompare.com/movers"
    />,
  );
}
