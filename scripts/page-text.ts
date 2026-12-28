/**
 * The words of a page as a crawler without JavaScript reads them, for scripts/aeo-audit.ts: the site's menus and footer out,
 * the page's own words in. A <header> INSIDE <main> is the page's own heading block: TCG Prices, SWU, FaB, YGO, Lorcana, Cyberpunk
 * and Gundam product pages keep the h1 and the dated price sentence there, so it is dropped only when the page has no <main>
 * and it can only be the site's own bar. Pinned by tests/page-text.test.ts.
 */
export function pageBody(html: string): { mainAt: number; body: string } {
  const mainAt = html.search(/<main\b/i);
  return { mainAt, body: mainAt >= 0 ? html.slice(mainAt) : html.slice(Math.max(0, html.search(/<body/i))) };
}

/** The body as text, tags gone, entities still encoded (the caller decodes them). */
export function pageText(html: string): string {
  const { mainAt, body } = pageBody(html);
  const chrome = mainAt >= 0 ? /<(footer|nav|aside)\b[\s\S]*?<\/\1>/gi : /<(header|footer|nav|aside)\b[\s\S]*?<\/\1>/gi;
  return body
    .replace(/<(script|style|svg|noscript|template)[\s\S]*?<\/\1>/gi, " ")
    .replace(chrome, " ")
    .replace(/<[^>]+>/g, " ");
}
