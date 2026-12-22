import { test } from "node:test";
import assert from "node:assert/strict";
import { isPushEndpoint, publicPushConfig, vapidKeys } from "../src/lib/web-push/config";
import { buildMessage, type PushPayload, type SiteFeed } from "../src/lib/web-push/message";
import { runWebPush, webPushHasFailure } from "../src/lib/web-push/run";

// Web push for the sister sites (2026-12-21, DexCompare's MSRP and pre-order pages).

const feed = (over: Partial<SiteFeed> = {}): SiteFeed => ({ v: 1, site: "dex", generatedAt: "2026-12-22T00:00:00Z", msrp: [], preorders: [], ...over });
const box = { id: "etb", n: "Prismatic ETB", u: "/us/p/etb", p: 5499, m: 4999 };

test("only the push services' own hosts are accepted as endpoints", () => {
  assert.ok(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc"));
  assert.ok(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc"));
  assert.ok(isPushEndpoint("https://web.push.apple.com/abc"));
  assert.ok(isPushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=abc"));
  assert.ok(!isPushEndpoint("http://fcm.googleapis.com/x"));
  assert.ok(!isPushEndpoint("https://evil.example.com/fcm.googleapis.com"));
  assert.ok(!isPushEndpoint("https://fcm.googleapis.com.evil.com/x"));
  assert.ok(!isPushEndpoint("https://127.0.0.1/x"));
});

test("no keys, no push", () => {
  assert.equal(vapidKeys({}), null);
  assert.deepEqual(vapidKeys({ VAPID_PUBLIC_KEY: "a", VAPID_PRIVATE_KEY: "b" }), { publicKey: "a", privateKey: "b", subject: "https://riftcompare.com" });
});

test("the message follows the subscriber's topics and tags the link as push", () => {
  assert.equal(buildMessage("dex", ["preorders"], feed({ msrp: [box] })), null);
  const m = buildMessage("dex", ["msrp"], feed({ msrp: [box] }))!;
  assert.match(m.body, /\$54\.99/);
  assert.match(m.body, /MSRP \$49\.99/);
  assert.equal(m.url, "https://dexcompare.io/us/p/etb?utm_source=push&utm_medium=webpush&utm_campaign=push-msrp");
  const many = buildMessage("dex", ["msrp", "preorders"], feed({ msrp: [box, { ...box, id: "b2" }], preorders: [{ id: "S1", n: "Flowing Fists", u: "/us/preorders/flowing-fists", d: "2027-02-06" }] }))!;
  assert.match(many.url, /\/us\/in-stock-at-msrp\?utm_source=push/);
  assert.match(many.body, /New pre-orders: Flowing Fists/);
  const pre = buildMessage("dex", ["preorders"], feed({ preorders: [{ id: "S1", n: "Flowing Fists", u: "/us/preorders/flowing-fists", d: "2027-02-06" }] }))!;
  assert.match(pre.url, /utm_campaign=push-preorders/);
});

// A tiny in-memory db with the calls run.ts makes.
function fakeDb(subs: { id: string; endpoint: string; topics: string[]; lastSentAt: Date | null }[]) {
  const seen: { site: string; topic: string; item: string; missingRuns: number }[] = [];
  const deleted: string[] = [];
  const db = {
    webPushSubscription: {
      deleteMany: async () => ({ count: 0 }),
      findMany: async () => subs.map((s) => ({ ...s, p256dh: "k", auth: "a" })),
      update: async ({ where, data }: { where: { id: string }; data: { lastSentAt?: Date } }) => {
        const s = subs.find((x) => x.id === where.id)!;
        if (data.lastSentAt) s.lastSentAt = data.lastSentAt;
      },
      delete: async ({ where }: { where: { id: string } }) => void deleted.push(where.id),
    },
    webPushSeen: {
      findMany: async ({ where }: { where: { site: string; topic: string } }) => seen.filter((x) => x.site === where.site && x.topic === where.topic),
      createMany: async ({ data }: { data: { site: string; topic: string; item: string }[] }) => void data.forEach((d) => seen.push({ ...d, missingRuns: 0 })),
      updateMany: async ({ where, data }: { where: { topic: string; item: { in?: string[]; notIn?: string[] } }; data: { missingRuns: unknown } }) => {
        for (const x of seen.filter((y) => y.topic === where.topic)) {
          const hit = where.item.in ? where.item.in.includes(x.item) : !where.item.notIn!.includes(x.item);
          if (hit) x.missingRuns = typeof data.missingRuns === "number" ? data.missingRuns : x.missingRuns + 1;
        }
      },
      deleteMany: async ({ where }: { where: { topic: string } }) => {
        for (let i = seen.length - 1; i >= 0; i--) if (seen[i]!.topic === where.topic && seen[i]!.missingRuns >= 2) seen.splice(i, 1);
      },
    },
  };
  return { db: db as never, seen, deleted };
}

test("the first run seeds silently, a new item notifies once, the daily cap holds, a gone subscription is dropped", async () => {
  const subs = [
    { id: "a", endpoint: "https://fcm.googleapis.com/a", topics: ["msrp"], lastSentAt: null as Date | null },
    { id: "b", endpoint: "https://fcm.googleapis.com/b", topics: ["msrp"], lastSentAt: new Date("2026-12-22T01:00:00Z") },
  ];
  const { db, deleted } = fakeDb(subs);
  const sent: { to: string; p: PushPayload }[] = [];
  let feedNow = feed({ msrp: [box] });
  const base = { db, fetchFeed: async () => feedNow, send: async (s: { endpoint: string }, p: PushPayload) => (sent.push({ to: s.endpoint, p }), s.endpoint.endsWith("/b") ? ("gone" as const) : ("ok" as const)) };
  const t = (h: number) => new Date(`2026-12-22T${String(h).padStart(2, "0")}:00:00Z`);
  const r1 = await runWebPush({ ...base, now: t(2) });
  assert.equal(sent.length, 0, "first run tells nobody");
  assert.equal(r1.sites.dex!.subscribers, 2);
  feedNow = feed({ msrp: [box, { ...box, id: "new", n: "Booster Bundle", u: "/us/p/new" }], generatedAt: "2026-12-22T09:00:00Z" });
  const r2 = await runWebPush({ ...base, now: t(10) });
  assert.equal(r2.sites.dex!.newItems.msrp, 1);
  assert.equal(r2.sites.dex!.sent, 1);
  assert.equal(r2.sites.dex!.skippedRecent, 1, "b had one at 01:00, under 20 hours ago");
  assert.deepEqual(sent.map((x) => x.to), ["https://fcm.googleapis.com/a"]);
  assert.match(sent[0]!.p.body, /Booster Bundle/);
  const r3 = await runWebPush({ ...base, now: new Date("2026-12-23T10:00:00Z"), fetchFeed: async () => ({ ...feedNow, generatedAt: "2026-12-23T09:00:00Z" }) });
  assert.equal(r3.sites.dex!.sent, 0, "nothing new, nothing sent");
  assert.deepEqual(deleted, []);
});

test("a stale or unreadable feed with subscribers fails the job; no keys is a no-op", async () => {
  const { db } = fakeDb([{ id: "a", endpoint: "https://fcm.googleapis.com/a", topics: ["msrp"], lastSentAt: null }]);
  const stale = await runWebPush({ db, now: new Date("2026-12-25T00:00:00Z"), fetchFeed: async () => feed(), send: async () => "ok" });
  assert.equal(stale.sites.dex!.feed, "stale");
  assert.ok(webPushHasFailure(stale));
  const broken = await runWebPush({ db, fetchFeed: async () => { throw new Error("HTTP 500"); }, send: async () => "ok" });
  assert.ok(webPushHasFailure(broken));
  const off = await runWebPush({ db });
  assert.equal(off.keys, false);
  assert.deepEqual(off.sites, {});
});

// MTG Compare (2026-12-22): restocks and pre-orders, and the public key the button reads.
const mtg = (over: Partial<SiteFeed> = {}): SiteFeed => ({ ...feed(over), site: "mtg", restock: over.restock ?? [] });
const back = { id: "a", n: "Bloomburrow Play Booster Box", u: "/us/p/a", p: 12999 };

test("MTG Compare's messages: pre-orders lead, restocks name a price, links are its own and tagged", () => {
  assert.equal(buildMessage("mtg", ["preorders"], mtg({ restock: [back] })), null);
  const one = buildMessage("mtg", ["restock"], mtg({ restock: [back] }))!;
  assert.match(one.body, /Bloomburrow Play Booster Box from \$129\.99/);
  assert.equal(one.url, "https://mtgcompare.app/us/p/a?utm_source=push&utm_medium=webpush&utm_campaign=push-restock");
  const many = buildMessage("mtg", ["restock"], mtg({ restock: [back, { ...back, id: "b" }] }))!;
  assert.match(many.url, /\/us\/back-in-stock\?/);
  assert.match(many.title, /^2 Magic products back in stock$/);
  const pre = buildMessage("mtg", ["restock", "preorders"], mtg({ restock: [back], preorders: [{ id: "S", n: "Nauctis", u: "/us/preorders/nauctis", d: "2027-02-05" }] }))!;
  assert.match(pre.title, /Nauctis pre-orders are open/);
  assert.match(pre.body, /Back in stock: Bloomburrow/);
  assert.match(pre.url, /\/us\/preorders\/nauctis\?.*push-preorders/);
});

test("the public config carries the public key and topics, never the private key", () => {
  assert.equal(publicPushConfig({}), null);
  const c = publicPushConfig({ VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "priv" })!;
  assert.equal(c.key, "pub");
  assert.deepEqual(c.sites.mtg, ["restock", "preorders"]);
  assert.doesNotMatch(JSON.stringify(c), /priv/);
});

test("each site's subscribers hear only about their own site", async () => {
  const { db } = fakeDb([{ id: "a", endpoint: "https://fcm.googleapis.com/a", topics: ["restock"], lastSentAt: null }]);
  const asSite = db as unknown as { webPushSubscription: { findMany: (q: { where: { site: string } }) => Promise<unknown[]> } };
  const all = asSite.webPushSubscription.findMany;
  asSite.webPushSubscription.findMany = async (q) => (q.where.site === "mtg" ? all(q) : []);
  const sent: PushPayload[] = [];
  let now = mtg();
  const run = (at: string) => runWebPush({ db, now: new Date(at), fetchFeed: async (k) => (k === "mtg" ? now : feed({ msrp: [box] })), send: async (_s, p) => (sent.push(p), "ok") });
  await run("2026-12-22T02:00:00Z");
  now = mtg({ restock: [back] });
  const r = await run("2026-12-22T10:00:00Z");
  assert.equal(r.sites.mtg!.newItems.restock, 1);
  assert.equal(r.sites.dex!.sent, 0);
  assert.deepEqual(sent.map((p) => p.tag), ["mtg-restock"]);
});
