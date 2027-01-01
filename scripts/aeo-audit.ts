/**
 * AEO AUDIT FOR EVERY LIVE SITE — read-only, run weekly by .github/workflows/aeo-audit.yml.
 *
 * Reads each site the way AI answer engines' crawlers do: their own user agents, no JavaScript,
 * redirects followed one hop at a time. Per site:
 *
 *   robots     does robots.txt let each AI crawler (and Google/Bing) read the home page and every
 *              sampled page? Parsed per RFC 9309 (groups, longest match, Allow wins a tie, * and $).
 *   reach      does the server/WAF answer each crawler's user agent with 200 (no 403/429/challenge)?
 *   llms.txt   present, text, how many links it gives.
 *   alias      the Vercel project alias (<name>.vercel.app) 308s to the real host.
 *   pages      up to SAMPLE pages per sitemap path group (biggest groups first). Each page:
 *              status, canonical (self?), noindex, title, one h1, HTML size, where <main> starts,
 *              JSON-LD parsed and checked (Product/Offer/AggregateOffer, BreadcrumbList, FAQPage,
 *              Article/BlogPosting, Organization/WebSite, ItemList, Dataset), and a quotable
 *              "answer line": a price and a date in the first 1,500 characters of the page text.
 *   entity     Organization/WebSite schema with sameAs on the home page, /about and /contact live.
 *   dupes      sampled pages that share a title.
 *   GEO        (Bill 18 Dec: "set up for GEO properly") what makes a page worth CITING once it is read:
 *              question-shaped headings with an answer under them (or FAQPage), a freshness date in the
 *              schema (dateModified/priceValidUntil) or visible, a meta description, og:site_name equal to
 *              the Organization's name, Organization logo + url, a methodology page, open data (Dataset
 *              schema or /prices.json), llms.txt with real links, comparison ("vs") pages, and an answer
 *              sentence that names the store (a citable fact, not just a number). Scored apart as geoScore.
 *
 * Writes aeo-report/<host>.json and aeo-report/summary.md (the job summary). Never fails the job
 * for a finding: it is a scoreboard, not an alarm (AEO thread, 18 Dec 2026).
 *
 * Usage: SITES=riftcompare.com npx tsx scripts/aeo-audit.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { agentLinks } from "./agent-links";
import { pageBody, pageText } from "./page-text";

type SiteDef = { origin: string; alias?: string; game?: string };
const ALL: SiteDef[] = [
  { origin: "https://riftcompare.com", alias: "tcg-empire.vercel.app" },
  { origin: "https://dexcompare.io" },
  { origin: "https://mtgcompare.app", alias: "mtgcompare.vercel.app" },
  { origin: "https://opcompare.app", alias: "opcompare.vercel.app" },
  { origin: "https://tcgprices.app", alias: "tcgprices-sand.vercel.app" },
  { origin: "https://lorcanacompare.com", alias: "lorcana-compare.vercel.app" },
  { origin: "https://gundamcompare.com", alias: "gundam-compare.vercel.app" },
  { origin: "https://cyberpunkcompare.com", alias: "cyberpunkcompare.vercel.app" },
  { origin: "https://ygocompare.com", alias: "ygocompare.vercel.app" },
  { origin: "https://swucompare.com" },
  { origin: "https://www.fabcompare.app", alias: "fabcompare.app" },
  { origin: "https://wargamecompare.com", alias: "wargamecompare.vercel.app" },
  { origin: "https://brickcompare.app", alias: "brickcompare.vercel.app" },
  { origin: "https://ripthebox.com", alias: "ripthebox.vercel.app" },
  { origin: "https://tcgreleasedates.com", alias: "tcgreleasedates.vercel.app" },
  { origin: "https://compareempire.com", alias: "compareempiretake2.vercel.app" },
  { origin: "https://kaeyoung.com", alias: "kaeyoung.vercel.app" },
  { origin: "https://scentcompare.app", alias: "scentcompare-pi.vercel.app" },
  { origin: "https://www.camcompare.app", alias: "camcompare.vercel.app" },
];
const pick = (process.env.SITES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const SITES = pick.length ? ALL.filter((s) => pick.some((p) => s.origin.includes(p))) : ALL;
const SAMPLE = Number(process.env.SAMPLE ?? 3);
const GROUPS = Number(process.env.GROUPS ?? 8);
const OUT = process.env.OUT ?? "aeo-report";

const BOTS: Record<string, string> = {
  GPTBot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)",
  "OAI-SearchBot": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)",
  "ChatGPT-User": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  ClaudeBot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
  "Claude-SearchBot": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-SearchBot/1.0; +https://www.anthropic.com)",
  PerplexityBot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  "Perplexity-User": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)",
  "Google-Extended": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", // robots token only; fetches as Googlebot
  Googlebot: "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  bingbot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36",
  "Applebot-Extended": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)",
  "meta-externalagent": "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
  DuckAssistBot: "DuckAssistBot/1.2; (+http://duckduckgo.com/duckassistbot.html)",
};
// The answer-engine fetcher that cites pages (ChatGPT search). GPTBot (training) is denied heavy paths such as /card/ on purpose (owner, 18 Dec).
const FETCH_BOT = "OAI-SearchBot";
const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
// A crawler's user agent sent from a GitHub runner is an impersonator to a firewall that verifies bots by IP
// (Vercel's bot protection does). When the bot UA is refused but a browser is served, pages are read as a
// browser and the refusal is reported apart ("spoofRefused"), with the firewall config from aeo-firewall.mjs.
let pageUA = BOTS[FETCH_BOT];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const decode = (t: string) =>
  t.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();
const locs = (xml: string) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => decode(m[1]));

async function get(url: string, ua: string, timeout = 20_000) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { redirect: "manual", headers: { "user-agent": ua, accept: "text/html,application/xhtml+xml,application/xml,text/plain,*/*" }, signal: AbortSignal.timeout(timeout) });
    const body = await r.text();
    return { status: r.status, location: r.headers.get("location"), type: r.headers.get("content-type") ?? "", body, ms: Date.now() - t0 };
  } catch (e) {
    return { status: 0, location: null, type: "", body: String(e), ms: Date.now() - t0 };
  }
}

async function follow(url: string, ua = pageUA) {
  let cur = url;
  const chain: string[] = [];
  for (let hops = 0; hops < 6; hops++) {
    const res = await get(cur, ua);
    if (res.status >= 300 && res.status < 400 && res.location) {
      chain.push(`${res.status} ${cur}`);
      cur = new URL(res.location, cur).toString();
      continue;
    }
    return { ...res, final: cur, chain };
  }
  return { status: -1, location: null, type: "", body: "redirect loop", ms: 0, final: cur, chain };
}

// ---------- robots.txt (RFC 9309) ----------
type Rule = { allow: boolean; path: string };
type Group = { agents: string[]; rules: Rule[] };
function parseRobots(txt: string) {
  const groups: Group[] = [];
  const sitemaps: string[] = [];
  let cur: Group | null = null;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "sitemap") { sitemaps.push(val); continue; }
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === "allow" || key === "disallow") { if (val || key === "allow") cur.rules.push({ allow: key === "allow", path: val }); }
  }
  return { groups, sitemaps };
}
function ruleMatches(pattern: string, path: string) {
  if (!pattern) return false;
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern).split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`).test(path);
}
function robotsAllows(robots: ReturnType<typeof parseRobots>, bot: string, path: string) {
  const token = bot.toLowerCase();
  let group = robots.groups.filter((g) => g.agents.some((a) => a !== "*" && token.startsWith(a) || a === token));
  if (!group.length) group = robots.groups.filter((g) => g.agents.includes("*"));
  const rules = group.flatMap((g) => g.rules);
  let best: Rule | null = null;
  for (const r of rules) {
    if (!ruleMatches(r.path, path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}

// ---------- JSON-LD ----------
type Node = Record<string, unknown>;
function flatten(x: unknown, out: Node[] = []): Node[] {
  if (Array.isArray(x)) x.forEach((y) => flatten(y, out));
  else if (x && typeof x === "object") {
    const o = x as Node;
    if (o["@type"]) out.push(o);
    for (const [k, v] of Object.entries(o)) if (k !== "@context" && typeof v === "object") flatten(v, out);
  }
  return out;
}
const types = (n: Node) => ([] as unknown[]).concat(n["@type"] as unknown).map(String);
function checkSchema(nodes: Node[]) {
  const problems: string[] = [];
  for (const n of nodes) {
    const t = types(n);
    if (t.includes("Product")) {
      if (!n.name) problems.push("Product without name");
      if (!n.image) problems.push("Product without image");
      const offers = ([] as unknown[]).concat(n.offers ?? []) as Node[];
      if (!offers.length) problems.push("Product without offers");
      for (const o of offers) {
        const ot = types(o);
        if (ot.includes("AggregateOffer")) {
          if (o.lowPrice == null) problems.push("AggregateOffer without lowPrice");
          if (!o.priceCurrency) problems.push("AggregateOffer without priceCurrency");
          if (o.offerCount == null) problems.push("AggregateOffer without offerCount");
        } else if (ot.includes("Offer")) {
          if (o.price == null) problems.push("Offer without price");
          if (!o.priceCurrency) problems.push("Offer without priceCurrency");
          if (!o.availability) problems.push("Offer without availability");
        }
      }
    }
    if (t.includes("BreadcrumbList") && !((n.itemListElement as unknown[]) ?? []).length) problems.push("BreadcrumbList empty");
    if (t.includes("FAQPage") && !((n.mainEntity as unknown[]) ?? []).length) problems.push("FAQPage empty");
    if ((t.includes("Article") || t.includes("BlogPosting")) && (!n.headline || !n.datePublished)) problems.push(`${t[0]} without headline/datePublished`);
    if ((t.includes("Article") || t.includes("BlogPosting")) && !n.author) problems.push(`${t[0]} without author`);
  }
  return [...new Set(problems)];
}

// ---------- the "answer line" ----------
const PRICE = /(?:US\$|A\$|AU\$|CA\$|C\$|NZ\$|S\$|SG\$|HK\$|£|€|\$)\s?\d[\d,]*(?:\.\d{2})?|\d[\d,]*(?:\.\d{2})?\s?(?:USD|AUD|GBP|EUR|CAD|NZD|SGD)\b/;
const MONTHS = "Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?";
const DATE = new RegExp(`\\b(?:\\d{1,2} (?:${MONTHS}),? 20\\d\\d|(?:${MONTHS}) \\d{1,2},? 20\\d\\d|20\\d\\d-\\d\\d-\\d\\d)\\b`);
function parseDate(s: string) {
  const d = new Date(s.replace(/(\d)(st|nd|rd|th)/, "$1"));
  return Number.isNaN(d.getTime()) ? null : d;
}

function readPage(html: string, url: string, final: string) {
  const head = html.slice(0, html.search(/<body/i) > 0 ? html.search(/<body/i) : 20000);
  const title = decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "");
  const canonical = /<link[^>]+rel="canonical"[^>]*href="([^"]+)"/i.exec(html)?.[1] ?? /<link[^>]+href="([^"]+)"[^>]*rel="canonical"/i.exec(html)?.[1] ?? null;
  const robotsMeta = /<meta[^>]+name="robots"[^>]*content="([^"]+)"/i.exec(head)?.[1] ?? "";
  const description = /<meta[^>]+name="description"[^>]*content="([^"]*)"/i.exec(head)?.[1] ?? null;
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, " ")));
  const ld: Node[] = [];
  let ldErrors = 0;
  for (const m of html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { flatten(JSON.parse(m[1]), ld); } catch { ldErrors++; }
  }
  const { mainAt, body: bodyHtml } = pageBody(html);
  const text = decode(pageText(html));
  // text after the h1, when there is one: the answer should follow the heading
  const h1Text = h1s[0] ?? "";
  const afterH1 = h1Text && text.includes(h1Text) ? text.slice(text.indexOf(h1Text) + h1Text.length) : text;
  const top = afterH1.slice(0, 1500);
  let answer: string | null = null;
  let answerFull = "";
  let answerAge: number | null = null;
  for (const sentence of top.split(/(?<=[.!?])\s+|\s{2,}|·/)) {
    if (PRICE.test(sentence) && DATE.test(sentence)) { answer = sentence.slice(0, 220); answerFull = sentence; break; }
  }
  const dated = DATE.exec(top)?.[0] ?? null;
  if (!answer && dated && PRICE.test(top)) answer = `(price and date near the top, not in one sentence) ${dated}`;
  if (dated) {
    const d = parseDate(dated);
    if (d) answerAge = Math.round((Date.now() - d.getTime()) / 86_400_000);
  }
  const t = ld.flatMap(types);
  const qHeads = [...bodyHtml.matchAll(/<(h[23]|summary|dt)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => decode(m[2].replace(/<[^>]+>/g, " "))).filter((h) => /\?\s*$/.test(h));
  const siteName = /<meta[^>]+property="og:site_name"[^>]*content="([^"]*)"/i.exec(head)?.[1] ?? null;
  const org = ld.find((n) => types(n).includes("Organization"));
  const fresh = ld.some((n) => n.dateModified || n.priceValidUntil || (n.offers && JSON.stringify(n.offers).includes("priceValidUntil")));
  return {
    url, final, title, description: description ? decode(description) : null, canonical,
    selfCanonical: canonical ? stripSlash(new URL(canonical, final).toString()) === stripSlash(final) : false,
    noindex: /noindex/i.test(robotsMeta),
    // Brave's own rule (brave/web-discovery-project): "noindex" anywhere in the <head>, whoever it names, and the page is never found.
    braveDrops: /noindex/i.test(head), h1: h1s.length, h1Text: h1Text.slice(0, 120), kb: Math.round(html.length / 1024),
    mainStartsAtKb: mainAt > 0 ? Math.round(mainAt / 1024) : null, textChars: text.length,
    priceInHtml: PRICE.test(text), answer, answerAge, ldTypes: [...new Set(t)], ldErrors, schemaProblems: checkSchema(ld),
    sameAs: ld.some((n) => Array.isArray(n.sameAs) && (n.sameAs as unknown[]).length > 0),
    // The buy links an AI agent reading this HTML would hand a shopper, and how many carry our tag (scripts/agent-links.ts).
    buyLinks: agentLinks(html),
    geo: {
      qHeads: qHeads.length, faq: t.includes("FAQPage"), freshLd: fresh, metaDesc: !!description && description.length >= 50,
      siteName: siteName ? decode(siteName) : null, orgName: org?.name ? String(org.name) : null, orgLogo: !!(org?.logo && org?.url),
      dataset: t.includes("Dataset"), answerNamesStore: !!answerFull && /\d\s+(?:at|from)\s+[A-Za-z0-9]/.test(answerFull),
    },
  };
}
const stripSlash = (u: string) => u.replace(/\/+$/, "");

function groupOf(u: string) {
  const p = new URL(u).pathname.split("/").filter(Boolean);
  if (!p.length) return "/";
  // region-prefixed sites (/us/..., /au/...): group by region-less first segment
  if (/^(us|uk|au|ca|nz|eu|sg|jp|de)$/.test(p[0]) && p.length > 1) return `/*/${p[1]}`;
  return `/${p[0]}`;
}

async function sitemapUrls(origin: string, robotsSitemaps: string[]) {
  const seeds = robotsSitemaps.length ? robotsSitemaps : [`${origin}/sitemap.xml`];
  const urls: string[] = [];
  const seen = new Set<string>();
  const status: Record<string, number> = {};
  const queue = [...seeds];
  while (queue.length && seen.size < 40 && urls.length < 200_000) {
    const sm = queue.shift()!;
    if (seen.has(sm)) continue;
    seen.add(sm);
    const r = await follow(sm, BOTS.Googlebot);
    status[sm] = r.status;
    if (r.status !== 200) continue;
    const l = locs(r.body);
    if (/<sitemapindex/i.test(r.body)) queue.push(...l);
    else urls.push(...l);
  }
  return { urls: [...new Set(urls)], sitemaps: [...seen], status };
}

async function audit(site: SiteDef) {
  const { origin } = site;
  const out: Record<string, unknown> = { origin, at: new Date().toISOString() };
  pageUA = BOTS[FETCH_BOT];
  let home = await follow(`${origin}/`);
  if (home.status !== 200) {
    const asBrowser = await follow(`${origin}/`, BROWSER);
    if (asBrowser.status === 200) { out.spoofRefused = home.status; pageUA = BROWSER; home = asBrowser; }
  }
  out.home = { status: home.status, final: home.final, chain: home.chain };
  if (home.status !== 200) { out.down = true; return out; }

  const robotsRes = await follow(`${origin}/robots.txt`, BOTS.Googlebot);
  const robots = parseRobots(robotsRes.status === 200 ? robotsRes.body : "");
  out.robots = { status: robotsRes.status, sitemaps: robots.sitemaps };

  // Reach: the server answers each bot's UA (WAF / bot protection)
  const reach: Record<string, number> = { browser: (await get(`${origin}/`, BROWSER)).status };
  for (const [bot, ua] of Object.entries(BOTS)) {
    if (bot === "Google-Extended") continue;
    reach[bot] = (await get(`${origin}/`, ua)).status;
    await sleep(150);
  }
  out.reach = reach;

  const llms = await follow(`${origin}/llms.txt`);
  out.llms = { status: llms.status, type: llms.type, kb: Math.round(llms.body.length / 1024), links: (llms.body.match(/\]\(https?:\/\//g) ?? []).length };
  const llmsFull = await get(`${origin}/llms-full.txt`, pageUA);
  out.llmsFull = llmsFull.status;

  if (site.alias) {
    const a = await get(`https://${site.alias}/`, BOTS.Googlebot);
    out.alias = { host: site.alias, status: a.status, location: a.location };
  }

  const about = await follow(`${origin}/about`);
  const contact = await follow(`${origin}/contact`);
  out.entity = { about: about.status, contact: contact.status };
  let methodology = 0;
  for (const p of ["/methodology", "/how-it-works", "/how-we-compare", "/how-we-pick-stores", "/about/methodology"]) {
    const m = await get(`${origin}${p}`, pageUA);
    if (m.status === 200) { methodology = 200; break; }
    if (m.status >= 300 && m.status < 400 && m.location && new URL(m.location, origin).host === new URL(origin).host) { methodology = (await follow(`${origin}${p}`)).status; if (methodology === 200) break; }
  }
  // A site whose /about IS its method page ("How Rip the Box works", where the rates and prices come from) counts too.
  if (methodology !== 200 && about.status === 200 && /<h1[^>]*>[^<]*how[^<]*works|methodology|where the [a-z ]+ come from|how we (compare|price|pick|check)/i.test(about.body)) methodology = 200;
  const openData = await get(`${origin}/prices.json`, pageUA);
  out.geoSite = { methodology, pricesJson: openData.status === 200 && /json/.test(openData.type) ? 200 : openData.status };

  const sm = await sitemapUrls(origin, robots.sitemaps);
  const byGroup = new Map<string, string[]>();
  for (const u of sm.urls) {
    try { if (new URL(u).host !== new URL(origin).host) continue; } catch { continue; }
    const g = groupOf(u);
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g)!.push(u);
  }
  const groups = [...byGroup.entries()].sort((a, b) => b[1].length - a[1].length);
  out.sitemap = { urls: sm.urls.length, files: sm.sitemaps.length, status: Object.fromEntries(Object.entries(sm.status).filter(([, v]) => v !== 200).slice(0, 5)), groups: Object.fromEntries(groups.map(([g, l]) => [g, l.length])) };

  const sample: string[] = [`${origin}/`];
  for (const [, list] of groups.slice(0, GROUPS)) {
    const step = Math.max(1, Math.floor(list.length / SAMPLE));
    for (let i = 0; i < SAMPLE && i * step < list.length; i++) sample.push(list[i * step]);
  }
  const pages: ReturnType<typeof readPage>[] = [];
  const robotsBlocked: Record<string, string[]> = {};
  for (const u of [...new Set(sample)]) {
    const path = new URL(u).pathname;
    for (const bot of Object.keys(BOTS)) {
      if (!robotsAllows(robots, bot, path)) (robotsBlocked[bot] ??= []).push(path);
    }
    const r = await follow(u);
    if (r.status !== 200) { pages.push({ ...readPage("", u, r.final), title: `HTTP ${r.status}` } as ReturnType<typeof readPage>); continue; }
    pages.push(readPage(r.body, u, r.final));
    await sleep(300);
  }
  out.robotsBlocked = robotsBlocked;
  out.pages = pages;
  const titles = new Map<string, number>();
  for (const p of pages) titles.set(p.title, (titles.get(p.title) ?? 0) + 1);
  out.dupTitles = [...titles.entries()].filter(([, n]) => n > 1).map(([t]) => t);
  const homePage = pages[0];
  out.homeSchema = homePage ? { types: homePage.ldTypes, sameAs: homePage.sameAs } : null;
  (out.geoSite as Record<string, unknown>).vsPages = sm.urls.filter((u) => /-vs-/.test(u)).length;
  return out;
}

function score(r: Record<string, any>) {
  if (r.down) return { score: 0, notes: [`home returned ${r.home?.status}`] };
  const notes: string[] = [];
  let pts = 0, max = 0;
  const add = (ok: boolean, w: number, note: string) => { max += w; if (ok) pts += w; else notes.push(note); };
  const aiBots = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "meta-externalagent", "DuckAssistBot"];
  const blockedBots = aiBots.filter((b) => (r.robotsBlocked?.[b] ?? []).length);
  add(!blockedBots.length, 15, `robots blocks sampled pages for ${blockedBots.map((b) => `${b} (${r.robotsBlocked[b].length})`).join(", ")}`);
  const unreachable = Object.entries(r.reach ?? {}).filter(([b, s]) => b !== "browser" && s !== 200);
  add(!unreachable.length, 10, `server refuses (UA sent from a runner; a firewall may only refuse impersonators) ${unreachable.map(([b, s]) => `${b}=${s}`).join(", ")}`);
  add(r.llms?.status === 200 && /text\/(plain|markdown)/.test(r.llms.type), 5, `llms.txt ${r.llms?.status} ${r.llms?.type}`);
  if (r.alias) add([301, 307, 308].includes(r.alias.status as number), 3, `${r.alias.host} answers ${r.alias.status} (no redirect)`);
  add((r.sitemap?.urls ?? 0) > 0, 8, `sitemap lists 0 URLs ${JSON.stringify(r.sitemap?.status ?? {})}`);
  add(r.entity?.about === 200, 2, "no /about");
  add(r.entity?.contact === 200, 2, "no /contact");
  add((r.homeSchema?.types ?? []).some((t: string) => t === "Organization" || t === "WebSite"), 4, "home has no Organization/WebSite schema");
  add(!!r.homeSchema?.sameAs, 2, "home schema has no sameAs");
  const pages = (r.pages ?? []).slice(1) as any[];
  const ok = pages.filter((p) => !String(p.title).startsWith("HTTP "));
  const bad = pages.length - ok.length;
  add(bad === 0, 8, `${bad} sampled sitemap URLs not 200`);
  const idx = ok.filter((p) => !p.noindex);
  const noindexInSitemap = ok.length - idx.length;
  add(noindexInSitemap === 0, 6, `${noindexInSitemap} sitemap URLs are noindex`);
  const braveDrops = idx.filter((p) => p.braveDrops).length;
  add(braveDrops === 0, 4, `${braveDrops} pages spell "noindex" in the <head> for another crawler: Brave (Claude's search) drops them; write googlebot "none"`);
  const noCanon = idx.filter((p) => !p.selfCanonical).length;
  add(noCanon === 0, 6, `${noCanon} indexable pages not self-canonical`);
  const h1 = idx.filter((p) => p.h1 !== 1).length;
  add(h1 === 0, 4, `${h1} pages without exactly one h1`);
  const priced = idx.filter((p) => p.ldTypes.some((t: string) => t === "Product" || t === "ItemList" || t === "Article" || t === "BlogPosting" || t === "FAQPage" || t === "CollectionPage" || t === "Dataset"));
  add(priced.length >= idx.length * 0.8, 10, `${idx.length - priced.length} of ${idx.length} pages carry no Product/ItemList/Article/FAQ schema`);
  const probs = idx.flatMap((p) => p.schemaProblems);
  add(!probs.length && !idx.some((p) => p.ldErrors), 8, `schema problems: ${[...new Set(probs)].join("; ") || "invalid JSON-LD"}`);
  const productPages = idx.filter((p) => p.ldTypes.includes("Product"));
  const answered = productPages.filter((p) => p.answer && !String(p.answer).startsWith("(")).length;
  if (productPages.length) add(answered >= productPages.length * 0.8, 10, `${productPages.length - answered} of ${productPages.length} product pages lack a dated price sentence under the h1`);
  const stale = idx.filter((p) => p.answerAge != null && p.answerAge > 3).length;
  add(stale === 0, 3, `${stale} pages show an answer date older than 3 days`);
  add(!(r.dupTitles ?? []).length, 2, `duplicate titles: ${(r.dupTitles ?? []).slice(0, 3).join(" | ")}`);
  return { score: Math.round((pts / max) * 100), notes };
}

// GEO: is what the crawler reads worth quoting? Scored apart from AEO (reachability) so the two don't blur.
function geoScore(r: Record<string, any>) {
  if (r.down) return { score: 0, notes: ["site down"] };
  const notes: string[] = [];
  let pts = 0, max = 0;
  const add = (ok: boolean, w: number, note: string) => { max += w; if (ok) pts += w; else notes.push(note); };
  const pages = ((r.pages ?? []) as any[]).filter((p) => !String(p.title).startsWith("HTTP ") && !p.noindex && p.geo);
  const home = pages[0];
  const inner = pages.slice(1);
  const products = inner.filter((p) => p.ldTypes.includes("Product"));
  const share = (xs: any[], f: (p: any) => boolean) => (xs.length ? xs.filter(f).length / xs.length : 1);
  add(share(inner, (p) => p.geo.qHeads > 0 || p.geo.faq) >= 0.6, 15, `${inner.filter((p) => !(p.geo.qHeads > 0 || p.geo.faq)).length} of ${inner.length} pages have no question heading or FAQ to quote`);
  add(share(products, (p) => p.geo.faq) >= 0.8, 10, `${products.filter((p) => !p.geo.faq).length} of ${products.length} product pages have no FAQPage`);
  add(share(products, (p) => p.geo.freshLd || (p.answerAge != null && p.answerAge <= 3)) >= 0.8, 10, `${products.filter((p) => !(p.geo.freshLd || (p.answerAge != null && p.answerAge <= 3))).length} of ${products.length} product pages carry no fresh date (schema dateModified/priceValidUntil or a visible date within 3 days)`);
  add(share(products, (p) => p.geo.answerNamesStore) >= 0.8, 10, `${products.filter((p) => !p.geo.answerNamesStore).length} of ${products.length} product answer lines don't name the store ("$X at Store")`);
  add(share(inner, (p) => p.geo.metaDesc) >= 0.9, 5, `${inner.filter((p) => !p.geo.metaDesc).length} pages with no meta description of 50+ characters`);
  add(!!home?.geo.orgLogo, 8, "home Organization has no logo + url");
  add(!!home?.geo.siteName && !!home?.geo.orgName && home.geo.siteName.toLowerCase() === home.geo.orgName.toLowerCase(), 6, `brand name differs: og:site_name "${home?.geo.siteName ?? "-"}" vs Organization "${home?.geo.orgName ?? "-"}"`);
  add(!!home?.sameAs, 4, "home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)");
  add(r.geoSite?.methodology === 200, 8, "no methodology page (/methodology or /how-it-works)");
  add(r.geoSite?.pricesJson === 200 || pages.some((p) => p.geo.dataset), 8, "no open data (/prices.json or Dataset schema)");
  add(r.llms?.status === 200 && (r.llms?.links ?? 0) >= 10, 6, `llms.txt has ${r.llms?.links ?? 0} links (want 10+)`);
  add((r.geoSite?.vsPages ?? 0) > 0, 5, "no comparison ('-vs-') pages in the sitemap");
  add(r.entity?.about === 200 && r.entity?.contact === 200, 5, "about/contact missing");
  return { score: Math.round((pts / max) * 100), notes };
}

// A score that moves because the audit reads differently is not a site that changed: the weekly comparison has to say so.
const READER_NOTE = "_Reader fixed 28 Dec 2026: text in a `<header>` inside `<main>` is now read. Scores from before the fix do not compare for TCG Prices, SWU, FaB, YGO, Lorcana, Cyberpunk, Gundam and CamCompare: that jump is the measurement, not the sites. Same day, old reader to new: TCG Prices 65 to 74, Gundam 77 to 86, CamCompare 80 to 89; GEO TCG Prices 75 to 85, SWU 75 to 85, FaB 75 to 85, Cyberpunk 71 to 81, Gundam 61 to 71, CamCompare 53 to 63._";

async function main() {
  mkdirSync(OUT, { recursive: true });
  const rows: string[] = ["| Site | AEO score | Sitemap URLs | llms.txt | Schema types (sample) | Findings |", "|---|---|---|---|---|---|"];
  const geoRows: string[] = ["| Site | GEO score | GEO findings |", "|---|---|---|"];
  // What an AI shopping agent would hand the person from the sampled pages: our tagged buy links, or bare ones that earn nothing.
  const linkRows: string[] = ["| Site | Buy links agents see | Tagged | eBay | TCGplayer | Amazon | Untagged example |", "|---|---|---|---|---|---|---|"];
  const all: Record<string, unknown>[] = [];
  for (const s of SITES) {
    process.stdout.write(`auditing ${s.origin}\n`);
    let r: Record<string, any>;
    try { r = await audit(s); } catch (e) { r = { origin: s.origin, down: true, error: String(e) }; }
    const sc = score(r);
    r.score = sc.score;
    r.notes = sc.notes;
    const g = geoScore(r);
    r.geoScore = g.score;
    r.geoNotes = g.notes;
    geoRows.push(`| ${new URL(s.origin).host} | ${g.score} | ${g.notes.join("<br>") || "clean"} |`);
    const bl = ((r.pages ?? []) as any[]).map((p) => p.buyLinks).filter(Boolean);
    const sum = (k: "ebay" | "tcgplayer" | "amazon", i: 0 | 1) => bl.reduce((a, b) => a + b[k][i], 0);
    const tot = bl.reduce((a, b) => a + b.total, 0);
    const tag = bl.reduce((a, b) => a + b.tagged, 0);
    r.agentLinks = { total: tot, tagged: tag, pct: tot ? Math.round((tag / tot) * 100) : null };
    const cell = (k: "ebay" | "tcgplayer" | "amazon") => (sum(k, 0) ? `${sum(k, 1)}/${sum(k, 0)}` : "-");
    const eg = bl.flatMap((b) => b.untaggedSample)[0];
    linkRows.push(`| ${new URL(s.origin).host} | ${tot} | ${tot ? `${r.agentLinks.pct}%` : "-"} | ${cell("ebay")} | ${cell("tcgplayer")} | ${cell("amazon")} | ${eg ? `\`${eg.slice(0, 90)}\`` : ""} |`);
    all.push(r);
    writeFileSync(`${OUT}/${new URL(s.origin).host}.json`, JSON.stringify(r, null, 2));
    const t = [...new Set(((r.pages ?? []) as any[]).flatMap((p) => p.ldTypes))].slice(0, 8).join(", ");
    rows.push(`| ${new URL(s.origin).host} | ${sc.score} | ${r.sitemap?.urls ?? "-"} | ${r.llms?.status ?? "-"} | ${t} | ${sc.notes.join("<br>") || "clean"} |`);
  }
  writeFileSync(`${OUT}/all.json`, JSON.stringify(all, null, 2));
  for (const r of all as any[]) {
    console.log(`\n## ${r.origin} reach ${JSON.stringify(r.reach)} spoofRefused=${r.spoofRefused ?? "-"} alias=${JSON.stringify(r.alias)} entity=${JSON.stringify(r.entity)} sitemapGroups=${JSON.stringify(r.sitemap?.groups)}`);
    for (const p of (r.pages ?? []) as any[]) console.log(`  ${p.url} | ${p.title} | h1=${p.h1} noindex=${p.noindex} canon=${p.selfCanonical} kb=${p.kb} main@${p.mainStartsAtKb} ld=[${p.ldTypes}] probs=[${p.schemaProblems}] answer=${p.answer ?? "-"} age=${p.answerAge ?? "-"}`);
  }
  const md = `# AEO audit ${new Date().toISOString().slice(0, 10)}\n\n${READER_NOTE}\n\n${rows.join("\n")}\n\n## GEO (worth citing once read)\n\n${geoRows.join("\n")}\n\n## Buy links an AI shopping agent would hand out (sampled pages)\n\n${linkRows.join("\n")}\n`;
  writeFileSync(`${OUT}/summary.md`, md);
  console.log(md);
}

main();
