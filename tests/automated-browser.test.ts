import { test } from "node:test";
import assert from "node:assert/strict";
import { isAutomatedBrowser, isAutomatedUserAgent } from "../src/lib/automated-browser";

const PEOPLE = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Linux; Android 14; CUBOT KINGKONG 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0",
  "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36 [FBAN/EMA;FBLC/en_US]",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0",
];
const SCRIPTS = [
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot",
  "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 Chrome-Lighthouse",
  "python-requests/2.32.3",
];

test("people are always counted, whatever their browser", () => {
  for (const ua of PEOPLE) {
    assert.equal(isAutomatedUserAgent(ua), false, ua);
    assert.equal(isAutomatedBrowser({ userAgent: ua, webdriver: false }), false, ua);
  }
});

test("a script names itself, or carries navigator.webdriver", () => {
  for (const ua of SCRIPTS) assert.equal(isAutomatedUserAgent(ua), true, ua);
  assert.equal(isAutomatedBrowser({ userAgent: PEOPLE[0], webdriver: true }), true);
});

test("a browser that reports nothing is counted", () => {
  assert.equal(isAutomatedBrowser({}), false);
});
