// /wrap in the hub bot (owner, 2026-12-18: "when people share a TCGplayer link it's wrapped into our affiliate"). A member pastes a
// TCGplayer, eBay or Amazon product link and gets, privately, a short tcgprices.app/l/... link that opens TCG Prices' price
// comparison for that product (its product ids are TCGplayer's), or its search for the link's words. The member chooses to use it:
// the bot never rewrites anyone's message. Never a direct tagged marketplace link: eBay's Network Agreement needs written approval
// before others spread our tracking links (3.C) and TCGplayer bars unintended use; a link to our own page is ours to share
// (tcgcompare lib/link-wrap.ts and DECISIONS.md 2026-12-18 hold the same rules; keep the two in step).

const EPHEMERAL = 64;
export const WRAP_HOST = "https://tcgprices.app";
const MAX_WORDS = 80;

export const WRAP_COMMAND = {
  name: "wrap",
  description: "Turn a TCGplayer, eBay or Amazon link into a short link with every store's price",
  integration_types: [0, 1],
  contexts: [0, 1, 2],
  options: [{ type: 3, name: "link", description: "The product link you want to share", required: true, max_length: 500 }],
};

const NOT_A_NAME = new Set(["products", "product", "itm", "dp", "gp", "p", "sch", "i", "s", "en", "item", "items"]);

/** The last path part that reads as a name, as search words ("pokemon-sv-prismatic-evolutions-etb" → "pokemon sv …"). */
export function pathWords(pathname: string): string {
  let p = pathname;
  try {
    p = decodeURIComponent(pathname);
  } catch {}
  const parts = p
    .toLowerCase()
    .split("/")
    .filter(Boolean)
    .map((seg) => seg.replace(/\.(html?|php)$/, "").split(/[-_+.\s]+/).filter((w) => w && !/^\d{5,}$/.test(w) && !/^b0[a-z0-9]{8}$/.test(w)))
    .filter((ws) => ws.length && !(ws.length === 1 && NOT_A_NAME.has(ws[0])) && ws.some((w) => /[a-z]{3,}/.test(w)));
  return (parts.pop() ?? []).join(" ").slice(0, MAX_WORDS).trim();
}

/** The short link for a pasted product link, or null when it isn't a TCGplayer, eBay or Amazon product link. */
export function wrapLink(input: string, surface = "discord", from = "hub"): { url: string; kind: "tcgplayer" | "ebay" | "amazon" } | null {
  const m = /(https?:\/\/[^\s<>"']+)/i.exec(input.trim());
  let u: URL;
  try {
    u = new URL(m ? m[1] : `https://${input.trim()}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www\d?|m)\./, "");
  const qs = new URLSearchParams({ s: surface, f: from });
  if (/(^|\.)tcgplayer\.com$/.test(host)) {
    const id = /\/product\/(\d{1,9})(?:\/|$)/.exec(u.pathname)?.[1];
    const words = pathWords(u.pathname);
    if (words) qs.set("w", words);
    if (id) return { url: `${WRAP_HOST}/l/${id}?${qs}`, kind: "tcgplayer" };
    return words ? { url: `${WRAP_HOST}/l/q?${qs}`, kind: "tcgplayer" } : null;
  }
  const ebay = /(^|\.)ebay\.[a-z.]+$/.test(host);
  const amazon = /(^|\.)amazon\.[a-z.]+$/.test(host);
  if (!ebay && !amazon) return null;
  const words = ((ebay ? u.searchParams.get("_nkw") : u.searchParams.get("k")) || pathWords(u.pathname)).replace(/\s+/g, " ").trim().slice(0, MAX_WORDS);
  if (!words) return null;
  qs.set("w", words);
  return { url: `${WRAP_HOST}/l/q?${qs}`, kind: ebay ? "ebay" : "amazon" };
}

export function wrapReply(input: string): Record<string, unknown> {
  const w = wrapLink(input);
  const content = w
    ? [
        "Here's your share link. It opens every store's price for that product on TCG Prices, so whoever you send it to can pick the cheapest:",
        w.url,
        "-# Post it where it helps, not as spam. Add “#ad” or “price comparison link” when you share it: TCG Prices may earn a commission if someone buys through a store, eBay or TCGplayer link there, at no extra cost to them.",
      ].join("\n")
    : "Paste a TCGplayer, eBay or Amazon product link, for example `/wrap link:https://www.tcgplayer.com/product/…`.";
  return { type: 4, data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] } } };
}
