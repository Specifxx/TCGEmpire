// The hub's layout (owner, 2026-12-01: "tidy up our discord and make it much nicer and modern"). Pure, so it is tested
// without Discord; scripts/discord-hub-tidy.ts reads the server and applies it. Rooms are named by id, so a rename never
// breaks a script (every script posts by id). It only renames, re-describes and moves rooms; nothing is deleted. A room
// not listed here keeps its name and topic and is left where it is.

export const HUB_GUILD = "1564578153534591006";

export type HubChannel = { id: string; name: string; type: number; position: number; parent_id?: string | null; topic?: string | null };
export type RoomSpec = { id: string; name: string; topic: string };
export type CategorySpec = { name: string; rooms: RoomSpec[] };

/** Discord's own limits: a name up to 100 characters, a topic up to 1,024 (a forum's guidelines up to 4,096). */
export const NAME_MAX = 100;
export const TOPIC_MAX = 1024;

export const HUB_LAYOUT: CategorySpec[] = [
  {
    name: "📌 START HERE",
    rooms: [
      {
        id: "1564578305166803054",
        name: "📢・announcements",
        topic: "News from TCG Deals & Restocks: new rooms, giveaways and the weekly Market Week roundup. Read-only.",
      },
    ],
  },
  {
    name: "🎯 DEALS & RESTOCKS",
    rooms: [
      {
        id: "1573082997203275887",
        name: "🎯・sealed-sniper",
        topic:
          "Restocks, price drops and first pre-orders of sealed product, every game, twice a day. Each one checked at the store just before it is posted. eBay and TCGplayer links are affiliate links: we may earn from a purchase, at no cost to you.",
      },
      {
        id: "1575416782443913308",
        name: "👀・restock-sightings",
        topic: "Saw a restock in a shop or online? Post it here: what, where, the price and when. Tag the game and your region. 🔥 the useful ones.",
      },
    ],
  },
  {
    name: "🃏 GAMES",
    rooms: [
      { id: "1573095127163998399", name: "⚡・pokemon", topic: "Pokémon TCG sealed deals, restocks and release news. Follow this room to get it in your own server." },
      { id: "1573095173410390159", name: "🏴‍☠️・one-piece", topic: "One Piece Card Game sealed deals, restocks and release news. Follow this room to get it in your own server." },
      { id: "1573095221007487037", name: "🌀・riftbound", topic: "Riftbound sealed deals, restocks and set news. Follow this room to get it in your own server." },
      { id: "1573095266444251146", name: "🔮・magic", topic: "Magic: The Gathering sealed deals, restocks and release news. Follow this room to get it in your own server." },
      { id: "1573095310010486855", name: "✨・lorcana", topic: "Disney Lorcana sealed deals, restocks and release news. Follow this room to get it in your own server." },
      { id: "1573095354407190699", name: "🐉・yugioh", topic: "Yu-Gi-Oh! sealed deals, restocks and release news. Follow this room to get it in your own server." },
      { id: "1574350129824141353", name: "🎴・more-tcgs", topic: "Gundam, Star Wars: Unlimited, Flesh and Blood, Digimon, Union Arena, Cyberpunk and every other game. Follow this room to get it in your own server." },
    ],
  },
];

export type Plan = {
  edits: { id: string; category: string; patch: { name?: string; topic?: string } }[];
  /** categories to create (no category with that exact name yet) */
  create: string[];
  /** the ids of categories that exist, by layout name */
  categoryIds: Record<string, string>;
  /** layout room ids the server does not have */
  missing: string[];
  /** the whole order as Discord's bulk position body, once every category has an id */
  order: (catIds: Record<string, string>) => { id: string; position: number; parent_id?: string | null }[];
};

/**
 * What to change: a room whose name or topic differs gets a patch, and every listed room is moved under its category.
 * A category is matched by its exact name, or by its old name without the emoji (so "GAMES" becomes "🃏 GAMES" in place).
 * The order puts the layout's categories first, in layout order, then every other category as it was.
 */
export function planLayout(channels: readonly HubChannel[], layout: readonly CategorySpec[]): Plan {
  const plain = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
  const cats = channels.filter((c) => c.type === 4);
  const categoryIds: Record<string, string> = {};
  const create: string[] = [];
  const used = new Set<string>();
  for (const k of layout) {
    const hit = cats.find((c) => !used.has(c.id) && (c.name === k.name || plain(c.name) === plain(k.name)));
    if (hit) {
      categoryIds[k.name] = hit.id;
      used.add(hit.id);
    } else create.push(k.name);
  }
  const byId = new Map(channels.map((c) => [c.id, c]));
  const edits: Plan["edits"] = [];
  const missing: string[] = [];
  for (const k of layout)
    for (const r of k.rooms) {
      const c = byId.get(r.id);
      if (!c) {
        missing.push(r.id);
        continue;
      }
      const patch: { name?: string; topic?: string } = {};
      if (c.name !== r.name) patch.name = r.name;
      if ((c.topic ?? "") !== r.topic) patch.topic = r.topic;
      const moved = !categoryIds[k.name] || c.parent_id !== categoryIds[k.name];
      if (Object.keys(patch).length || moved) edits.push({ id: r.id, category: k.name, patch });
    }
  const order = (ids: Record<string, string>) => {
    const out: { id: string; position: number; parent_id?: string | null }[] = [];
    let pos = 0;
    const listed = new Set(layout.flatMap((k) => k.rooms.map((r) => r.id)));
    for (const k of layout) {
      const cat = ids[k.name];
      if (!cat) continue;
      out.push({ id: cat, position: pos++ });
      let p = 0;
      for (const r of k.rooms) if (byId.has(r.id)) out.push({ id: r.id, position: p++, parent_id: cat });
      // rooms the layout does not name stay in this category, after the listed ones
      for (const c of channels.filter((x) => x.type !== 4 && x.parent_id === cat && !listed.has(x.id)).sort((a, b) => a.position - b.position)) out.push({ id: c.id, position: p++ });
    }
    const mine = new Set(Object.values(ids));
    for (const c of cats.filter((x) => !mine.has(x.id)).sort((a, b) => a.position - b.position)) out.push({ id: c.id, position: pos++ });
    return out;
  };
  return { edits, create, categoryIds, missing, order };
}
