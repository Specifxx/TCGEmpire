import test from "node:test";
import assert from "node:assert/strict";
import { checkShareUrl, entryPoints, judgeSharePage, sharePoints,
  ROUND_WEIGHTS, LINK_POINTS, MAX_SHARES, SHARE_POINTS } from "../src/lib/giveaway";
import { privateAddress } from "../src/lib/giveaway-share";
import { readFileSync } from "node:fs";

// Owner, 2026-12-10: more entries for posting about the giveaway; links from a site must be nofollow (owner's tap).

test("a pasted link: https, public, not ours, not Reddit; social platforms are told apart from sites", () => {
  assert.deepEqual(checkShareUrl("https://x.com/someone/status/1"), { ok: true, url: "https://x.com/someone/status/1", host: "x.com", kind: "social" });
  assert.equal((checkShareUrl("https://www.instagram.com/p/abc/#x") as { url: string }).url, "https://www.instagram.com/p/abc/");
  assert.equal((checkShareUrl("https://myblog.example.org/post") as { kind: string }).kind, "site");
  for (const bad of ["http://myblog.org/p", "https://reddit.com/r/x/1", "https://old.reddit.com/r/x", "https://riftcompare.com/giveaway", "https://127.0.0.1/x",
    "https://localhost/x", "https://intranet/x", "https://user:pw@site.org/", "https://site.org:8080/", "not a link", "", 42, "https://bit.ly/abc"])
    assert.equal(checkShareUrl(bad).ok, false, String(bad));
});

test("a site post counts only with a nofollow, sponsored or ugc link to us", () => {
  assert.equal(judgeSharePage("site", '<p>Win this <a href="https://riftcompare.com/giveaway" rel="nofollow noopener">giveaway</a></p>').status, "ok");
  assert.equal(judgeSharePage("site", "<a rel='sponsored' href='https://www.dexcompare.io/giveaway'>x</a>").status, "ok");
  assert.equal(judgeSharePage("site", '<a href="https://riftcompare.com/giveaway">giveaway</a>').status, "refused", "followed link");
  assert.equal(judgeSharePage("site", '<a href="https://riftcompare.com/" rel="nofollow">a</a><a href="https://riftcompare.com/x">b</a>').status, "refused", "one followed is enough to refuse");
  assert.equal(judgeSharePage("site", '<a href="https://example.com/">no link to us</a>').status, "refused");
  assert.equal(judgeSharePage("site", null).status, "refused", "a site must be readable");
});

test("a social post: read and #giveaway = ok, read without #giveaway = refused, unreadable = on trust", () => {
  assert.equal(judgeSharePage("social", "<p>Enter at riftcompare.com/giveaway #giveaway</p>").status, "ok");
  assert.equal(judgeSharePage("social", "<p>Enter at riftcompare.com/giveaway</p>").status, "refused");
  assert.equal(judgeSharePage("social", null).status, "trust");
  assert.equal(judgeSharePage("social", "<html>log in to see this</html>").status, "trust");
});

test("share points: one per platform up to the cap, the site link once, refused never", () => {
  const s = (host: string, kind = "social", status = "ok") => ({ host, kind, status });
  assert.equal(sharePoints([s("x.com"), s("twitter.com")], ROUND_WEIGHTS), SHARE_POINTS, "X and Twitter are one platform");
  assert.equal(sharePoints([s("x.com"), s("instagram.com"), s("tiktok.com"), s("bsky.app")], ROUND_WEIGHTS), ROUND_WEIGHTS.igShare + (MAX_SHARES - 1) * SHARE_POINTS, "Instagram is kept first");
  assert.equal(sharePoints([s("x.com", "social", "trust"), s("blog.org", "site"), s("other.org", "site")], ROUND_WEIGHTS), SHARE_POINTS + LINK_POINTS);
  assert.equal(sharePoints([s("x.com", "social", "refused")], ROUND_WEIGHTS), 0);
  assert.equal(entryPoints({ premium: false, watches: 0, bonusClaimed: false, checkins: 0, shares: 70 }).points, 80);
});

test("the reader never touches a private address, and sharing never starts mid-round", () => {
  for (const ip of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "192.168.1.1", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1"])
    assert.equal(privateAddress(ip), true, ip);
  assert.equal(privateAddress("93.184.216.34"), false);
  const server = readFileSync("src/lib/giveaway-server.ts", "utf8");
  assert.match(server, /Date\.parse\(g\.opensAt\) < Date\.parse\(BONUS_190_FROM\)\) return \{ ok: false, status: 409/);
});
