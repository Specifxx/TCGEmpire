// One-off full crawl for the 22 Dec SEO audit. Reads every sitemap URL (capped) and every internal link target.
import { writeFileSync, mkdirSync } from "node:fs";
const origin = process.env.SITE, CAP = Number(process.env.CAP ?? 900), LCAP = Number(process.env.LCAP ?? 900);
const UA = "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const host = new URL(origin).host;
const dec = (s) => s?.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
async function get(u) {
  const t = Date.now();
  for (let i = 0; i < 2; i++) try {
    const r = await fetch(u, { redirect: "manual", headers: { "user-agent": UA, accept: "text/html,*/*" }, signal: AbortSignal.timeout(30000) });
    const body = await r.text();
    if (r.status >= 500 && !i) continue;
    return { s: r.status, loc: r.headers.get("location"), xr: r.headers.get("x-robots-tag"), cc: r.headers.get("x-vercel-cache"), body, ms: Date.now() - t };
  } catch (e) { if (i) return { s: 0, body: "", ms: Date.now() - t, err: String(e) }; }
}
async function pool(items, n, f) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await f(items[k], k); } })); }
const robots = await get(origin + "/robots.txt");
const maps = [...robots.body.matchAll(/^sitemap:\s*(\S+)/gim)].map((m) => m[1]);
const seenMap = new Set(), urls = new Map(), mapInfo = [];
async function map(u, d = 0) {
  if (seenMap.has(u) || d > 3) return; seenMap.add(u);
  const r = await get(u); const locs = [...r.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => dec(m[1]));
  mapInfo.push({ u, s: r.s, n: locs.length, lm: (r.body.match(/<lastmod>/g) ?? []).length });
  if (/<sitemapindex/.test(r.body)) for (const l of locs) await map(l, d + 1);
  else for (const m of r.body.matchAll(/<url>([\s\S]*?)<\/url>/g)) urls.set(dec(m[1].match(/<loc>\s*([^<\s]+)/)[1]), m[1].match(/<lastmod>([^<]+)/)?.[1] ?? null);
}
for (const m of maps.length ? maps : [origin + "/sitemap.xml"]) await map(m);
// even sample over path groups when over the cap
let list = [...urls.keys()];
if (list.length > CAP) {
  const g = {}; for (const u of list) { const p = new URL(u).pathname.split("/").filter(Boolean); const k = (/^[a-z]{2}$/.test(p[0] ?? "") ? "*/" + (p[1] ?? "") : p[0] ?? "") ; (g[k] ??= []).push(u); }
  const per = {}; let left = CAP; const ks = Object.keys(g).sort((a, b) => g[a].length - g[b].length);
  ks.forEach((k, i) => { per[k] = Math.min(g[k].length, Math.floor(left / (ks.length - i))); left -= per[k]; });
  list = ks.flatMap((k) => { const st = g[k].length / per[k]; return Array.from({ length: per[k] }, (_, i) => g[k][Math.floor(i * st)]); });
}
const pages = [], links = new Map();
function parse(u, r) {
  const h = r.body, a = (re) => dec(h.match(re)?.[1]);
  const meta = (n) => { const t = h.match(new RegExp(`<meta[^>]+(?:name|property)="${n}"[^>]*>`, "i"))?.[0]; return dec(t?.match(/content="([^"]*)"/i)?.[1]); };
  const canon = dec(h.match(/<link[^>]+rel="canonical"[^>]*>/i)?.[0].match(/href="([^"]+)"/)?.[1]);
  const main = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<template[\s\S]*?<\/template>/g, " ");
  const mt = (main.match(/<main[\s\S]*<\/main>/)?.[0] ?? main).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const ld = [], lderr = [];
  for (const m of h.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) { try { const j = JSON.parse(m[1]); ld.push(...(Array.isArray(j) ? j : j["@graph"] ?? [j])); } catch (e) { lderr.push(String(e).slice(0, 80)); } }
  const prod = ld.filter((x) => [x["@type"]].flat().includes("Product")).map((p) => { const o = [p.offers].flat()[0]; return { img: !!p.image, brand: !!p.brand, offers: o?.["@type"], price: o?.lowPrice ?? o?.price, cur: o?.priceCurrency, n: o?.offerCount, av: !!o?.availability }; });
  const hl = [...h.matchAll(/<link[^>]+hreflang="([^"]+)"[^>]*>/gi)].map((m) => [m[1], dec(m[0].match(/href="([^"]+)"/i)?.[1])]);
  const out = new Set();
  for (const m of main.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
    const href = dec(m[1].match(/href="([^"]*)"/)?.[1]); if (!href || /^(#|mailto:|tel:|javascript:)/.test(href)) continue;
    let x; try { x = new URL(href, u); } catch { continue; } if (x.host !== host) continue; x.hash = "";
    const nf = /rel="[^"]*nofollow/.test(m[1]); const k = x.href; const e = links.get(k) ?? { n: 0, f: 0, from: [] };
    if (!out.has(k)) { e.n++; if (!nf) e.f++; if (e.from.length < 3) e.from.push(u); } out.add(k); links.set(k, e);
  }
  const imgs = [...main.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  return { u, s: r.s, loc: r.loc, ms: r.ms, cc: r.cc, kb: Math.round(h.length / 1024), xr: r.xr, rob: meta("robots"), t: a(/<title[^>]*>([^<]*)<\/title>/), d: meta("description"), canon, ogi: meta("og:image"), ogu: meta("og:url"),
    h1: [...main.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => dec(m[1].replace(/<[^>]+>/g, "").trim())), h2: [...main.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => dec(m[1].replace(/<[^>]+>/g, "").trim())).slice(0, 14),
    txt: mt.length, lead: mt.slice(0, 500), types: [...new Set(ld.flatMap((x) => x["@type"]))], lderr, prod, hl: hl.length, hlSelf: hl.some((x) => x[1] === canon), hls: hl, noalt: imgs.filter((x) => !/\balt=/.test(x)).length, imgs: imgs.length, nodim: imgs.filter((x) => !/\bwidth=/.test(x)).length, lang: a(/<html[^>]+lang="([^"]+)"/), lm: urls.get(u), out: out.size };
}
const done = new Set();
await pool(list, 5, async (u) => { done.add(u); const r = await get(u); pages.push(parse(u, r)); });
const bad = [], extra = [];
const rest = [...links.keys()].filter((u) => !done.has(u) && !urls.has(u)).sort((a, b) => links.get(b).f - links.get(a).f).slice(0, LCAP);
await pool(rest, 5, async (u) => { const r = await get(u); const e = links.get(u); const x = { u, s: r.s, loc: r.loc, n: e.n, f: e.f, from: e.from };
  if (r.s !== 200) bad.push(x); else { const h = r.body; const rob = h.match(/<meta[^>]+name="robots"[^>]*content="([^"]*)"/)?.[1]; const c = dec(h.match(/<link[^>]+rel="canonical"[^>]*>/i)?.[0].match(/href="([^"]+)"/)?.[1]); extra.push({ ...x, rob, canon: c, t: dec(h.match(/<title[^>]*>([^<]*)/)?.[1]), xr: r.xr }); } });
const inbound = Object.fromEntries(pages.map((p) => [p.u, links.get(p.u)?.f ?? 0]));
for (const p of ["/llms.txt", "/llms-full.txt", "/this-page-does-not-exist-xyz", "/prices.json", "/.well-known/security.txt", "/favicon.ico", "/feed.xml", "/rss.xml"]) { const r = await get(origin + p); extra.push({ probe: p, s: r.s, len: r.body.length, loc: r.loc }); }
mkdirSync("out", { recursive: true });
writeFileSync(`out/${host}.json`, JSON.stringify({ origin, robots: robots.body, mapInfo, total: urls.size, pages, bad, extra, inbound, linkTargets: links.size, checked: rest.length }));
console.log(host, urls.size, pages.length, bad.length);
