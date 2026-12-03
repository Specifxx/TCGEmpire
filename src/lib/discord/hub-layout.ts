// The hub's layout (owner, 2026-12-01: "tidy up our discord and make it much nicer and modern"). Pure, so it is tested
// without Discord; scripts/discord-hub-tidy.ts reads the server and applies it. Rooms are named by id (the 1 Dec read of the server is in DECISIONS.md), so a rename never
// breaks a script (every script posts by id). It only renames, re-describes and moves rooms; nothing is deleted. A room
// not listed here keeps its name and topic and is left where it is.

export const HUB_GUILD = "1564578153534591006";

export type HubChannel = { id: string; name: string; type: number; position: number; parent_id?: string | null; topic?: string | null };
/** A room: its new name, and a new topic only where the old one should change (rooms' own topics are kept). */
export type RoomSpec = { id: string; name: string; topic?: string };
/** A category, matched by its name or one of its old names (`was`), so it is renamed in place. */
export type CategorySpec = { name: string; was?: string[]; rooms: RoomSpec[] };

/** Discord's own limits: a name up to 100 characters, a topic up to 1,024 (a forum's guidelines up to 4,096). */
export const NAME_MAX = 100;
export const TOPIC_MAX = 1024;

export const HUB_LAYOUT: CategorySpec[] = [
  {
    name: "📌 START HERE",
    rooms: [
      { id: "1573094931805773835", name: "👋・welcome" },
      {
        id: "1564578305166803054",
        name: "📢・announcements",
        topic: "News from TCG Deals & Restocks: new rooms, giveaways and the weekly Market Week roundup. Read-only.",
      },
      { id: "1573095082104590346", name: "🎁・giveaways" },
    ],
  },
  {
    name: "🎯 DEALS & RESTOCKS",
    was: ["Deal feeds & games"],
    rooms: [
      {
        id: "1573082997203275887",
        name: "🎯・sealed-sniper",
        topic:
          "Sealed product under market price, restocks and first pre-orders at independent stores, every game, from TCG Prices. Each one is checked live at the store before it is posted. #ad: the eBay and TCGplayer links are affiliate links; we may earn from a purchase, at no cost to you.",
      },
      { id: "1572574305752186880", name: "💰・pokemon-deals" },
      { id: "1575416782443913308", name: "👀・restock-sightings" },
    ],
  },
  {
    name: "🃏 GAMES",
    rooms: [
      { id: "1573095127163998399", name: "⚡・pokemon" },
      { id: "1573095173410390159", name: "🏴‍☠️・one-piece" },
      { id: "1573095221007487037", name: "🌀・riftbound" },
      { id: "1573095266444251146", name: "🔮・magic" },
      { id: "1573095310010486855", name: "✨・lorcana" },
      { id: "1573095354407190699", name: "🐉・yugioh" },
      { id: "1574350129824141353", name: "🎴・more-tcgs" },
    ],
  },
  {
    name: "💬 COMMUNITY",
    was: ["Chat"],
    rooms: [
      { id: "1564578154453147700", name: "💬・general" },
      { id: "1564578314524557312", name: "💡・feedback" },
      { id: "1564578247679672401", name: "🤖・bot-help" },
    ],
  },
];

export type Plan = {
  edits: { id: string; category: string; patch: { name?: string; topic?: string } }[];
  /** categories to create (no category with that name or an old name yet) */
  create: string[];
  /** existing categories to rename to their layout name, by id */
  renames: Record<string, string>;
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
  const renames: Record<string, string> = {};
  const used = new Set<string>();
  for (const k of layout) {
    const names = [k.name, ...(k.was ?? [])].map(plain);
    const hit = cats.find((c) => !used.has(c.id) && names.includes(plain(c.name)));
    if (hit) {
      categoryIds[k.name] = hit.id;
      if (hit.name !== k.name) renames[hit.id] = k.name;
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
      if (r.topic !== undefined && (c.topic ?? "") !== r.topic) patch.topic = r.topic;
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
  return { edits, create, renames, categoryIds, missing, order };
}

// Hub v2 (owner, 2026-12-03: "make it more dynamic and inviting and welcoming"): game and region roles picked in
// onboarding, so each member sees their own games' rooms first, and a welcome screen of five rooms.
export const HUB_GAME_ROLES: { key: string; name: string; channel: string }[] = [
  { key: "pokemon", name: "⚡ Pokémon", channel: "1573095127163998399" },
  { key: "one-piece", name: "🏴‍☠️ One Piece", channel: "1573095173410390159" },
  { key: "riftbound", name: "🌀 Riftbound", channel: "1573095221007487037" },
  { key: "magic", name: "🔮 Magic", channel: "1573095266444251146" },
  { key: "lorcana", name: "✨ Lorcana", channel: "1573095310010486855" },
  { key: "yugioh", name: "🐉 Yu-Gi-Oh!", channel: "1573095354407190699" },
  { key: "more", name: "🎴 Other TCGs", channel: "1574350129824141353" },
];
export const HUB_REGION_ROLES: { key: string; name: string }[] = [
  { key: "us", name: "🇺🇸 US" },
  { key: "au", name: "🇦🇺 Australia" },
  { key: "uk", name: "🇬🇧 UK" },
  { key: "ca", name: "🇨🇦 Canada" },
  { key: "nz", name: "🇳🇿 New Zealand" },
  { key: "eu", name: "🇪🇺 Europe" },
  { key: "sg", name: "🇸🇬 Singapore" },
];
export const HUB_PROMPT_GAMES = "Which games do you collect?";
export const HUB_PROMPT_REGION = "Where do you buy?";
export const HUB_WELCOME = {
  description: "Sealed TCG restocks and price drops, checked at the store first. Pick your games, then say hi.",
  rooms: [
    { id: "1573094931805773835", description: "Start here", emoji: "👋" },
    { id: "1573082997203275887", description: "Checked deals, every game", emoji: "🎯" },
    { id: "1575416782443913308", description: "Post a restock you spotted", emoji: "👀" },
    { id: "1573095082104590346", description: "Win sealed product", emoji: "🎁" },
    { id: "1564578154453147700", description: "Say hi", emoji: "💬" },
  ],
};
