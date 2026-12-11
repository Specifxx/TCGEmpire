// Profile extras (owner, 2026-12-11: "make accounts and profiles more appealing … like the option to choose a photo";
// lib/profile-extras.ts, the same file as RiftCompare's). The lists are fixed, a photo is a small WebP/JPEG data URL whose bytes are
// really that format, and the profile card shrinks the photo in the browser and sends it only to the shared account.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COLLECTOR_STYLES, COVER_IDS, FAV_GAMES, UPLOAD_MAX_CHARS, checkAvatarUpload, checkProfileExtras, profileCompleteness } from "../src/lib/profile-extras";

const JPEG = "data:image/jpeg;base64," + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString("base64");
const WEBP = "data:image/webp;base64," + Buffer.concat([Buffer.from("RIFF"), Buffer.from([1, 2, 3, 4]), Buffer.from("WEBPVP8 "), Buffer.alloc(400, 9)]).toString("base64");

test("extras come only from the fixed lists; '' clears, a missing key is left alone", () => {
  assert.deepEqual(checkProfileExtras({ cover: COVER_IDS[0], game: FAV_GAMES[0].id, style: COLLECTOR_STYLES[0].id }), { ok: true, data: { profileCover: COVER_IDS[0], favGame: FAV_GAMES[0].id, collectorStyle: COLLECTOR_STYLES[0].id } });
  assert.deepEqual(checkProfileExtras({ game: "" }), { ok: true, data: { favGame: null } });
  for (const bad of [{ game: "<script>" }, { cover: "url(https://evil)" }, { style: "Investor" }, {}, null, "x"]) assert.equal(checkProfileExtras(bad).ok, false);
});

test("a photo is a small base64 WebP or JPEG whose bytes match; never SVG, GIF, PNG, a URL or anything big", () => {
  assert.equal(checkAvatarUpload(JPEG).ok, true);
  assert.equal(checkAvatarUpload(WEBP).ok, true);
  const svg = "data:image/svg+xml;base64," + Buffer.from("<svg onload=alert(1)>" + " ".repeat(300) + "</svg>").toString("base64");
  const lie = "data:image/jpeg;base64," + Buffer.from("<svg onload=alert(1)>" + " ".repeat(300)).toString("base64");
  for (const bad of [svg, lie, "https://example.com/a.jpg", "data:image/png;base64,iVBORw0KGgo=", "data:image/gif;base64,R0lGOD", 7, null, "data:image/jpeg;base64," + "A".repeat(UPLOAD_MAX_CHARS)]) assert.equal(checkAvatarUpload(bad).ok, false);
});

test("completeness counts five parts and names the next one", () => {
  const none = profileCompleteness({ handle: null, hasPicture: false, profileCover: null, favGame: null, collectorStyle: null });
  assert.equal(none.done, 0);
  assert.equal(none.next?.key, "name");
  const all = profileCompleteness({ handle: "a", hasPicture: true, profileCover: "ocean", favGame: "magic", collectorStyle: "player" });
  assert.deepEqual([all.done, all.total, all.pct, all.next], [5, 5, 100, null]);
});

test("the profile card shrinks the photo here and saves extras to the shared account", () => {
  const card = readFileSync("src/components/account/ProfileCard.tsx", "utf8");
  assert.match(card, /\/api\/community\/profile/);
  assert.match(card, /toDataURL\("image\/webp"/);
  assert.match(card, /only you ever see it/);
  assert.doesNotMatch(card, /FormData|multipart/);
});

test("the shared account keeps the photo only for its member, and the session never carries it", () => {
  const avatar = readFileSync("src/app/api/community/avatar/route.ts", "utf8");
  assert.match(avatar, /checkAvatarUpload\(body\?\.image\)/);
  assert.match(avatar, /avatarImage: null/); // any other pick deletes the photo
  assert.match(avatar, /where: \{ id: member\.id \}/);
  const profile = readFileSync("src/app/api/community/profile/route.ts", "utf8");
  assert.match(profile, /communityMember\(req, body\?\.token\)/);
  assert.match(profile, /checkProfileExtras\(body\)/);
  assert.match(profile, /where: \{ id: member\.id \}/);
  assert.doesNotMatch(readFileSync("src/lib/auth.ts", "utf8"), /avatarImage/);
  assert.doesNotMatch(readFileSync("src/app/api/me/route.ts", "utf8"), /avatarImage/);
});

test("the name sits under the cover from sm up, and sign-out forgets the photo in this browser", () => {
  const card = readFileSync("src/components/account/ProfileCard.tsx", "utf8");
  assert.match(card, /pb-1 sm:mt-11">\s*<h1 id="profile-h"/); // a light cover made the top half of the name unreadable
  assert.match(card, /catch \{[^}]*That photo couldn't be read/s); // never the browser's own canvas error
  assert.match(readFileSync("src/components/UserMenu.tsx", "utf8"), /logout[\s\S]{0,120}writeUploadCache\("", null\)/);
});
