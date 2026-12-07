// Region rooms in the hub (owner, 2026-12-07: "we should also have region specific channels"). Five text rooms under one category,
// each fed the store-checked deals of its own markets from TCG Prices' Sealed Sniper log (the same picks and rules as Deal Planet's
// feed, lib/discord/deals-feed.ts: price drops of 5%+ and US restocks at or under TCGplayer's market). Members can talk in them too.
// Pure, so it is tested without Discord; scripts/discord-hub-regions.ts makes any missing room (never renames, moves or deletes one)
// and posts. Rooms are found by their plain name, so a moderator's emoji change does not make a second room.
import { pickFeed, type Drop, type FeedPost, type Product, type Store, type Summary } from "./deals-feed";

export const HUB_REGION_CATEGORY = "🌍 DEALS BY REGION";

export type RegionRoom = { key: string; name: string; markets: string[]; topic: string };

const topic = (where: string) =>
  `Sealed TCG price drops and restocks at ${where} stores, each checked live at the store by our bot before it is posted, plus chat about buying in ${where}. Store links are plain links; no paid links in the bot's posts.`;

export const HUB_REGION_ROOMS: RegionRoom[] = [
  { key: "us", name: "🇺🇸・us-deals", markets: ["US"], topic: topic("US") },
  { key: "uk", name: "🇬🇧・uk-deals", markets: ["UK"], topic: topic("UK") },
  { key: "ca", name: "🇨🇦・canada-deals", markets: ["CA"], topic: topic("Canadian") },
  { key: "aunz", name: "🇦🇺・aus-nz-deals", markets: ["AU", "NZ"], topic: topic("Australian and New Zealand") },
  { key: "eu", name: "🇪🇺・eu-deals", markets: ["EU"], topic: topic("European") },
];

/** A channel name without emoji, dots or separators, for matching. */
export const plainName = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();

export function roomForMarket(market: string): RegionRoom | null {
  return HUB_REGION_ROOMS.find((r) => r.markets.includes(market)) ?? null;
}

type Chan = { id: string; name: string; type: number; parent_id?: string | null };

/** Which rooms and whether the category must be made; ids of the ones there already. */
export function planRegionRooms(channels: Chan[]): { category: string | null; existing: Record<string, string>; create: RegionRoom[] } {
  const cat = channels.find((c) => c.type === 4 && plainName(c.name) === plainName(HUB_REGION_CATEGORY));
  const existing: Record<string, string> = {};
  const create: RegionRoom[] = [];
  for (const r of HUB_REGION_ROOMS) {
    const hit = channels.find((c) => c.type === 0 && plainName(c.name) === plainName(r.name));
    if (hit) existing[r.key] = hit.id;
    else create.push(r);
  }
  return { category: cat?.id ?? null, existing, create };
}

export type HubDeal = FeedPost & { room: string };

/** The marker that ends each post, so a drop is never posted twice. */
export const dealMark = (dropId: string) => `-# deal:${dropId}`;

/** Drop ids already posted, from the rooms' recent messages. */
export function postedDropIds(contents: string[]): Set<string> {
  const out = new Set<string>();
  for (const c of contents) for (const m of c.matchAll(/^-# deal:(\S+)$/gm)) out.add(m[1]);
  return out;
}

export function pickHubDeals(
  drops: Drop[],
  stores: Map<string, Store>,
  products: Map<number, Product>,
  summary: Record<string, Summary>,
  postedIds: Set<string>,
  now = Date.now(),
): HubDeal[] {
  const picks = pickFeed(drops, stores, products, summary, new Set(), now, {
    postedIds,
    campaign: "hub-region",
    footer: "Checked by the TCG Deals & Restocks bot",
  });
  const out: HubDeal[] = [];
  for (const p of picks) {
    const market = stores.get(drops.find((d) => d.id === p.dropId)?.s ?? "")?.market ?? "";
    const room = roomForMarket(market);
    if (room) out.push({ ...p, room: room.key, content: `${p.content}\n${dealMark(p.dropId)}` });
  }
  return out;
}
