import React from "react";
import { Picture } from "./Picture";
import { headingId } from "@/lib/toc";
import { CardPriceChip } from "./CardPriceChip";
import type { CardTileData } from "./CardTile";

/** Card pages linked in the body → tile data, for inline price chips (ArticleView). */
export type MarkdownCards = Record<string, CardTileData>;

// Minimal, dependency-free markdown renderer for our own article content.
// Supports: ## / ### headings (with stable anchor ids, so the article TOC and
// deep links work), paragraphs, - and 1. lists, > blockquotes, GFM pipe tables,
// --- rules, a block-level image on its own line (![alt](/src.png)), and inline
// **bold**, [links](url) and `code`. (We author the content, so no sanitising of
// arbitrary HTML is needed.)
//
// TABLES were added for the marketplace-comparison and fee-breakdown articles:
// answer engines quote a well-formed <table> far more readily than the same facts
// in prose, and every one of the AI-visibility target queries ("top 10 Riftbound
// TCG marketplaces", "Riftbound card price comparison") is answered by a table.

// A backslash-escaped star (\* in the content, so "\\*" inside an article's
// template literal) is a literal "*": the Signature numbers in "Ziggs 169\*/167
// and Orianna 171\*/167". Unescaped, two such numbers in one paragraph read as
// *italic*; escaped, the backslash used to print and a star inside **bold** or
// a [link](…) broke the match outright (2026-09-29). The escape is
// swapped for a private-use character before parsing, so no pattern below can
// see it, and swapped back to "*" wherever text is emitted.
const STAR = "\uE000";
const unstar = (s: string) => s.replace(/\uE000/g, "*");

function inline(raw: string, kp: string, cards?: MarkdownCards): React.ReactNode[] {
  const text = raw.replace(/\\\*/g, STAR);
  const nodes: React.ReactNode[] = [];
  // Order matters: **bold** before *italic* so the double-star wins.
  const re = /(\*\*([^*]+)\*\*)|(\*([^*\n]+)\*)|(\[([^\]]+)\]\(([^)]+)\))|(`([^`]+)`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) nodes.push(unstar(text.slice(last, m.index)));
    if (m[1]) {
      // Recurse so nested marks render — e.g. **[link](url)** is a linked bold,
      // not the literal "[link](url)" text.
      nodes.push(<strong key={`${kp}b${i}`} className="font-semibold text-white">{inline(m[2], `${kp}b${i}_`, cards)}</strong>);
    } else if (m[3]) {
      nodes.push(<em key={`${kp}i${i}`} className="italic text-slate-200">{inline(m[4], `${kp}i${i}_`, cards)}</em>);
    } else if (m[5]) {
      const href = m[7];
      const ext = /^https?:/i.test(href);
      const card = cards?.[href];
      if (card) {
        nodes.push(
          <CardPriceChip key={`${kp}l${i}`} card={card}>
            {inline(m[6], `${kp}l${i}_`)}
          </CardPriceChip>
        );
        last = m.index + m[0].length;
        i++;
        continue;
      }
      nodes.push(
        <a
          key={`${kp}l${i}`}
          href={href}
          className="text-brand-400 underline hover:text-brand-300"
          {...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {inline(m[6], `${kp}l${i}_`)}
        </a>
      );
    } else if (m[8]) {
      nodes.push(
        <code key={`${kp}c${i}`} className="rounded bg-ink-800 px-1 py-0.5 text-[0.85em] text-slate-200">
          {unstar(m[9])}
        </code>
      );
    }
    last = m.index + m[0].length;
    i++;
  }
  if (last < text.length) nodes.push(unstar(text.slice(last)));
  return nodes;
}

/**
 * Just the inline pass — **bold**, *italic*, [links](url), `code` — with no
 * block wrapper. For places that need marked-up text inside markup they already
 * control (a list item, a table cell, a summary bullet), where the full
 * <Markdown> would nest a <div><p> inside an <li>.
 */
export function InlineMarkdown({ content }: { content: string }) {
  return <>{inline(content, "il")}</>;
}

/**
 * Whether a 358px phone column holds a table without a cell running over two lines: 24px of padding a column, about 7.4px a
 * character, and room for the price chip a card link carries.
 */
export function fitsPhone(head: string[], rows: string[][]): boolean {
  const plain = (cell: string) =>
    cell.replace(/\[([^\]]*)\]\(([^)]*)\)/g, (_, label: string, href: string) => (href.startsWith("/card/") ? `${label} US$000.00` : label)).replace(/[*`]/g, "");
  const chars = head.map((h, j) => {
    const cells = [h, ...rows.map((r) => r[j] ?? "")].map(plain);
    const longestWord = Math.max(...cells.flatMap((c) => c.split(/\s+/)).map((w) => w.length));
    return Math.max(longestWord, Math.max(...cells.map((c) => c.length)) / 2);
  });
  return chars.reduce((sum, n) => sum + n, 0) * 7.4 + head.length * 24 <= 358;
}

export function Markdown({ content, cards }: { content: string; cards?: MarkdownCards }) {
  const lines = content.replace(/\r\n/g, "\n").trim().split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;
  const isBreak = (l: string) => /^(#{2,3}\s|[-*]\s|\d+\.\s|---\s*$|!\[|\||>\s)/.test(l.trim());

  // Mirrors extractToc()'s duplicate-suffix rule so heading ids and TOC hrefs
  // agree even when two sections share a title.
  const headingSeen = new Map<string, number>();
  const nextHeadingId = (text: string) => {
    const base = headingId(text);
    const n = (headingSeen.get(base) ?? 0) + 1;
    headingSeen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) { i++; continue; }

    if (trimmed === "---") { blocks.push(<hr key={key++} className="my-6 border-ink-700" />); i++; continue; }

    // Block-level image on its own line: ![alt/caption](/src.png)
    const img = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (img) {
      const [, alt, src] = img;
      blocks.push(
        <figure key={key++} className="my-6">
          {/* <Picture> serves the WebP rendition with the original as fallback and
              stamps the intrinsic width/height from public/image-manifest.json, so
              an article illustration can't shift the layout as it loads. */}
          <Picture
            src={src}
            alt={alt}
            sizes="(max-width: 768px) 100vw, 768px"
            className="h-auto w-full rounded-xl border border-ink-700"
          />
          {alt && <figcaption className="mt-2 text-center text-xs text-slate-500">{alt}</figcaption>}
        </figure>
      );
      i++;
      continue;
    }
    // Headings carry the same anchor id the TOC links to (lib/toc.ts), with the
    // -2/-3 suffix applied identically so a repeated heading text can't collide.
    // scroll-mt-header (globals.css) is the header-aware anchor offset: the
    // header is two rows (125px) below xl, so the old scroll-mt-24 (96px) landed
    // a TOC jump under it on phones and tablets (2026-09-23). The h3 steps up to
    // text-lg from sm because the body goes to 17px there, and a 16px ### would
    // read smaller than the paragraphs under it.
    if (trimmed.startsWith("### ")) {
      const text = trimmed.slice(4);
      blocks.push(<h3 key={key} id={nextHeadingId(text)} className="mb-2 mt-6 scroll-mt-header text-base font-bold text-white sm:max-w-[40rem] sm:text-lg">{inline(text, `h${key++}`)}</h3>);
      i++;
      continue;
    }
    if (trimmed.startsWith("## ")) {
      const text = trimmed.slice(3);
      blocks.push(<h2 key={key} id={nextHeadingId(text)} className="mb-3 mt-10 scroll-mt-header text-xl font-extrabold leading-snug text-white sm:max-w-[40rem] sm:text-2xl">{inline(text, `h${key++}`)}</h2>);
      i++;
      continue;
    }

    // GFM pipe table: a header row, a |---|---| separator, then body rows.
    if (trimmed.startsWith("|") && /^\|?[\s:-]*\|[\s|:-]*$/.test((lines[i + 1] ?? "").trim()) && (lines[i + 1] ?? "").includes("-")) {
      const cells = (row: string) =>
        row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
      const head = cells(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(cells(lines[i]));
        i++;
      }
      const scrolls = head.length > 2 && !fitsPhone(head, rows);
      const headText = head.map((h) => h.replace(/\*\*|`/g, "")).join(", ");
      blocks.push(
        // Wide tables scroll inside their own container rather than making the
        // whole article scroll sideways on a phone.
        //  - Tables with 3+ columns keep the 32rem floor and scroll: squeezing
        //    the 3-column pokemon-collector-to-riftbound table into 356px made
        //    its rows 357px tall instead of 137 (2026-09-23). A table of short
        //    cells drops it (2026-12-22, fitsPhone): the floor hid the release
        //    dates of the sets-in-order guide off the right of every phone.
        //  - 2-column tables drop the floor and fit the phone column. At 390 the
        //    2-column "Adjustment | Typical effect" table was 512px wide in a
        //    358px box, which hid 154px mid-sentence; it now fits at 356px.
        //  - Only the scrolling tables are focusable, labelled regions, so a
        //    keyboard user can scroll them; a 2-column table that no longer
        //    scrolls would just be a useless tab stop.
        <div
          key={key}
          className="my-5 overflow-x-auto rounded-xl border border-ink-700"
          {...(scrolls ? { tabIndex: 0, role: "region", "aria-label": `Table: ${headText}` } : {})}
        >
          <table className={`w-full border-collapse text-left text-sm ${scrolls ? "min-w-[32rem]" : ""}`}>
            <thead>
              <tr className="bg-ink-850">
                {head.map((c, j) => (
                  <th key={j} scope="col" className="border-b border-ink-700 px-3 py-2 font-semibold text-white">
                    {inline(c, `th${key}-${j}`, cards)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="odd:bg-ink-900/40">
                  {r.map((c, ci) => (
                    <td key={ci} className="border-b border-ink-800 px-3 py-2 align-top text-slate-300">
                      {inline(c, `td${key}-${ri}-${ci}`, cards)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      key++;
      continue;
    }

    if (trimmed.startsWith("> ")) {
      const quoted: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        quoted.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <blockquote key={key} className="my-5 rounded-r-lg border-l-2 border-ink-600 bg-ink-900/60 px-4 py-3 text-slate-300 sm:max-w-[40rem]">
          {inline(quoted.join(" "), `q${key++}`, cards)}
        </blockquote>
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) { items.push(lines[i].trim().replace(/^[-*]\s+/, "")); i++; }
      blocks.push(
        <ul key={key} className="my-4 list-disc space-y-1.5 pl-5 leading-relaxed text-slate-300 marker:text-slate-500 sm:max-w-[40rem]">
          {items.map((it, j) => <li key={j}>{inline(it, `u${key}-${j}`, cards)}</li>)}
        </ul>
      );
      key++;
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) { items.push(lines[i].trim().replace(/^\d+\.\s+/, "")); i++; }
      blocks.push(
        <ol key={key} className="my-4 list-decimal space-y-1.5 pl-5 leading-relaxed text-slate-300 marker:text-slate-500 sm:max-w-[40rem]">
          {items.map((it, j) => <li key={j}>{inline(it, `o${key}-${j}`, cards)}</li>)}
        </ol>
      );
      key++;
      continue;
    }

    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !isBreak(lines[i])) { para.push(lines[i].trim()); i++; }
    blocks.push(<p key={key} className="my-4 leading-relaxed text-slate-300 sm:max-w-[40rem]">{inline(para.join(" "), `p${key++}`, cards)}</p>);
  }

  // Reading measure (2026-09-23): phones stay at 15px. From sm the body is 17px
  // and prose (p, lists, blockquotes, headings) is capped at 40rem, which took
  // the collection-worth guide's longest paragraphs from 92-106 characters per
  // line at 1440/1920 (82-96 at 768) to 64-73. Tables and figures are not capped
  // and keep the full 768px column.
  return <div className="text-[15px] sm:text-[17px]">{blocks}</div>;
}
