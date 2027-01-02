// The three app icons are the websites' own logos (owner, 2 Jan 2027): node scanner-ios/scripts/icons.mjs
// logos/ holds copies: rift = public/brand/r-mark.svg, mtg = mtgcompare public/logo.svg, dex = apps/dexcompare-sealed/public/logo.svg.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright");
const logo = (name) => readFileSync(new URL(`logos/${name}.svg`, import.meta.url), "utf8").replace(/<svg[^>]*>|<\/svg>/g, "");

// Riftbound: the green swirl R on the site's night tile.
const rift = `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14283c"/><stop offset="1" stop-color="#0a1220"/></linearGradient></defs>
  <rect width="1024" height="1024" fill="url(#bg)"/><svg x="162" y="162" width="700" height="700" viewBox="9 8 340 336" fill="#36d483">${logo("rift")}</svg>`;

// Magic: the ember fan, its tile run out to the edges because Apple rounds the corners itself.
const mtg = `<svg width="1024" height="1024" viewBox="0 0 64 64">${logo("mtg").replaceAll('rx="14"', "")}</svg>`;

// Pokémon: a trading card with the site's ball small inside it, never the ball alone (owner, 2 Jan 2027: "make it more subtle").
const dex = `<defs><radialGradient id="bg" cy="0.4" r="0.8"><stop offset="0" stop-color="#f0532a"/><stop offset="1" stop-color="#9c1c08"/></radialGradient>
    <linearGradient id="art" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe59a"/><stop offset="0.5" stop-color="#ffc42e"/><stop offset="1" stop-color="#f79a1e"/></linearGradient>
    <filter id="drop" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="22"/></filter></defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <g transform="rotate(8 512 512)"><rect x="232" y="146" width="560" height="784" rx="52" fill="#2a0703" opacity=".55" filter="url(#drop)"/>
    <rect x="232" y="120" width="560" height="784" rx="52" fill="#fbfbfd"/><rect x="276" y="164" width="472" height="470" rx="26" fill="url(#art)"/>
    <path d="M276 470L582 164H690L276 578z" fill="#fff" opacity=".28"/>
    <svg x="384" y="271" width="256" height="256" viewBox="0 0 64 64">${logo("dex")}</svg>
    <rect x="276" y="682" width="330" height="44" rx="22" fill="#1b1720"/><rect x="276" y="756" width="472" height="26" rx="13" fill="#d5d7de"/><rect x="276" y="808" width="300" height="26" rx="13" fill="#d5d7de"/></g>`;

const icons = { rift, dex, mtg };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
for (const [site, art] of Object.entries(icons)) {
  await page.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" style="display:block">${art}</svg>`);
  const set = new URL(`../App/Sites/${site}/Assets.xcassets/`, import.meta.url).pathname;
  mkdirSync(set + "AppIcon.appiconset", { recursive: true });
  await page.screenshot({ path: set + "AppIcon.appiconset/icon.png" });
  const info = { author: "xcode", version: 1 };
  writeFileSync(set + "Contents.json", JSON.stringify({ info }));
  writeFileSync(set + "AppIcon.appiconset/Contents.json", JSON.stringify({ images: [{ filename: "icon.png", idiom: "universal", platform: "ios", size: "1024x1024" }], info }));
}
await browser.close();
