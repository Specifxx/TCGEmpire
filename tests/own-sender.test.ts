import test from "node:test";
import assert from "node:assert/strict";
import { sendSisterMail } from "../src/lib/sister-alerts/send";
import { OWN_SENDER_DOMAINS, fromFor } from "../src/lib/sister-alerts/email";
import { sisterSite } from "../src/lib/sister-alerts/sites";

test("every own sender domain is that site's own host", () => {
  for (const [key, domain] of Object.entries(OWN_SENDER_DOMAINS)) assert.equal(new URL(sisterSite(key)!.url).hostname.replace(/^www\./, ""), domain, key);
});

test("a site's own address that is refused is retried once from the shared one; a timeout is not", async () => {
  const real = globalThis.fetch;
  const had = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = "test";
  const froms: string[] = [];
  try {
    globalThis.fetch = (async (_u: string, init: any) => {
      const from = JSON.parse(init.body).from as string;
      froms.push(from);
      return from.includes("mtgcompare.app") ? new Response("domain is not verified", { status: 403 }) : new Response("{}", { status: 200 });
    }) as any;
    const env = { EMAIL_FROM: "RiftCompare <noreply@riftcompare.com>" };
    const extras = { text: "t", from: fromFor(sisterSite("mtg")!, env) };
    assert.equal(await sendSisterMail("mtg", "a@b.co", "s", "h", extras, env), true);
    assert.deepEqual(froms, ["MTG Compare alerts <alerts@mtgcompare.app>", "MTG Compare alerts <noreply@riftcompare.com>"]);
    froms.length = 0;
    globalThis.fetch = (async () => { froms.push("x"); throw new Error("timeout"); }) as any;
    assert.equal(await sendSisterMail("mtg", "a@b.co", "s", "h", extras, env), false);
    assert.equal(froms.length, 1);
  } finally {
    globalThis.fetch = real;
    if (had === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = had;
  }
});
