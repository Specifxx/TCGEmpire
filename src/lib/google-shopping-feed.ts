// Reading a shop's Google Shopping (Google Merchant Center) product feed: the RSS 2.0 or Atom XML file a shop already
// publishes for Google, with one <item>/<entry> per product and its facts in the g: namespace (g:id, g:title, g:link,
// g:image_link, g:price "13.99 EUR", g:sale_price, g:availability, g:condition, g:gtin). For a shop whose storefront has no
// public product JSON (a custom Next.js shop, OpenCart, Squarespace) but which sends us its feed (DECISIONS.md, 2026-12-11).
//
// SELF-CONTAINED ON PURPOSE: no import, so the same file is copied byte for byte into every site that reads such a feed
// (DexCompare, MTG Compare first). The site decides what a title means (its own matcher, by title or by GTIN); this file
// only reads the feed honestly:
//
// - robots.txt of the FEED's host is obeyed under RFC 9309: the longest matching rule wins, `*` and `$` wildcards count,
//   Allow wins a tie. A group that names our own bot (the User-Agent's product token) is the one we obey; with none, every
//   `User-agent: *` group, merged. A missing robots.txt (404, 410 and the other 4xx) allows; one we cannot read (5xx,
//   timeout, network) allows nothing, so the feed is not read that run.
// - One request for robots.txt and one for the feed. A 401, 403 or 429 on either is a stop for the run, never retried or
//   worked around. The feed is read at most once per run, with an honest User-Agent that names the site.
// - The feed must state its currency on every price; an item priced in another currency than the market's fails the whole
//   read (the caller keeps yesterday's rows), as a Shopify store that changed currency does. Prices are never converted.
// - Only new items (g:condition absent or "new"); a link off the shop's own host is dropped (a feed never sends a buyer
//   elsewhere); a sale price counts only inside its stated window.
// - An item's facts are its OWN child elements only: the <g:price> inside <g:shipping> (the delivery charge) or
//   <g:loyalty_program> (a members' price) is never the product's price. An item the file cuts off is not read.
// - A shop's files are not trusted to be well formed: every scan here is linear in the file's size (no regular expression
//   runs over the feed or over a robots.txt rule), and both downloads stop at their size cap.

export type FeedAvailability = "in_stock" | "preorder" | "backorder" | "out_of_stock";

export interface GoogleFeedItem {
  id: string;
  title: string;
  link: string;
  imageUrl: string | null;
  priceCents: number;
  currency: string;
  availability: FeedAvailability;
  condition: string | null; // "new" | "used" | "refurbished" | null (not stated)
  gtin: string | null; // digits as the shop wrote them, check digit verified
  brand: string | null;
  itemGroupId: string | null;
  productType: string | null; // the shop's own category path, first one
}

export interface GoogleFeedRead {
  ok: boolean;
  items: GoogleFeedItem[];
  // Why the read failed or what was left out; shown on the importer's log and /admin.
  error: string | null;
  skipped: { otherCondition: number; offHost: number; noPrice: number };
}

const MAX_FEED_BYTES = 25 * 1024 * 1024;
const MAX_ROBOTS_BYTES = 512 * 1024; // RFC 9309 2.5: at least 500 KiB is parsed; the rest of a longer file is not
const MAX_DEPTH = 32; // elements nested deeper than this inside one item: not a product feed, the item is not read
const TIMEOUT_MS = 30_000;

// ── XML helpers (a Google feed is flat: no nested product structure we need) ──────────────────────────────────────────

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
      }
      return NAMED[e.toLowerCase()] ?? m;
    });
}

interface RawItem {
  fields: Map<string, string>; // an item's own child elements: lower-case name (with its g: prefix) → first non-empty text
  href: string | null; // Atom's <link href="…"/>
}

function clean(raw: string): string {
  return decodeXml(raw).replace(/\s+/g, " ").trim();
}

/**
 * Every complete <item>/<entry> of the file with its OWN child elements, in one pass over the text (indexOf only, so a
 * malformed or hostile file costs its length, never more). A nested element's children (g:shipping's g:price) are not the
 * item's; an item the file ends inside, or one nested past MAX_DEPTH, is not returned.
 */
function scanItems(xml: string): RawItem[] {
  const out: RawItem[] = [];
  let cur: RawItem | null = null;
  let stack: string[] = [];
  let fieldStart = 0;
  let pos = 0;
  for (;;) {
    const lt = xml.indexOf("<", pos);
    if (lt < 0) break;
    if (xml.startsWith("<![CDATA[", lt)) {
      const e = xml.indexOf("]]>", lt + 9);
      if (e < 0) break;
      pos = e + 3;
      continue;
    }
    if (xml.startsWith("<!--", lt)) {
      const e = xml.indexOf("-->", lt + 4);
      if (e < 0) break;
      pos = e + 3;
      continue;
    }
    const gt = xml.indexOf(">", lt + 1);
    if (gt < 0) break;
    pos = gt + 1;
    const c = xml[lt + 1];
    if (c === "?" || c === "!") continue;
    const closing = c === "/";
    let n = lt + (closing ? 2 : 1);
    const nameStart = n;
    while (n < gt && xml[n] !== "/" && xml.charCodeAt(n) > 32) n++;
    const name = xml.slice(nameStart, n).toLowerCase();
    if (!name) continue; // "a < b" in a text, not a tag
    const isItem = name === "item" || name === "entry";
    const selfClosing = xml[gt - 1] === "/";
    if (!cur) {
      if (!closing && isItem && !selfClosing) {
        cur = { fields: new Map(), href: null };
        stack = [];
      }
      continue;
    }
    if (closing) {
      const at = stack.lastIndexOf(name);
      if (at < 0) {
        if (isItem) {
          out.push(cur);
          cur = null;
        }
        continue;
      }
      if (at === 0 && !cur.fields.has(name)) {
        const v = clean(xml.slice(fieldStart, lt));
        if (v) cur.fields.set(name, v);
      }
      stack.length = at;
      continue;
    }
    if (stack.length === 0) {
      fieldStart = gt + 1;
      if (name === "link" && cur.href == null) {
        const tag = xml.slice(n, gt);
        const h = tag.indexOf('href="');
        const e = h < 0 ? -1 : tag.indexOf('"', h + 6);
        if (e > 0) cur.href = decodeXml(tag.slice(h + 6, e)).trim() || null;
      }
    }
    if (selfClosing) continue;
    if (stack.length >= MAX_DEPTH) {
      cur = null; // read on from the next <item>
      continue;
    }
    stack.push(name);
  }
  return out;
}

/** An item's own <g:tag>, else its plain <tag>; null when absent or empty. */
function field(item: RawItem, tag: string): string | null {
  return item.fields.get(`g:${tag}`) ?? item.fields.get(tag) ?? null;
}

/** "13.99 EUR", "13,99 EUR", "EUR 13.99", "1.299,00 EUR", "1,299.00 USD" → cents and the stated currency; null when no ISO code. */
export function parseFeedPrice(raw: string | null): { cents: number; currency: string } | null {
  if (!raw) return null;
  const t = raw.trim();
  const code = /\b([A-Z]{3})\b/.exec(t)?.[1];
  if (!code) return null; // the feed spec requires the code; a price without one is never guessed
  // What is left beside the code must be one plain number (a currency sign may lead it): "1e5", "-5", "5 - 10" are not prices.
  const rest = t.replace(/\b[A-Z]{3}\b/, "").trim();
  if (!/^[$€£¥]?\s?\d[\d.,' \u00a0]*$/.test(rest) || rest.length > 24) return null;
  let num = rest.replace(/[^\d.,]/g, "");
  const lastDot = num.lastIndexOf(".");
  const lastComma = num.lastIndexOf(",");
  if (lastComma > lastDot) {
    // the comma is the decimal mark when 1-2 digits follow it ("13,99", "1.299,00"); else a thousands mark ("1,299")
    num = /,\d{1,2}$/.test(num) ? num.replace(/\./g, "").replace(",", ".") : num.replace(/,/g, "");
  } else {
    num = num.replace(/,/g, "");
    // One dot and exactly three digits after it ("1.299", "12.345") is 1,299 in a European feed and 1.299 in a US one: a
    // thousandfold doubt, so it is no price. Two or more such groups ("1.299.000") can only be thousands marks.
    if (/^\d{1,3}\.\d{3}$/.test(num)) return null;
    if (/^\d{1,3}(\.\d{3}){2,}$/.test(num)) num = num.replace(/\./g, "");
  }
  const value = Number(num);
  if (!Number.isFinite(value) || value <= 0) return null;
  return { cents: Math.round(value * 100), currency: code };
}

function checkDigitOk(d: string): boolean {
  let sum = 0;
  const body = d.slice(0, -1);
  for (let i = 0; i < body.length; i++) sum += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === Number(d[d.length - 1]);
}

/** A GTIN the shop wrote, kept only with a right check digit (8, 12, 13 or 14 digits). */
export function feedGtin(raw: string | null): string | null {
  const d = String(raw ?? "").replace(/\D/g, "");
  if (![8, 12, 13, 14].includes(d.length) || /^0+$/.test(d)) return null;
  return checkDigitOk(d) ? d : null;
}

function availabilityOf(raw: string | null): FeedAvailability {
  const v = (raw ?? "").toLowerCase().replace(/[\s-]+/g, "_");
  if (v === "in_stock" || v === "instock" || v === "available_for_order") return "in_stock";
  if (v === "preorder" || v === "pre_order") return "preorder";
  if (v === "backorder") return "backorder";
  return "out_of_stock"; // "out of stock", unknown or missing: never claimed in stock
}

/** Is `now` inside a g:sale_price_effective_date window ("2026-12-01T00:00+0100/2026-12-24T23:59+0100")? No window = always. */
export function saleActive(window: string | null, now = new Date()): boolean {
  if (!window) return true;
  const [from, to] = window.split("/").map((s) => Date.parse(s.trim()));
  if (!Number.isFinite(from) || !Number.isFinite(to)) return false; // a window we cannot read is not trusted
  return now.getTime() >= from && now.getTime() <= to;
}

function hostOf(u: string): string | null {
  try {
    const url = new URL(u);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null; // a buy link is a web page
    return url.host.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** The shop's own host or a subdomain of it (shop.example.com for example.com). */
function onHost(link: string, shopHost: string): boolean {
  const h = hostOf(link);
  return !!h && (h === shopHost || h.endsWith(`.${shopHost}`));
}

/**
 * Every complete item of a Google Shopping feed, normalised. Pure (tests/google-shopping-feed.test.ts). `shopBase` is the shop's
 * origin: a link off its host is dropped. Items with no usable price or a used/refurbished condition are counted, not kept.
 */
export function parseGoogleShoppingFeed(xml: string, shopBase: string, now = new Date()): { items: GoogleFeedItem[]; skipped: GoogleFeedRead["skipped"] } {
  const shopHost = hostOf(shopBase) ?? "";
  const skipped = { otherCondition: 0, offHost: 0, noPrice: 0 };
  const items: GoogleFeedItem[] = [];
  for (const chunk of scanItems(xml)) {
    const title = field(chunk, "title");
    const link = field(chunk, "link") ?? chunk.href;
    if (!title || !link) continue;
    if (!onHost(link, shopHost)) {
      skipped.offHost++;
      continue;
    }
    const condition = field(chunk, "condition")?.toLowerCase() ?? null;
    if (condition && condition !== "new") {
      skipped.otherCondition++;
      continue;
    }
    const regular = parseFeedPrice(field(chunk, "price"));
    const sale = parseFeedPrice(field(chunk, "sale_price"));
    let price = regular;
    if (sale && saleActive(field(chunk, "sale_price_effective_date"), now) && (!regular || (sale.currency === regular.currency && sale.cents < regular.cents))) price = sale;
    if (!price) {
      skipped.noPrice++;
      continue;
    }
    const image = field(chunk, "image_link");
    items.push({
      id: field(chunk, "id") ?? link,
      title,
      link,
      imageUrl: image && /^https:\/\//.test(image) ? image : null,
      priceCents: price.cents,
      currency: price.currency,
      availability: availabilityOf(field(chunk, "availability")),
      condition,
      gtin: feedGtin(field(chunk, "gtin")),
      brand: field(chunk, "brand"),
      itemGroupId: field(chunk, "item_group_id"),
      productType: field(chunk, "product_type"),
    });
  }
  return { items, skipped };
}

// ── robots.txt, RFC 9309 ─────────────────────────────────────────────────────────────────────────────────────────────

export interface RobotsRule {
  allow: boolean;
  pattern: string;
}

/** The product token of a User-Agent ("DexCompareBot" of "DexCompareBot/1.0 (+https://…)"), lower case: our name in a robots.txt. */
export function robotsToken(userAgent: string): string {
  return (/^[A-Za-z_-]+/.exec(userAgent.trim())?.[0] ?? "").toLowerCase();
}

/**
 * The rules that bind us (RFC 9309 2.2.1): those of every group naming `agent` (our product token), merged; when no group
 * names it, those of every `User-agent: *` group. A file with neither has no rules for us.
 */
export function parseRobots(text: string, agent = "*"): RobotsRule[] {
  const token = agent.toLowerCase();
  const own: RobotsRule[] = [];
  const any: RobotsRule[] = [];
  let named = false;
  let agents: string[] = [];
  let inRules = false;
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n|\r/)) {
    const hash = raw.indexOf("#");
    const line = (hash < 0 ? raw : raw.slice(0, hash)).trim();
    const colon = line.indexOf(":");
    if (colon < 1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (inRules) {
        agents = [];
        inRules = false;
      }
      const a = value.toLowerCase();
      agents.push(a);
      if (token !== "*" && a === token) named = true;
      continue;
    }
    if (key !== "allow" && key !== "disallow") continue;
    inRules = true;
    if (!value) continue; // an empty Disallow allows everything: no rule
    const rule = { allow: key === "allow", pattern: value };
    if (token !== "*" && agents.includes(token)) own.push(rule);
    if (agents.includes("*")) any.push(rule);
  }
  return named ? own : any;
}

/** "%2f" and "%2F" are one octet (RFC 9309 2.2.2). */
function upperEscapes(s: string): string {
  return s.replace(/%[0-9a-f]{2}/gi, (m) => m.toUpperCase());
}

/** Does a robots.txt path pattern (`*` any run of characters, a final `$` the end) match from the start of `path`? Linear: no regular expression. */
function patternMatches(rawPattern: string, rawPath: string): boolean {
  const pattern = upperEscapes(rawPattern);
  const path = upperEscapes(rawPath);
  const anchored = pattern.endsWith("$");
  const parts = (anchored ? pattern.slice(0, -1) : pattern).split("*");
  if (!path.startsWith(parts[0])) return false;
  let pos = parts[0].length;
  if (parts.length === 1) return !anchored || pos === path.length;
  for (let i = 1; i < parts.length - 1; i++) {
    const at = path.indexOf(parts[i], pos);
    if (at < 0) return false;
    pos = at + parts[i].length;
  }
  const last = parts[parts.length - 1];
  if (anchored) return path.length - last.length >= pos && path.endsWith(last);
  return path.indexOf(last, pos) >= 0;
}

/** RFC 9309: the most specific (longest) matching rule decides; Allow wins a tie; no matching rule allows. `path` includes the query. */
export function robotsPathAllowed(rules: RobotsRule[], path: string): boolean {
  let best: RobotsRule | null = null;
  for (const r of rules) {
    if (!patternMatches(r.pattern, path)) continue;
    if (!best || r.pattern.length > best.pattern.length || (r.pattern.length === best.pattern.length && r.allow)) best = r;
  }
  return !best || best.allow;
}

// ── Network ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface FeedFetchOptions {
  userAgent: string; // honest: names the site, e.g. "DexCompareBot/1.0 (+https://dexcompare.io; compareempire@gmail.com)"
  fetchImpl?: typeof fetch; // tests
  now?: Date;
}

/** One GET, read as text up to `maxBytes`. Past the cap: null with status 413, or the part read so far when `keepPart` (robots.txt). */
async function fetchText(url: string, o: FeedFetchOptions, maxBytes: number, keepPart = false): Promise<{ status: number; text: string | null }> {
  try {
    const res = await (o.fetchImpl ?? fetch)(url, {
      headers: { "User-Agent": o.userAgent, Accept: "application/xml, text/xml, application/rss+xml, text/plain;q=0.8, */*;q=0.5" },
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return { status: res.status, text: null };
    const len = Number(res.headers.get("content-length"));
    if (!keepPart && Number.isFinite(len) && len > maxBytes) return { status: 413, text: null };
    if (!res.body) {
      const text = await res.text();
      return text.length <= maxBytes ? { status: res.status, text } : keepPart ? { status: res.status, text: text.slice(0, maxBytes) } : { status: 413, text: null };
    }
    // Stream it, so a file with no (or a false) Content-Length still stops at the cap instead of filling memory.
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return keepPart ? { status: res.status, text } : { status: 413, text: null };
      }
      text += decoder.decode(value, { stream: true });
    }
    return { status: res.status, text: text + decoder.decode() };
  } catch {
    return { status: 0, text: null };
  }
}

const empty = () => ({ otherCondition: 0, offHost: 0, noPrice: 0 });

/**
 * Read one shop's feed for a market charging `currency`. Never throws: a failed read is { ok: false, error }, and the
 * caller keeps yesterday's rows. A blocking answer (401/403/429) says so in `error`; it is never retried.
 */
export async function readGoogleShoppingFeed(feedUrl: string, shopBase: string, currency: string, o: FeedFetchOptions): Promise<GoogleFeedRead> {
  let url: URL;
  try {
    url = new URL(feedUrl);
  } catch {
    return { ok: false, items: [], error: `not a feed URL: ${feedUrl}`, skipped: empty() };
  }
  if (url.protocol !== "https:") return { ok: false, items: [], error: "feed is not https", skipped: empty() };
  const robots = await fetchText(`${url.origin}/robots.txt`, o, MAX_ROBOTS_BYTES, true);
  // A refusal is a refusal on any path: the shop's server told this client no (or to slow down), so the feed is not asked for.
  if (robots.status === 401 || robots.status === 403 || robots.status === 429) return { ok: false, items: [], error: `blocked: HTTP ${robots.status} for robots.txt of ${url.host}, stopped for this run`, skipped: empty() };
  if (robots.status === 0 || robots.status >= 500) return { ok: false, items: [], error: `robots.txt of ${url.host} unreadable (${robots.status || "network"}): nothing read`, skipped: empty() };
  if (robots.text != null && !robotsPathAllowed(parseRobots(robots.text, robotsToken(o.userAgent)), url.pathname + url.search)) {
    return { ok: false, items: [], error: `robots.txt of ${url.host} disallows ${url.pathname}${url.search}`, skipped: empty() };
  }
  const feed = await fetchText(url.href, o, MAX_FEED_BYTES);
  if (feed.status === 401 || feed.status === 403 || feed.status === 429) return { ok: false, items: [], error: `blocked: HTTP ${feed.status} from ${url.host}, stopped for this run`, skipped: empty() };
  if (feed.text == null) return { ok: false, items: [], error: `feed unreadable (${feed.status === 413 ? "over 25 MB" : feed.status || "network"})`, skipped: empty() };
  if (!/<(?:rss|feed)\b/i.test(feed.text)) return { ok: false, items: [], error: "not an RSS or Atom feed (an HTML page or a challenge?)", skipped: empty() };
  const { items, skipped } = parseGoogleShoppingFeed(feed.text, shopBase, o.now);
  const wrong = items.find((i) => i.currency !== currency);
  if (wrong) return { ok: false, items: [], error: `feed prices in ${wrong.currency}, market is ${currency}`, skipped };
  if (!items.length) return { ok: false, items: [], error: "feed has no item we can read", skipped };
  return { ok: true, items, error: null, skipped };
}
