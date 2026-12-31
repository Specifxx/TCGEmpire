// Shared outbound-scraping HTTP helpers for the retailer importers
// (price-import.ts, sealed-import.ts) and the market-scan probe scripts.
// Centralised so robots.txt handling, backoff/rate-limiting, and headers are
// consistent everywhere we read a third-party store's public product feed,
// instead of duplicated per file.
import { CONTACT_EMAIL } from "./site";

// Deliberately a realistic browser User-Agent, not an identifying bot UA — some
// stores serve a stale/cached price to obvious bot UAs but the fresh price to
// browsers (see price-import.ts's UA comment). `From` carries the same "who is
// this" information a descriptive UA would, without triggering that stale-cache
// behaviour.
export const SCRAPE_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  From: CONTACT_EMAIL,
};

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Small fixed delay between paginated/sequential requests to the SAME store, so a
// single store's crawl never looks like a burst. One conservative default for
// every scraper rather than a per-call-site knob.
export const REQUEST_DELAY_MS = 300;

// Cloudflare's "error 1015" rate-limit response is served as HTTP 429. Treat any
// 429 as an explicit backoff signal: callers should log it once and stop hitting
// that store for the rest of the run, never retry it in a loop.
export function isRateLimited(res: Response): boolean {
  return res.status === 429;
}

// Foreign-language / non-English printings. Riftbound's Chinese release shares
// our cards' collector numbers but trades far cheaper, so an unfiltered listing
// keeps surfacing as the "cheapest" for a completely different (much rarer,
// English-only) product — first caught on eBay (a $40 Kai'Sa Survivor AA priced
// off a Chinese listing) and on TCGplayer (the "Dazzling Aurora bug": a cheap
// Simplified-Chinese product beating the English one on TCGplayer's own search).
// Catches: any CJK character in the title (a Chinese/Japanese/Korean card name,
// or 中文/简体/繁體), OR a short region/language word an all-English title can
// still carry (cn/chs/cht/jp/kr/asia/simplified/traditional/mandarin/…).
//
// ONE canonical pattern for every price source, not one per file. This used to
// be reinvented per source — TCGplayer's own copy (CJK range only, plus a
// narrower "chinese|simplified|traditional|japanese|korean" word list, no short
// codes) had already drifted from this one before this file existed, and there
// was no THIRD copy at all for the ~100 general Shopify/WooCommerce store feeds
// price-import.ts scrapes — so a store that also stocks the Chinese print of a
// card matched it as the English card's own "best" price with zero language
// check ever running (2026-09-03 user report: "the best price often comes back
// as some Chinese listing for a completely different product"). Every source
// checking the exact same regex is the only way that stops recurring per source.
//
// THE FULL WORDS `chinese|japanese|korean` WERE MISSING TOO, which reads as
// absurd until you see how the two halves grew: this pattern was built for the
// SHORT codes an otherwise-English title carries, and eBay's sealed search had
// its own separate SEALED_EXCLUDE_LANGUAGE_WORDS for the full words. Each half
// was complete for its own caller and neither was complete on its own — so a
// source that reached for this one and expected "the language check" got only
// the abbreviations. Cardmarket's sealed feed was exactly that source: it was
// publishing "Vendetta Booster Box (Chinese, Slim)" at €42.99 and
// "(Chinese, Jumbo)" at €65.90 as the cheapest EU Vendetta booster box, against
// a real EU market of €143-180. This is now the whole pattern, in one place.
//
// `chn` ADDED 2026-09-20, from a real leak: "Riftbound League of Legends TCG:
// Unleashed Slim Booster Box (CHN)" sat on eBay AU at A$156 against a genuine AU
// market of A$199-280, and was published as the cheapest UNL booster box. Every
// guard was innocent — no CJK in an all-English title, an AU-located seller, and
// A$156 clears both the flat floor and half the trusted reference. `cn` was
// already here; "CHN" is a different word and `\bcn\b` does not match it. The
// three-letter ISO-ish forms sellers actually type are now all covered, which
// matters for singles as much as sealed: both paths read this one pattern.
//
// FRENCH ADDED 2026-10-12, from a member's message: "especially in Canada now
// with the French versions having released ... a lot of booster boxes are going
// to show as $150 but that's due to French versions becoming available,
// meanwhile the English versions will still be closer to $300." Riftbound's
// French print sells at Canadian stores (and Cardmarket) under the same product
// names, so "Spiritforged Booster Box - French" at C$150 was competing as the
// cheapest English box. Caught by the word in English or French ("French",
// "Français", "VF", a standalone "FR"), and by the French set names a French
// listing uses without any language word (Origines, Déchaînés / Déchaînement,
// Premiers Pas). The Spanish and French words for the three CJK languages
// ("Chino", "coreano", "chinois") are here for the same reason: a Spanish-titled
// eBay listing "Jumbo Booster Box 12 (Chino)" carried none of the English ones.
export const FOREIGN_LANG =
  /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]|\b(cn|chn|chs|cht|jp|jpn|kr|kor|chinese|japanese|korean|asia|asian|simplified|traditional|mandarin|cantonese|chino|chinos|coreano|japon[eé]s|chinois|cor[eé]en|japonais|french|fran[cç]ais|fran[cç]aise|vf|fr|origines|d[eé]cha[iî]n[eé]s?|d[eé]cha[iî]nement|premiers\s+pas|chinesisch\w*|japanisch\w*|koreanisch\w*|deutsch\w*|franz[oö]sisch\w*|spanisch\w*|italienisch\w*|japonais\w*)\b/i;

// A title indicating a non-English printing — see FOREIGN_LANG above.
export function isForeignLanguageTitle(title: string | null | undefined): boolean {
  return FOREIGN_LANG.test(title ?? "");
}

// The shop's web address names another language and its title does not (2026-12-22): Spielewelt Amberg's "Riftbound Origins
// Champion Deck Jinx - SC" at …/riftbound-origins-deck-jinx-simplified-chinese-en (its page: "Sprache: Simplified Chinese") was
// Europe's lowest price on the English deck's page, EUR 18.90 against EUR 29.90 at the next shop. A title that says English
// outranks the address, and an address ending in "-copy" proves nothing: the shop copied another listing and retitled it
// ("Riftbound - Radiance - Booster Box" at …/riftbound-unleashed-booster-box-french-copy). Only refuses.
export function isForeignLanguageAddress(title: string | null | undefined, handle: string | null | undefined): boolean {
  if (/\b(?:english|englisch|anglais|inglese|ingl[eé]s|eng?)\b/i.test(title ?? "")) return false;
  const words = (handle ?? "").replace(/[-_+.]+/g, " ").trim();
  return FOREIGN_LANG.test(words) && !/\s(?:copy|copie|copia|kopie)(?:\s\d+)?$/i.test(words);
}

// Minimal robots.txt reader: only understands flat Disallow/Allow prefixes under
// a `User-agent: *` group — no wildcards, no `$` anchors, no Crawl-delay. That
// covers every real-world case of a robots.txt blocking a Shopify products.json
// feed; anything this can't confidently read FAILS OPEN (allowed), matching the
// importer's existing behaviour for any other unreadable feed — a parsing gap
// here must never silently block a store that was working fine, it can only ever
// under-enforce, never over-enforce.
interface RobotsRules {
  disallow: string[];
  allow: string[];
}
const robotsCache = new Map<string, Promise<RobotsRules | null>>();

async function fetchRobots(base: string, headers: Record<string, string>): Promise<RobotsRules | null> {
  try {
    const res = await fetch(`${base}/robots.txt`, { headers });
    if (!res.ok) return null;
    const text = await res.text();
    const lines = text.split(/\r?\n/).map((l) => l.replace(/#.*$/, "").trim());
    const rules: RobotsRules = { disallow: [], allow: [] };
    let inWildcardGroup = false;
    let sawWildcard = false;
    for (const line of lines) {
      const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
      if (!m) continue;
      const field = m[1].toLowerCase();
      const value = m[2].trim();
      if (field === "user-agent") {
        inWildcardGroup = value === "*";
        if (value === "*") sawWildcard = true;
        continue;
      }
      if (!inWildcardGroup) continue;
      if (field === "disallow" && value) rules.disallow.push(value);
      if (field === "allow" && value) rules.allow.push(value);
    }
    return sawWildcard ? rules : null;
  } catch {
    return null;
  }
}

// Returns a checker for whether `path` (e.g.
// "/collections/riftbound-singles/products.json") is allowed for our crawl at
// this `base`. Cached per base so calling this from multiple functions for the
// same store costs one fetch. Fails open on any fetch/parse failure (see above).
export async function robotsAllows(base: string, headers: Record<string, string> = SCRAPE_HEADERS): Promise<(path: string) => boolean> {
  let pending = robotsCache.get(base);
  if (!pending) {
    pending = fetchRobots(base, headers);
    robotsCache.set(base, pending);
  }
  const rules = await pending;
  if (!rules) return () => true;
  return (path: string) => {
    // Longest matching prefix wins (standard robots.txt semantics); ties favour Allow.
    const longestMatch = (list: string[]) =>
      list.filter((p) => path.startsWith(p)).sort((a, b) => b.length - a.length)[0];
    const dis = longestMatch(rules.disallow);
    if (!dis) return true;
    const allow = longestMatch(rules.allow);
    return !!allow && allow.length >= dis.length;
  };
}
