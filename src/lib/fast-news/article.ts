// A ban wave's post and the ban guide's new section, written from the wave's own facts (2027-01-01, docs/fast-news.md). No model
// writes any of it: every name, date and count is Riot's, every reason is Riot's own words in quotes with its link, and the prices
// are the live gallery's. A post exists only because Riot announced bans, a few times a year.
import type { Article } from "@/lib/articles";
import { HAND_BANNED_CARDS, HAND_UPDATED, type BanFormat, type BannedCard, BANLIST_HREF, BANLIST_SLUG } from "@/lib/banlist";
import { lastUpdated, withWaveCards, type BanWave, type WaveCard } from "@/lib/fast-news/waves";
import { SITE_URL } from "@/lib/site";

export interface CardFacts {
  set: string;
  type: string;
  rarity?: string;
  domain?: string;
  image?: string;
}

/** What the post needs and the card pages do not (data/ban-details.json), by wave slug, then card name. */
export interface WaveDetails {
  facts: Record<string, CardFacts>;
  quotes: Record<string, string>;
}
export type BanDetails = Record<string, WaveDetails>;

export interface BanNews {
  waves: BanWave[];
  details: BanDetails;
}

/** Riot's words go into markdown: nothing in them may become a link, a marker or a tag. */
export const plainQuote = (s: string) => s.replace(/[[\]<>*_`|\\]/g, "").replace(/["“”]/g, "'").replace(/\s+/g, " ").replace(/ ([.,;:!?])/g, "$1").trim();

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const month = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const shortMonth = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const word = (n: number) => WORDS[n] ?? String(n);
const listed = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0] ?? "");
// Names carry commas ("Ekko, Recurrent"), so a list of them takes semicolons.
const names = (cards: WaveCard[]) => (cards.some((c) => c.name.includes(",")) && cards.length > 2 ? `${cards.slice(0, -1).map((c) => c.name).join("; ")}; and ${cards[cards.length - 1].name}` : listed(cards.map((c) => c.name)));
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function formatWords(formats: BanFormat[]): string {
  return formats.length === 2 ? "Standard and Constructed 2v2" : formats[0] === "2v2" ? "Constructed 2v2 only" : "Standard only";
}

const count = (list: BannedCard[], f: BanFormat) => list.filter((b) => b.formats.includes(f)).length;
/** The list as it stood once `wave` was added, and before it. */
function around(waves: BanWave[], wave: BanWave) {
  const older = waves.filter((w) => w.announced < wave.announced);
  return { before: withWaveCards(HAND_BANNED_CARDS, older), after: withWaveCards(HAND_BANNED_CARDS, [wave, ...older]) };
}

const isBattlefield = (d: WaveDetails | undefined, c: WaveCard) => d?.facts[c.name]?.type === "Battlefield";

function what(wave: BanWave, d: WaveDetails | undefined): string {
  const fields = wave.cards.filter((c) => isBattlefield(d, c)).length;
  const cards = wave.cards.length - fields;
  return listed([cards ? plural(cards, "card") : "", fields ? plural(fields, "battlefield") : ""].filter(Boolean));
}

const cardLine = (c: WaveCard, d: WaveDetails | undefined, sayFormat: boolean) => {
  const f = d?.facts[c.name];
  const facts = f ? [[f.domain && f.domain !== "Colorless" ? f.domain : "", f.type].filter(Boolean).join(" "), f.set, f.rarity?.toLowerCase()].filter(Boolean).join(", ") : "";
  return `- **[${c.name}](/card/${c.slug})**${facts ? `: ${facts}` : ""}${sayFormat ? `${facts ? "; " : ": "}banned in ${formatWords(c.formats)}` : ""}`;
};

/** Riot's reasons, a shared passage once for the cards it is about. */
function reasons(wave: BanWave, d: WaveDetails | undefined): { cards: string[]; quote: string }[] {
  const out: { cards: string[]; quote: string }[] = [];
  for (const c of wave.cards) {
    const quote = d?.quotes[c.name] ? plainQuote(d.quotes[c.name]) : "";
    if (!quote) continue;
    const same = out.find((r) => r.quote === quote);
    if (same) same.cards.push(c.name);
    else out.push({ cards: [c.name], quote });
  }
  return out;
}

const REGIONS =
  "Since November 2026 Riot can run different lists in different regions, and the November bans waited for Radiance's release in Korea and the Traditional Chinese regions. If you play there, check Riot's post or your organiser for the day a change reaches you.";

export function waveArticle(news: BanNews, wave: BanWave): Article {
  const d = news.details[wave.slug];
  const { before, after } = around(news.waves, wave);
  const oneFormat = wave.cards.every((c) => c.formats.join() === wave.cards[0].formats.join());
  const where = oneFormat ? formatWords(wave.cards[0].formats) : "Standard, Constructed 2v2 or both";
  const why = reasons(wave, d);
  const first = wave.cards[0];
  const rest = wave.cards.length - 1;
  const photo = wave.cards.map((c) => ({ c, f: d?.facts[c.name] })).find((x) => x.f?.image && x.f.type !== "Battlefield") ?? wave.cards.map((c) => ({ c, f: d?.facts[c.name] })).find((x) => x.f?.image);
  const sets = [...new Set(wave.cards.map((c) => d?.facts[c.name]?.set).filter((s): s is string => !!s))];
  const totals = (f: BanFormat) => `${count(before, f)} to ${count(after, f)}`;
  const title = `Riftbound Bans ${month(wave.announced)}: ${first.name}${rest ? ` and ${rest} More` : ""}`;

  const body = `Riot announced new Riftbound bans on **${day(wave.announced)}**: ${what(wave, d)}, effective **${day(wave.effective)}**. Everything below comes from **[Riot's announcement](${wave.url})**, and the prices are live. Every card banned so far, old and new, is in **[our ban list guide](${BANLIST_HREF})**.

## Every card banned from ${day(wave.effective)}

${wave.cards.map((c) => cardLine(c, d, !oneFormat)).join("\n")}

${oneFormat ? `The ${wave.cards.length === 1 ? "ban applies" : "bans apply"} to ${where}. ` : ""}A ban covers every printing of a card, so alternate arts, Signatures and promos are banned with the version linked here.

[[embed:0]]

## When it takes effect

The change applies from **${day(wave.effective)}**. Until then ${wave.cards.length === 1 ? "the card stays" : "these cards stay"} legal. Riot has said that banned cards cannot be played at official events, and that Nexus Nights at a store count as official events.

${REGIONS}

${
  why.length
    ? `## Why Riot banned ${wave.cards.length === 1 ? "it" : "them"}

In Riot's own words, from [the announcement](${wave.url}):

${why.map((r) => `- **${listed(r.cards)}:** "${r.quote}"`).join("\n")}

The announcement has the full reasoning${why.flatMap((r) => r.cards).length < wave.cards.length ? ", including for the cards not quoted here" : ""}.
`
    : `## Why Riot banned ${wave.cards.length === 1 ? "it" : "them"}

Riot gives its reasons in [the announcement](${wave.url}).
`
}
## The ban lists after this change

| Format | Before | After |
| --- | --- | --- |
| Standard | ${count(before, "Standard")} | ${count(after, "Standard")} |
| Constructed 2v2 | ${count(before, "2v2")} | ${count(after, "2v2")} |

${sets.length ? `The new bans come from ${listed(sets)}. ` : ""}The [ban list guide](${BANLIST_HREF}) has the date and live price of every one, and [the November 2026 post](/blog/riftbound-november-2026-bans-riven-baited-hook) covers the wave of November 2026.

## If you own ${wave.cards.length === 1 ? "this card" : "one of these cards"}

- **Before you sell,** open the card's page from the list above: it shows each store's price today and the last seven days. A ban can pull a card's price down as tournament demand leaves, or change little when collectors want it.
- **Before you buy,** remember that the card still works in casual games, and cannot go in a deck for official events in the format it is banned in.
- **If your deck loses a card,** the [deck builder](/deck) prices a replacement list in your market as you build it.

*Source: [${plainQuote(wave.title)}](${wave.url}), Riot Games, ${day(wave.announced)}. This post is put together from that announcement and our live prices, and it changes if Riot corrects the announcement.*`;

  return {
    slug: wave.slug,
    category: "blog",
    title,
    excerpt: `Riot banned ${what(wave, d)} in Riftbound on ${day(wave.announced)}, effective ${day(wave.effective)}. The full list, Riot's reasons and live prices.`,
    author: "RiftCompare",
    date: wave.announced,
    readMins: Math.max(2, Math.round(body.split(/\s+/).length / 220)),
    tags: ["banlist", "news", "competitive"],
    body,
    shop: [{ label: "Riftbound singles on eBay", query: "Riftbound TCG singles" }],
    summary: [
      `**Banned:** ${names(wave.cards)}.`,
      `**Formats:** ${oneFormat ? where : wave.cards.map((c) => `${c.name} in ${formatWords(c.formats)}`).join("; ")}.`,
      `**From:** ${day(wave.effective)}, announced ${day(wave.announced)}.`,
      `**The lists now:** Standard goes from ${totals("Standard")} banned cards, Constructed 2v2 from ${totals("2v2")}.`,
    ],
    faq: [
      {
        q: `Which cards did Riftbound ban in ${month(wave.announced)}?`,
        a: `${word(wave.cards.length)[0].toUpperCase()}${word(wave.cards.length).slice(1)}: ${names(wave.cards)}. Riot announced ${wave.cards.length === 1 ? "it" : "them"} on ${day(wave.announced)}, effective ${day(wave.effective)}.`,
      },
      {
        q: `When do the ${month(wave.announced)} Riftbound bans take effect?`,
        a: `${day(wave.effective)}. The cards stay legal until then. Some regions can follow a different date, so check Riot's post if you play in Korea or a Traditional Chinese region.`,
      },
      {
        q: "How many Riftbound cards are banned now?",
        a: `With this wave, ${count(after, "Standard")} cards are banned in Standard and ${count(after, "2v2")} in Constructed 2v2. Our ban list guide has all of them in one table.`,
      },
    ],
    embeds: [
      {
        title: wave.cards.length === 1 ? "The newly banned card" : `The ${wave.cards.length} newly banned cards`,
        note: `Announced ${day(wave.announced)}, effective ${day(wave.effective)}, with live prices across every store RiftCompare tracks.`,
        slugs: wave.cards.map((c) => c.slug),
      },
    ],
    browseCta: {
      href: BANLIST_HREF,
      label: "See the complete, current ban list →",
      blurb: "Every banned card in Standard and 2v2 in one table, with the date each ban applies and its live price.",
    },
    ...(photo?.f?.image ? { hero: { src: photo.f.image, alt: `${photo.c.name}, a Riftbound card banned in ${month(wave.announced)}` } } : {}),
  };
}

/** The hand-written ban guide with every newer wave in it: its title's count, the table's rows, a section per wave and the answers. */
export function guideWithWaves(guide: Article, news: BanNews): Article {
  const waves = news.waves.filter((w) => w.announced > HAND_UPDATED);
  if (guide.slug !== BANLIST_SLUG || !waves.length) return guide;
  const all = withWaveCards(HAND_BANNED_CARDS, news.waves);
  const updated = lastUpdated(HAND_UPDATED, news.waves);
  const newest = waves[0];
  const sections = waves
    .map((w) => {
      const d = news.details[w.slug];
      const oneFormat = w.cards.every((c) => c.formats.join() === w.cards[0].formats.join());
      return `## ${month(w.announced)} update: ${what(w, d)} banned

Announced **${day(w.announced)}**, effective **${day(w.effective)}**${oneFormat ? `, in ${formatWords(w.cards[0].formats)}` : ""} ([Riot's announcement](${w.url})):

${w.cards.map((c) => cardLine(c, d, !oneFormat)).join("\n")}

Riot's reasons and the cards' live prices are in **[our ${month(w.announced)} ban post](/blog/${w.slug})**.

`;
    })
    .join("");
  const at = guide.body.search(/^## /m);
  return {
    ...guide,
    title: `Riftbound Ban List (${shortMonth(updated)}): ${all.length} Banned Cards`,
    excerpt: `All ${all.length} Riftbound cards banned in Standard and 2v2, including the ${newest.cards.length} added from ${day(newest.effective)}, with Riot's reasons and live prices.`,
    updated,
    body: at < 0 ? `${sections}${guide.body}` : `${guide.body.slice(0, at)}${sections}${guide.body.slice(at)}`,
    itemList: {
      name: "Banned Riftbound cards",
      items: all.map((b) => ({ name: b.name, description: `Banned in ${b.formats.join(" and ")} since ${b.effective}`, url: `${SITE_URL}/card/${b.slug}` })),
    },
    faq: [
      {
        q: "What cards are banned in Riftbound?",
        a: `${all.length} cards: ${count(all, "Standard")} in Standard and ${count(all, "2v2")} in Constructed 2v2. The newest, effective ${day(newest.effective)}: ${names(newest.cards)}. The table at the top of this page lists every card with its date and live price.`,
      },
      // The written answers that a newer wave makes old: the count by wave, and the next date.
      ...(guide.faq ?? []).filter((f) => !/^What cards are banned|^When is the next/.test(f.q)),
    ],
  };
}
