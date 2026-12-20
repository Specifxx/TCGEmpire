// Read-only (20 Dec 2026, TCGplayer click drop): do real people's clicks still leave TAGGED? Fetches a few live pages per site,
// collects TCGplayer links (direct Impact links or our /go, /out hops) and asks each hop with several real-browser header
// profiles, without following redirects. A profile that comes back untagged is a false positive on a real person.
const SITES = ["https://dexcompare.io", "https://www.riftcompare.com", "https://www.mtgcompare.com", "https://www.opcompare.com", "https://tcgprices.app"];
const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const PROFILES = {
  chrome: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "accept-language": "en-US,en;q=0.9", "sec-fetch-mode": "navigate", "sec-fetch-site": "same-origin", "sec-fetch-dest": "document" },
  iosSafari: { "user-agent": IOS, "accept-language": "en-US", "sec-fetch-mode": "navigate", "sec-fetch-site": "same-origin" },
  oldIos15_noSecFetch_noLang: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1" },
  instagramInApp: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 357.0.0.0 (iPhone15,2; iOS 18_1; en_US)" },
  facebookInApp: { "user-agent": "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]", "sec-fetch-mode": "navigate", "sec-fetch-site": "cross-site" },
  discordLinkPaste: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "accept-language": "en-GB", "sec-fetch-mode": "navigate", "sec-fetch-site": "none" },
  cubotPhone: { "user-agent": "Mozilla/5.0 (Linux; Android 13; CUBOT KINGKONG 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36", "accept-language": "en-US" },
};
const tagged = (loc) => /partner\.tcgplayer\.com\/c\/\d+|irclickid=|irgwc=1/.test(loc);
const isTcgp = (h) => /tcgplayer/i.test(h);
async function html(url) { const r = await fetch(url, { headers: PROFILES.chrome, redirect: "follow" }); const t = await r.text(); if (!r.ok) console.log(`  page ${url} -> ${r.status} ${r.url}`); return r.ok ? t : ""; }
for (const site of SITES) {
  console.log(`\n######## ${site}`);
  const home = await html(site).catch(() => "");
  const internal = [...new Set([...home.matchAll(/href="(\/[^"#?]*(?:product|sealed|card|set|booster|box)[^"#]*)"/g)].map((m) => m[1]))].slice(0, 6);
  const pages = [site + "/", ...internal.map((p) => site + p)];
  const links = new Map();
  for (const p of pages) {
    const h = p === site + "/" ? home : await html(p).catch(() => "");
    for (const m of h.matchAll(/href="([^"]+)"/g)) {
      const raw = m[1].replace(/&amp;/g, "&");
      const hop = /^\/(go|out|singles\/out)(\/|\?|$)/.test(raw);
      if (!hop && !/partner\.tcgplayer\.com|\/\/(www\.)?tcgplayer\.com/.test(raw)) continue;
      const kind = raw.startsWith("/") ? raw.split("?")[0] + "#" + (links.size) : new URL(raw).hostname;
      if (raw.startsWith("/") && [...links.keys()].filter((k) => k.includes("#")).length >= 4) continue;
      if (!links.has(kind)) links.set(kind, raw.startsWith("/") ? site + raw : raw);
    }
  }
  console.log(`pages read ${pages.length}; TCGplayer link kinds: ${[...links.keys()].join(", ") || "NONE"}`);
  for (const [kind, url] of links) {
    if (!url.startsWith(site)) { console.log(`  direct ${kind}: ${tagged(url) ? "TAGGED" : "UNTAGGED"} ${url.slice(0, 110)}`); continue; }
    for (const [name, headers] of Object.entries(PROFILES)) {
      const r = await fetch(url, { headers: { ...headers, referer: site + "/" }, redirect: "manual" }).catch((e) => ({ status: "ERR " + e.message, headers: new Headers() }));
      const loc = r.headers.get("location") ?? "";
      if (name === "chrome" && !isTcgp(loc)) { console.log(`  hop ${kind} not TCGplayer: ${r.status} ${loc.slice(0, 70)}`); break; }
      console.log(`  hop ${kind} [${name}] ${r.status} ${tagged(loc) ? "TAGGED" : "UNTAGGED"} ${loc.slice(0, 90)}`);
    }
  }
}
