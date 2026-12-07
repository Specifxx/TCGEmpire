import { createHmac, timingSafeEqual } from "node:crypto";

// The Discord bonus code (lib/giveaway.ts DISCORD_POINTS; owner, 2026-12-07). A member runs /giveaway inside the hub; Discord signs
// that interaction (the route checks it with DISCORD_PUBLIC_KEY), so the hub and the member's Discord id are Discord's word, not the
// visitor's. The bot answers, privately, with this code: the Discord id and an expiry, HMAC-signed with the server secret. The giveaway
// box redeems it once. Nobody can make one without running the command in the hub, and a code is useless after CODE_TTL_MIN.
//
// Format: <discordId>.<expiry, unix seconds, base 36>.<first 16 bytes of the HMAC, base64url>. No secret in it, nothing private.

export const CODE_TTL_MIN = 60;
const PURPOSE = "discord-giveaway-v1";

function mac(secret: Uint8Array, body: string): string {
  return createHmac("sha256", Buffer.from(secret)).update(`${PURPOSE}:${body}`).digest().subarray(0, 16).toString("base64url");
}

export function signDiscordCode(secret: Uint8Array, discordId: string, now = Date.now()): string {
  if (!/^\d{15,22}$/.test(discordId)) throw new Error("not a Discord id");
  const body = `${discordId}.${Math.floor(now / 1000 + CODE_TTL_MIN * 60).toString(36)}`;
  return `${body}.${mac(secret, body)}`;
}

/** The Discord id the code proves, or null (malformed, forged or expired). */
export function verifyDiscordCode(secret: Uint8Array, code: unknown, now = Date.now()): string | null {
  if (typeof code !== "string" || code.length > 80) return null;
  const m = /^(\d{15,22})\.([0-9a-z]{1,10})\.([A-Za-z0-9_-]{22})$/.exec(code.trim());
  if (!m) return null;
  const want = Buffer.from(mac(secret, `${m[1]}.${m[2]}`));
  const got = Buffer.from(m[3]);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (parseInt(m[2], 36) * 1000 < now) return null;
  return m[1];
}
