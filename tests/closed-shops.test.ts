// 2026-12-22: shops whose feeds say "in stock" and whose own pages say nobody can order from them. Larry's Game Store and Atomili alone were the
// lowest US price on 255 of our single cards. scripts/closed-shops.ts asks every shop once a day; every wording below is a real shop's own.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLOSED_SHOPS_RAW_URL, dayLooksRight, loadClosedShops, nextClosedShops, pagesToAsk, parseClosedShops, POLICY, saysClosed, type Answer } from "../src/lib/closed-shops";
import { closedShopsCheck, JOBS } from "../src/lib/ops/checks";

const page = (text: string) => `<html><head><title>Shop</title><script>var t = "We do not offer delivery or shipping."</script></head><body><header>Menu</header><p>${text}</p><footer>Contact us</footer></body></html>`;

test("a shop that says it takes no orders, or posts none, is closed", () => {
  const says: [host: string, path: string, words: string][] = [
    ["cardquestlgs.com", "/", "Online ordering is temporarily unavailable. You can still browse our products. Please try again later or contact the store"],
    ["columbuscardshop.com", "/", "Our online store is not currently accepting orders until we can ensure the shop is adequately stocked!"],
    ["loadeddice.uk", "/", "We'll be back shortly</h1><p>Our website is temporarily unavailable while we work through orders."],
    ["larrysgamestore.com", "/", "We are currently doing in-store pickup only. We are not shipping any orders."],
    ["darkvassalgaming.com", "/", "All online orders are for in-store pickup at Cedar Falls or Cedar Rapids."],
    ["gamerealm.example", "/", "All items are in-store pick up only."],
    ["collectionhousecafe.com", "/", "In-store pickup only — we do not ship."],
    ["boardgamesdallas.com", "/", "Shipping Methods:</b> We do not ship"],
    ["capesandcrepes.com", "/", "This order is for in-store pickup only. We do not offer delivery or shipping."],
    ["oldschoolgamesandcards.com", "/", "We do not currently ship. In-store pick up only."],
    ["evolutiontradingcards.co.uk", "/", "All orders are collection from store only - They must be Collected within 7 Days of being marked ready"],
    ["shop.kimochikardz.lu", POLICY, "KIMOCHI KARDZ DOES NOT SHIP ANY PRODUCTS, ONLY PICK-UP."],
    ["patsgames.com", POLICY, "Shipping policy</h1><p>We do not ship. in Store Pick Up Only."],
    ["redclawgaming.com", POLICY, "Red Claw Gaming does NOT offer shipping. All orders placed on this website are for in store or curbside pickup only."],
    ["cosmicbham.com", POLICY, "Shipping policy</h1><p>Shipping is not available at this time."],
    ["balancegamingfl.com", POLICY, "We currently do not ship orders. All orders placed online are for pick-up only."],
    // The test read of all 1,658 shops found these the same day.
    ["cardpopusa.com", POLICY, "Card Pop does not ship orders. All online orders placed on cardpop.com are fulfilled exclusively via curbside pickup"],
    ["dragon-egg-games.com", "/", "Your cart is empty</p></div><p>We do not offer shipping</p><ul><li><a>Home</a></li><li><a>Board Games</a></li></ul>"],
    ["gameonarizona.com", POLICY, "We do not offer shipping at this time, only in-store pickup and local delivery."],
    ["gatecitygames.us", "/", "GATE CITY GAMES DOES NOT OFFER SHIPPING lOCAL PICK UP ONLY"],
    ["tabletopgamingcenter.com", POLICY, "Currently, Tabletop Gaming Center, LLC does not ship. We pride ourselves on being a local store for local gamers."],
    ["pokepals.co.uk", "/", "STORE IS NOT ACCEPTING ORDERS FOR THE TIME BEING - EMAIL IF NEEDED"],
    // Notices no other shop words like this: read on that shop's page only.
    ["battlegroundgaming.co.uk", "/", "Our online store will be temporarily closed still while we complete work on the new website."],
    ["m-g.com.au", "/", "!!! Christmas Shipping Closed: Click &amp; Collect ONLY from our 4 Locations !!!"],
    ["atomilicollectables.com", "/", "Shop online, pick up in Katy</h2><p>Order online and pick up at the counter once we confirm your order is ready."],
    ["cardrush.co.uk", "/", "I understand this order is for local pickup only at the Newcastle store."],
    ["foxfablehaven.com", "/pages/contact", "We unfortunately are not offering shipping or delivery at this time."],
  ];
  for (const [host, path, words] of says) assert.ok(saysClosed(page(words), host, path), `${host}: ${words}`);
  assert.deepEqual(pagesToAsk("foxfablehaven.com", true), [POLICY, "/pages/contact"]);
  assert.deepEqual(pagesToAsk("bulwarkgames.co.uk", true), [POLICY], "its words stand on a page that is asked for anyway");
  assert.deepEqual(pagesToAsk("cardrush.co.uk", false), []);
});

test("a shop that posts some things is closed for the others only", () => {
  const lehi = saysClosed(page("We are only able to ship TCG singles at this time. All other items we are unable to ship"), "store.gglehi.com", "/");
  assert.deepEqual(lehi?.posts, ["singles"]);
  const bulwark = saysClosed(page("We do not offer shipping on any sealed trading card product."), "bulwarkgames.co.uk", POLICY);
  assert.deepEqual(bulwark?.posts, ["singles", "kits"]);
  assert.equal(saysClosed(page("We do not currently ship. In-store pick up only."), "oldschoolgamesandcards.com", "/")?.posts, undefined, "nothing at all");
});

test("a shop that posts is never closed, whatever else it says about delivery and pickup", () => {
  const fine: [path: string, words: string][] = [
    // Real sentences of shops that post, read on 22 December 2026.
    ["/", "We'll Ship to Your Door or Pickup at the Store!"],
    ["/", "No postage, no Christmas cut-off. Lets them choose their own kit, loco or army."],
    ["/", "Star Trek - Collector Booster Display In-Store Pickup Only $ 549.99"],
    ["/", "(Pick Up Only) Pokemon TCG Blooming Waters 151 Premium Collection"],
    ["/", "Cardboard - 3200 Count Box (*available for in-store pickup only) 1 review $7.08 Sold out Canada-wide shipping available."],
    ["/", "WiredVillage Halifax/Dartmouth Pickup Location Pickup location only Dartmouth, NS"],
    ["/", "No shipping 25th–28th December; normal service resumes 29th December."],
    ["/", "You can still beat the Christmas deadline by choosing Self Pickup at our store or opting for Express Delivery."],
    [POLICY, "We do not ship to Spain, the USA or Australia. International shipping is not currently available."],
    [POLICY, "We currently do not ship internationally. Save on shipping with free local pickup at our store."],
    [POLICY, "Please note we do not ship on Weekends (as the post office is closed)."],
    [POLICY, "We do not ship to P.O. boxes or military addresses. *Applies when shipping is resumed*"],
    [POLICY, "We do not ship partial orders unless arranged in advance."],
    [POLICY, "We do not offer shipping on any sealed trading card product."], // Bulwark Games posts everything else
    [POLICY, "We currently do not offer international shipping. Transit Times"],
    [POLICY, "Free shipping is not available for international orders."],
    [POLICY, "Items marked in store pickup only cannot be shipped."],
    [POLICY, "Orders must be collected within 30 days or they will be cancelled and refunded."],
    [POLICY, "Helium balloons are collection only. We deliver to addresses in the UK."],
    [POLICY, "Please note we only offer in store pick up on a appointment basis due to current capacity."],
    // The rest of the near misses of that test read: shops that post, each in its own words.
    [POLICY, "At this time, we do not offer shipping outside the UK. FREE SHIPPING When you spend £65 or more"],
    [POLICY, "Hobby Card Shop does not currently offer shipping outside of the continental US."],
    [POLICY, "Hobby Card Shop does not ship to PO Boxes."],
    [POLICY, "Note that UPS does not ship to P.O. boxes and may not be able to deliver to APO/FPO/DPO addresses."],
    [POLICY, "Vault Games does not ship internationally."],
    [POLICY, "UPS Ground Saver does not deliver to P.O. Boxes."],
    [POLICY, "Free standard shipping is not offered."],
    [POLICY, "Do not ship a return without authorization."],
    [POLICY, "Products designated as pickup-only will not be shipped."],
    [POLICY, "When an item description shows \"Pickup only\", there is no shipping available."],
    [POLICY, "If your country does not appear at checkout, we cannot ship there at this time."],
    [POLICY, "Once an order is cancelled it does not ship. We do not offer shipping insurance."],
    [POLICY, "On Sundays our warehouse does not ship. We don't ship on weekends."],
    [POLICY, "Currently we are unable to ship Disney Lorcana products or singles."],
    ["/", "Our online store will be closed from 24 December to 2 January."],
    ["/", "While we carry a large selection of Hobby Products instore most items are via Click and Collect only."],
    ["/", "Due to its weight we do not offer shipping on this display case."],
    // Card Oni (AU) posts within Australia: this is about collecting an order at a convention.
    [POLICY, "Convention collection checkout does not include postal delivery. Orders must be collected from the Card Oni booth during the operating hours of the selected event."],
    [POLICY, "International shipping is not available at this time."],
    [POLICY, "All orders are for in-store pickup or delivery."],
    ["/", "Our store is closed on Christmas Day. Online orders ship on 27 December."],
  ];
  for (const [path, words] of fine) assert.equal(saysClosed(page(words), "shop.example", path), null, words);
});

test("only what the server wrote on the page counts, and one shop's own notice closes no other", () => {
  assert.equal(saysClosed(page("Welcome"), "shop.example", "/"), null, "the sentence stands in a script on every page here");
  assert.equal(saysClosed(page("Order online and pick up at the counter"), "shop.example", "/"), null);
  assert.equal(saysClosed(page("Shipping is not available at this time."), "shop.example", "/"), null, "a sentence of a policy counts on the policy");
});

const now = new Date("2026-12-23T12:00:00Z");
const file = (shops: Record<string, string>) => ({ at: "2026-12-22T12:00:00Z", read: 1600, shops: Object.fromEntries(Object.entries(shops).map(([h, at]) => [h, { at, says: "We do not ship" }])) });

test("a shop comes back the day its words are gone, and one we could not read keeps its answer for 72 hours", () => {
  const before = file({ "posts-again.example": "2026-12-22T12:00:00Z", "unread.example": "2026-12-22T12:00:00Z", "long-unread.example": "2026-12-19T12:00:00Z" });
  const answers = new Map<string, Answer>([["posts-again.example", null], ["unread.example", undefined], ["long-unread.example", undefined], ["new.example", { says: "Only able to ship TCG singles", posts: ["singles"] }], ["open.example", null]]);
  const next = nextClosedShops(before, answers, now);
  assert.deepEqual(Object.keys(next.shops), ["new.example", "unread.example"]);
  assert.deepEqual(next.shops["new.example"], { at: now.toISOString(), says: "Only able to ship TCG singles", posts: ["singles"] });
  assert.equal(next.shops["unread.example"]!.at, "2026-12-22T12:00:00Z", "the day it last said so, not today");
  assert.equal(next.read, 3);
  assert.deepEqual(parseClosedShops(JSON.parse(JSON.stringify(next))), next);
  assert.equal(parseClosedShops({ "larrys": "2026-12-22T12:00:00Z" }), null);
});

test("a day on which most shops did not answer, or far too many are closed, is not published", () => {
  const shops = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`s${i}.example`, { at: now.toISOString(), says: "x" }]));
  assert.ok(dayLooksRight(1600, { at: "", read: 1500, shops: shops(40) }));
  assert.ok(!dayLooksRight(1600, { at: "", read: 700, shops: shops(40) }), "the runner was turned away");
  assert.ok(!dayLooksRight(1600, { at: "", read: 1500, shops: shops(200) }), "a wording caught shops that post");
});

test("the importers read our daily list and both sisters' lists, by address, and never fail on them", async () => {
  const files = (dex: unknown, mtg: unknown, ours: unknown = null) => async (url: string) => {
    if (url === CLOSED_SHOPS_RAW_URL) return ours;
    if (url.endsWith("/src/data/stores.json")) return [{ key: "cgg", base: "https://www.boardgamesdallas.com/" }, { key: "larrys", base: "https://larrysgamestore.com" }];
    return url.includes("/CompareEmpire/") ? dex : mtg;
  };
  const ours = file({ "atomilicollectables.com": "2026-12-22T12:00:00Z", "old.example": "2026-12-19T11:00:00Z", "larrysgamestore.com": "2026-12-22T12:00:00Z" });
  Object.assign(ours.shops["larrysgamestore.com"]!, { posts: ["singles"] });
  const all = await loadClosedShops(now, files({ cgg: "2026-12-22T14:50:00Z", gone: "2026-12-22T14:50:00Z" }, { larrys: "2026-12-22T14:10:00Z" }, ours));
  assert.deepEqual(Object.fromEntries(all), { "atomilicollectables.com": [], "larrysgamestore.com": ["singles"], "boardgamesdallas.com": [] }, "our list knows what a shop still posts, a sister's does not");
  assert.deepEqual([...(await loadClosedShops(now, async () => null))], [], "no list closes nobody");
  const oneDown = await loadClosedShops(now, async (url) => {
    if (!url.includes("/mtgcompare/")) throw new Error("timeout");
    return files({}, { larrys: "2026-12-22T14:10:00Z" })(url);
  });
  assert.deepEqual([...oneDown.keys()], ["larrysgamestore.com"], "the other list still counts");
});

test("both price runs write a closed shop's rows as sold out, each for what it sells", () => {
  for (const [f, kind] of [["src/lib/price-import.ts", "singles"], ["src/lib/sealed-import.ts", "sealed"]] as const) {
    const src = readFileSync(f, "utf8");
    assert.match(src, new RegExp(`await closedStoreKeys\\(\\w+, "${kind}"\\)`), f);
    assert.match(src, /const inStock = avail\.length > 0[^;]*&& !closed\.has\(store\.key\);/, f);
  }
});

test("the daily job publishes from its schedule only, and never mails the owner", () => {
  const yml = readFileSync(".github/workflows/closed-shops.yml", "utf8");
  assert.match(yml, /name: Publish[\s\S]*?if: github\.event_name != 'push'/);
  assert.ok(!JOBS.some((j) => j.file === "closed-shops.yml"), "JOBS would mail the owner about a missed day; the list lasts three");
});

test("the ops check is amber before the sites forget the list, never red", async () => {
  type Deps = Parameters<typeof closedShopsCheck>[0];
  const deps = (body: unknown, at = now) => ({ now: at, fetch: async () => new Response(body == null ? "" : JSON.stringify(body), { status: body == null ? 404 : 200 }) }) as unknown as Deps;
  const list = file({ "atomilicollectables.com": "2026-12-22T12:00:00Z" });
  const ok = await closedShopsCheck(deps(list));
  assert.equal(ok.severity, "ok");
  assert.match(ok.summary, /^1 of 1,600 shops say/);
  assert.equal((await closedShopsCheck(deps(list, new Date("2026-12-24T20:00:00Z")))).severity, "warn", "56 hours old");
  assert.equal((await closedShopsCheck(deps(null))).severity, "unknown", "no list yet is never an alarm");
});
