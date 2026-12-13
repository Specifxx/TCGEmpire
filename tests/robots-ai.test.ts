import test from "node:test";
import assert from "node:assert/strict";
import robots from "../src/app/robots";
import { aiSourceOf } from "../src/lib/ai-referral";

// Owner, 2026-12-13: visitors from every AI assistant, not only ChatGPT. No AI answer engine's crawler is shut out of the whole
// site, Meta's (Meta AI, Muse) included; Bytespider stays blocked.
test("no AI answer engine's crawler is blocked from the whole site", () => {
  const rules = [robots().rules].flat();
  const blocked = rules.filter((r) => r.disallow === "/" || (Array.isArray(r.disallow) && r.disallow.includes("/"))).flatMap((r) => [r.userAgent].flat());
  for (const bot of ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Google-Extended", "Googlebot", "Bingbot", "meta-externalagent", "Meta-ExternalAgent", "meta-externalfetcher"])
    assert.ok(!blocked.includes(bot), bot);
  assert.ok(blocked.includes("Bytespider"));
});

test("every assistant's referrer is counted", () => {
  const cases: [string, string][] = [
    ["https://gemini.google.com/app", "gemini"], ["https://claude.ai/", "claude"], ["https://www.meta.ai/", "meta-ai"],
    ["https://l.meta.ai/", "meta-ai"], ["https://grok.com/", "grok"], ["https://copilot.microsoft.com/", "copilot"],
    ["https://chat.deepseek.com/", "deepseek"], ["https://duck.ai/", "duck-ai"], ["https://poe.com/", "poe"],
    ["https://www.kimi.com/", "kimi"], ["https://chat.qwen.ai/", "qwen"], ["https://www.perplexity.ai/", "perplexity"],
  ];
  for (const [ref, want] of cases) assert.equal(aiSourceOf(ref, null), want, ref);
});
