// Pure rules for the weekly affiliate gap audit (scripts/affiliate-gap-audit.ts).
//
// 2026-11-08 (owner: "make sure all of our websites are making money … let me know if there are
// any gaps, because I can't always be finding them"). Every Compare site's outbound links are
// read from outside once a week and sorted into: tracked (eBay EPN, Amazon tag, TCGplayer on
// Impact, Awin, another network), BROKEN (an eBay/Amazon/TCGplayer link without our tag, or a
// store we joined on Awin linked without its Awin deep link: money we are owed and lose), and
// untracked store links. An untracked store whose programme we know is a "programme gap": the
// next application to make.

export const EPN_CAMPAIGN = "5339155912";

/** Our own sites: links between them are not store links. */
export const FAMILY_HOSTS = [
  "riftcompare.com", "opcompare.app", "mtgcompare.app", "dexcompare.io", "gundamcompare.com",
  "lorcanacompare.com", "ygocompare.com", "cyberpunkcompare.com", "bandaicompare.com",
  "camcompare.app", "compareempire.com", "wargamecompare.com", "figurecompare.com", "kaeyoung.com",
  "scentcompare.app", "sportscardcompare.com", "motorcompare.app", "billyang.site",
  "tcgprices.app", "tcgsinglesdb.com", "fabcompare.app", "swucompare.com", "tcgreleasedates.com", "ripthebox.com",
  "brickcompare.app",
];

/** Links that are never a shop: social, docs, licences, review sites we cite. */
const NOT_A_SHOP = /(^|\.)(facebook|instagram|twitter|x|tiktok|reddit|youtube|youtu|github|google|googleapis|gstatic|vercel|threads|discord|discord|bsky|whatsapp|pinterest|linkedin|wikipedia|wikimedia|creativecommons|apple\.news|t\.me|telegram|patreon|ko-fi|mailchimp|cloudflare|schema|w3)\.|^(x\.com|t\.me|discord\.gg|bsky\.app)$|(dpreview|cameralabs|imaging-resource|amateurphotographer|digitalcameraworld|petapixel)\.com$/i;

/**
 * Stores with an affiliate programme we know of, by host suffix → where to apply. A link to one
 * of these that is not tracked is a programme gap. Sources: the programme pages in
 * affiliate-approvals/tracker.md (2026-11-03..08). Keep it to programmes a site can join.
 */
export const KNOWN_PROGRAMMES: Array<[RegExp, string]> = [
  // Commission Factory (Australia): one account, then each brand.
  [/(^|\.)(thegoodguys|jbhifi|digidirect|camerahouse|bigw|kogan|catch|myer|davidjones|harveynorman|officeworks|ry|nourishedlife|adorebeauty|chemistwarehouse|appliancesonline|binglee|supercheapauto|repco|sephora)\.com\.au$/i, "Commission Factory"],
  [/(^|\.)teds\.com\.au$|(^|\.)focuscamera\.com$|(^|\.)beachcamera\.com$|(^|\.)fragrancenet\.com$/i, "FlexOffers"],
  [/(^|\.)(fragrancex|perfumania|sobelia|ulta|abt|officedepot)\.com$|(^|\.)notino\./i, "CJ"],
  [/(^|\.)(bestbuy|walmart|target|homedepot|lowes|newegg|adorama|staples|gamestop|samsclub|crutchfield)\.com$|(^|\.)wexphotovideo\.com$/i, "Impact"],
  [/(^|\.)bhphotovideo\.com$/i, "B&H's own programme"],
  [/(^|\.)mpb\.com$|(^|\.)jessops\.com$/i, "Partnerize"],
  [/(^|\.)miniaturemarket\.com$/i, "LinkConnector"],
  [/(^|\.)(yesstyle|stylevana|iherb|keh|lookfantastic|cultbeauty|allbeauty|escentual|perfumeclick|skincupid|misshaus|cliftoncameras|parfumdreams|very|hughes|scan|box|laptopsdirect|hamleys|thetoyshop|robertdyas|appliancedirect|superdrug|beautybay|ryman)\.(com|co\.uk|de)$/i, "Awin"],
  [/(^|\.)samsung\.com$/i, "Samsung (Partnerize/Rakuten by country)"],
  [/(^|\.)zatu\.com$|(^|\.)zatugames\.co\.uk$/i, "Zatu's own programme"],
  [/(^|\.)topps\.com$/i, "Topps (Impact)"],
  [/(^|\.)waylandgames\.co\.uk$/i, "Wayland's own programme"],
  [/(^|\.)hlj\.com$/i, "HobbyLink Japan's own programme"],
];

export type LinkKind =
  | "ebay" | "ebay-untagged" | "ebay-no-customid" | "amazon" | "amazon-untagged" | "amazon-wrong-tag" | "tcgplayer" | "tcgplayer-untagged"
  | "tcgplayer-wrong-account"
  | "awin" | "network" | "store" | "family" | "ignore";

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** What an outbound URL is, after any /go redirect has been followed. */
/**
 * Impact vanity links set as TCGPLAYER_IMPACT_LINK in the Vercel projects of Gundam, Lorcana and YGO. Read live 2026-12-19: each
 * lands on tcgplayer.com with an Impact irclickid and keeps the site's subId1/sharedid. The weekly leak audit re-reads them live;
 * any other code is "wrong account" until someone checks it is ours.
 */
export const KNOWN_TCGPLAYER_VANITY = ["/0G7gk3", "/zz3A6m", "/dygnMj"];

export function classifyLink(url: string): LinkKind {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "ignore";
  }
  if (!/^https?:$/.test(u.protocol)) return "ignore";
  const h = u.hostname.toLowerCase().replace(/^www\./, "");
  const q = u.search + u.hash;
  if (/(^|\.)ebay\.[a-z.]+$/.test(h) || h === "ebay.us") {
    if (!new RegExp(`campid=${EPN_CAMPAIGN}`).test(q)) return "ebay-untagged";
    // Without a customid the sale reaches EPN (now on Impact, where it is "Sub ID 1") with no site or page on it
    // (owner, 2026-11-13: most eBay sales showed an empty Sub ID 1).
    return /[?&]customid=[^&]+/.test(q) ? "ebay" : "ebay-no-customid";
  }
  if (h === "amzn.to") return "amazon";
  if (/(^|\.)amazon\.[a-z.]+$/.test(h)) {
    const tag = u.searchParams.get("tag");
    if (!tag) return "amazon-untagged";
    return amazonTagFits(h, tag) ? "amazon" : "amazon-wrong-tag";
  }
  if (u.pathname === "/out/tcgplayer") return "tcgplayer";
  if (/(^|\.)partner\.tcgplayer\.com$/.test(h)) {
    if (/^\/c\/7385758\//.test(u.pathname)) return "tcgplayer";
    return KNOWN_TCGPLAYER_VANITY.includes(u.pathname.replace(/\/$/, "")) ? "tcgplayer" : "tcgplayer-wrong-account";
  }
  if (/\.(pxf|sjv)\.io$/.test(h)) return /^\/c\/7385758\//.test(u.pathname) || !/^\/c\/\d+\//.test(u.pathname) ? "tcgplayer" : "tcgplayer-wrong-account";
  // Their photo servers: a feed's picture address is not a buy link (20 false leaks on Rift's /api/v1/sealed.json, 25 Dec).
  if (/^(tcgplayer-cdn|product-images)\.tcgplayer\.com$/.test(h)) return "ignore";
  if (/(^|\.)tcgplayer\.com$/.test(h)) return "tcgplayer-untagged";
  if (/(^|\.)awin1\.com$/.test(h)) return "awin";
  // Our own Impact brands (src/lib/awin.ts: accounts 7385758 and 8139279), on whatever vanity host the brand uses.
  if (/^\/c\/(7385758|8139279)\/\d+\/\d+\/?$/.test(u.pathname)) return "network";
  if (/(^|\.)(t\.cfjump\.com|anrdoezrs\.net|dpbolvw\.net|jdoqocy\.com|kqzyfj\.com|tkqlhce\.com|click\.linksynergy\.com|prf\.hn|track\.flexlinkspro\.com|7eer\.net|ojrq\.net|evyy\.net|linkconnector\.com|goaffpro\.com)$/.test(h)) return "network";
  if (FAMILY_HOSTS.some((f) => h === f || h.endsWith(`.${f}`))) return "family";
  if (NOT_A_SHOP.test(h) || /^(mailto|tel):/.test(url)) return "ignore";
  return "store";
}

/**
 * Our Amazon Associates tags (memory "amazon-links", hard-coded in every repo since 2026-11-02). A tag earns only on its own
 * store, so amazon.co.uk with a US tag is a leak even though the link "has a tag" (2026-12-19, owner: no leakage).
 */
export const AMAZON_TAGS: Record<string, RegExp> = {
  "amazon.com": /^(riftcompare|gundamcompare|lorcanacompare|ygocompare)-20$/,
  "amazon.ca": /^compareempire-20$/,
  "amazon.co.uk": /^compareempi03-21$/,
  "amazon.de": /^compareempire-21$/,
  "amazon.fr": /^compareempire-21$/,
  "amazon.it": /^compareempire-21$/,
  "amazon.es": /^compareempire-21$/,
  "amazon.nl": /^compareempire-21$/,
  "amazon.com.au": /^[a-z0-9]+-22$/,
};

export function amazonTagFits(host: string, tag: string): boolean {
  const h = host.toLowerCase().replace(/^(www|smile)\./, "");
  const re = AMAZON_TAGS[h];
  return re ? re.test(tag) : true; // a store we have no account on: any tag is someone's guess, not ours to judge
}

export function knownProgramme(host: string): string | null {
  for (const [re, network] of KNOWN_PROGRAMMES) if (re.test(host)) return network;
  return null;
}

/** Is this host one we joined on Awin (data/awin/programmes.json on compareempiretake2)? */
export function awinJoined(host: string, joinedDomains: string[]): boolean {
  return joinedDomains.some((d) => host === d || host.endsWith(`.${d}`));
}

export interface SiteTally {
  site: string;
  pages: number;
  tracked: Record<"ebay" | "amazon" | "tcgplayer" | "awin" | "network", number>;
  broken: Array<{ kind: string; url: string }>;
  storeLinks: number;
  storeHosts: Record<string, number>;
  programmeGaps: Record<string, { network: string; links: number }>;
  error?: string;
}

export function emptyTally(site: string): SiteTally {
  return { site, pages: 0, tracked: { ebay: 0, amazon: 0, tcgplayer: 0, awin: 0, network: 0 }, broken: [], storeLinks: 0, storeHosts: {}, programmeGaps: {} };
}

/** Adds one outbound link (already resolved past /go) to a site's tally. */
export function addLink(t: SiteTally, url: string, joinedAwin: string[]): void {
  const kind = classifyLink(url);
  switch (kind) {
    case "ebay": case "amazon": case "tcgplayer": case "awin": case "network":
      t.tracked[kind]++;
      return;
    case "ebay-untagged": case "ebay-no-customid": case "amazon-untagged": case "amazon-wrong-tag": case "tcgplayer-untagged":
    case "tcgplayer-wrong-account":
      if (t.broken.length < 20) t.broken.push({ kind, url: url.slice(0, 200) });
      return;
    case "store": {
      const h = hostOf(url);
      if (awinJoined(h, joinedAwin)) {
        if (t.broken.length < 20) t.broken.push({ kind: "awin-joined-untracked", url: url.slice(0, 200) });
        return;
      }
      t.storeLinks++;
      t.storeHosts[h] = (t.storeHosts[h] ?? 0) + 1;
      const network = knownProgramme(h);
      if (network) {
        const g = (t.programmeGaps[h] ??= { network, links: 0 });
        g.links++;
      }
      return;
    }
    default:
      return;
  }
}

/** Share of money links (tracked ÷ tracked + untracked store links), 0–100. */
export function trackedShare(t: SiteTally): number {
  const tracked = Object.values(t.tracked).reduce((a, b) => a + b, 0);
  const all = tracked + t.storeLinks + t.broken.length;
  return all ? Math.round((tracked / all) * 100) : 0;
}

// WHAT THE WEEKLY LEAK AUDIT COUNTS AS A CLICK RECORDED, AND WHAT IT HOLDS BACK (scripts/affiliate-leak-audit.ts).
// Vercel's newer script (@vercel/analytics 2, `/next`) sends to a per-project address, /<16 hex>/event, not /_vercel/insights/event:
// CamCompare read "0 of 40 clicks tracked" from 19 Dec to 1 Jan although its clicks are sent, and the audit's own test clicks there were not held back.
export const TRACK = /\/_vercel\/insights\/event|\/api\/(click|clicks|track|event|events|buy|out-click|beacon|analytics)|google-analytics\.com\/(g\/)?collect|\/g\/collect|plausible\.io\/api\/event|\/api\/v\d\/click|\/[0-9a-f]{12,}\/event(\?|$)/i;
// Every analytics request the audit's pages make is answered here and never reaches the site's stats (Lena's A42, 25 Dec:
// the 19-20 Dec runs counted ~80-120 test clicks per site as real buy clicks). The click test still SEES the request.
// Vercel's own script.js is let through: without it no page sends an event, and the run of 25 Dec read 0 of 9 on two sites.
export const ANALYTICS = /\/_vercel\/(insights|speed-insights)\/(?!script(\.debug)?\.js)|google-analytics\.com\/(g\/)?collect|googletagmanager\.com\/.*collect|\/g\/collect|plausible\.io\/api\/event|\/api\/(click|clicks|track|event|events|buy|out-click|beacon|analytics)(\/|\?|$)|\/api\/[a-z-]+-view(\/|\?|$)|\/api\/v\d\/click|\/[0-9a-f]{12,}\/(view|event|session|vitals)(\?|$)/i;
