// Draws the three app icons (our own drawings, no publisher's art): node scanner-ios/scripts/icons.mjs
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const brackets = (c, a = 150, b = 874, l = 150, w = 44) =>
  `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="M${a} ${a + l}V${a}H${a + l} M${b - l} ${a}H${b}V${a + l} M${b} ${b - l}V${b}H${b - l} M${a + l} ${b}H${a}V${b - l}"/>`;
const card = (x, y, w, h, fill, r = 0, rad = 36) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rad}" fill="${fill}" transform="rotate(${r} ${x + w / 2} ${y + h / 2})"/>`;
const icons = {
  // A card split by a rift.
  rift: `<rect width="1024" height="1024" fill="#0b1730"/>${brackets("#36d182")}
    <g transform="rotate(-6 512 512)"><path fill="#eef5f2" d="M352 268h212l-64 150 66 74-96 264H352a36 36 0 0 1-36-36V304a36 36 0 0 1 36-36z"/><path fill="#36d182" d="M622 268h50a36 36 0 0 1 36 36v416a36 36 0 0 1-36 36H530l96-280-66-74z"/></g>`,
  // A binder page with one pocket lit.
  dex: `<rect width="1024" height="1024" fill="#d2300a"/>${[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => card(212 + c * 210, 130 + r * 262, 180, 240, r === 1 && c === 1 ? "#ffffff" : "#ef6a45", 0, 24))).join("")}
    <g transform="translate(512 512) scale(.36 .44) translate(-512 -512)">${brackets("#2a1510", 150, 874, 190, 74)}</g>`,
  // A hand of cards, the front one being scanned.
  mtg: `<rect width="1024" height="1024" fill="#1a1030"/><g transform="translate(0 40)">${[[-32, "#4b2a86"], [-16, "#6b3fc0"], [0, "#9a63ea"], [16, "#c9a6ff"], [32, "#f4edff"]].map(([r, f]) => `<rect x="372" y="200" width="280" height="392" rx="34" fill="${f}" stroke="#1a1030" stroke-width="14" transform="rotate(${r} 512 900)"/>`).join("")}</g>
    <path d="M150 770H874" stroke="#ffcf5a" stroke-width="40" stroke-linecap="round"/>`,
};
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
