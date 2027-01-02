// Every visitor sees the ads on every page: signed in, Premium, account, watches, collection, giveaway (owner, 2026-12-02).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { adBlockAllowed, SALES_ROUTES } from "../src/lib/ad-routes";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");

test("account, Premium, sign-in, collection, watches and giveaway pages carry the banners", () => {
  assert.deepEqual([...SALES_ROUTES], []);
  for (const p of ["/premium", "/premium/welcome", "/account", "/login", "/dashboard", "/profile", "/portfolio", "/collection", "/watching", "/watches", "/giveaway", "/sealed"]) {
    assert.equal(adBlockAllowed(p), true, `${p} allows the ad block`);
  }
  // The strip under the title, on the pages where a member looks at cards (owner, 2027-01-02).
  for (const p of ["dashboard", "profile", "portfolio", "watching", "giveaway"]) assert.match(read(`src/app/${p}/page.tsx`), /<InlineAds at="top"/, p);
});

test("no ad component asks who the visitor is, and nothing gates the layout's ads by route", () => {
  assert.equal(existsSync(new URL("../src/components/AdRouteGate.tsx", import.meta.url)), false);
  const layout = read("src/app/layout.tsx");
  assert.doesNotMatch(layout, /AdRouteGate/);
  assert.match(layout, /<PhoneDockAds \/>/);
  for (const f of ["GutterAds", "PhoneDockAds", "AdDock", "TcgSalePopup"]) {
    assert.doesNotMatch(read(`src/components/${f}.tsx`), /usePremium|isMember|isPremium|useSession|getCurrentUser|adFreePath/, `${f} does not depend on the visitor`);
  }
});
