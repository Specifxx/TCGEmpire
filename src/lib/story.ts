// Scroll-driven blocks for a guide: a shelf of product photos, a row of figures, a timeline that draws itself as you read, and bars that
// grow to their number. Plain HTML strings with src/styles/story.css: no script, every word and figure is in the page, and the motion
// (CSS scroll timelines) only runs where the browser has it and the reader has not asked for less motion.
export interface StoryPhoto { src: string | number; alt: string; href?: string }
export interface StoryStop { when: string; title: string; text: string; photo?: StoryPhoto; soon?: boolean }
export interface StoryBar { label: string; value: number; show: string; before?: number; beforeShow?: string; note?: string }

const esc = (s: string) => s.replace(/&(?!\w+;|#\d+;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A number is a TCGplayer product id: its own photo, hotlinked, never copied. */
const url = (src: string | number) => (typeof src === "number" ? `https://tcgplayer-cdn.tcgplayer.com/product/${src}_in_1000x1000.jpg` : src);

function photo(p: StoryPhoto, cls: string, eager = false): string {
  const img = `<img src="${esc(url(p.src))}" alt="${esc(p.alt)}" width="400" height="400" loading="${eager ? "eager" : "lazy"}" decoding="async" referrerpolicy="no-referrer">`;
  return p.href ? `<a class="${cls}" href="${esc(p.href)}">${img}</a>` : `<span class="${cls}">${img}</span>`;
}

/** A row of product photos that settle into place and slide as the page scrolls. */
export const storyShelf = (photos: StoryPhoto[]): string =>
  `<div class="st st-shelf"><div class="st-row">${photos.map((p, i) => photo(p, `st-card st-c${i % 5}`, i < 3)).join("")}</div></div>`;

/** Two to four figures. `show` is what is read; nothing counts up, so nothing is ever briefly wrong. */
export const storyFigures = (items: { show: string; label: string }[]): string =>
  `<ul class="st st-figs">${items.map((x) => `<li><strong>${x.show}</strong> <span>${x.label}</span></li>`).join("")}</ul>`;

/** Dated stops down a line that fills as you scroll. `title` and `text` may hold links and live price tokens. */
export const storyTimeline = (stops: StoryStop[]): string =>
  `<div class="st st-time"><span class="st-rail" aria-hidden="true"><span class="st-fill"></span></span><ol>${stops
    .map(
      (s) =>
        `<li class="st-stop${s.soon ? " st-soon" : ""}${s.photo ? "" : " st-bare"}"><span class="st-dot" aria-hidden="true"></span>${s.photo ? photo(s.photo, "st-photo") : ""}<div class="st-text"><p class="st-when">${s.when}</p><h3>${s.title}</h3><p>${s.text}</p></div></li>`,
    )
    .join("")}</ol></div>`;

/** Bars on one scale: the solid bar is `value`, the outline behind it `before`. */
export function storyBars(caption: string, bars: StoryBar[]): string {
  const max = Math.max(...bars.flatMap((b) => [b.value, b.before ?? 0]));
  const w = (n: number) => `${Math.max(1, Math.round((n / max) * 1000) / 10)}%`;
  return `<figure class="st st-bars"><figcaption>${caption}</figcaption><ul>${bars
    .map(
      (b) =>
        `<li><p class="st-label"><span>${b.label}</span> <strong>${b.show}</strong></p><span class="st-track" aria-hidden="true">${b.before ? `<span class="st-was" style="width:${w(b.before)}"></span>` : ""}<span class="st-bar" style="width:${w(b.value)}"></span></span>${b.beforeShow || b.note ? `<p class="st-note">${[b.beforeShow, b.note].filter(Boolean).join(" · ")}</p>` : ""}</li>`,
    )
    .join("")}</ul></figure>`;
}
