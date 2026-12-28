// WEEKLY AFFILIATE LEAK AUDIT, IN A REAL BROWSER — read-only.
//
// 2026-12-19 (owner: "make sure all of our websites … have the affiliate links wrapped … I don't want any leakage").
// scripts/affiliate-gap-audit.ts reads server HTML only, so it never saw links drawn in the browser: Amazon rows built
// client-side, region-switched prices, pop-ups, deals bubbles, quick views, side rails. This one opens every live site in
// Chromium the way a visitor does, in five markets, and checks every outbound buy link it can see:
//
//   eBay       our EPN campaign 5339155912 AND a customid (the site/page tag)
//   Amazon     a tag that is OURS for that Amazon store (a US tag on amazon.co.uk earns nothing)
//   TCGplayer  through our Impact account 7385758 (partner.tcgplayer.com/c/7385758/… or the site's /out/tcgplayer)
//   Awin       a store we joined, linked through awin1.com
//   /go, /out  the site's own redirect is followed one hop at a time, never off the site, with a person's headers
//
// It also clicks a sample of paid links (navigation held back) and checks a tracking event left the page, reads
// llms.txt and the feeds it lists (machine readers must not get untagged programme links), and checks the merged
// sites still 301 to their twins. Any untagged or wrongly tagged programme link fails the run red (GitHub emails the
// owner). Table to the job summary, everything to tmp/affiliate-leaks.json.
//
// Usage: npx tsx scripts/affiliate-leak-audit.ts   (SITES=swucompare,fab… to narrow; PAGES=18; PARALLEL=3)
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { classifyLink, hostOf, FAMILY_HOSTS, KNOWN_TCGPLAYER_VANITY } from "../src/lib/affiliate-gaps";

type Market = { id: string; tz: string; locale: string };
const MARKETS: Market[] = [
  { id: "US", tz: "America/New_York", locale: "en-US" },
  { id: "UK", tz: "Europe/London", locale: "en-GB" },
  { id: "AU", tz: "Australia/Sydney", locale: "en-AU" },
  { id: "CA", tz: "America/Toronto", locale: "en-CA" },
  { id: "DE", tz: "Europe/Berlin", locale: "de-DE" },
];

/** Every live site (owner pauses: MotorCompare, SportsCardCompare 2026-12-09; KaeYoung 2026-12-18). */
const ALL = [
  "https://riftcompare.com",
  "https://opcompare.app",
  "https://dexcompare.io",
  "https://mtgcompare.app",
  "https://tcgprices.app",
  "https://tcgprices.app/singles",
  "https://gundamcompare.com",
  "https://lorcanacompare.com",
  "https://cyberpunkcompare.com",
  "https://ygocompare.com", // its own site again since 2026-12-11 (ygocompare #374 undid the fold)
  "https://swucompare.com",
  "https://fabcompare.app",
  "https://tcgreleasedates.com",
  "https://ripthebox.com",
  "https://figurecompare.com",
  "https://brickcompare.app",
  "https://compareempire.com",
  "https://www.camcompare.app",
  "https://wargamecompare.com",
  "https://scentcompare.app",
];
/** Folded into TCG Prices: every page must 301 there (a 200 here would be a site with nobody minding its links). */
const MERGED: Array<[string, string]> = [
  ["https://bandaicompare.com/", "tcgprices.app"],
  ["https://tcgsinglesdb.com/", "tcgprices.app"],
];

const pick = (process.env.SITES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const ORIGINS = (process.env.ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean); // a local test server
const SITES = ORIGINS.length ? ORIGINS : pick.length ? ALL.filter((o) => pick.some((p) => o.includes(p))) : ALL;
const PAGES = Number(process.env.PAGES ?? 18);
const PARALLEL = Number(process.env.PARALLEL ?? 3);
const CLICKS_PER_PAGE = Number(process.env.CLICKS ?? 4);
// A person's browser. Our /go routes untag requests that look like bots (lib/bot-click.ts), which would read as a leak.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const GO = /^\/(?:[a-z]{2}\/)?(go|out|api\/go|api\/out|l|r)(\/|$)/;
/** The page types that carry a price table, with or without a market in front. */
const PRODUCT_SEG = /^(?:\/singles)?\/(?:[a-z]{2}\/)?(product|p|card|sealed|set|figure|kit|cameras|lenses)\/[^/]+/i;
const SKIP_SEG = /^(about|terms|privacy|contact|login|signin|sign-in|account|admin|api|our-sites|premium|disclosure|methodology|cookies|feedback|advertise|creators|press|careers|_next|cdn-cgi|auth|me|profile|settings|watching|dashboard|alerts)$/i;
const TRACK = /\/_vercel\/insights\/event|\/api\/(click|clicks|track|event|events|buy|out-click|beacon|analytics)|google-analytics\.com\/(g\/)?collect|\/g\/collect|plausible\.io\/api\/event|\/api\/v\d\/click/i;
// Every analytics request the audit's pages make is answered here and never reaches the site's stats (Lena's A42, 25 Dec:
// the 19-20 Dec runs counted ~80-120 test clicks per site as real buy clicks). The click test still SEES the request.
// Vercel's own script.js is let through: without it no page sends an event, and the run of 25 Dec read 0 of 9 on two sites.
const ANALYTICS = /\/_vercel\/(insights|speed-insights)\/(?!script(\.debug)?\.js)|google-analytics\.com\/(g\/)?collect|googletagmanager\.com\/.*collect|\/g\/collect|plausible\.io\/api\/event|\/api\/(click|clicks|track|event|events|buy|out-click|beacon|analytics)(\/|\?|$)|\/api\/[a-z-]+-view(\/|\?|$)|\/api\/v\d\/click/i;
async function muteAnalytics(ctx: BrowserContext) {
  await ctx.route((u) => ANALYTICS.test(u.toString()) || TRACK.test(u.toString()), (route) => route.fulfill({ status: 204, body: "" }));
}
const QUICK = /quick ?view|quick ?look|compare prices|see prices|view prices/i;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Kind = ReturnType<typeof classifyLink>;
const PAID: Kind[] = ["ebay", "amazon", "tcgplayer", "awin", "network"];
const LEAK: Kind[] = ["ebay-untagged", "ebay-no-customid", "amazon-untagged", "amazon-wrong-tag", "tcgplayer-untagged", "tcgplayer-wrong-account"];

interface Found { href: string; page: string; market: string; where: string; text: string }
interface Leak { kind: string; url: string; page: string; market: string; where: string; text: string }
interface SiteResult {
  site: string;
  pages: string[];
  marketsRead: string[];
  occurrences: number;
  unique: number;
  paid: Record<string, number>;
  leaks: Leak[];
  goUnresolved: Array<{ href: string; why: string }>;
  clicks: { tested: number; tracked: number; events: Record<string, number>; untracked: Array<{ href: string; page: string }> };
  machine: { files: string[]; links: number; leaks: Leak[]; directPaid: number };
  stores: number;
  vanity: Record<string, string>;
  error?: string;
}

const KNOWN_VANITY = KNOWN_TCGPLAYER_VANITY; // lib/affiliate-gaps.ts

/** Where an Impact vanity link lands: Impact answers with a redirect that names the account (…/c/<account>/…, irclickid). */
async function impactVanity(url: string): Promise<string | null> {
  let cur = url;
  for (let hop = 0; hop < 3; hop++) {
    try {
      const r = await fetch(cur, { redirect: "manual", headers: { "user-agent": UA, "sec-fetch-mode": "navigate", accept: "text/html" }, signal: AbortSignal.timeout(15_000) });
      const loc = r.headers.get("location");
      if (!loc) return hop ? cur : null;
      cur = new URL(loc, cur).toString();
      if (/\/c\/\d+\//.test(cur) || /irclickid|irgwc|im_rewards|sharedid/i.test(cur) && !/partner\.tcgplayer\.com/.test(cur)) return cur;
    } catch {
      return null;
    }
  }
  return cur;
}

const local = (u: URL, origin: URL) => u.hostname.replace(/^www\./, "") === origin.hostname.replace(/^www\./, "");

/** Follows the site's own redirect, hop by hop, until it leaves the site (max 4 hops). */
async function resolveGo(href: string, origin: URL, market: Market): Promise<{ url?: string; why?: string }> {
  let cur = href;
  for (let hop = 0; hop < 4; hop++) {
    try {
      const r = await fetch(cur, {
        redirect: "manual",
        headers: { "user-agent": UA, "accept-language": `${market.locale},en;q=0.8`, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", accept: "text/html" },
        signal: AbortSignal.timeout(15_000),
      });
      const loc = r.headers.get("location");
      if (!loc) {
        // Some /go pages are an HTML hop (meta refresh or a script) rather than a 30x.
        if (r.ok) {
          const body = await r.text();
          const m = body.match(/http-equiv=["']refresh["'][^>]*url=([^"'>]+)/i) ?? body.match(/location\.(?:replace|href)\s*\(?\s*=?\s*["']([^"']+)["']/i);
          if (m) return { url: new URL(m[1]!.replace(/&amp;/g, "&"), cur).toString() };
        }
        return { why: `status ${r.status}, no location` };
      }
      const next = new URL(loc, cur);
      if (!local(next, origin)) return { url: next.toString() };
      cur = next.toString();
    } catch (e) {
      return { why: e instanceof Error ? e.name : "error" };
    }
  }
  return { why: "redirect loop on our own site" };
}

const INIT = `
  // Vercel Web Analytics sends nothing from an automated browser; the audit must see the event a person's click sends.
  try { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); } catch (e) {}
  window.__opened = [];
  window.__audit = false;
  window.open = function (u) { try { window.__opened.push(String(u)); } catch (e) {} return null; };
  window.addEventListener('click', function (e) { if (window.__audit) e.preventDefault(); }, false);
  try { localStorage.setItem('cookie-consent', 'all'); } catch (e) {}
`;

/** Every anchor on the page now, with where it sits (dialog, aside, fixed bar) so a leak can be found again. */
// A string, not a function: tsx keeps function names with a __name helper the page does not have.
const ANCHORS_JS = `(() => {
  const out = [];
  const where = (el) => {
    if (el.closest("dialog,[role=dialog],[aria-modal=true]")) return "dialog";
    if (el.closest("aside")) return "aside";
    let n = el;
    while (n && n !== document.body) {
      const pos = getComputedStyle(n).position;
      if (pos === "fixed" || pos === "sticky") return "fixed";
      n = n.parentElement;
    }
    return el.closest("footer") ? "footer" : el.closest("header,nav") ? "header" : "main";
  };
  for (const a of Array.from(document.querySelectorAll("a[href]"))) {
    const href = a.href;
    if (!href || href.startsWith("javascript:")) continue;
    out.push({ href, where: where(a), text: (a.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 60) });
  }
  for (const u of (window.__opened || [])) out.push({ href: new URL(u, location.href).toString(), where: "window.open", text: "" });
  return out;
})()`;

/** Every anchor on the page now, with where it sits (dialog, aside, fixed bar) so a leak can be found again. */
async function anchors(page: Page): Promise<Array<{ href: string; where: string; text: string }>> {
  return (await page.evaluate(ANCHORS_JS)) as Array<{ href: string; where: string; text: string }>;
}

async function settle(page: Page) {
  await page.waitForLoadState("load", { timeout: 25_000 }).catch(() => {});
  await sleep(2_000);
  // Scroll the way a reader does: rails, inline ads and pop-ups that wait for a scroll appear.
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, 1400).catch(() => {});
    await sleep(350);
  }
  await sleep(4_500); // takeovers and deals bubbles that wait a few seconds
}

async function open(page: Page, url: string): Promise<boolean> {
  try {
    const r = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
    if (!r || r.status() >= 400) return false;
    await settle(page);
    return true;
  } catch {
    return false;
  }
}

/** Opens the first quick view on the page, if there is one, and reads the anchors inside it. */
async function quickView(page: Page): Promise<Array<{ href: string; where: string; text: string }>> {
  const btn = page.locator("button, [role=button], [data-quick], [data-quickview]").filter({ hasText: QUICK }).first();
  if (!(await btn.count().catch(() => 0))) return [];
  try {
    await btn.click({ timeout: 4_000 });
    await sleep(2_000);
    const a = await anchors(page);
    await page.keyboard.press("Escape").catch(() => {});
    return a.map((x) => ({ ...x, where: `quickview:${x.where}` }));
  } catch {
    return [];
  }
}

/** Clicks paid links with navigation held back and records which ones sent a tracking request. */
async function clickTest(page: Page, origin: URL, res: SiteResult, url: string) {
  const handles = await page.$$("a[href]");
  const candidates: typeof handles = [];
  for (const h of handles) {
    const href = await h.evaluate((a) => (a as HTMLAnchorElement).href).catch(() => "");
    if (!href) continue;
    let u: URL;
    try { u = new URL(href); } catch { continue; }
    const paid = local(u, origin) ? GO.test(u.pathname) : PAID.includes(classifyLink(href)) || LEAK.includes(classifyLink(href));
    if (paid && (await h.isVisible().catch(() => false))) candidates.push(h);
    if (candidates.length >= CLICKS_PER_PAGE) break;
  }
  if (!candidates.length) return;
  await page.route("**/*", (route) => {
    const r = route.request();
    if (r.isNavigationRequest() && r.frame() === page.mainFrame()) return route.abort();
    return route.fallback(); // on to the context's analytics mute
  });
  await page.evaluate("window.__audit = true");
  for (const h of candidates) {
    const href = await h.evaluate((a) => (a as HTMLAnchorElement).href).catch(() => "");
    const seen: string[] = [];
    const onReq = (r: { url(): string; postData(): string | null }) => {
      if (!TRACK.test(r.url())) return;
      const body = r.postData() ?? "";
      const name = body.match(/"(?:n|name|en|event)"\s*:\s*"([^"]+)"/)?.[1] ?? new URL(r.url()).pathname;
      seen.push(name);
    };
    page.on("request", onReq);
    await h.evaluate((a) => a.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }))).catch(() => {});
    await sleep(1_200);
    page.off("request", onReq);
    res.clicks.tested++;
    if (seen.length) {
      res.clicks.tracked++;
      for (const n of seen) res.clicks.events[n] = (res.clicks.events[n] ?? 0) + 1;
    } else if (res.clicks.untracked.length < 15) res.clicks.untracked.push({ href: href.slice(0, 160), page: url });
  }
  await page.evaluate("window.__audit = false").catch(() => {});
  await page.unroute("**/*").catch(() => {});
}

function internalPages(found: Array<{ href: string }>, origin: URL, basePath: string): string[] {
  const bySeg = new Map<string, string[]>();
  for (const f of found) {
    let u: URL;
    try { u = new URL(f.href); } catch { continue; }
    if (!local(u, origin) || GO.test(u.pathname) || /\.(xml|txt|json|png|jpe?g|webp|svg|pdf)$/i.test(u.pathname)) continue;
    if (basePath && !u.pathname.startsWith(basePath)) continue;
    const rest = u.pathname.slice(basePath.length).split("/").filter(Boolean);
    if (!rest.length) continue;
    const seg = /^[a-z]{2}$/.test(rest[0]!) && rest.length > 1 ? `${rest[0]}/${rest[1]}` : rest[0]!;
    if (SKIP_SEG.test(rest[0]!) || SKIP_SEG.test(rest[rest.length - 1]!)) continue;
    const list = bySeg.get(seg) ?? [];
    const path = u.pathname + (u.search && /[?&]q=/.test(u.search) ? u.search : "");
    if (!list.includes(path)) list.push(path);
    bySeg.set(seg, list);
  }
  // Two per section, deepest first (a product or a guide beats its hub), sections in turn so every page type is read.
  // Product pages go first: a site with more sections than the page cap (Scent's menu) never had its price tables opened, so its
  // eBay and Amazon rows went untested (2026-12-25).
  const buyFirst = (p: string) => (PRODUCT_SEG.test(p) ? 0 : 1);
  const lists = [...bySeg.values()].map((l) => l.sort((a, b) => b.split("/").length - a.split("/").length).slice(0, 2));
  lists.sort((a, b) => buyFirst(a[0]!) - buyFirst(b[0]!));
  const out: string[] = [];
  for (let i = 0; i < 2; i++) for (const l of lists) if (l[i]) out.push(l[i]!);
  return out;
}

async function sitemapPages(origin: string, basePath: string): Promise<string[]> {
  const get = async (u: string) => {
    try {
      const r = await fetch(u, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15_000) });
      return r.ok ? await r.text() : "";
    } catch {
      return "";
    }
  };
  const root = await get(`${origin}${basePath}/sitemap.xml`);
  let locs = [...root.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!.trim());
  if (/<sitemapindex/i.test(root)) {
    const kids = locs.slice(0, 4);
    locs = [];
    for (const k of kids) locs.push(...[...(await get(k)).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!.trim()).slice(0, 400));
  }
  return locs;
}

async function machineCheck(origin: URL, basePath: string, res: SiteResult) {
  const files = [`${basePath}/llms.txt`, `${basePath}/llms-full.txt`];
  const seenFiles = new Set<string>();
  for (let i = 0; i < files.length && seenFiles.size < 8; i++) {
    const f = files[i]!;
    if (seenFiles.has(f)) continue;
    seenFiles.add(f);
    let body = "";
    try {
      const r = await fetch(new URL(f, origin), { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15_000) });
      if (!r.ok) continue;
      body = (await r.text()).slice(0, 3_000_000);
    } catch {
      continue;
    }
    res.machine.files.push(f);
    for (const m of body.matchAll(/https?:\/\/[^\s"'<>)\]\\]+/g)) {
      const url = m[0].replace(/[.,;]+$/, "");
      let u: URL;
      try { u = new URL(url); } catch { continue; }
      if (local(u, origin)) {
        // Feeds the llms.txt points machine readers at.
        if (f.endsWith(".txt") && /\.(json|txt)$/.test(u.pathname) && !/sitemap/.test(u.pathname)) files.push(u.pathname);
        continue;
      }
      res.machine.links++;
      const kind = classifyLink(url);
      if (LEAK.includes(kind)) {
        if (res.machine.leaks.length < 20) res.machine.leaks.push({ kind, url: url.slice(0, 200), page: f, market: "-", where: "machine", text: "" });
      } else if (PAID.includes(kind)) res.machine.directPaid++;
    }
  }
}

async function auditSite(browser: Browser, entry: string): Promise<SiteResult> {
  const origin = new URL(entry);
  const basePath = origin.pathname.replace(/\/$/, "");
  const res: SiteResult = {
    site: origin.host + basePath, pages: [], marketsRead: [], occurrences: 0, unique: 0, paid: {}, leaks: [], goUnresolved: [],
    clicks: { tested: 0, tracked: 0, events: {}, untracked: [] }, machine: { files: [], links: 0, leaks: [], directPaid: 0 }, stores: 0, vanity: {},
  };
  const found: Found[] = [];
  const contexts: BrowserContext[] = [];
  try {
    // US first: the full page list, quick views and the click test.
    const us = await browser.newContext({ userAgent: UA, locale: MARKETS[0]!.locale, timezoneId: MARKETS[0]!.tz, viewport: { width: 1440, height: 1000 } });
    contexts.push(us);
    await muteAnalytics(us);
    await us.addInitScript(INIT);
    const page = await us.newPage();
    if (!(await open(page, entry))) throw new Error(`home page did not load`);
    const home = await anchors(page);
    home.forEach((a) => found.push({ ...a, page: entry, market: "US" }));
    res.pages.push(entry);
    await clickTest(page, origin, res, entry);

    let list = internalPages(home, origin, basePath);
    const covered = new Set(list.map((p) => p.split("/").filter(Boolean)[basePath ? 1 : 0]));
    for (const loc of await sitemapPages(origin.origin, basePath)) {
      let u: URL;
      try { u = new URL(loc); } catch { continue; }
      if (!local(u, origin)) continue;
      const seg = u.pathname.slice(basePath.length).split("/").filter(Boolean)[0];
      if (!seg || covered.has(seg) || SKIP_SEG.test(seg)) continue;
      covered.add(seg);
      list.push(u.pathname);
    }
    list = list.slice(0, PAGES);
    const productLike: string[] = [];
    for (const p of list) {
      const url = new URL(p, origin).toString();
      if (!(await open(page, url))) continue;
      res.pages.push(url);
      const a = await anchors(page);
      a.forEach((x) => found.push({ ...x, page: url, market: "US" }));
      const q = await quickView(page);
      q.forEach((x) => found.push({ ...x, page: url, market: "US" }));
      if (res.clicks.tested < 40) await clickTest(page, origin, res, url);
      const paidHere = a.filter((x) => { try { const u = new URL(x.href); return local(u, origin) ? GO.test(u.pathname) : PAID.includes(classifyLink(x.href)); } catch { return false; } }).length;
      if (paidHere >= 3) productLike.push(url);
    }
    res.marketsRead.push("US");

    // Other markets: the home page and the two pages with the most buy links, so region switches are covered.
    const regional = [entry, ...productLike.slice(0, 2)];
    for (const m of MARKETS.slice(1)) {
      const ctx = await browser.newContext({ userAgent: UA, locale: m.locale, timezoneId: m.tz, viewport: { width: 1440, height: 1000 }, extraHTTPHeaders: { "accept-language": `${m.locale},en;q=0.8` } });
      contexts.push(ctx);
      await muteAnalytics(ctx);
      await ctx.addInitScript(INIT);
      const p = await ctx.newPage();
      let read = false;
      for (const url of regional) {
        if (!(await open(p, url))) continue;
        read = true;
        (await anchors(p)).forEach((x) => found.push({ ...x, page: url, market: m.id }));
      }
      if (read) res.marketsRead.push(m.id);
      await ctx.close().catch(() => {});
    }

    // Resolve and judge every outbound link.
    const resolved = new Map<string, { url?: string; why?: string }>();
    const vanity = new Map<string, string | null>();
    const uniq = new Set<string>();
    for (const f of found) {
      let u: URL;
      try { u = new URL(f.href); } catch { continue; }
      let dest = f.href;
      if (local(u, origin)) {
        if (!GO.test(u.pathname)) continue;
        const key = `${f.market}|${f.href}`;
        if (!resolved.has(key)) {
          resolved.set(key, await resolveGo(f.href, origin, MARKETS.find((m) => m.id === f.market) ?? MARKETS[0]!));
          await sleep(120);
        }
        const r = resolved.get(key)!;
        if (!r.url) {
          if (res.goUnresolved.length < 15 && r.why) res.goUnresolved.push({ href: f.href.slice(0, 160), why: r.why });
          continue;
        }
        dest = r.url;
      }
      let kind = classifyLink(dest);
      // Impact vanity links (partner.tcgplayer.com/<code>, set per site in Vercel): read where they point before judging.
      // A known code classifies as tcgplayer; it is still read live here, so a code that stops landing with an irclickid fails.
      if ((kind === "tcgplayer-wrong-account" || kind === "tcgplayer") && /(^|\.)partner\.tcgplayer\.com$/.test(new URL(dest).hostname) && /^\/[A-Za-z0-9]{4,10}\/?$/.test(new URL(dest).pathname)) {
        const code = new URL(dest).pathname;
        if (!vanity.has(code)) vanity.set(code, await impactVanity(dest));
        const v = vanity.get(code)!;
        res.vanity[code] = v ?? "unresolved";
        // An Impact click (irclickid) on a code we set ourselves counts; a new code fails until someone checks it is ours.
        if (v) kind = /\/c\/7385758\//.test(v) || (/[?&]irclickid=/.test(v) && KNOWN_VANITY.includes(code.replace(/\/$/, ""))) ? "tcgplayer" : "tcgplayer-wrong-account";
      }
      if (kind === "ignore" || kind === "family") continue;
      res.occurrences++;
      const uniqKey = dest.split("#")[0]!;
      const first = !uniq.has(uniqKey);
      uniq.add(uniqKey);
      if (PAID.includes(kind)) {
        res.paid[kind] = (res.paid[kind] ?? 0) + (first ? 1 : 0);
      } else if (LEAK.includes(kind)) {
        if (first && res.leaks.length < 40) res.leaks.push({ kind, url: dest.slice(0, 220), page: f.page, market: f.market, where: f.where, text: f.text });
      } else if (first) res.stores++;
    }
    res.unique = uniq.size;
    await machineCheck(origin, basePath, res);
  } catch (e) {
    res.error = e instanceof Error ? e.message : String(e);
  } finally {
    for (const c of contexts) await c.close().catch(() => {});
  }
  return res;
}

async function mergedCheck(): Promise<string[]> {
  const bad: string[] = [];
  for (const [from, to] of MERGED) {
    try {
      const r = await fetch(from, { redirect: "manual", headers: { "user-agent": UA }, signal: AbortSignal.timeout(15_000) });
      const loc = r.headers.get("location") ?? "";
      if (!(r.status >= 300 && r.status < 400) || !hostOf(new URL(loc, from).toString()).endsWith(to)) bad.push(`${from} answered ${r.status} ${loc}`);
    } catch (e) {
      bad.push(`${from}: ${e instanceof Error ? e.message : e}`);
    }
  }
  return bad;
}

function summary(results: SiteResult[], merged: string[]): string {
  const lines = [
    "## Affiliate leak audit (real browser, 5 markets)",
    "",
    "| Site | Pages | Markets | Buy links checked | eBay | Amazon | TCGplayer | Awin/other | Unpaid stores | **Leaks** | Click tracked | Feeds: links / leaks |",
    "|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---|",
  ];
  for (const r of results) {
    if (r.error && !r.pages.length) {
      lines.push(`| ${r.site} | – | – | – | – | – | – | – | – | – | – | could not read: ${r.error} |`);
      continue;
    }
    const leaks = r.leaks.length + r.machine.leaks.length;
    const clk = r.clicks.tested ? `${r.clicks.tracked}/${r.clicks.tested}` : "–";
    lines.push(`| ${r.site} | ${r.pages.length} | ${r.marketsRead.join(" ")} | ${r.unique} | ${r.paid.ebay ?? 0} | ${r.paid.amazon ?? 0} | ${r.paid.tcgplayer ?? 0} | ${(r.paid.awin ?? 0) + (r.paid.network ?? 0)} | ${r.stores} | ${leaks ? `**${leaks}**` : 0} | ${clk} | ${r.machine.files.length ? `${r.machine.links} / ${r.machine.leaks.length}` : "–"} |`);
  }
  const leakLines = results.flatMap((r) => [...r.leaks, ...r.machine.leaks].map((l) => `- **${r.site}** ${l.kind} (${l.market}, ${l.where}${l.text ? `, "${l.text}"` : ""}) on ${l.page}: ${l.url}`));
  if (leakLines.length) lines.push("", "### Leaks (an untagged or wrongly tagged programme link)", "", ...leakLines);
  const untracked = results.flatMap((r) => r.clicks.untracked.map((u) => `- **${r.site}** ${u.href} (on ${u.page})`));
  if (untracked.length) lines.push("", "### Paid links whose click sent no tracking request", "", ...untracked.slice(0, 60));
  const go = results.flatMap((r) => r.goUnresolved.map((g) => `- **${r.site}** ${g.href}: ${g.why}`));
  if (go.length) lines.push("", "### Our redirects that did not reach a store", "", ...go.slice(0, 40));
  if (merged.length) lines.push("", "### Merged sites not redirecting", "", ...merged.map((m) => `- ${m}`));
  const v = results.filter((r) => Object.keys(r.vanity).length).map((r) => `- **${r.site}** ${Object.entries(r.vanity).map(([c, d]) => `${c} → ${d.slice(0, 140)}`).join("; ")}`);
  if (v.length) lines.push("", "### Impact vanity links and where they land", "", ...v);
  lines.push("", "Events seen on click: " + results.map((r) => `${r.site} ${JSON.stringify(r.clicks.events)}`).join("; "));
  return lines.join("\n");
}

async function main() {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const results: SiteResult[] = new Array(SITES.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, SITES.length) }, async () => {
      while (next < SITES.length) {
        const i = next++;
        const t0 = Date.now();
        const r = await auditSite(browser, SITES[i]!);
        results[i] = r;
        console.log(`${r.site}: ${r.error ?? "ok"}; ${r.pages.length} pages, ${r.unique} links, ${r.leaks.length + r.machine.leaks.length} leaks, clicks ${r.clicks.tracked}/${r.clicks.tested} (${Math.round((Date.now() - t0) / 1000)} s)`);
      }
    }),
  );
  await browser.close();
  const merged = ORIGINS.length ? [] : await mergedCheck();
  const md = summary(results, merged);
  console.log(`\n${md}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
  mkdirSync("tmp", { recursive: true });
  writeFileSync("tmp/affiliate-leaks.json", JSON.stringify({ checkedAt: new Date().toISOString(), family: FAMILY_HOSTS, merged, results }, null, 2));
  const leaks = results.reduce((n, r) => n + r.leaks.length + r.machine.leaks.length, 0);
  const unread = results.filter((r) => !r.pages.length).map((r) => r.site);
  if (leaks || merged.length || unread.length) {
    console.error(`FAILED: ${leaks} leaks, ${merged.length} merged sites not redirecting, unread: ${unread.join(", ") || "none"}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
