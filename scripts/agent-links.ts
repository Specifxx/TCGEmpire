/**
 * What buy links an AI shopping agent sees on one of our pages (AI shopping agents thread, 19 Dec 2026).
 *
 * ChatGPT, Claude, Perplexity and Gemini agents read the page HTML (no JavaScript for the search fetchers) and hand the
 * person the links they find there. A buy link only earns when it carries our tag, so this counts the outbound eBay,
 * TCGplayer and Amazon anchors in the served HTML and how many are tagged:
 *   eBay      campid=5339155912 (our one EPN campaign)
 *   TCGplayer partner.tcgplayer.com/c/7385758 (our Impact deep link), or an Impact click id on a tcgplayer.com link
 *   Amazon    any tag= (each store's own Associates tag)
 * Pure: used by scripts/aeo-audit.ts and tests/agent-links.test.ts.
 */
export type AgentLinks = { total: number; tagged: number; ebay: [number, number]; tcgplayer: [number, number]; amazon: [number, number]; untaggedSample: string[] };

const EPN_CAMPAIGN = "5339155912";
const IMPACT_ACCOUNT = "/c/7385758/";

const unescape = (h: string) => h.replace(/&amp;/g, "&").replace(/&#x2F;/gi, "/").replace(/&#47;/g, "/");

export function agentLinks(html: string): AgentLinks {
  const out: AgentLinks = { total: 0, tagged: 0, ebay: [0, 0], tcgplayer: [0, 0], amazon: [0, 0], untaggedSample: [] };
  const seen = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"/gi)) {
    const href = unescape(m[1]);
    if (seen.has(href)) continue;
    seen.add(href);
    let u: URL;
    try { u = new URL(href); } catch { continue; }
    const host = u.hostname.toLowerCase();
    let kind: "ebay" | "tcgplayer" | "amazon" | null = null;
    let tagged = false;
    if (/(^|\.)ebay\.[a-z.]+$/.test(host) && /\/(itm|sch|p|b)\//.test(u.pathname + "/")) {
      kind = "ebay";
      tagged = u.searchParams.get("campid") === EPN_CAMPAIGN;
    } else if (host === "partner.tcgplayer.com" || /(^|\.)tcgplayer\.com$/.test(host)) {
      // Only product and search pages are buy links; help, login and seller pages are not.
      if (host !== "partner.tcgplayer.com" && !/^\/(product|search)\//.test(u.pathname)) continue;
      kind = "tcgplayer";
      tagged = (host === "partner.tcgplayer.com" && u.pathname.startsWith(IMPACT_ACCOUNT)) || u.searchParams.has("irclickid");
    } else if (/(^|\.)amazon\.[a-z.]+$/.test(host) && /\/(dp|gp\/product|s)\b/.test(u.pathname)) {
      kind = "amazon";
      tagged = !!u.searchParams.get("tag");
    }
    if (!kind) continue;
    out.total++;
    out[kind][0]++;
    if (tagged) {
      out.tagged++;
      out[kind][1]++;
    } else if (out.untaggedSample.length < 3) out.untaggedSample.push(href.slice(0, 160));
  }
  return out;
}
