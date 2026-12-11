// PROFILE EXTRAS (owner, 2026-12-11: "make accounts and profiles more appealing … like the option to choose a photo").
// The same file on every card site of the shared account (RiftCompare src/lib/profile-extras.ts is the original; copy it unchanged).
// What a member can add to their profile beyond the name and the drawn pictures (lib/avatars.ts):
//   - their own photo: cropped and shrunk in their browser to a small square, kept as a data URL on their account, and shown ONLY to
//     them (their profile and their header). No other member ever sees it, so nothing needs moderating. If a page ever shows one
//     member's picture to another, an uploaded photo must not appear there without review: fall back to the drawn or initial avatar;
//   - a cover (the band above the picture), their favourite game and what kind of collector they are: picks from fixed lists, never
//     free text;
//   - how complete the profile is, with the next thing to add.
// Pure: no database, safe in the browser and the tests.

export const PROFILE_COVERS = {
  sunset: { label: "Sunset", css: "linear-gradient(120deg,#f97316 0%,#ec4899 55%,#8b5cf6 100%)" },
  ocean: { label: "Ocean", css: "linear-gradient(120deg,#0ea5e9 0%,#2563eb 60%,#1e3a8a 100%)" },
  forest: { label: "Forest", css: "linear-gradient(120deg,#22c55e 0%,#15803d 60%,#14532d 100%)" },
  galaxy: { label: "Galaxy", css: "radial-gradient(circle at 20% 30%,rgba(255,255,255,.35) 0 1.5px,transparent 2px),radial-gradient(circle at 70% 60%,rgba(255,255,255,.3) 0 1px,transparent 1.5px),radial-gradient(circle at 45% 80%,rgba(255,255,255,.25) 0 1px,transparent 1.5px),linear-gradient(120deg,#1e1b4b 0%,#6d28d9 55%,#db2777 100%)" },
  candy: { label: "Candy", css: "linear-gradient(120deg,#f9a8d4 0%,#c4b5fd 50%,#93c5fd 100%)" },
  gold: { label: "Gold foil", css: "linear-gradient(120deg,#a16207 0%,#facc15 35%,#fef08a 50%,#eab308 65%,#854d0e 100%)" },
  holo: { label: "Holo", css: "linear-gradient(120deg,#67e8f9 0%,#a78bfa 25%,#f0abfc 50%,#fde68a 75%,#86efac 100%)" },
  midnight: { label: "Midnight", css: "linear-gradient(120deg,#0f172a 0%,#334155 60%,#0f172a 100%)" },
} as const;
export type ProfileCover = keyof typeof PROFILE_COVERS;
export const COVER_IDS = Object.keys(PROFILE_COVERS) as ProfileCover[];

export const FAV_GAMES = [
  { id: "pokemon", label: "Pokémon" },
  { id: "magic", label: "Magic: The Gathering" },
  { id: "riftbound", label: "Riftbound" },
  { id: "onepiece", label: "One Piece" },
  { id: "lorcana", label: "Lorcana" },
  { id: "yugioh", label: "Yu-Gi-Oh!" },
  { id: "gundam", label: "Gundam" },
  { id: "starwars", label: "Star Wars: Unlimited" },
  { id: "fab", label: "Flesh and Blood" },
  { id: "digimon", label: "Digimon" },
  { id: "dragonball", label: "Dragon Ball" },
  { id: "unionarena", label: "Union Arena" },
  { id: "several", label: "A bit of everything" },
] as const;
export type FavGame = (typeof FAV_GAMES)[number]["id"];

export const COLLECTOR_STYLES = [
  { id: "opener", label: "Pack opener" },
  { id: "collector", label: "Collector" },
  { id: "player", label: "Player" },
  { id: "sealed", label: "Sealed keeper" },
  { id: "chaser", label: "Chase-card hunter" },
  { id: "grader", label: "Grading fan" },
  { id: "gifter", label: "Buying gifts" },
  { id: "new", label: "Just starting" },
] as const;
export type CollectorStyle = (typeof COLLECTOR_STYLES)[number]["id"];

export const gameLabel = (id: string | null | undefined) => FAV_GAMES.find((g) => g.id === id)?.label ?? null;
export const styleLabel = (id: string | null | undefined) => COLLECTOR_STYLES.find((s) => s.id === id)?.label ?? null;
export const coverCss = (id: string | null | undefined) => (id && id in PROFILE_COVERS ? PROFILE_COVERS[id as ProfileCover].css : null);

export type ProfileExtras = { profileCover: ProfileCover | null; favGame: FavGame | null; collectorStyle: CollectorStyle | null };

/** The extras a member sent. Each key is optional (left as it is when absent); "" or null clears it; anything off the lists is refused. */
export function checkProfileExtras(raw: unknown): { ok: true; data: Partial<ProfileExtras> } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Nothing to save." };
  const r = raw as Record<string, unknown>;
  const data: Partial<ProfileExtras> = {};
  const one = <T extends string>(key: keyof ProfileExtras, ids: readonly string[], v: unknown): string | null => {
    if (v === undefined) return null;
    if (v === "" || v === null) {
      (data as Record<string, unknown>)[key] = null;
      return null;
    }
    if (typeof v === "string" && ids.includes(v)) {
      (data as Record<string, unknown>)[key] = v as T;
      return null;
    }
    return "Pick one from the list.";
  };
  const err =
    one("profileCover", COVER_IDS, r.cover) ??
    one("favGame", FAV_GAMES.map((g) => g.id), r.game) ??
    one("collectorStyle", COLLECTOR_STYLES.map((s) => s.id), r.style);
  if (err) return { ok: false, error: err };
  if (!Object.keys(data).length) return { ok: false, error: "Nothing to save." };
  return { ok: true, data };
}

// ── The member's own photo ──────────────────────────────────────────────────────────────────────────────────────────────────────
// The browser crops it to a square of UPLOAD_PX and encodes WebP (JPEG where the browser can't), so what arrives is a few KB.
export const UPLOAD_PX = 192;
export const UPLOAD_MAX_CHARS = 60_000; // ~44 KB of image: a 192 px photo is usually 6-15 KB.

/** A photo the member uploaded: a base64 WebP or JPEG data URL, small, whose bytes really are that format. Never SVG, GIF or a URL. */
export function checkAvatarUpload(raw: unknown): { ok: true; image: string } | { ok: false; error: string } {
  if (typeof raw !== "string" || raw.length > UPLOAD_MAX_CHARS) return { ok: false, error: "That photo is too big. Try another one." };
  const m = /^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(raw);
  if (!m) return { ok: false, error: "Use a JPG, PNG or WebP photo." };
  const b64 = m[2];
  if (b64.length < 200 || b64.length % 4 !== 0) return { ok: false, error: "That photo couldn't be read. Try another one." };
  const head = b64ToBytes(b64.slice(0, 24));
  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  const isWebp = String.fromCharCode(...head.slice(0, 4)) === "RIFF" && String.fromCharCode(...head.slice(8, 12)) === "WEBP";
  if ((m[1] === "jpeg" && !isJpeg) || (m[1] === "webp" && !isWebp)) return { ok: false, error: "That photo couldn't be read. Try another one." };
  return { ok: true, image: raw };
}

function b64ToBytes(s: string): number[] {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const out: number[] = [];
  for (let i = 0; i + 3 < s.length; i += 4) {
    const n = (A.indexOf(s[i]) << 18) | (A.indexOf(s[i + 1]) << 12) | (A.indexOf(s[i + 2]) << 6) | A.indexOf(s[i + 3]);
    out.push((n >> 16) & 255, (n >> 8) & 255, n & 255);
  }
  return out;
}

// ── How complete the profile is ────────────────────────────────────────────────────────────────────────────────────────────────
export type CompletenessInput = { handle: string | null; hasPicture: boolean; profileCover: string | null; favGame: string | null; collectorStyle: string | null };
export type CompletenessPart = { key: "name" | "picture" | "cover" | "game" | "style"; label: string; done: boolean };

export function profileParts(p: CompletenessInput): CompletenessPart[] {
  return [
    { key: "name", label: "a community name", done: !!p.handle },
    { key: "picture", label: "a picture", done: p.hasPicture },
    { key: "game", label: "your favourite game", done: !!p.favGame },
    { key: "style", label: "what kind of collector you are", done: !!p.collectorStyle },
    { key: "cover", label: "a cover", done: !!p.profileCover },
  ];
}

export function profileCompleteness(p: CompletenessInput): { done: number; total: number; pct: number; next: CompletenessPart | null } {
  const parts = profileParts(p);
  const done = parts.filter((x) => x.done).length;
  return { done, total: parts.length, pct: Math.round((done / parts.length) * 100), next: parts.find((x) => !x.done) ?? null };
}
