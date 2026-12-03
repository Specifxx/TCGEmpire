import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AVATAR_PRESETS, checkAvatarPick, safePhoto } from "../src/lib/avatars";

test("a pick is a preset, the photo, or back to the default; nothing else", () => {
  for (const p of AVATAR_PRESETS) assert.deepEqual(checkAvatarPick(p), { ok: true, pick: p });
  assert.deepEqual(checkAvatarPick("photo"), { ok: true, pick: "photo" });
  assert.deepEqual(checkAvatarPick(""), { ok: true, pick: null });
  assert.deepEqual(checkAvatarPick(null), { ok: true, pick: null });
  for (const bad of ["https://evil.example/x.png", "PENNY", "penny ", 3, undefined, {}, "data:image/png;base64,AAAA"]) assert.equal(checkAvatarPick(bad).ok, false);
});

test("only an https Google or Discord picture is ever shown as a photo", () => {
  assert.ok(safePhoto("https://lh3.googleusercontent.com/a/abc=s96-c"));
  assert.ok(safePhoto("https://cdn.discordapp.com/avatars/1/abc.png"));
  for (const bad of [null, "", "http://lh3.googleusercontent.com/a", "https://evilgoogleusercontent.com/a", "https://example.com/a.png", "javascript:alert(1)", "not a url"])
    assert.equal(safePhoto(bad as string | null), null);
});

test("the avatar route takes a pick for the signed-in member only, and never an upload", () => {
  const src = readFileSync("src/app/api/community/avatar/route.ts", "utf8");
  assert.match(src, /communityMember\(req, body\?\.token\)/);
  assert.match(src, /checkAvatarPick\(body\?\.pick\)/);
  assert.match(src, /where: \{ id: member\.id \}/);
  assert.doesNotMatch(src, /formData|multipart|blob|put\(/i);
  const me = readFileSync("src/app/api/community/me/route.ts", "utf8");
  assert.match(me, /safePhoto\(u\?\.avatarUrl\)/);
  assert.doesNotMatch(me, /email: true/);
});

test("every preset the account accepts has a drawing, and /profile draws the profile card", () => {
  const art = readFileSync("src/components/account/avatars.tsx", "utf8");
  for (const p of AVATAR_PRESETS) assert.match(art, new RegExp(`\\n  ${p}: \\{`), p);
  const page = readFileSync("src/app/profile/page.tsx", "utf8");
  assert.match(page, /<ProfileCard/);
  const card = readFileSync("src/components/account/ProfileCard.tsx", "utf8");
  assert.match(card, /\/api\/community\/avatar/);
  assert.doesNotMatch(card, /RiftCompare/);
});
