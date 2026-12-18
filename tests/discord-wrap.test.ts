// /wrap (2026-12-18): a pasted marketplace link becomes a short link to TCG Prices' own page, privately, never a tagged marketplace link.
import { test } from "node:test";
import assert from "node:assert/strict";
import { wrapLink, wrapReply, WRAP_COMMAND } from "../src/lib/discord/wrap-bot";
import { BOT_COMMANDS, handleInteraction } from "../src/lib/discord/bot";

test("a TCGplayer product link keeps its id and words; eBay and Amazon become a search", () => {
  assert.deepEqual(wrapLink("https://www.tcgplayer.com/product/593355/pokemon-sv-prismatic-evolutions-elite-trainer-box?Language=English"), {
    url: "https://tcgprices.app/l/593355?s=discord&f=hub&w=pokemon+sv+prismatic+evolutions+elite+trainer+box",
    kind: "tcgplayer",
  });
  assert.equal(wrapLink("https://www.ebay.com/sch/i.html?_nkw=destined+rivals+booster+box")!.url, "https://tcgprices.app/l/q?s=discord&f=hub&w=destined+rivals+booster+box");
  assert.equal(wrapLink("https://www.ebay.com.au/itm/Foundations-Play-Booster-Box/1234567890")!.url, "https://tcgprices.app/l/q?s=discord&f=hub&w=foundations+play+booster+box");
  assert.equal(wrapLink("https://www.amazon.com/s?k=lorcana+gift+set")!.kind, "amazon");
  assert.equal(wrapLink("https://randomstore.com/products/x"), null);
  assert.equal(wrapLink("hello"), null);
});

test("the reply is private, mentions nobody, carries the disclosure and never a tagged marketplace link", () => {
  const r = wrapReply("https://www.tcgplayer.com/product/1/x-y-z") as { data: { content: string; flags: number; allowed_mentions: unknown } };
  assert.equal(r.data.flags, 64);
  assert.deepEqual(r.data.allowed_mentions, { parse: [] });
  assert.match(r.data.content, /#ad/);
  assert.doesNotMatch(r.data.content, /partner\.tcgplayer|campid|customid|subId1/);
  assert.match((wrapReply("nope") as { data: { content: string } }).data.content, /Paste a TCGplayer/);
});

test("/wrap is registered and routed", async () => {
  assert.ok(BOT_COMMANDS.includes(WRAP_COMMAND));
  const r = (await handleInteraction({ type: 2, data: { name: "wrap", options: [{ name: "link", value: "https://www.tcgplayer.com/product/42/abc-def" }] } }, { } as never)) as { data: { content: string } };
  assert.match(r.data.content, /tcgprices\.app\/l\/42\?s=discord&f=hub/);
});
