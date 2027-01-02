import { SETS } from "@/lib/constants";
import { productThumb } from "@/lib/card-image-url";
import { COUNTRIES, COUNTRY_LIST, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { sealedHistoryRows } from "@/lib/price-history-store";
import { pickStory, storyLine, storyRows, tryWords, type Story, type StoryOffer } from "@/lib/price-story";
import { isStoreRow } from "@/lib/sealed-answer";
import { getSealedGroups, type SealedGroup } from "@/lib/sealed-import";
import { offerStock } from "@/lib/sealed-offers";
import { sealedPath } from "@/lib/sealed-slug";
import { MovingTiles, type TilePic } from "./MovingTiles";
import { PriceStory } from "./PriceStory";

const DAY = 86_400_000;
const DAYS = 90;
const SET_NAME: Record<string, string> = Object.fromEntries(SETS.map((s) => [s.code, s.name]));
/** The newest released sets first: what shoppers are opening now. */
const NEWEST = SETS.filter((s) => s.releasedOn).sort((a, b) => b.releasedOn!.localeCompare(a.releasedOn!)).map((s) => s.code);

/** What each store asks today: never eBay, Amazon, TCGplayer or Cardmarket, and never an old price. */
const openOffers = (g: SealedGroup): StoryOffer[] => g.listings.filter((l) => isStoreRow(l.retailer) && offerStock(l) === "open").map((l) => ({ store: l.retailerName, cents: l.priceCents }));

/** One real box of the newest set four or more shops here have today, with its shops and its daily lowest price. */
function storyOf(groups: SealedGroup[], m: Country, seen: ReadonlyMap<string, number>, now: number): Story | null {
  const cash = (cents: number) => formatMoney(cents, COUNTRIES[m].currency);
  const boxes = groups.filter((g) => g.productType === "Booster Box" && g.imageUrl && g.setCode && NEWEST.includes(g.setCode)).sort((a, b) => NEWEST.indexOf(a.setCode!) - NEWEST.indexOf(b.setCode!));
  return pickStory(
    boxes.map((g) => {
      const open = openOffers(g);
      const rows = storyRows(open, cash);
      if (!rows) return null;
      const others = groups.filter((o) => o.setCode === g.setCode && o.groupKey !== g.groupKey).map((o) => ({ g: o, offers: openOffers(o) })).filter((o) => o.offers.length > 0);
      return {
        name: g.name,
        img: productThumb(g.imageUrl!, 200),
        href: sealedPath(g.groupKey),
        query: SET_NAME[g.setCode!].toLowerCase(),
        hits: [{ g, offers: open }, ...others.slice(0, 4)].map((o) => ({ name: o.g.name, img: o.g.imageUrl && productThumb(o.g.imageUrl, 200), price: cash(Math.min(...o.offers.map((x) => x.cents))) })),
        rows,
        stores: new Set(open.map((o) => o.store)).size,
        place: COUNTRIES[m].place,
        line: storyLine(Array.from({ length: DAYS }, (_, i) => seen.get(`${m}|${g.groupKey}|${Math.floor(now / DAY) - DAYS + 1 + i}`) ?? null), cash),
      };
    }),
  );
}

/** The products that drift past in the tiles: the newest of each kind in turn, so a case, a box, a pack and a deck are all there. */
function tilePics(groups: SealedGroup[]): TilePic[] {
  const at = (g: SealedGroup) => (g.setCode && NEWEST.includes(g.setCode) ? NEWEST.indexOf(g.setCode) : NEWEST.length);
  const kinds = new Map<string, SealedGroup[]>();
  for (const g of groups.filter((x) => x.imageUrl && openOffers(x).length > 0).sort((a, b) => at(a) - at(b))) kinds.set(g.productType, [...(kinds.get(g.productType) ?? []), g]);
  const lists = [...kinds.values()];
  return Array.from({ length: 18 }, (_, i) => lists.map((l) => l[i]))
    .flat()
    .filter((g): g is SealedGroup => !!g)
    .slice(0, 18)
    .map((g) => ({ name: g.name, img: productThumb(g.imageUrl!, 200) }));
}

/**
 * The scroll story under the ads (owner, 2026-12-29): what the site does, on one real product a market. The sealed groups are the cached ones
 * /sealed and the hero's first line read, and the history is the files shipped with the release: no query of its own.
 */
export async function HomeStory({ lockCountry }: { lockCountry?: Country }) {
  const now = Date.now();
  const seen = new Map<string, number>();
  try {
    for (const r of sealedHistoryRows({ since: new Date(now - DAYS * DAY) })) seen.set(`${r.country}|${r.groupKey}|${Math.floor(r.day.getTime() / DAY)}`, r.lowestPriceCents);
  } catch {
    /* no history: the scene ends on the prices */
  }
  const stories: Partial<Record<Country, Story>> = {};
  const groups: Partial<Record<string, SealedGroup[]>> = {};
  await Promise.all(
    COUNTRY_LIST.filter((c) => !lockCountry || c.code === lockCountry).map(async ({ code }) => {
      const story = storyOf((groups[code] = await getSealedGroups(code).catch(() => [])), code, seen, now);
      if (story) stories[code] = story;
    }),
  );
  const first = stories.US ? "US" : Object.keys(stories)[0];
  if (!first) return null;
  return (
    <div>
      <PriceStory stories={stories} only={lockCountry} first={first} site="RiftCompare" hint="Type a card, a set or a box. Matches show before you press Enter." />
      <MovingTiles
        stories={stories}
        only={lockCountry}
        first={first}
        pics={tilePics(groups[first] ?? [])}
        browse={{ href: "/sealed", label: "Browse everything" }}
        collection={{ href: "/portfolio", label: "Start a collection" }}
        scan={{ href: "/card-scanner", label: "See the scanner", img: "/collab-cards/ahri-nine-tailed-fox-kdc-001-005-k-da-couture.webp", name: "Ahri, Nine-Tailed Fox", note: "Point your phone at a card and see today's shop price. Our iPhone app is on its way." }}
      />
    </div>
  );
}

/** The searches to try under the hero's box: the newest set, two of the cards people open most and a kind of product. */
export function heroTries(cards: readonly { name: string }[], now = new Date().toISOString()): string[] {
  const set = NEWEST.find((c) => SETS.find((s) => s.code === c)!.releasedOn! <= now);
  return tryWords([set && SET_NAME[set], ...tryWords(cards.map((c) => c.name.replace(/,? [-–(].*$|,.*$/, "")), 2), "Booster box"]);
}
