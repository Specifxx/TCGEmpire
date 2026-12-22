// THE SHOPS A VISITOR CANNOT ORDER FROM (2026-12-22; DECISIONS.md): their own pages say "in-store pickup only", "we do not ship" or "online
// ordering is unavailable", while their product feeds still say in stock. Such a price is real only at the counter, so its rows are
// written as sold out and it is never the cheapest.
//
// scripts/closed-shops.ts (closed-shops.yml, once a day) opens the home page and the shipping policy of every shop the card and wargame
// sites list, and keeps the ones that say so in ONE public file on the `closed-shops` branch. Rift's importers read it here; the sister
// sites read the same file in their own importers, by web address, because a shop's key differs between sites.
//
// ONLY THE SHOP'S OWN WORDS COUNT. Two things that look like proof and are not: a cart that quotes no delivery (PVP Shoppe, Punk Outer and
// Esper Cards quoted none, and post) and an empty country list in Shopify's /meta.json (AdCard, Spearing and Zeroed In have one, and post).
// A new wording is a real shop's own sentence, read on its page first, with the sentences it must not catch in tests/closed-shops.test.ts.
// Script-side only; never import from src/app.
import { hostOf } from "./denylist";

const RAW = "https://raw.githubusercontent.com/Specifxx";
export const CLOSED_SHOPS_RAW_URL = `${RAW}/TCGEmpire/closed-shops/closed-shops.json`;
/** DexCompare and MTG Compare open a product page of every shop they read, and publish the ones that say so: shop key -> when. */
const SISTERS = [`${RAW}/CompareEmpire/main/apps/dexcompare-sealed`, `${RAW}/mtgcompare/main`];
/** A shop nobody could read again for this long counts as open. */
const MAX_AGE_MS = 72 * 3_600_000;

/** What our sites compare: single cards, sealed cards (boxes, packs, decks), and kits (miniatures, model kits and their paints). */
export type Kind = "singles" | "sealed" | "kits";
/** What a shop's page says, and what it posts all the same: "We are only able to ship TCG singles at this time." Most post nothing. */
export type Said = { says: string; posts?: Kind[] };
/** The same, with the time its page last said so. */
export type ClosedShop = Said & { at: string };
export type ClosedShopsFile = { at: string; read: number; shops: Record<string, ClosedShop> };

// ---- what a page says ----------------------------------------------------------------------------------------------------------

const BLOCK_TAG = /<\/?(?:p|div|br|hr|li|ul|ol|h[1-6]|t[dhr]|table|section|article|header|footer|nav|main|aside|button|summary|details|label|form|title)\b[^>]*>/gi;

/** The words the server put on the page: no scripts, styles, drawings or comments (a theme's script holds every notice it could show). */
export function pageWords(html: string, betweenBlocks = " "): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|svg|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(BLOCK_TAG, betweenBlocks)
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&(?:#0?39|#x27|apos|rsquo|#8217);/gi, "'")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ");
}

const NOT = String.raw`(?:\s+not|n't)`;
const PICKUP = String.raw`(?:in[- ]?store|local|store)\s+pick[- ]?up`;
// What follows decides. "We do not ship to Hawaii", "not shipping orders until 2 January", "pickup only on cases" and "for store pickup or
// delivery" are shops that post.
const NO_BUT = String.raw`(?!\s+(?:any\s+\w+\s+)?(?:to|on|out|over|outside|internationally|overseas|abroad|worldwide|directly|tracked|until|till|before|during|from|with|without|via|by|after|every|this|today|tomorrow|between|for|at|in|due|because|while|as|again|yet|separately|together)\b)`;
const ONLY = String.raw`(?!\s*[/&])(?!\s+(?:or|and|unless|except|for|on|until|till|through|during|this|today|between|from|while|due|if|when)\b)`;

// Whole sentences about the shop's own orders, each from a real shop's page. The first two groups are the ones DexCompare and MTG Compare
// ask of a product page (their src/lib/page-stock-check.ts).
const CLOSED_WORDS = new RegExp(
  [
    // The checkout is off. Card Quest, Black Mana Market and Sealed Relics, 22 December: "Online ordering is temporarily unavailable. You can
    // still browse our products."
    String.raw`\bonline\s+(?:ordering|orders|shopping|store|checkout)\s+(?:is\s+|are\s+)?(?:currently\s+|temporarily\s+)?(?:unavailable|disabled|closed|paused|suspended|offline|not\s+available)\b`,
    String.raw`\bwebsite\s+(?:is\s+)?(?:currently\s+)?(?:closed|not\s+taking\s+orders)\b`,
    String.raw`\bnot\s+(?:currently\s+)?(?:accepting|taking)\s+(?:any\s+)?online\s+orders\b`,
    String.raw`\b(?:online\s+store|online\s+shop|web\s?store|website)\s+is\s+(?:not\s+currently|currently\s+not|not)\s+(?:accepting|taking)\s+(?:any\s+)?orders\b(?!\s+(?:from|for|to|on|over|under|below|outside|with|in)\b)`,
    // PokePals, 22 December: "Store is not accepting orders for the time being" (until 1 February 2027).
    String.raw`\b(?:store|shop)\s+is\s+(?:currently\s+)?not\s+(?:currently\s+)?(?:accepting|taking)\s+(?:any\s+|new\s+)?orders\s+(?:for\s+the\s+time\s+being|at\s+this\s+time|at\s+the\s+moment|right\s+now)\b`,
    // Loaded Dice, 22 December: "We'll be back shortly. Our website is temporarily unavailable while we work through orders."
    String.raw`\bour\s+website\s+is\s+(?:currently\s+|temporarily\s+)?unavailable\b`,

    // Every order is handed over at the counter.
    String.raw`\bwe\s+are\s+(?:currently\s+)?(?:doing|offering)\s+${PICKUP}\s+only\b${ONLY}`,
    String.raw`\bwe\s+are\s+(?:currently\s+)?only\s+offering\s+${PICKUP}\b${ONLY}`,
    String.raw`\bwe\s+(?:currently\s+)?only\s+offer\s+${PICKUP}\b${ONLY}`,
    String.raw`\bwe\s+are\s+(?:currently\s+)?not\s+(?:currently\s+)?shipping\s+(?:any\s+)?orders\b${NO_BUT}`,
    String.raw`\ball\s+(?:online\s+)?orders\s+are\s+for\s+${PICKUP}\b${ONLY}`,
    String.raw`\ball\s+items\s+are\s+(?:for\s+)?${PICKUP}\s+only\b${ONLY}`,
    String.raw`\bpick[- ]?up\s+only\s*(?:[—–,.;:-]|&[a-z]+;)?\s*we\s+do${NOT}\s+ship\b${NO_BUT}`,
    String.raw`\bshipping\s+methods?\s*:?\s*we\s+do${NOT}\s+ship\b${NO_BUT}`,

    // Read on 22 December. Capes and Crepes: "This order is for in-store pickup only. We do not offer delivery or shipping." Old School Games:
    // "We do not currently ship. In-store pick up only." Evolution Trading Cards: "All orders are collection from store only".
    String.raw`\bwe\s+do${NOT}\s+(?:currently\s+)?offer\s+(?:any\s+)?(?:delivery\s+or\s+shipping|shipping\s+or\s+delivery)\b${NO_BUT}`,
    String.raw`\bwe\s+do${NOT}\s+(?:currently\s+)?ship\s*\.\s*in[- ]?store\s+pick[- ]?up\s+only\b${ONLY}`,
    String.raw`\ball\s+orders\s+are\s+(?:for\s+)?collection\s+from\s+(?:the\s+|our\s+)?(?:store|shop)\s+only\b${ONLY}`,
  ].join("|"),
  "i",
);

// "We do not offer shipping" as a whole sentence, or a line of its own ("|" stands where one ends): Dragon Egg Games; Gate City Games, "does not
// offer shipping local pick up only"; Game On, "at this time, only in-store pickup and local delivery". Never "outside the UK", "on sealed
// product" or "insurance".
const NO_SHIPPING = new RegExp(
  String.raw`(?<=(?:^|[.!?|])\s*)(?:we\s+do|(?:(?!(?:on|if|when|during|for|while|once|until)\b)[\w'&-]+\s+){1,5}does)${NOT}\s+(?:currently\s+)?offer\s+(?:any\s+)?shipping(?:\s+at\s+this\s+time)?\s*(?:[.!|]|$|,?\s*(?:only\s+)?${PICKUP}\b)`,
  "i",
);

// The same on the shop's shipping policy, where every sentence is about its orders. Balance Gaming: "We currently do not ship orders." Card
// Pop: "does not ship orders." Tabletop Gaming Center: "Currently, Tabletop Gaming Center, LLC does not ship." Cosmic Games: "Shipping is not
// available at this time." Red Claw Gaming: "All orders placed on this website are for in store or curbside pickup only." Kimochi Kardz: "does
// not ship any products, only pick-up."
const POLICY_WORDS = new RegExp(
  [
    // The sentence starts with "Shipping": "International shipping is not available at this time" is another matter.
    String.raw`(?<=(?:^|[.!?:|•]|\bpolicy)\s*)shipping\s+is\s+(?:currently\s+)?not\s+(?:currently\s+)?available\s+at\s+this\s+time\b`,
    String.raw`\b(?:we\s+(?:currently\s+)?do|does)${NOT}\s+(?:currently\s+)?ship\s+(?:any\s+)?orders\b${NO_BUT}`,
    // A sentence that starts with the shop's name. "It does not ship.", "On Sundays UPS does not ship." and "we do not ship." (to a country named
    // before) are other matters.
    String.raw`(?<=(?:^|[.!?|]|\bpolicy)\s*(?:currently,?\s+)?(?:(?!(?:on|if|when|during|for|while|once|until|it|this|that|which|ups|usps|fedex|dhl)\b)[\w'&,-]+\s+){1,6})does${NOT}\s+ship\s*[.!]`,
    String.raw`\b(?:all|website|web|online)\s+orders\s+(?:placed\s+(?:online|on\s+(?:this|our)\s+website)\s+)?are\s+for\s+(?:(?:in[- ]?store\s+or\s+curbside|in[- ]?store|local|store)\s+)?pick[- ]?up\s+only\b${ONLY}`,
    String.raw`\bdoes${NOT}\s+ship\s+any\s+(?:products|orders|items)\s*[,.;]?\s*only\s+pick[- ]?up\b${ONLY}`,
  ].join("|"),
  "i",
);

// Shops whose notice no other shop would word like that, or that post some things and not others: the page it stands on and the sentence, each
// read by hand on 22 December 2026. Asked again every day like the rest, so a shop comes back the day its sentence is gone.
export const POLICY = "/policies/shipping-policy";
const ITS_OWN_WORDS: Record<string, { path: string; words: RegExp; posts?: Kind[] }> = {
  "atomilicollectables.com": { path: "/", words: /\border online and pick up at the counter\b/i },
  "battlegroundgaming.co.uk": { path: "/", words: /\bour online store will be temporarily closed\b/i },
  "bulwarkgames.co.uk": { path: POLICY, words: /\bdo not offer shipping on any sealed trading card product\b/i, posts: ["singles", "kits"] },
  "cardrush.co.uk": { path: "/", words: /\bthis order is for local pickup only at the newcastle store\b/i },
  "foxfablehaven.com": { path: "/pages/contact", words: /\bnot offering shipping or delivery at this time\b/i },
  "m-g.com.au": { path: "/", words: /\bshipping closed: click (?:&|and) collect only\b/i },
  "store.gglehi.com": { path: "/", words: /\bonly able to ship tcg singles at this time\b/i, posts: ["singles"] },
};

/** The pages a shop is asked for after its home page: its shipping policy at a Shopify shop, and the page its own notice stands on. */
export function pagesToAsk(host: string, shopify: boolean): string[] {
  const own = ITS_OWN_WORDS[host]?.path ?? "/";
  return [...new Set([...(shopify ? [POLICY] : []), ...(own === "/" ? [] : [own])])];
}

/** The shop's own words when this page says nobody can order from it, or null. `path` is the page the words stand on. Pure. */
export function saysClosed(html: string, host: string, path: string): Said | null {
  const words = pageWords(html);
  const cut = (text: string, m: RegExpExecArray) => text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 50).replace(/\s*\|\s*/g, " ").trim().slice(0, 200);
  const own = ITS_OWN_WORDS[host];
  const ownFound = own && own.path === path ? own.words.exec(words) : null;
  if (ownFound) return { says: cut(words, ownFound), ...(own.posts ? { posts: own.posts } : {}) };
  const found = CLOSED_WORDS.exec(words);
  if (found) return { says: cut(words, found) };
  const lines = pageWords(html, " | ");
  const line = NO_SHIPPING.exec(lines) ?? (path === POLICY ? POLICY_WORDS.exec(lines) : null);
  if (line) return { says: cut(lines, line) };
  const policy = path === POLICY ? POLICY_WORDS.exec(words) : null;
  return policy ? { says: cut(words, policy) } : null;
}

// ---- the list ------------------------------------------------------------------------------------------------------------------

/** What one shop answered today: its words when it is closed, null when it takes orders, undefined when no page of it could be read. */
export type Answer = Said | null | undefined;

/** Today's list. A shop that could not be read today keeps yesterday's entry until it is 72 hours old. Pure. */
export function nextClosedShops(prev: ClosedShopsFile | null, answers: ReadonlyMap<string, Answer>, now = new Date()): ClosedShopsFile {
  const shops: Record<string, ClosedShop> = {};
  for (const [host, was] of Object.entries(prev?.shops ?? {})) {
    if (answers.get(host) === undefined && fresh(was.at, now)) shops[host] = was;
  }
  let read = 0;
  for (const [host, said] of answers) {
    if (said !== undefined) read++;
    if (said) shops[host] = { at: now.toISOString(), ...said };
  }
  return { at: now.toISOString(), read, shops: Object.fromEntries(Object.entries(shops).sort(([a], [b]) => a.localeCompare(b))) };
}

/** False when a day's answers cannot be true: most shops did not answer, or so many are closed that a wording must have gone wrong. */
export function dayLooksRight(asked: number, today: ClosedShopsFile): boolean {
  return today.read >= asked * 0.6 && Object.keys(today.shops).length <= Math.max(10, asked * 0.05);
}

/** The list as it was published, or null when the file is not one. */
export function parseClosedShops(raw: unknown): ClosedShopsFile | null {
  const f = raw as Partial<ClosedShopsFile> | null;
  if (!f || typeof f !== "object" || typeof f.at !== "string" || !f.shops || typeof f.shops !== "object") return null;
  const shops = Object.fromEntries(Object.entries(f.shops).filter(([, s]) => typeof s?.at === "string" && typeof s?.says === "string"));
  return { at: f.at, read: Number(f.read) || 0, shops };
}

const fresh = (at: string, now: Date) => now.getTime() - Date.parse(at) <= MAX_AGE_MS;

// ---- for the importers ---------------------------------------------------------------------------------------------------------

async function readJson(url: string): Promise<unknown> {
  const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  return r.ok ? r.json() : null;
}

/**
 * The shops nobody can order from, by host, each with what it posts all the same: our daily list, and the two lists DexCompare and MTG Compare
 * make from product pages. An entry over 72 hours old is forgotten, and a list that cannot be read closes nobody. Never throws.
 */
export async function loadClosedShops(now = new Date(), read: (url: string) => Promise<unknown> = readJson): Promise<Map<string, readonly Kind[]>> {
  const out = new Map<string, readonly Kind[]>();
  const ours = parseClosedShops(await read(CLOSED_SHOPS_RAW_URL).catch(() => null));
  for (const [host, shop] of Object.entries(ours?.shops ?? {})) if (fresh(shop.at, now)) out.set(host, shop.posts ?? []);
  for (const root of SISTERS) {
    try {
      const closed = (await read(`${root}/data/public/closed-shops.json`)) as Record<string, string> | null;
      if (!closed) continue;
      const stores = (await read(`${root}/src/data/stores.json`)) as { key: string; base: string }[] | null;
      const base = new Map((stores ?? []).map((s) => [s.key, s.base]));
      for (const [key, at] of Object.entries(closed)) {
        const host = hostOf(base.get(key) ?? "");
        if (host && fresh(at, now) && !out.has(host)) out.set(host, []);
      }
    } catch {
      /* that sister's list cannot be read: its shops are believed today */
    }
  }
  return out;
}

/** The keys of our stores that post nothing of this kind, logged once, for a price run that writes their rows as sold out. */
export async function closedStoreKeys(stores: readonly { key: string; base: string }[], kind: Kind): Promise<Set<string>> {
  const closed = await loadClosedShops();
  const keys = stores.filter((s) => closed.get(hostOf(s.base))?.includes(kind) === false).map((s) => s.key);
  if (keys.length) console.log(`Written as sold out (they take no online orders, or post no ${kind}): ${keys.join(", ")}.`);
  return new Set(keys);
}
