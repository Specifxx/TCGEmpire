// Bot rules for /go and /out (owner, 2026-11-22: "make sure that there are literally zero false negatives when you filter bots,
// and false positives are okay"). Hiding or untagging a real person costs a sale; letting a bot through costs nothing we can see.
// So the affiliate tag is taken off ONLY for a request that names itself a crawler or script (or sends no User-Agent at all,
// which no browser does): looksLikeBot. Missing Accept-Language or Sec-Fetch-Mode (iOS before 16.4, some in-app and privacy
// browsers) and a Sec-Fetch-Site of "none" or "cross-site" (a link pasted, opened from Discord, an email or a translate proxy)
// are real people too; since 2026-11-22 they keep a tagged link and only skip the SERVER-side click log (suspectClick). The
// browser's own buy_click event still counts them. History: a crawler opened ~28,000 links 10-13 Nov and came back with full
// browser headers on 14 Nov (DECISIONS.md, "Bot clicks on TCGplayer"); those clicks now reach the networks tagged, by design.
// 2026-11-30 ("A script with no ALPN"): Impact counted 43,552 TCGplayer clicks on 26 Nov against 1-2k a day, with flat sales.
// Vercel's firewall (read 30 Nov, last 24 h) showed the source: 32,600 of Dex's 46,700 /go requests came from ONE TLS
// fingerprint, JA4 t13d131100_f57a46bbacb6_f50d94e863eb, from Alibaba, Tencent and BytePlus clouds under rotating Chrome
// User-Agents, while Dex logged ~350 go_click events. The "00" closing the JA4's first part means the client offered NO ALPN,
// which a browser connecting to us directly never does. A TLS-intercepting office proxy might, so no ALPN alone untags nobody:
// it must come with no Sec-Fetch-Mode (which every current browser sends on a navigation, whatever proxy it sits behind), or be
// the flood's exact fingerprint with no sign of a click on our page. Without Vercel's x-vercel-ja4-digest (dev, tests, another
// host) the rule does nothing. Our own audit crawler is deliberately NOT a bot here: affiliate-gap-audit reads the tagged redirect.
const BOT_UA =
  /bot\b|bot\/|crawl|spider|slurp|scrape|headless|phantom|puppeteer|playwright|selenium|python|curl|wget|httpx|okhttp|axios|node-fetch|undici|go-http|java\/|libwww|aiohttp|scrapy|feedfetcher|facebookexternalhit|bytespider|gptbot|claudebot|ccbot|perplexity|amazonbot|petalbot|semrush|ahrefs|mj12|dotbot/i;

/** A self-declared crawler or script, or a script's TLS (scriptTls): the ONLY reasons a link is sent untagged. Pure and edge-safe. */
export function looksLikeBot(headers: Headers): boolean {
  const ua = headers.get("user-agent") ?? "";
  return !ua || BOT_UA.test(ua.replace(/cubot/gi, "")) || scriptTls(headers);
}

/** JA4 digests seen flooding our TCGplayer links (DECISIONS.md, 2026-11-30). Each offers no ALPN. */
const FLOOD_JA4 = new Set(["t13d131100_f57a46bbacb6_f50d94e863eb"]);

/** A no-ALPN client that sent no Sec-Fetch-Mode, or the flood's own fingerprint not clicking on our page. */
function scriptTls(headers: Headers): boolean {
  if (!noAlpn(headers)) return false;
  if (!headers.get("sec-fetch-mode")) return true;
  return FLOOD_JA4.has((headers.get("x-vercel-ja4-digest") ?? "").toLowerCase()) && notOurPageClick(headers);
}

/** The TLS client offered no ALPN (JA4 part a ends in "00"): never a browser. False when Vercel did not send the digest. */
export function noAlpn(headers: Headers): boolean {
  return /^[tqd][0-9a-z]{2}[di]\d{4}00_/i.test(headers.get("x-vercel-ja4-digest") ?? "");
}

function notOurPageClick(headers: Headers): boolean {
  if (!headers.get("accept-language") || !headers.get("sec-fetch-mode")) return true;
  const site = headers.get("sec-fetch-site");
  return !!site && site !== "same-origin" && site !== "same-site";
}

/** Probably not a click on our page (or a declared bot). Used only to leave a click out of the server-side log, never to untag. */
export function suspectClick(headers: Headers): boolean {
  return looksLikeBot(headers) || notOurPageClick(headers);
}

/** Where a bot is sent: TCGplayer's own page instead of our Impact link to it; any other destination as it is. */
export function untaggedDest(dest: string): string {
  try {
    const u = new URL(dest);
    if (u.hostname.toLowerCase() !== "partner.tcgplayer.com") return dest;
    const inner = new URL(u.searchParams.get("u") ?? "");
    return inner.protocol === "https:" && /(?:^|\.)tcgplayer\.com$/.test(inner.hostname.toLowerCase()) ? inner.toString() : dest;
  } catch {
    return dest;
  }
}
