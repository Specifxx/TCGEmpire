"use client";

import { type CSSProperties } from "react";
import type { Story } from "@/lib/price-story";
import { StoryLink, storyEvent, useStoryKey } from "./story-site";

// What else the site does, in tiles that play as the page scrolls past them (owner, 2027-01-02: "can we also copy some of the homepage animations
// that https://dextcg.com/#features ... and put it on our card engine for all our tcg websites?"; the style of motion only, nothing of that site's).
// Two rows of real products drift past each other, a price alert lands, a binder page fills, the markets line up, and where the site has a card
// scanner a beam reads a card. The same file on every card site; its links and its words come from HomeStory.tsx. All motion is CSS tied to the
// scroll itself (globals.css `tiles:start`): it runs as fast as the visitor scrolls, backwards too, and skips nothing. The words never move or wait,
// and without that CSS, or under reduced motion, every tile simply stands finished.
export interface TilePic {
  name: string;
  img: string;
}
export interface TileLink {
  href: string;
  label: string;
}
export interface MovingTilesProps {
  stories: Partial<Record<string, Story>>;
  only?: string;
  first: string;
  /** Real products with a photo, the ones people open most first. Fewer than eight and the rows are left out. */
  pics: TilePic[];
  browse: TileLink;
  /** Where the visitor's own cards and boxes are kept. */
  collection: TileLink;
  /** The card the beam reads, on a site with a scanner page. */
  scan?: TileLink & { img: string; name: string; note: string };
}

const at = (i: number) => ({ "--i": i }) as CSSProperties;
const Pic = ({ p, size }: { p: TilePic; size: number }) => <img src={p.img} alt={p.name} width={size} height={size} loading="lazy" decoding="async" />;

export function MovingTiles({ stories, only, first, pics, browse, collection, scan }: MovingTilesProps) {
  const mine = useStoryKey(only);
  const s = stories[mine] ?? stories[first];
  if (!s) return null;
  const half = Math.ceil(pics.length / 2);
  const markets = Object.entries(stories).filter((e): e is [string, Story] => !!e[1]);
  return (
    <section className="mt" aria-labelledby="mt-h" data-moving-tiles="">
      <h2 id="mt-h">More than a list of prices</h2>
      <div className="mt-grid" style={{ "--t": 2 + (markets.length > 2 ? 1 : 0) + (scan ? 1 : 0) } as CSSProperties}>
        {pics.length >= 8 && (
          <div className="mt-tile mt-wide">
            <div className="mt-words">
              <h3>Boxes, cases, packs and decks</h3>
              <p>Each one has its own page, with every store we read and what it asks today.</p>
              <StoryLink href={browse.href} onClick={() => storyEvent("tile:browse")}>
                {browse.label} <span aria-hidden="true">→</span>
              </StoryLink>
            </div>
            <div className="mt-rows" aria-hidden="true">
              {[pics.slice(0, half), pics.slice(half)].map((row, i) => (
                <div key={i} className="mt-row">
                  {/* Twice, so the row is longer than the widest window it drifts across. */}
                  {[...row, ...row].map((p, j) => (
                    <span key={j} className="mt-pic">
                      <Pic p={p} size={120} />
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="mt-tile">
          <div className="mt-scene mt-alert" aria-hidden="true">
            <span className="mt-big">{s.img && <Pic p={{ name: s.name, img: s.img }} size={120} />}</span>
            <span className="mt-note">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0" />
              </svg>
              <span>
                <b>Tell me under {s.rows[0].price}</b>
                {s.name}
              </span>
            </span>
          </div>
          <div className="mt-words">
            <h3>Name your price</h3>
            <p>Set an alert on any product. One email when a store goes under it.</p>
            <StoryLink href={s.href} onClick={() => storyEvent("tile:alert")}>
              Try it on this one <span aria-hidden="true">→</span>
              <span className="sr-only"> ({s.name})</span>
            </StoryLink>
          </div>
        </div>
        <div className="mt-tile">
          <div className="mt-scene mt-binder" aria-hidden="true">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className="mt-pocket" style={at(i)}>
                {pics[i] && <Pic p={pics[i]} size={72} />}
              </span>
            ))}
          </div>
          <div className="mt-words">
            <h3>Keep what you own</h3>
            <p>Add what you have and see what it is all worth today.</p>
            <StoryLink href={collection.href} onClick={() => storyEvent("tile:collection")}>
              {collection.label} <span aria-hidden="true">→</span>
            </StoryLink>
          </div>
        </div>
        {markets.length > 2 && (
          <div className="mt-tile">
            <div className="mt-scene mt-places" aria-hidden="true">
              {markets.slice(0, 5).map(([k, m], i) => (
                <span key={k} className="mt-place" style={at(i)}>
                  {m.img && <Pic p={{ name: m.name, img: m.img }} size={36} />}
                  <i>{m.place.replace(/^the /, "")}</i>
                  <b>{m.rows[0].price}</b>
                </span>
              ))}
            </div>
            <div className="mt-words">
              <h3>Your country, its own stores</h3>
              <p>Every price stays in the currency the store charges. Nothing is converted.</p>
            </div>
          </div>
        )}
        {scan && (
          <div className="mt-tile">
            <div className="mt-scene mt-scan" aria-hidden="true">
              <span className="mt-card">
                <Pic p={scan} size={200} />
                <i className="mt-beam" />
                <i className="mt-corners" />
              </span>
              <span className="mt-read">{scan.name}</span>
            </div>
            <div className="mt-words">
              <h3>Scan a card</h3>
              <p>{scan.note}</p>
              <StoryLink href={scan.href} onClick={() => storyEvent("tile:scan")}>
                {scan.label} <span aria-hidden="true">→</span>
              </StoryLink>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
