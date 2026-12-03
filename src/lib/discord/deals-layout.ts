// The global deals server (owner, 2026-12-03: "another Discord server just for deals in general … like an Oz bargain,
// but not just for Australia, for the entire world … affiliated with our websites … and also have a community").
// Pure, so it is tested without Discord; scripts/discord-deals-setup.ts creates what is missing in the server the owner
// made and added the bot to. It only creates and fills; it never deletes a channel, a role or a message.
//
// Shape (DECISIONS.md, 2026-12-03): one FORUM per region (deals there are posts members vote on with 👍 / 👎, tagged by
// category), a read-only #hot-deals the bot fills from the most-voted posts, and a community around them.
// Honesty: members may not post referral or affiliate links (AutoMod blocks the usual patterns); every bot post that
// carries a paid link says "#ad" in the post; nothing is ranked by commission.

export const DEALS_NAME = "Deal Planet";
export const DEALS_DESCRIPTION =
  "Deals voted up by shoppers in the US, Australia, the UK, Canada, New Zealand, Europe and Singapore. Post a deal, vote on others, ask for one. Trading cards, LEGO, figures, beauty, fragrance, tech and more.";

/** Discord permission bits used here (https://discord.com/developers/docs/topics/permissions). */
export const P = {
  CREATE_INVITE: 1n << 0n,
  MANAGE_CHANNELS: 1n << 4n,
  MANAGE_GUILD: 1n << 5n,
  ADD_REACTIONS: 1n << 6n,
  VIEW: 1n << 10n,
  SEND: 1n << 11n,
  MANAGE_MESSAGES: 1n << 13n,
  EMBED: 1n << 14n,
  ATTACH: 1n << 15n,
  READ_HISTORY: 1n << 16n,
  EXTERNAL_EMOJI: 1n << 18n,
  CONNECT: 1n << 20n,
  MANAGE_ROLES: 1n << 28n,
  MANAGE_WEBHOOKS: 1n << 29n,
  MANAGE_EXPRESSIONS: 1n << 30n,
  MANAGE_THREADS: 1n << 34n,
  CREATE_PUBLIC_THREADS: 1n << 35n,
  SEND_IN_THREADS: 1n << 38n,
  CREATE_EXPRESSIONS: 1n << 43n,
} as const;

/** What the bot asks for when the owner adds it: enough to build and run the server, never Administrator. */
export const BOT_PERMISSIONS: bigint = Object.values(P).reduce((a, b) => a | b, 0n);
export const botInviteUrl = (clientId: string): string =>
  `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(clientId)}&scope=bot&permissions=${BOT_PERMISSIONS}`;

export type RoleSpec = { key: string; name: string; color: number };
export type Region = { key: string; flag: string; name: string };

export const REGIONS: Region[] = [
  { key: "us", flag: "🇺🇸", name: "United States" },
  { key: "au", flag: "🇦🇺", name: "Australia" },
  { key: "uk", flag: "🇬🇧", name: "United Kingdom" },
  { key: "ca", flag: "🇨🇦", name: "Canada" },
  { key: "nz", flag: "🇳🇿", name: "New Zealand" },
  { key: "eu", flag: "🇪🇺", name: "Europe" },
  { key: "sg", flag: "🇸🇬", name: "Singapore" },
];

export type Category = { key: string; emoji: string; name: string };
export const CATEGORIES: Category[] = [
  { key: "tcg", emoji: "🃏", name: "Trading cards" },
  { key: "lego", emoji: "🧱", name: "LEGO & toys" },
  { key: "figures", emoji: "🗿", name: "Figures & collectibles" },
  { key: "beauty", emoji: "🧴", name: "Beauty & skincare" },
  { key: "fragrance", emoji: "🌸", name: "Fragrance" },
  { key: "tech", emoji: "🎮", name: "Tech & gaming" },
  { key: "home", emoji: "🏠", name: "Home & everything else" },
];

export const ROLES: RoleSpec[] = [
  { key: "mod", name: "🛡️ Mod", color: 0xe74c3c },
  { key: "hunter", name: "🏹 Deal Hunter", color: 0xf1c40f },
  ...REGIONS.map((r) => ({ key: `region-${r.key}`, name: `${r.flag} ${r.name}`, color: 0 })),
  ...CATEGORIES.map((c) => ({ key: `cat-${c.key}`, name: `${c.emoji} ${c.name}`, color: 0 })),
];

/** Forum tags on every region forum: the categories, then the post's state. Discord allows 20 a forum. */
export const FORUM_TAGS: { name: string; emoji: string; moderated?: boolean }[] = [
  ...CATEGORIES.map((c) => ({ name: c.name.split(" ")[0] === "Home" ? "Other" : c.name.replace(/ &.*/, ""), emoji: c.emoji })),
  { name: "Freebie", emoji: "🆓" },
  { name: "Price error", emoji: "⚡" },
  { name: "Checked by bot", emoji: "🤖", moderated: true },
  { name: "Expired", emoji: "⌛", moderated: true },
];

/** Discord channel types. */
export const T = { TEXT: 0, VOICE: 2, CATEGORY: 4, ANNOUNCEMENT: 5, FORUM: 15 } as const;

export type ChannelSpec = {
  key: string;
  name: string;
  type: number;
  topic?: string;
  /** read-only for members (the bot and mods still post) */
  readOnly?: boolean;
  /** hidden from everyone but mods and the bot */
  staff?: boolean;
  /** a forum's tags and 👍 default reaction */
  forum?: boolean;
};
export type CategoryBlock = { name: string; channels: ChannelSpec[] };

const POSTING =
  "Post one deal per thread. Title: product, price, store (\"LEGO Icons Orchid 10311, US$39.99 at Target\"). Body: the link, what makes it a deal (was / now, a code, an end date), and any catch (shipping, member price, limit). Pick a category tag. No referral or affiliate links, no reselling, and say so if you work for the store. Vote with 👍 / 👎; a deal that ends gets the ⌛ Expired tag.";

export const DEALS_LAYOUT: CategoryBlock[] = [
  {
    name: "📌 START HERE",
    channels: [
      { key: "welcome", name: "👋・welcome", type: T.TEXT, readOnly: true, topic: "What Deal Planet is, and how to get started." },
      { key: "rules", name: "📜・rules", type: T.TEXT, readOnly: true, topic: "The rules. Short, and they keep deals honest." },
      { key: "how-to-post", name: "❓・how-to-post", type: T.TEXT, readOnly: true, topic: "How to post a deal that gets voted up." },
      { key: "announcements", name: "📢・announcements", type: T.ANNOUNCEMENT, readOnly: true, topic: "News, events and the weekly best-deals roundup." },
    ],
  },
  {
    name: "🔥 HOT RIGHT NOW",
    channels: [
      {
        key: "hot-deals",
        name: "🔥・hot-deals",
        type: T.ANNOUNCEMENT,
        readOnly: true,
        topic: "The most-voted deals from every region, reposted by the bot. Follow this room to get them in your own server. #ad: posts from our own sites may carry affiliate links; we may earn from a purchase, at no cost to you.",
      },
      { key: "freebies", name: "🆓・freebies", type: T.FORUM, forum: true, topic: `Free stuff, samples and free-with-purchase. ${POSTING}` },
    ],
  },
  {
    name: "🌍 DEALS BY REGION",
    channels: REGIONS.map((r) => ({
      key: `deals-${r.key}`,
      name: `${r.flag}・deals-${r.key}`,
      type: T.FORUM,
      forum: true,
      topic: `Deals for shoppers in ${r.name}, in its own currency. ${POSTING}`,
    })),
  },
  {
    name: "💬 COMMUNITY",
    channels: [
      { key: "general", name: "💬・general", type: T.TEXT, topic: "Talk deals, hauls and anything else. Be kind." },
      { key: "deal-requests", name: "🙋・deal-requests", type: T.FORUM, forum: true, topic: "Looking for something? Post what, where you are and your budget, and the community hunts. Thank the hunter with a 👍." },
      { key: "hauls", name: "📦・hauls", type: T.TEXT, topic: "Show what you got and what you paid." },
      { key: "gift-ideas", name: "🎄・gift-ideas", type: T.FORUM, forum: true, topic: "Christmas gift ideas under a budget, by region. One idea per post, with the price and the store." },
      { key: "feedback", name: "💡・feedback", type: T.TEXT, topic: "Ideas for the server, and anything that's broken." },
      { key: "deal-talk", name: "🎙️ Deal talk", type: T.VOICE },
    ],
  },
  {
    name: "🔒 STAFF",
    channels: [{ key: "mod-log", name: "🔒・mod-log", type: T.TEXT, staff: true, topic: "AutoMod alerts and Discord's community updates. Staff only." }],
  },
];

export const ALL_CHANNELS: ChannelSpec[] = DEALS_LAYOUT.flatMap((b) => b.channels);

/** AutoMod: members cannot post referral, affiliate or short links, server invites or mention spam (the bot is exempt). */
export const REFERRAL_PATTERNS: string[] = [
  "amzn\\.(to|eu|asia)/",
  "[?&](tag|ascsubtag|campid|customid|ref|refid|referral|aff|affid|aff_id|irclickid|clickref)=",
  "\\b(bit\\.ly|tinyurl\\.com|t\\.co|rebrand\\.ly|shorturl\\.at|cutt\\.ly|linktr\\.ee)/",
  "\\b(rover\\.ebay\\.com|ebay\\.us)/",
  "\\b(referral|invite|promo)\\s*code\\b",
  "discord(app)?\\.(gg|com/invite)/",
];

export type AutoModSpec = { name: string; trigger_type: number; trigger_metadata: Record<string, unknown>; message?: string };
export const AUTOMOD: AutoModSpec[] = [
  {
    name: "No referral, affiliate or short links",
    trigger_type: 1,
    trigger_metadata: { regex_patterns: REFERRAL_PATTERNS },
    message: "Deal Planet doesn't allow referral, affiliate, short or invite links from members. Post the store's plain product link instead.",
  },
  { name: "Mention spam", trigger_type: 5, trigger_metadata: { mention_total_limit: 5, mention_raid_protection_enabled: true } },
  { name: "Spam", trigger_type: 3, trigger_metadata: {} },
];

/** Onboarding: where you shop (region roles + forums) and what you want (category roles). */
export const ONBOARDING_DEFAULTS = ["welcome", "rules", "how-to-post", "announcements", "hot-deals", "freebies", "general", "deal-requests", "hauls", "gift-ideas", "feedback", "deal-talk"];

/** The welcome screen's five rooms. */
export const WELCOME_ROOMS: { key: string; description: string; emoji: string }[] = [
  { key: "rules", description: "Read the rules first", emoji: "📜" },
  { key: "hot-deals", description: "The most-voted deals today", emoji: "🔥" },
  { key: "how-to-post", description: "Post a deal that gets voted up", emoji: "❓" },
  { key: "deal-requests", description: "Ask the hunters to find something", emoji: "🙋" },
  { key: "general", description: "Say hi", emoji: "💬" },
];

export type Existing = { id: string; name: string; type: number; parent_id?: string | null };
/** Matches by name with the emoji and the dot stripped, so a room renamed by hand is not created twice. */
export const bare = (name: string): string =>
  name
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .replace(/・/g, "")
    .trim()
    .toLowerCase();

/** What setup must create: categories and channels whose bare name the server lacks. */
export function planSetup(existing: Existing[]): { categories: string[]; channels: ChannelSpec[] } {
  const have = new Set(existing.map((c) => `${c.type === T.CATEGORY ? "cat" : "ch"}:${bare(c.name)}`));
  return {
    categories: DEALS_LAYOUT.map((b) => b.name).filter((n) => !have.has(`cat:${bare(n)}`)),
    channels: ALL_CHANNELS.filter((c) => !have.has(`ch:${bare(c.name)}`)),
  };
}
