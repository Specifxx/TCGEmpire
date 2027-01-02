// Draws the three app icons (our own drawings, no publisher's art): node scanner-ios/scripts/icons.mjs
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright");
const star = (x, y, R, k = 0.16) => { const r = R * k; return `M${x} ${y - R}Q${x + r} ${y - r} ${x + R} ${y}Q${x + r} ${y + r} ${x} ${y + R}Q${x - r} ${y + r} ${x - R} ${y}Q${x - r} ${y - r} ${x} ${y - R}z`; };
const radial = (id, stops, at = "") => `<radialGradient id="${id}" ${at}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</radialGradient>`;
const linear = (id, stops, at = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${at}>${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const blur = (id, n) => `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${n}"/></filter>`;

// Magic: a spell going off in a card, throwing up five cut crystals, one for each colour of the game.
const crystals = [[-62, 400, "#ff8f73", "#b3200f", "#4a0705"], [-31, 500, "#86d98c", "#14713a", "#04291a"], [0, 570, "#fffaf0", "#e2bf72", "#7a4f16"], [31, 500, "#8fcbff", "#1553b0", "#061c4d"], [62, 400, "#8b7fa6", "#2b2140", "#08040f"]];
const crystal = ([r, h, l, m, d]) => { const t = 690 - h, w = 54; return `<g transform="rotate(${r} 512 720)">
  <path d="M512 ${t}L${512 + w} ${t + 150}L${512 + w - 16} 720H${512 - w + 16}L${512 - w} ${t + 150}z" fill="${m}" filter="url(#soft)" opacity=".55"/>
  <path d="M500 ${t}L${512 - w} ${t + 128}L${512 - w + 16} 720H486L478 ${t + 170}z" fill="${l}"/><path d="M500 ${t}L478 ${t + 170}L486 720H530L538 ${t + 190}z" fill="${m}"/>
  <path d="M500 ${t}L538 ${t + 190}L530 720H${512 + w - 16}L${512 + w} ${t + 150}z" fill="${d}"/>
  <path d="M500 ${t}L478 ${t + 170}L486 720" fill="none" stroke="#fff" stroke-width="4" opacity=".65"/><path d="M${512 - w} ${t + 128}L478 ${t + 170}L538 ${t + 190}L${512 + w} ${t + 150}" fill="none" stroke="${l}" stroke-width="3" opacity=".6"/></g>`; };
const corner = (x, y, sx, sy) => `<path transform="translate(${x} ${y}) scale(${sx} ${sy})" d="M0 0H92L70 22H44L22 44V70L0 92z" fill="url(#gold)"/>`;
const mtg = `<defs>${radial("bg", [[0, "#4b2a86"], [0.45, "#1d0f42"], [1, "#07030f"]], 'cy="0.6" r="0.72"')}${linear("face", [[0, "#1d0f3c"], [1, "#05020c"]])}${linear("gold", [[0, "#f6dc9a"], [0.45, "#a9782f"], [0.7, "#e3bd6a"], [1, "#55340f"]], 'x1="0" y1="0" x2="1" y2="1"')}
  ${radial("spark", [[0, "#ffffff"], [0.25, "#ffe2a6", 0.9], [0.6, "#a45cf0", 0.35], [1, "#6d28d9", 0]])}${blur("soft", 24)}${blur("drop", 22)}</defs>
  <rect width="1024" height="1024" fill="url(#bg)"/><circle cx="512" cy="640" r="470" fill="url(#spark)" opacity=".5"/>
  ${[0, 4, 1, 3, 2].map((i) => crystal(crystals[i])).join("")}
  <rect x="330" y="490" width="364" height="470" rx="30" fill="#000" opacity=".85" filter="url(#drop)"/><rect x="330" y="478" width="364" height="470" rx="30" fill="url(#gold)"/><rect x="350" y="498" width="324" height="430" rx="16" fill="#08040f"/><rect x="362" y="510" width="300" height="406" rx="10" fill="url(#face)"/>
  ${corner(350, 498, 1, 1)}${corner(674, 498, -1, 1)}${corner(350, 928, 1, -1)}${corner(674, 928, -1, -1)}
  <circle cx="512" cy="713" r="118" fill="none" stroke="url(#gold)" stroke-width="7"/><circle cx="512" cy="713" r="92" fill="none" stroke="#e3bd6a" stroke-width="2.5" opacity=".7"/>
  ${[...Array(5)].map((_, i) => `<path transform="rotate(${i * 72} 512 713)" d="M512 575L524 595L512 615L500 595z" fill="${crystals[[2, 3, 4, 0, 1][i]][2]}" stroke="#f6dc9a" stroke-width="3"/>`).join("")}
  <circle cx="512" cy="713" r="190" fill="url(#spark)"/><path d="M512 560L522 703L600 713L522 723L512 866L502 723L424 713L502 703z" fill="#fff"/>`;

// Riftbound: a champion's blade driven through a card, and the rift it opens.
const rift = `<defs>${radial("bg", [[0, "#12806f"], [0.5, "#0a3348"], [1, "#050d20"]], 'cy="0.5" r="0.75"')}${linear("gold", [[0, "#fff0b8"], [0.5, "#d9a441"], [1, "#8a5a17"]])}${linear("stone", [[0, "#17425a"], [1, "#071a2c"]])}
  ${linear("rift", [[0, "#eafff6"], [0.5, "#4ff0b4"], [1, "#12b7c9"]])}${linear("steelL", [[0, "#ffffff"], [1, "#b9d3de"]])}${linear("steelR", [[0, "#9fbccb"], [1, "#557689"]])}${blur("soft", 30)}${blur("drop", 18)}</defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <g transform="rotate(-9 512 512)"><rect x="262" y="170" width="500" height="690" rx="54" fill="#01060f" opacity=".7" filter="url(#drop)"/><rect x="262" y="158" width="500" height="690" rx="54" fill="url(#gold)"/><rect x="292" y="188" width="440" height="630" rx="32" fill="url(#stone)"/></g>
  <path id="r" d="M700 40L560 300L650 360L430 560L540 640L300 990L600 690L500 610L760 390L650 320z" fill="#4ff0b4" filter="url(#soft)"/>
  <path d="M700 40L560 300L650 360L430 560L540 640L300 990L600 690L500 610L760 390L650 320z" fill="url(#rift)"/>
  <g transform="rotate(38 512 512)"><g transform="translate(0 14)" fill="#01060f" opacity=".6" filter="url(#drop)"><path d="M512 950L446 850V330H578V850z"/><rect x="330" y="286" width="364" height="64" rx="32"/></g>
    <path d="M512 950L446 850V330H512z" fill="url(#steelL)"/><path d="M512 950L578 850V330H512z" fill="url(#steelR)"/>
    <path d="M318 262Q512 330 706 262L690 350Q512 384 334 350z" fill="url(#gold)"/><rect x="478" y="128" width="68" height="170" rx="20" fill="#5b2f1c"/><path d="M478 170h68M478 212h68M478 254h68" stroke="#d9a441" stroke-width="12"/>
    <circle cx="512" cy="104" r="50" fill="url(#gold)"/><path d="M512 256L556 312L512 368L468 312z" fill="#eafff6"/><path d="M512 272L542 312L512 352L482 312z" fill="#19c99a"/></g>`;

// Pokémon: a dragon of our own, all facets, breaking out of its card. Left half drawn, right half mirrored in shade.
const half = (k) => `<path d="M512 330L430 352L372 300L300 96L268 300L330 452L240 430L286 520L214 540L318 628L372 720L424 800L460 894L512 930z" fill="${k.base}"/>
  <path d="M372 300L300 96L268 300L330 452L392 388z" fill="${k.horn}"/><path d="M300 96L268 300L330 452L318 300z" fill="${k.hornD}"/>
  <path d="M330 452L240 430L286 520L214 540L318 628L352 560z" fill="${k.fin}"/>
  <path d="M512 330L430 352L392 388L448 470L512 430z" fill="${k.a}"/><path d="M392 388L330 452L352 560L430 540L448 470z" fill="${k.b}"/>
  <path d="M512 430L448 470L470 640L512 690z" fill="${k.c}"/><path d="M352 560L318 628L372 720L440 700L470 640L430 600z" fill="${k.a}"/>
  <path d="M470 640L440 700L424 800L470 830L512 800V690z" fill="${k.b}"/><path d="M424 800L460 894L512 930V800L470 830z" fill="${k.d}"/>
  <path d="M470 772L494 752L500 776L482 792z" fill="#05131c"/>
  <path d="M342 548L452 596L440 632L376 612z" fill="#05131c"/><path d="M364 568L446 602L436 624L384 606z" fill="url(#eye)"/><path d="M408 582L416 618L400 612z" fill="#05131c"/>`;
const dex = `<defs>${radial("bg", [[0, "#ffb13b"], [0.45, "#d8431c"], [1, "#4a0a12"]], 'cy="0.52" r="0.75"')}${linear("holo", [[0, "#8fe3ff"], [0.3, "#8f86e8"], [0.6, "#e58bc4"], [1, "#ffd98a"]], 'x1="0" y1="0" x2="1" y2="1"')}${linear("edge", [[0, "#ffffff"], [1, "#b9c2d0"]])}
  ${linear("eye", [[0, "#fff3a0"], [1, "#ff9a1f"]])}${blur("drop", 24)}</defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <g transform="rotate(7 512 512)"><rect x="232" y="118" width="560" height="784" rx="44" fill="#2a0408" opacity=".7" filter="url(#drop)"/><rect x="232" y="104" width="560" height="784" rx="44" fill="url(#edge)"/><rect x="262" y="134" width="500" height="724" rx="24" fill="url(#holo)"/>
    <path d="M262 420L762 180V300L262 560zM262 700L762 450V500L262 752z" fill="#fff" opacity=".3"/></g>
  <g transform="translate(0 16)" opacity=".6" filter="url(#drop)"><path d="M512 330L430 352L372 300L300 96L268 300L214 540L318 628L424 800L512 930L600 800L706 628L810 540L756 300L724 96L652 300L594 352z" fill="#05131c"/></g>
  ${half({ base: "#0e7f86", horn: "#fff0cf", hornD: "#d9ab62", fin: "#ff6a3c", a: "#4fe0cd", b: "#22a9a6", c: "#8ff5e2", d: "#0f6f7c" })}
  <g transform="translate(1024 0) scale(-1 1)">${half({ base: "#084e5c", horn: "#d9ab62", hornD: "#94652c", fin: "#b32c1a", a: "#1f9a9a", b: "#0f6f7c", c: "#3cc4b8", d: "#06414f" })}</g>
  <path d="M512 400L534 448L512 500L490 448z" fill="url(#eye)"/>`;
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
