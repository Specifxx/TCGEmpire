// The side rails' switch (components/GutterAds.tsx), in its own file so the in-page block (components/InlineAds.tsx) can ask it without
// importing the rails, which import that block.
/** ON since 2026-12-06 (owner: side rails on the empty wide-screen sides of every TCG compare site). */
// OFF 21 to 30 Dec 2026 ("too much of us, repels people"). ON again (owner, 2026-12-30: "Why are the TCGPlayer ads listings at the bottom
// of every page. They should be higher up or on the sides"; "for pages like the homepage … put it on the sides").
export const GUTTER_ADS_ON: boolean = false; // off (owner, 1 Jan 2027): 4 clicks of ~720 on the five main sites
