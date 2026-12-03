// Pages where a PROMPT (the giveaway card) stands down: account, sign-in, collection, watch list, portfolio and giveaway pages.
// This is NOT an ad list: every visitor sees the ads on every page, signed in or Premium (owner, 2026-12-02;
// tests/ads-every-visitor.test.ts). Only lib/giveaway-prompt.ts reads it. Pure, for the tests.
export const AD_FREE_PREFIXES = [
  "/premium",
  "/account",
  "/collection",
  "/watches",
  "/watching",
  "/portfolio",
  "/dashboard",
  "/profile",
  "/login",
  "/signin",
  "/sign-in",
  "/giveaway",
] as const;

export function adFreePath(path: string | null | undefined): boolean {
  if (!path) return false;
  const p = path.split(/[?#]/)[0].toLowerCase();
  return AD_FREE_PREFIXES.some((x) => p === x || p.startsWith(`${x}/`));
}
