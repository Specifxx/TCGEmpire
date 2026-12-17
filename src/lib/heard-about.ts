// HOW DID YOU FIND US? (owner, 2026-12-17: brand awareness and word of mouth are the best marketing, and awareness
// needs a calculation). A new account answers one optional tap, in its first week only; the answer is ONE analytics
// event, `heard {from}`, and nothing is stored about the member (no database field, no profile). "friend" is the
// direct word-of-mouth share the brand-awareness scoreboard reads beside branded searches.
export const HEARD_KEY = "rc_heard";
export const HEARD_OPTIONS = [
  { key: "friend", label: "A friend told me" },
  { key: "reddit", label: "Reddit" },
  { key: "google", label: "Google" },
  { key: "video", label: "YouTube or TikTok" },
  { key: "instagram", label: "Instagram" },
  { key: "discord", label: "Discord" },
  { key: "store", label: "A store" },
  { key: "other", label: "Somewhere else" },
] as const;
export type HeardFrom = (typeof HEARD_OPTIONS)[number]["key"];
export const isHeardFrom = (v: unknown): v is HeardFrom => HEARD_OPTIONS.some((o) => o.key === v);
