// Live overlay audit: what floats over the page on each site, phone + desktop, pages 1-4.
import { chromium } from "playwright";
const SITES = (process.env.SITES || "").split(",").filter(Boolean);
const WAIT = Number(process.env.WAIT_MS || 12000);
const devices = [
  { name: "phone", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1" },
  { name: "desktop", viewport: { width: 1440, height: 900 },
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" },
];
const SCAN = () => {
  const vw = innerWidth, vh = innerHeight, out = [];
  for (const el of document.querySelectorAll("body *")) {
    const cs = getComputedStyle(el);
    if (cs.position !== "fixed" && cs.position !== "sticky") continue;
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.05) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) continue;
    if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
    // skip nested fixed inside fixed
    let p = el.parentElement, nested = false;
    while (p && p !== document.body) { const pp = getComputedStyle(p).position; if (pp === "fixed" || pp === "sticky") { nested = true; break; } p = p.parentElement; }
    if (nested) continue;
    const area = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
    const id = el.id ? "#" + el.id : "";
    const cls = (typeof el.className === "string" ? el.className : "").split(/\s+/).slice(0, 4).join(".");
    out.push({ pos: cs.position, tag: el.tagName.toLowerCase() + id + (cls ? "." + cls : ""),
      box: `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`,
      pct: Math.round((area / (vw * vh)) * 100), z: cs.zIndex,
      text: (el.innerText || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 110) });
  }
  const modal = [...document.querySelectorAll('dialog[open],[aria-modal="true"],[role="dialog"]')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 20; }).map(e => (e.getAttribute("aria-label") || e.innerText || "").replace(/\s+/g, " ").slice(0, 100));
  const lock = getComputedStyle(document.body).overflow === "hidden" || getComputedStyle(document.documentElement).overflow === "hidden";
  const media = [...document.querySelectorAll("video,audio")].filter(m => !m.paused).length;
  return { out, modal, lock, media };
};
async function pickLink(page, origin) {
  return page.evaluate((origin) => {
    const bad = /(premium|account|login|sign|admin|api|cart|privacy|terms|about|contact|advertise|#)/i;
    const links = [...document.querySelectorAll("main a[href], a[href]")].map(a => a.href).filter(h => h.startsWith(origin) && !bad.test(h) && h !== origin + "/" && h !== location.href);
    const prod = links.find(h => /\/(p|product|sealed|card|set|sets|figure|camera|lens)\//.test(h));
    return prod || links[Math.floor(links.length / 3)] || null;
  }, origin);
}
for (const site of SITES) {
  for (const d of devices) {
    const browser = await chromium.launch();
    const ctx = await browser.newContext({ viewport: d.viewport, isMobile: d.isMobile, hasTouch: d.hasTouch, userAgent: d.userAgent, locale: "en-US", timezoneId: "America/New_York" });
    const page = await ctx.newPage();
    const origin = new URL(site).origin;
    let url = site;
    for (let n = 1; n <= 4; n++) {
      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
        await page.waitForTimeout(2500);
        await page.mouse.wheel(0, 1400); await page.waitForTimeout(1500);
        await page.mouse.wheel(0, 1400); await page.waitForTimeout(WAIT);
        const s = await page.evaluate(SCAN);
        console.log(`\n### ${origin} ${d.name} page${n} ${page.url()}`);
        console.log(`modal=${JSON.stringify(s.modal)} scrollLock=${s.lock} playingMedia=${s.media}`);
        for (const o of s.out) console.log(`  ${o.pos.padEnd(6)} ${String(o.pct).padStart(3)}% z${o.z} ${o.box} ${o.tag} :: ${o.text}`);
        const next = await pickLink(page, origin);
        if (!next) break;
        url = next;
      } catch (e) { console.log(`\n### ${origin} ${d.name} page${n} ERROR ${String(e).slice(0, 160)}`); break; }
    }
    await browser.close();
  }
}
