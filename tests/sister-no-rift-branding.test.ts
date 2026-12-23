import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildConfirmEmail, senderOf, serviceUrl } from "../src/lib/sister-alerts/email";
import { SISTER_ALERT_SITES } from "../src/lib/sister-alerts/sites";

// Owner, 2026-11-19: the RiftCompare name or logo never appears in another site's sign-up, sign-in or alert flow, and the
// visitor is never sent to another site's address.

test("no sister's mail footer names RiftCompare", () => {
  for (const site of SISTER_ALERT_SITES) {
    assert.equal(senderOf(site), "our shared alert service", site.key);
    const mail = buildConfirmEmail(site.key, "tok", 5000, "US");
    assert.doesNotMatch(mail.html.replace(/https?:\/\/[^"'\s<]+/g, ""), /riftcompare/i, site.key);
    assert.doesNotMatch(mail.subject, /riftcompare/i, site.key);
  }
});

test("the confirm and manage pages carry no RiftCompare footer", () => {
  assert.doesNotMatch(fs.readFileSync("src/lib/sister-alerts/pages.ts", "utf8"), /RiftCompare|run by riftcompare/);
});

test("mail links stay on the service until a site's rewrite is listed", () => {
  const site = { key: "figure", url: "https://figurecompare.com" } as const;
  assert.match(serviceUrl("manage", "t", site), /^https:\/\/[^/]+\/api\/sister-alerts\/manage\?t=t$/);
});

test("a listed site's mail links use its own address (rewrites checked live 2026-11-21)", () => {
  const site = { key: "scent", url: "https://scentcompare.app" } as const;
  assert.equal(serviceUrl("manage", "t t", site), "https://scentcompare.app/account-service/alerts/manage?t=t%20t");
  for (const s of SISTER_ALERT_SITES) {
    if (["bandai", "figure"].includes(s.key)) continue;
    assert.ok(serviceUrl("confirm", "t", s).startsWith(`${s.url}/account-service/alerts/confirm`), s.key);
  }
});

test("the unsubscribe redirect is relative, so a sister's rewrite keeps the visitor on its address", () => {
  const src = fs.readFileSync("src/app/api/sister-alerts/unsubscribe/route.ts", "utf8");
  assert.match(src, /Location: `manage\?t=/);
  assert.doesNotMatch(src, /u\.origin/);
});

test("every button and link on the alert pages works at a sister's own address, not only at ours", () => {
  // "Yes, send it weekly" on the page after a confirmed alert posted to "/api/sister-alerts/manage", which only this service has: at
  // mtgcompare.app/account-service/alerts/confirm it led to that site's 404 page (21 Nov to 23 Dec 2026).
  const read = (f: string) => fs.readFileSync(f, "utf8");
  const pages = ["confirm", "manage", "unsubscribe"].map((r) => `src/app/api/sister-alerts/${r}/route.ts`);
  for (const f of [...pages, "src/lib/sister-alerts/pages.ts", "src/lib/watch-starter-pages.ts"]) assert.doesNotMatch(read(f), /(?:action|href)=\\?["']\//, f);
  const action = /<form method="post" action="([^"]+)">/.exec(read(pages[0]))?.[1];
  assert.ok(action, "the weekly offer's form");
  assert.equal(new URL(action, "https://mtgcompare.app/account-service/alerts/confirm?t=x").href, "https://mtgcompare.app/account-service/alerts/manage");
  assert.equal(new URL(action, "https://riftcompare.com/api/sister-alerts/confirm?t=x").href, "https://riftcompare.com/api/sister-alerts/manage");
});
