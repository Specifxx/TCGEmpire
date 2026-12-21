// The weekly emails link each site's winners & losers post (owner, 2026-12-19; DECISIONS.md).
import test from "node:test";
import assert from "node:assert/strict";
import { winnersBlock } from "../src/lib/sister-alerts/digest";
import { winnersLinks } from "../src/lib/weekly-drop";

test("sister digest: a winners line for Dex, MTG and TCG Prices only, in the subscriber's region", () => {
  const dex = winnersBlock("dex", "UK");
  assert.match(dex.html, /https:\/\/dexcompare\.io\/uk\/winners-losers\?utm_source=alert-email/);
  assert.match(dex.text, /winners & losers on DexCompare/);
  assert.match(winnersBlock("tcgprices", "US").html, /tcgprices\.app\/hot-100/);
  assert.deepEqual(winnersBlock("lorcana", "US"), { html: "", text: "" });
});

test("TCG Price Drops: RiftCompare's post always, plus each flagship in the issue, our own pages only", () => {
  const issue = { rows: [{ site: "mtg" }, { site: "lorcana" }, { site: "mtg" }], top: {}, sites: [] } as never;
  const links = winnersLinks(issue, "AU", "2026-W52");
  assert.deepEqual(links.map((l) => l.name), ["RiftCompare", "MTG Compare"]);
  assert.match(links[0]!.href, /^https:\/\/riftcompare\.com\/winners-losers\?utm_source=weekly-drop/);
  assert.match(links[1]!.href, /^https:\/\/mtgcompare\.app\/au\/winners-losers\?/);
});
