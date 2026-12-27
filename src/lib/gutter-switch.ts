// The side rails' switch (components/GutterAds.tsx), in its own file so the in-page block (components/InlineAds.tsx) can ask it without
// importing the rails, which import that block.
/** ON since 2026-12-06 (owner: side rails on the empty wide-screen sides of every TCG compare site). */
// Side rails OFF (owner, 2026-12-21: "too much of us, repels people"; 6-20 Dec they earned A$128 tagged). Flip to true to restore.
export const GUTTER_ADS_ON: boolean = false;
