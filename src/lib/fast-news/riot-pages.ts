// What playriftbound.com's pages carry in __NEXT_DATA__, as the watcher reads them (docs/fast-news.md), and a ban post made into a
// wave. Pure: HTML in, values out. Anything that is not the shape we know throws.
import type { BannedCard } from "@/lib/banlist";
import type { WaveDetails } from "@/lib/fast-news/article";
import { matchCard, type CatalogueRow } from "@/lib/fast-news/match-card";
import { NotUnderstood, parseBanPost, plainText } from "@/lib/fast-news/parse-ban";
import { withWaveCards, type BanWave } from "@/lib/fast-news/waves";
import { cardImageForOg } from "@/lib/card-image-url";
import { currentSlug } from "@/lib/card-slug-renames";

/* eslint-disable @typescript-eslint/no-explicit-any */
function blades(html: string): any[] {
  const json = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  const list = json ? JSON.parse(json)?.props?.pageProps?.page?.blades : null;
  if (!Array.isArray(list)) throw new Error("the page is not in the shape we know (__NEXT_DATA__ blades)");
  return list;
}

export interface NewsItem {
  url: string;
  title: string;
  description: string;
  published: string;
}

export function newsItems(html: string): NewsItem[] {
  const items = blades(html)
    .filter((b) => b?.type === "articleCardGrid")
    .flatMap((b) => (Array.isArray(b.items) ? b.items : []));
  const out: NewsItem[] = [];
  for (const i of items) {
    const path = i?.action?.payload?.url;
    const published = i?.publishedAt ?? i?.analytics?.publishDate;
    if (typeof path !== "string" || typeof i?.title !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(String(published))) continue;
    const url = new URL(path, "https://playriftbound.com");
    if (url.hostname !== "playriftbound.com" || !url.pathname.startsWith("/en-us/news/")) continue;
    out.push({ url: url.origin + url.pathname, title: i.title.trim(), description: plainText(String(i.description?.body ?? "")), published });
  }
  if (!out.length) throw new Error("the news list holds no posts");
  return out;
}

/** An article's rich text, in page order. */
export function articleOf(html: string): string[] {
  return blades(html)
    .filter((b) => b?.type === "articleRichText" && typeof b.richText?.body === "string")
    .map((b) => b.richText.body);
}

/** Every card object of the gallery page, all sets. */
export function galleryOf(html: string): unknown[] {
  const blade = blades(html).find((b) => b?.type === "riftboundCardGallery");
  const items = blade?.cards?.items ?? blade?.items;
  if (!Array.isArray(items)) throw new Error("the gallery page is not in the shape we know");
  return items;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function freeSlug(announced: string, taken: string[]): string {
  const base = `riftbound-${MONTHS[Number(announced.slice(5, 7)) - 1]}-${announced.slice(0, 4)}-bans`;
  for (let n = 1; n < 10; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!taken.includes(slug)) return slug;
  }
  throw new NotUnderstood("ten ban posts in a month");
}

export function buildWave(o: {
  item: NewsItem;
  article: string[];
  rows: CatalogueRow[];
  /** Set codes, oldest first. */
  order: string[];
  /** The hand-written list. */
  banned: BannedCard[];
  /** The other waves we hold. */
  others: BanWave[];
  /** Its address, when we have published it. */
  slug?: string;
  taken: string[];
}): { wave: BanWave; details: WaveDetails } {
  const parsed = parseBanPost(o.item.title, o.article);
  const announced = o.item.published.slice(0, 10);
  const wait = (Date.parse(parsed.effective) - Date.parse(announced)) / 86_400_000;
  if (wait < -1 || wait > 90) throw new NotUnderstood(`announced ${announced} but effective ${parsed.effective}`);
  const before = withWaveCards(o.banned, o.others.filter((w) => w.announced < announced));
  const details: WaveDetails = { facts: {}, quotes: {} };
  const cards = parsed.cards.map((c) => {
    const { name, row } = matchCard(c.name, o.rows, o.order);
    const old = before.find((b) => b.name.toLowerCase() === name.toLowerCase());
    if (old && c.formats.every((f) => old.formats.includes(f))) throw new NotUnderstood(`${name} is on the ban list already`);
    const image = cardImageForOg(row);
    details.facts[name] = {
      set: row.setName,
      type: row.type ?? "",
      ...(row.rarity ? { rarity: row.rarity } : {}),
      ...(row.domain ? { domain: row.domain } : {}),
      ...(image ? { image } : {}),
    };
    if (parsed.reasons[c.name]) details.quotes[name] = parsed.reasons[c.name];
    return { name, slug: currentSlug(row.slug!), formats: c.formats };
  });
  return {
    wave: {
      slug: o.slug ?? freeSlug(announced, [...o.taken, ...o.others.map((w) => w.slug)]),
      url: o.item.url,
      title: o.item.title,
      announced,
      effective: parsed.effective,
      cards,
    },
    details,
  };
}
