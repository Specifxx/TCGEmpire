// The card scanner's page (owner, 2027-01-02: "can we have a page for our card scanners on each website and make it cool and scroll animations").
// It never offers a download before the app is out, and says what the app does in the app's own words. DECISIONS.md, 2027-01-02.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { SCANNER } from "../src/components/scanner/scanner-site";

const read = (f: string) => readFileSync(f, "utf8");
const page = read("src/components/scanner/ScannerPage.tsx");
const css = read("src/components/scanner/scanner.css");

test("until Apple has it live the page says so, and the badge stays the shared one", () => {
  assert.match(page, /const live = !!appStoreUrl\(\)/);
  assert.match(page, /\{!live && \(\s*<p className="cs-soon">/);
  assert.match(page, /It is not in the App Store yet/);
  assert.doesNotMatch(page, /apps\.apple\.com/);
});

test("every screen it shows is there, and the trademark line is on the page", () => {
  for (const s of [...SCANNER.steps.map((x) => x.screen), "card"]) assert.ok(existsSync(`public/img/scanner/${s}.webp`), s);
  for (const c of SCANNER.cards) if (c.img.startsWith("/")) assert.ok(existsSync(`public${c.img}`), c.img);
  assert.equal(SCANNER.cards.length % 2, 0);
  assert.match(SCANNER.credit, /Legal Jibber Jabber/);
});

test("only opacity, transform and a drawn tick move, and nothing outside reduced motion's check", () => {
  const motion = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.doesNotMatch(css.slice(0, motion), /animation|transition: (?!transform)/);
  assert.doesNotMatch(css, /filter:|infinite/);
});

test("the page is in the sitemap and the menu, with the ads strip after its title", () => {
  assert.match(read("src/lib/sitemap-sections.ts"), /\/card-scanner/);
  assert.match(read("src/components/nav-groups.ts"), /href: "\/card-scanner"/);
  assert.match(read("src/app/card-scanner/page.tsx"), /ads=\{<(TitleAds|InlineAds at="top")/);
});
