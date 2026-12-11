// PROFILE PICTURES (2026-11-30, owner: "having a profile picture could be good as well … the profile needs to be an actual profile").
// A member's picture on every card site of the shared account is one of:
//   - "photo": the picture their Google or Discord account already gave us (User.avatarUrl), shown only from those hosts;
//   - one of our own drawn avatars (AVATAR_PRESETS, drawn by each site's components/account/avatars.tsx with the same ids);
//   - "upload": their own photo (2026-12-11, owner: "the option to choose a photo"; lib/profile-extras.ts checkAvatarUpload), a
//     small data URL kept in User.avatarImage and shown ONLY to the member themselves, so it needs no moderation;
//   - nothing chosen: the photo when there is one, else the first letter of their name.
// Pure: no database, safe in the browser and the tests.

export const AVATAR_PRESETS = ["penny", "dragon", "flame", "bolt", "crown", "gem", "moon", "star", "leaf", "wave", "shield", "comet"] as const;
export type AvatarPreset = (typeof AVATAR_PRESETS)[number];
export type AvatarPick = AvatarPreset | "photo" | "upload";

/** A pick the member sent: a preset id, "photo", or "" / null to go back to the default. Anything else is refused. */
export function checkAvatarPick(raw: unknown): { ok: true; pick: AvatarPick | null } | { ok: false; error: string } {
  if (raw === "" || raw === null) return { ok: true, pick: null };
  if (raw === "photo" || raw === "upload") return { ok: true, pick: raw };
  if (typeof raw === "string" && (AVATAR_PRESETS as readonly string[]).includes(raw)) return { ok: true, pick: raw as AvatarPreset };
  return { ok: false, error: "Pick one of the pictures." };
}

const PHOTO_HOSTS = ["googleusercontent.com", "cdn.discordapp.com"];

/** The account's photo, only when it is an https picture from Google or Discord (never any other host). */
export function safePhoto(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && PHOTO_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`)) ? u.toString() : null;
  } catch {
    return null;
  }
}
