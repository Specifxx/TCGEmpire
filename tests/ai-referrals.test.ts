import test from "node:test";
import assert from "node:assert/strict";
import { aiReferralLines, aiVisitors } from "../src/lib/analytics/ai-referrals";

test("referrer hosts become assistants; other hosts are dropped", () => {
  const by = aiVisitors({ "chatgpt.com": [184, 234], "l.meta.ai": [6, 8], "perplexity.ai": [2, 3], "google.com": [86, 108], "(none)": [5000, 9000], "sealed-watch.x.chatgpt.site": [4, 4] });
  assert.deepEqual(by, { chatgpt: 184, "meta-ai": 6, perplexity: 2, "chatgpt-app": 4 });
});

test("the report lists sites busiest first with the week-on-week change", () => {
  const lines = aiReferralLines([
    { key: "rc", label: "RiftCompare", now: 21, prev: 10, by: { chatgpt: 21 } },
    { key: "dex", label: "DexCompare", now: 192, prev: 60, by: { chatgpt: 184, "meta-ai": 8 } },
    { key: "wgc", label: "WargameCompare", now: 0, prev: 0, by: {} },
  ]);
  assert.equal(lines[0], "All sites: 213 visitors from AI assistants this week (+204% on 70)");
  assert.equal(lines[1], "DexCompare: 192 (+220% on 60) · chatgpt 184, meta-ai 8");
  assert.equal(lines[2], "RiftCompare: 21 (+110% on 10) · chatgpt 21");
  assert.equal(lines.length, 3);
  assert.deepEqual(aiReferralLines([]), []);
});
