// A browser driven by a script, not a person (TCGplayer-principles audit, 2026-12-18). TCGplayer keeps bots off everything it
// pays for per request; for us that includes Vercel Web Analytics, billed per event (MTG ~US$0.36 and Dex ~US$0.26 a day in
// mid-December, inflated by scraper fleets that run real Chrome: DECISIONS.md, "Bot traffic and the analytics bill").
//
// It answers ONE question, for analytics only: should this page view or event be sent? It never hides a link, removes an
// affiliate tag, delays a click or shows a challenge. The two signals a person's browser never carries:
// - navigator.webdriver: true only under WebDriver/CDP automation (Selenium, Puppeteer, Playwright), per the WebDriver spec;
// - a user agent that names itself a crawler, script or headless browser (the same list as Rift's lib/bot-click.ts BOT_UA,
//   with the Cubot phone brand taken out first so its owners still count).
// Anything else, including in-app browsers, privacy browsers and old phones, is a person and is counted.
const BOT_UA =
  /bot\b|bot\/|crawl|spider|slurp|scrape|headless|phantom|puppeteer|playwright|selenium|python|curl|wget|httpx|okhttp|axios|node-fetch|undici|go-http|java\/|libwww|aiohttp|scrapy|feedfetcher|facebookexternalhit|bytespider|gptbot|claudebot|ccbot|perplexity|amazonbot|petalbot|semrush|ahrefs|mj12|dotbot|lighthouse/i;

export function isAutomatedUserAgent(ua: string): boolean {
  return BOT_UA.test(ua.replace(/cubot/gi, ""));
}

export function isAutomatedBrowser(nav: { webdriver?: boolean; userAgent?: string } | undefined = typeof navigator === "undefined" ? undefined : navigator): boolean {
  if (!nav) return false;
  try {
    if (nav.webdriver === true) return true;
    return isAutomatedUserAgent(nav.userAgent ?? "");
  } catch {
    return false;
  }
}
