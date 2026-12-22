import { REVEAL_KIND_LABEL, revealDayLabel } from "@/lib/reveals/legacy";
import { getLegacyRevealLog, revealImageSrc } from "@/lib/reveals/legacy-live";
import { SITE_URL } from "@/lib/site";

// RSS of Legacy reveals (2026-12-17, Legacy spoiler gallery): one item per
// revealed printing, newest first, from the reveal log alone (no database read).
// A static file, drawn again when a new card reaches main (lib/reveals/legacy-live.ts)
// and once a day. Discord and feed readers follow it; each item links the set
// page's gallery and credits its source.
export const dynamic = "force-static";
export const revalidate = 86400;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function GET() {
  const items = [...(await getLegacyRevealLog())]
    .sort((a, b) => (a.revealedAt < b.revealedAt ? 1 : a.revealedAt > b.revealedAt ? -1 : a.collectorNumber.localeCompare(b.collectorNumber)))
    .slice(0, 100);
  const link = `${SITE_URL}/sets/legacy#legacy-reveals`;
  const body = items
    .map((e) => {
      const img = new URL(revealImageSrc(e), SITE_URL).href;
      const desc = `${REVEAL_KIND_LABEL[e.kind]}: revealed ${revealDayLabel(e.revealedAt.slice(0, 10))} by ${e.shownBy} (${e.source.name}).${e.note ? ` ${e.note}` : ""}`;
      return `<item><title>${esc(`${e.name} (Legacy ${e.collectorNumber})`)}</title><link>${esc(link)}</link><guid isPermaLink="false">${esc(e.externalId)}</guid><pubDate>${new Date(e.revealedAt).toUTCString()}</pubDate><description>${esc(desc)}</description><enclosure url="${esc(img)}" type="image/jpeg" length="0"/></item>`;
    })
    .join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Riftbound Legacy reveals — RiftCompare</title><link>${esc(link)}</link><description>Every Riftbound Legacy card as it is revealed, official or captured from streams and events, with its source.</description><language>en</language>${body}</channel></rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
