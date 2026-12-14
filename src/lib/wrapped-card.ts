// COLLECTOR 2026 WRAPPED (owner, 2026-12-14: "ok lets do it", the untapped-demand research, test 7). A member's own year in
// one story-sized picture (1080×1920, the 9:16 an Instagram or Discord story fills; Reddit and chats show it whole), built
// from THEIR collection only and drawn IN THE BROWSER, like the brag cards (lib/brag-card.ts): no server image, no function,
// nothing about the member sent anywhere. The member decides whether it leaves their phone.
//
// Live from 18 Dec 2026 (Sydney) to the end of 5 Jan 2027 (US Pacific), `wrappedPhase`. Outside it the page says so and
// never 404s. Only numbers the member's collection gives; a stat with no data is left out, never filled in.
//
// `wrappedModel`, `pickPersona`, `wrappedPhase` and `wrappedText` are pure (tests/wrapped.test.ts); `drawWrapped` needs a
// browser. The same file in RiftCompare (TCGEmpire) and TCG Prices (tcgcompare); port fixes by hand.

export const WRAPPED_YEAR = 2026;
/** 18 Dec 2026 00:00 in Sydney. */
export const WRAPPED_OPENS = Date.parse("2026-12-17T13:00:00Z");
/** The end of 5 Jan 2027 in US Pacific time (6 Jan 08:00 UTC). */
export const WRAPPED_CLOSES = Date.parse("2027-01-06T08:00:00Z");
/** The tag every shared link carries (utm_campaign), and the analytics `kind`. */
export const WRAPPED_CAMPAIGN = "wrapped-2026";

export type WrappedPhase = "soon" | "open" | "closed";

/** Before, during or after the window. `preview` (an admin, or ?preview=1) opens it early for a check, never after it closes. */
export function wrappedPhase(now: number, preview = false): WrappedPhase {
  if (now >= WRAPPED_CLOSES) return "closed";
  if (now >= WRAPPED_OPENS || preview) return "open";
  return "soon";
}

/** What a site knows about one member's year. Every field is optional except the totals: unknown stays unknown. */
export interface WrappedStats {
  /** "cards" on a singles binder, "items" where sealed and singles mix */
  noun: "cards" | "items";
  /** units owned now (quantities added up) */
  units: number;
  /** units added during WRAPPED_YEAR */
  addedThisYear: number;
  /** the collection's value today, smallest currency unit; 0 = no price for anything */
  valueCents: number;
  currency: string;
  /** the most valuable line: one copy's price */
  top?: { name: string; cents: number; image?: string | null } | null;
  /** the line that rose most since it was added (only lines with a known starting price) */
  riser?: { name: string; pct: number } | null;
  /** the whole collection's change since its lines were added, where the starting prices are known */
  sincePct?: number | null;
  /** the set (singles binder) or game (mixed collection) with the most units */
  favourite?: { label: string; name: string } | null;
  /** how many different sets or games the collection spans */
  spread?: number;
  /** share of the value in sealed product, 0..1 (null where the site has no sealed) */
  sealedShare?: number | null;
  /** packs the member logged opening this year, and the best hit in them */
  packs?: number;
  bestPull?: string | null;
  /** the month (0-11) the member added the most, in WRAPPED_YEAR */
  busiestMonth?: number | null;
}

export interface Persona {
  key: string;
  name: string;
  line: string;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * The one-word identity the card leads with (the part people screenshot). Decided by the member's own numbers, in this order,
 * so the same collection always gets the same answer. Words a collector would use about themselves, never trading-desk talk
 * (RiftCompare's binder, 2026-09-16: "too money focused for a card GAME").
 */
export function pickPersona(s: WrappedStats): Persona {
  const topShare = s.top && s.valueCents > 0 ? s.top.cents / s.valueCents : 0;
  if ((s.packs ?? 0) >= 24) return { key: "ripper", name: "The Pack Ripper", line: `${s.packs} packs opened in ${WRAPPED_YEAR}` };
  if (s.top && topShare >= 0.4 && s.top.cents >= 2000) return { key: "chaser", name: "The Chase Hunter", line: "One card carries the whole binder" };
  if (s.sincePct != null && s.sincePct >= 15) return { key: "early", name: "The Early Bird", line: `Up ${Math.round(s.sincePct)}% since you added them` };
  if (s.sealedShare != null && s.sealedShare >= 0.5) return { key: "vault", name: "The Sealed Vault", line: "Mostly still in the shrink" };
  if ((s.spread ?? 0) >= 4) return { key: "explorer", name: "The Explorer", line: `${s.spread} ${s.noun === "cards" ? "sets" : "games and sets"} and counting` };
  if (s.units >= 100) return { key: "builder", name: "The Binder Builder", line: `${s.units.toLocaleString("en-US")} ${s.noun} and still going` };
  return { key: "collector", name: "The Collector", line: `${s.units} ${s.units === 1 ? s.noun.replace(/s$/, "") : s.noun}, all yours` };
}

export interface WrappedTile {
  label: string;
  value: string;
  sub?: string;
  tone?: "up" | "down";
}

export interface WrappedModel {
  site: string;
  host: string;
  accent: string;
  year: number;
  persona: Persona;
  value: string;
  valueLabel: string;
  tiles: WrappedTile[];
  image: string | null;
  cta: string;
}

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};
const HEX = /^#[0-9a-f]{6}$/i;

/** True when there is anything worth a Wrapped: at least one unit owned. */
export const hasWrapped = (s: WrappedStats | null | undefined): s is WrappedStats => !!s && s.units > 0;

export function wrappedModel(i: { site: string; host: string; accent: string; stats: WrappedStats; money: (cents: number) => string; cta?: string }): WrappedModel {
  const s = i.stats;
  const tiles: WrappedTile[] = [];
  const noun1 = s.noun.replace(/s$/, "");
  if (s.addedThisYear > 0) tiles.push({ label: `Added in ${WRAPPED_YEAR}`, value: s.addedThisYear.toLocaleString("en-US"), sub: s.addedThisYear === 1 ? noun1 : s.noun });
  if (s.top && s.top.cents > 0) tiles.push({ label: `Top ${noun1}`, value: i.money(s.top.cents), sub: clip(s.top.name, 34) });
  if (s.favourite) tiles.push({ label: `Favourite ${s.favourite.label}`, value: clip(s.favourite.name, 18) });
  if ((s.packs ?? 0) > 0) tiles.push({ label: "Packs opened", value: String(s.packs), sub: s.bestPull ? clip(`Best: ${s.bestPull}`, 34) : undefined });
  if (s.riser && s.riser.pct > 0) tiles.push({ label: "Biggest riser", value: `+${Math.round(s.riser.pct)}%`, sub: clip(s.riser.name, 34), tone: "up" });
  if (s.busiestMonth != null && s.busiestMonth >= 0 && s.busiestMonth < 12) tiles.push({ label: "Busiest month", value: MONTHS[s.busiestMonth] });
  if (tiles.length < 4) tiles.push({ label: "In the collection", value: s.units.toLocaleString("en-US"), sub: s.units === 1 ? noun1 : s.noun });
  return {
    site: clip(i.site, 28),
    host: clip(i.host.replace(/^www\./, ""), 32),
    accent: HEX.test(i.accent) ? i.accent : "#3b82f6",
    year: WRAPPED_YEAR,
    persona: pickPersona(s),
    value: s.valueCents > 0 ? clip(i.money(s.valueCents), 16) : `${s.units.toLocaleString("en-US")}`,
    valueLabel: s.valueCents > 0 ? "My collection is worth today" : `${s.noun} in my collection`,
    tiles: tiles.slice(0, 4),
    image: s.top?.image && (s.top.image.startsWith("/") || s.top.image.startsWith("https://")) ? s.top.image : null,
    cta: clip(i.cta ?? `Get your ${WRAPPED_YEAR} Wrapped`, 30),
  };
}

/** The words that go with the picture: the persona and the value, nothing private beyond what the card shows. */
export function wrappedText(m: WrappedModel): string {
  const worth = m.valueLabel.startsWith("My collection") ? `, worth ${m.value} today` : "";
  return `My ${m.year} collector Wrapped: ${m.persona.name}${worth}. Get yours on ${m.site}:`;
}

// ── Drawing ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

const W = 1080;
const H = 1920;
const font = (w: number, px: number) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, Inter, Arial, sans-serif`;

function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
}

function loadImage(src: string, timeoutMs = 2500): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image();
    if (!src.startsWith("/")) img.crossOrigin = "anonymous";
    const t = setTimeout(() => res(null), timeoutMs);
    img.onload = () => {
      clearTimeout(t);
      res(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      clearTimeout(t);
      res(null);
    };
    img.src = src;
  });
}

function fit(g: CanvasRenderingContext2D, text: string, weight: number, start: number, min: number, width: number): number {
  let size = start;
  g.font = font(weight, size);
  while (g.measureText(text).width > width && size > min) g.font = font(weight, (size -= 4));
  return size;
}

function ellipsis(g: CanvasRenderingContext2D, text: string, width: number): string {
  let t = text;
  while (t.length > 1 && g.measureText(t).width > width) t = `${t.slice(0, -2).trimEnd()}…`;
  return t;
}

/**
 * Draws the story and returns it as a JPEG, or null when the browser can't. Instagram's own buttons cover roughly the top and
 * bottom 250 px of a story, so everything that matters sits between y 220 and 1700.
 */
export async function drawWrapped(m: WrappedModel): Promise<Blob | null> {
  try {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d");
    if (!g) return null;
    const img = m.image ? await loadImage(m.image) : null;

    // Ground: night navy, two soft blooms of the site's colour, confetti dots for the end-of-year feel.
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0b1022");
    bg.addColorStop(1, "#04060d");
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    for (const [x, y, r, a] of [
      [180, 420, 700, 0.55],
      [960, 1500, 760, 0.35],
    ] as const) {
      const glow = g.createRadialGradient(x, y, 20, x, y, r);
      glow.addColorStop(0, withAlpha(m.accent, a));
      glow.addColorStop(1, withAlpha(m.accent, 0));
      g.fillStyle = glow;
      g.fillRect(0, 0, W, H);
    }
    // Fixed confetti (no randomness: the same model draws the same picture, so prepare-ahead and the tap match).
    const dots = ["#facc15", "#f472b6", "#60a5fa", "#4ade80", "#ffffff"];
    // Only in the margins (the top band, the right edge, the bottom band), never over a word.
    for (let n = 0; n < 40; n++) {
      const band = n % 3;
      const x = band === 1 ? 960 + ((n * 37) % 90) : (n * 397) % W;
      const y = band === 0 ? 50 + ((n * 53) % 90) : band === 1 ? 240 + ((n * 211) % 560) : 1730 + ((n * 71) % 150);
      g.fillStyle = withAlpha(dots[n % dots.length], n % 2 ? 0.5 : 0.28);
      rounded(g, x, y, 10 + (n % 4) * 3, 10 + (n % 4) * 3, 4);
      g.fill();
    }

    // Wordmark.
    g.textBaseline = "alphabetic";
    g.textAlign = "left";
    g.fillStyle = m.accent;
    rounded(g, 80, 172, 22, 22, 6);
    g.fill();
    g.fillStyle = "#ffffff";
    g.font = font(800, 40);
    g.fillText(m.site, 118, 194);

    // Title: the year, huge.
    let y = 410;
    g.font = font(900, 190);
    const yr = String(m.year);
    const grad = g.createLinearGradient(80, y - 170, 80 + g.measureText(yr).width, y);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(1, withAlpha(m.accent, 1));
    g.fillStyle = grad;
    g.fillText(yr, 72, y);
    y += 64;
    g.fillStyle = "#e2e8f0";
    g.font = font(800, 56);
    g.fillText("Collector Wrapped", 80, y);

    // The persona, in a pill of the site's colour.
    y += 80;
    g.fillStyle = "#94a3b8";
    g.font = font(700, 32);
    g.fillText("This year I was", 80, y);
    y += 26;
    const ps = fit(g, m.persona.name, 900, 76, 48, W - 220);
    const pw = g.measureText(m.persona.name).width + 72;
    g.fillStyle = m.accent;
    rounded(g, 80, y, pw, ps + 52, (ps + 52) / 2);
    g.fill();
    g.fillStyle = "#0b1022";
    g.fillText(m.persona.name, 116, y + ps + 12);
    y += ps + 52 + 52;
    g.fillStyle = "#cbd5e1";
    g.font = font(600, 34);
    g.fillText(ellipsis(g, m.persona.line, W - 160), 80, y);

    // The value, with the top card beside it when its picture loads cleanly.
    y += 96;
    const artW = img ? 240 : 0;
    const textW = W - 160 - (img ? artW + 40 : 0);
    g.fillStyle = "#94a3b8";
    g.font = font(700, 32);
    g.fillText(ellipsis(g, m.valueLabel, textW), 80, y);
    const vs = fit(g, m.value, 900, 150, 80, textW);
    g.fillStyle = "#ffffff";
    g.fillText(m.value, 76, y + vs + 6);
    if (img) {
      const s = Math.min(artW / img.naturalWidth, 336 / img.naturalHeight);
      const iw = Math.round(img.naturalWidth * s);
      const ih = Math.round(img.naturalHeight * s);
      const ix = W - 80 - iw;
      const iy = y - 70;
      g.save();
      g.translate(ix + iw / 2, iy + ih / 2);
      g.rotate(0.06);
      g.shadowColor = "rgba(0,0,0,0.6)";
      g.shadowBlur = 50;
      g.shadowOffsetY = 20;
      g.fillStyle = "#fff";
      rounded(g, -iw / 2 - 8, -ih / 2 - 8, iw + 16, ih + 16, 22);
      g.fill();
      g.restore();
      g.save();
      g.translate(ix + iw / 2, iy + ih / 2);
      g.rotate(0.06);
      rounded(g, -iw / 2, -ih / 2, iw, ih, 16);
      g.clip();
      g.drawImage(img, -iw / 2, -ih / 2, iw, ih);
      g.restore();
    }
    y = Math.max(y + vs + 64, img ? y + 300 : 0);

    // Four tiles, two by two.
    const gap = 24;
    const tw = (W - 160 - gap) / 2;
    const th = 180;
    m.tiles.forEach((t, n) => {
      const tx = 80 + (n % 2) * (tw + gap);
      const ty = y + Math.floor(n / 2) * (th + gap);
      g.fillStyle = "rgba(255,255,255,0.07)";
      rounded(g, tx, ty, tw, th, 28);
      g.fill();
      g.strokeStyle = "rgba(255,255,255,0.10)";
      g.lineWidth = 2;
      g.stroke();
      g.textAlign = "left";
      g.fillStyle = "#94a3b8";
      g.font = font(700, 28);
      g.fillText(ellipsis(g, t.label.toUpperCase(), tw - 56), tx + 28, ty + 48);
      g.fillStyle = t.tone === "up" ? "#4ade80" : t.tone === "down" ? "#f87171" : "#ffffff";
      fit(g, t.value, 900, 64, 36, tw - 56);
      g.fillText(t.value, tx + 28, ty + 114);
      if (t.sub) {
        g.fillStyle = "#cbd5e1";
        g.font = font(600, 28);
        g.fillText(ellipsis(g, t.sub, tw - 56), tx + 28, ty + 156);
      }
    });

    // Footer: the way back to us, inside the safe area.
    const fy = 1600;
    g.fillStyle = "#ffffff";
    rounded(g, 80, fy, W - 160, 96, 48);
    g.fill();
    g.fillStyle = "#0b1022";
    g.textAlign = "left";
    g.font = font(800, 36);
    g.fillText(m.cta, 124, fy + 61);
    g.textAlign = "right";
    g.fillStyle = withAlpha(m.accent, 1);
    g.font = font(800, 32);
    g.fillText(`${m.host} →`, W - 124, fy + 60);
    g.textAlign = "left";

    return await new Promise<Blob | null>((res) => c.toBlob((b) => res(b), "image/jpeg", 0.92));
  } catch {
    return null;
  }
}

// Drawn ahead in idle time so the phone's share sheet opens inside the tap's short window (as prepareBrag does).
let prepared: { key: string; blob: Promise<Blob | null> } | null = null;
export function prepareWrapped(m: WrappedModel): Promise<Blob | null> {
  const key = JSON.stringify(m);
  if (prepared?.key !== key) prepared = { key, blob: drawWrapped(m) };
  return prepared.blob;
}
