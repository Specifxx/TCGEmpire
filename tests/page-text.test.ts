import { test } from "node:test";
import assert from "node:assert/strict";
import { pageText } from "../scripts/page-text";

const SITE_BAR = "<header>Site bar <nav>Menu</nav></header>";
const ANSWER = "Checked by TCG Prices on 28 Dec 2026: $119.99 at Shop is the cheapest in-stock price.";

test("a <header> inside <main> is the page's own heading block and is read", () => {
  const text = pageText(
    `<html><body>${SITE_BAR}<main class="x"><nav>Home / Sets</nav><header><h1>Booster Box</h1><p>${ANSWER}</p></header>` +
      `<aside>Related</aside><script>var a = "code"</script><p>Prices</p></main><footer>About us</footer></body></html>`,
  );
  assert.ok(text.includes("Booster Box"));
  assert.ok(text.includes(ANSWER));
  assert.ok(text.includes("Prices"));
  for (const out of ["Site bar", "Menu", "Home / Sets", "Related", "code", "About us"]) assert.ok(!text.includes(out), out);
});

test("without <main> a <header> is the site's bar and is left out", () => {
  const text = pageText(`<html><body>${SITE_BAR}<h1>Booster Box</h1><p>${ANSWER}</p><footer>About us</footer></body></html>`);
  assert.ok(text.includes("Booster Box") && text.includes(ANSWER));
  assert.ok(!text.includes("Site bar") && !text.includes("About us"));
});
