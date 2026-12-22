// The home page's link picture (src/app/opengraph-image.jpg): two photos of the LIVE site, then home.html drawn around them.
// Run by .github/workflows/og-shots.yml on a normal runner: the sandbox this is designed in cannot open https pages in a browser.
const { chromium } = require("playwright");
const { join } = require("node:path");

const SITE = "https://riftcompare.com";
// `to` is the line of the page to scroll to, `above` the room kept over it (the site's own header sits there).
const PHOTOS = [
  // The newest released set's chase cards on a computer. Change the set here when the next one is out.
  { file: "desk.jpg", path: "/sets/radiance/gallery", width: 1280, height: 860, scale: 2, to: "Showing", above: 80, tap: ["Filters", "Showcase", "Filters"] },
  // One card's price comparison on a phone.
  { file: "phone.jpg", path: "/card/akali-rogue-assassin-ven-189s-166", width: 390, height: 844, scale: 3, phone: true, to: "Price comparison", above: 130, tap: [] },
];
// A season's decoration and the bars that float over the page.
const HIDE = "[data-offer-bar],[data-holiday-strip],[data-bottomnav-bar]";

(async () => {
  const browser = await chromium.launch();
  for (const p of PHOTOS) {
    const context = await browser.newContext({
      viewport: { width: p.width, height: p.height },
      deviceScaleFactor: p.scale,
      isMobile: !!p.phone,
      hasTouch: !!p.phone,
      colorScheme: "dark",
      locale: "en-US",
      timezoneId: "America/New_York",
    });
    const page = await context.newPage();
    const res = await page.goto(`${SITE}${p.path}?season=none`, { waitUntil: "load", timeout: 90000 });
    if (!res?.ok()) throw new Error(`${p.path} answered ${res?.status()}`);
    await page.waitForTimeout(3000);
    for (const name of p.tap) await page.click(`button:has-text('${name}')`, { timeout: 5000 });
    await page.evaluate(
      ({ hide, to, above }) => {
        document.documentElement.removeAttribute("data-season");
        document.querySelectorAll(hide).forEach((e) => e.remove());
        // The smallest element that holds the words.
        const [at] = [...document.querySelectorAll("h1,h2,h3,p,button,span,div")].filter((e) => e.textContent.includes(to)).sort((a, b) => a.textContent.length - b.textContent.length);
        if (!at) throw new Error(`"${to}" is not on the page`);
        window.scrollTo(0, at.getBoundingClientRect().top + window.scrollY - above);
      },
      { hide: HIDE, to: p.to, above: p.above },
    );
    await page.waitForTimeout(2500);
    await page.screenshot({ path: join(__dirname, p.file), type: "jpeg", quality: 92 });
    await context.close();
  }
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
  await page.goto(`file://${join(__dirname, "home.html")}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(__dirname, "../../src/app/opengraph-image.jpg"), type: "jpeg", quality: 80 });
  await browser.close();
})();
