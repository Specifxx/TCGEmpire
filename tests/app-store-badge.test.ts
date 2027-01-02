import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { APP_STORE_ID, appStoreUrl } from "../src/lib/app-store";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("App Store badge: nothing shows before the app is live, and a real number makes Apple's own link", () => {
  assert.equal(appStoreUrl(""), null);
  assert.equal(appStoreUrl("id123"), null);
  assert.equal(appStoreUrl("6739222650"), "https://apps.apple.com/app/id6739222650");
  assert.ok(APP_STORE_ID === "" || appStoreUrl(), "APP_STORE_ID is empty or the app's number");
});

test("App Store badge: Apple's own artwork, at Apple's size, credited, one on a page", () => {
  assert.match(read("public/app-store-badge.svg"), /Download_on_the_App_Store_Badge/);
  const src = read("src/components/AppStoreBadge.tsx");
  assert.match(src, /h-12 w-36/); // 48px tall: Apple asks for 40 or more
  assert.match(src, /APPLE_CREDIT/);
  assert.match(src, /data-app-badge="hero"/);
});
