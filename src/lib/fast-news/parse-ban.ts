// Reads one of Riot's ban announcements (2027-01-01, docs/fast-news.md). Pure: HTML in, facts out, no network, no database.
//
// A wrong ban is worse than a late one: anything this does not fully understand throws NotUnderstood, nothing is published and
// the ops check "Fast news" goes red for a person to write it. The four announcements of 2026 are the fixtures
// (tests/fixtures/riot/ban-*.json). Rules here may only refuse more.
import type { BanFormat } from "@/lib/banlist";

export class NotUnderstood extends Error {}

export interface ParsedBan {
  /** Date the bans apply from (ISO). */
  effective: string;
  /** Riot's spelling of each name, with the lists it joins. */
  cards: { name: string; formats: BanFormat[] }[];
  /** Riot's own words about a card, by the name above: one short passage, for quoting. */
  reasons: Record<string, string>;
}

interface Block {
  tag: string;
  text: string;
  items: string[];
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", mdash: "—", ndash: "–", hellip: "…" };

export function plainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
      if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? all;
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function blocksOf(html: string): Block[] {
  const out: Block[] = [];
  for (const m of html.matchAll(/<(h[1-6]|p|ul|ol)\b[^>]*>([\s\S]*?)<\/\1>|<hr\b[^>]*>/gi)) {
    const tag = (m[1] ?? "hr").toLowerCase();
    const items = /^[uo]l$/.test(tag) ? [...m[2].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map((i) => plainText(i[1])).filter(Boolean) : [];
    out.push({ tag, text: m[2] ? plainText(m[2]) : "", items });
  }
  return out;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** "November 23, 2026" or "23 November 2026" to ISO; null for anything else. */
export function riotDate(text: string): string | null {
  const a = /\b([a-z]+) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b/i.exec(text);
  const b = /\b(\d{1,2})(?:st|nd|rd|th)? ([a-z]+),? (\d{4})\b/i.exec(text);
  const [month, day, year] = a && MONTHS.includes(a[1].toLowerCase()) ? [a[1], a[2], a[3]] : b ? [b[2], b[1], b[3]] : ["", "", ""];
  const mi = MONTHS.indexOf(month.toLowerCase());
  const d = Number(day);
  if (mi < 0 || d < 1 || d > new Date(Date.UTC(Number(year), mi + 1, 0)).getUTCDate()) return null;
  return `${year}-${String(mi + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const KIND = /^(cards?|battlefields?|legends?|units?|spells?|gear|runes?|champions?)$/i;
const FORMAT_HEADING = /^(standard|2v2|standard and 2v2)( constructed)?$/i;
/** Lifting a ban, a limited copy count or a list for part of the world: a person reads those. */
const OTHER_NEWS = /\bunbann?\w*|no longer banned|(removed|removing|coming|taken) (from|off) the (\w+ ){0,3}ban list|\brestricted list\b/i;

const isIntro = (t: string) => /ban list|\bbanned from\b/i.test(t) && /\bfollowing\b|\badded\b|\badditions?\b/i.test(t);

function formatsIn(text: string): BanFormat[] {
  const out: BanFormat[] = [];
  if (/\bstandard\b/i.test(text)) out.push("Standard");
  if (/\b2v2\b/i.test(text)) out.push("2v2");
  return out;
}

/** "Eight cards and two battlefields are being added": 10, or null when it gives no count. */
function saidCount(text: string): number | null {
  let sum: number | null = null;
  for (const m of text.matchAll(/\b([a-z]+|\d+) (?:new |more |additional )?(?:cards?|battlefields?|legends?|units?|spells?|gear)\b/gi)) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBERS.indexOf(m[1].toLowerCase());
    if (n >= 0) sum = (sum ?? 0) + n;
  }
  return sum;
}

const sameName = (a: string, b: string) => nameKey(a) === nameKey(b);

/** How two spellings of one card compare: Riot writes "Dreaming Tree" for The Dreaming Tree, and either apostrophe. */
export function nameKey(name: string): string {
  return name.toLowerCase().replace(/[‘’]/g, "'").replace(/^the /, "").replace(/[^a-z0-9]+/g, " ").trim();
}

const QUOTE_MAX = 280;

/** Whole sentences of Riot's first words about a card, up to QUOTE_MAX characters; null when its first sentence is longer. */
function quoteOf(text: string): string | null {
  let out = "";
  for (const s of text.match(/[^.!?]+[.!?]+["”’)]*(?=\s|$)/g) ?? []) {
    if ((out + s).trim().length > QUOTE_MAX) break;
    out += s;
  }
  return out.trim().length >= 40 ? out.trim() : null;
}

function reasonsIn(blocks: Block[], names: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  blocks.forEach((b, i) => {
    // "For The Arena's Greatest and Aspirant's Climb, ..." opens a paragraph about those cards.
    if (b.tag === "p" && /^For /.test(b.text)) {
      const start = nameKey(b.text.slice(4, 140));
      const first = names.find((n) => start.startsWith(`${nameKey(n)} `));
      const quote = first ? quoteOf(b.text) : null;
      if (first && quote) {
        const also = names.find((n) => start.startsWith(`${nameKey(first)} and ${nameKey(n)} `));
        for (const n of also ? [first, also] : [first]) out[n] ??= quote;
      }
      return;
    }
    if (!/^h[1-6]$/.test(b.tag)) return;
    const parts = b.text.split(/,? and | & /);
    const about = names.filter((n) => sameName(n, b.text) || parts.some((p) => sameName(n, p)));
    if (!about.length) return;
    for (const next of blocks.slice(i + 1)) {
      if (/^h[1-6]$/.test(next.tag)) break;
      const quote = next.tag === "p" ? quoteOf(next.text) : null;
      if (!quote) continue;
      for (const n of about) out[n] ??= quote;
      break;
    }
  });
  return out;
}

/** `richText`: the announcement's rich text blocks, in page order. */
export function parseBanPost(title: string, richText: string[]): ParsedBan {
  const blocks = richText.flatMap(blocksOf);
  // A section Riot heads "Region Specific Bans" is about when a region joins; the post points readers to it, the facts here do not use it.
  let regional = false;
  const main = blocks.filter((b) => {
    if (/^h[1-6]$/.test(b.tag)) regional = /^region/i.test(b.text);
    return !regional;
  });
  const everything = [title, ...main.map((b) => [b.text, ...b.items].join(" "))].join("\n");
  const other = OTHER_NEWS.exec(everything);
  if (other) throw new NotUnderstood(`it also says "${other[0]}"`);

  let effective: string | null = null;
  let heading: BanFormat[] | null = null;
  let intro: BanFormat[] = [];
  let open = false;
  let said: number | null = null;
  const cards: ParsedBan["cards"] = [];
  for (const b of blocks) {
    if (/^effective\b/i.test(b.text) && !effective) {
      effective = riotDate(b.text);
      if (!effective) throw new NotUnderstood(`the date "${b.text}"`);
    } else if (b.tag === "hr" || /^[-–—]+$/.test(b.text)) {
      if (cards.length) break;
    } else if (/^[uo]l$/.test(b.tag)) {
      if (!open) {
        if (cards.length) break;
        throw new NotUnderstood("a list before the ban list");
      }
      const formats = heading ?? intro;
      if (!formats.length) throw new NotUnderstood("which format a list is for");
      for (const name of b.items) {
        if (name.length > 60) throw new NotUnderstood(`"${name.slice(0, 60)}…" as a card name`);
        cards.push({ name, formats: [...formats] });
      }
      open = false;
    } else if (!b.text) {
      continue;
    } else if (KIND.test(b.text)) {
      open = cards.length > 0 || intro.length > 0 || heading !== null;
    } else if (/^h/.test(b.tag) && FORMAT_HEADING.test(b.text)) {
      heading = formatsIn(b.text);
    } else if (b.tag === "p" && isIntro(b.text)) {
      intro = formatsIn(b.text);
      const n = saidCount(b.text);
      if (n !== null) said = (said ?? 0) + n;
      open = true;
    } else if (cards.length) {
      break;
    } else if (/^h/.test(b.tag)) {
      throw new NotUnderstood(`the heading "${b.text}"`);
    }
  }
  if (!effective) throw new NotUnderstood("no effective date");
  if (!cards.length) throw new NotUnderstood("no list of cards");
  if (said !== null && said !== cards.length) throw new NotUnderstood(`Riot says ${said} and its lists hold ${cards.length}`);
  if (new Set(cards.map((c) => nameKey(c.name))).size !== cards.length) throw new NotUnderstood("a card listed twice");
  return { effective, cards, reasons: reasonsIn(blocks, cards.map((c) => c.name)) };
}

/** Whether a headline in Riot's news list is about bans at all. */
export const isBanHeadline = (title: string) => /\b(un)?ban(s|ned|ning|list)?\b/i.test(title);
