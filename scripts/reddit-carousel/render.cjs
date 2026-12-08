// Render slide-N.html files in a folder to 1080x1350 PNGs (2x).
// Usage: node scripts/reddit-carousel/render.cjs <dir>
const { chromium } = require("playwright");
const { readdirSync } = require("node:fs");
const { join } = require("node:path");

(async () => {
  const dir = process.argv[2];
  const files = readdirSync(dir)
    .filter((f) => /^slide-\d+\.html$/.test(f))
    .sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]));
  const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 });
  for (const f of files) {
    await page.goto("file://" + join(dir, f), { waitUntil: "load" });
    const out = join(dir, f.replace(".html", ".png"));
    await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1080, height: 1350 } });
    console.log(out);
  }
  await browser.close();
})();
