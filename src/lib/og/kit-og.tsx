// The pieces RiftCompare's link pictures share (the picture Reddit, Discord, X and iMessage draw for a link): the real mark and
// name from the site's header, the site's own typeface in two weights, the ground, and real card art (DECISIONS.md, "A link shows
// real cards", 2026-12-22).
//
// Satori (next/og) draws PNG and JPEG only, so art goes through cardImageForOg. Every picture is read here, with a timeout, and
// handed over as a data URL: one that cannot be read is null and the caller leaves it out, never a broken picture and never a 500.
// The build bundles public/ with every route that imports this (the paths below are not known until it runs): next.config.js
// leaves out what satori cannot draw, which is 165 of its 184 MB.
import React from "react";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { GREEN_LIGHT } from "@/lib/brand";
import { cardImageForOg, type CardImageUrls } from "@/lib/card-image-url";
import { asJpeg } from "@/lib/og/jpeg";
import { HOME_OG_IMAGE } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_GROUND = "linear-gradient(120deg, #04131c 0%, #062436 55%, #013951 100%)";
export const OG_INK = "#ffffff";
export const OG_SOFT = "#e8eef3";
export const OG_MUTED = "#9fb3c3";
export const OG_UP = GREEN_LIGHT;
export const OG_DOWN = "#fb7185";

const fontFile = (path: string): ArrayBuffer => {
  const b = readFileSync(path);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

/**
 * Geist (SIL OFL, assets/fonts/Geist-OFL.txt), the site's typeface. The files travel with each picture's function because next.config.js
 * lists them (outputFileTracingIncludes), not because the build finds them here: it does not. The same goes for the mark below.
 * The running-text weight has its kerning table taken out: satori measures a word without kerning and draws it with, which left a
 * wide gap after a long word.
 */
export function ogFonts() {
  return [
    { name: "Geist", data: fontFile(join(process.cwd(), "assets", "fonts", "Geist-SemiBold.woff")), weight: 600 as const, style: "normal" as const },
    { name: "Geist", data: fontFile(join(process.cwd(), "assets", "fonts", "Geist-ExtraBold.woff")), weight: 800 as const, style: "normal" as const },
  ];
}

const mark = () => `data:image/png;base64,${readFileSync(join(process.cwd(), "public", "logo-r-green.png")).toString("base64")}`;

/** The mark alone, quiet and large: the ground of a page that has no card to show yet. */
export function OgMark({ size, style }: { size: number; style?: React.CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={mark()} alt="" aria-hidden="true" width={Math.round(size * 1.017)} height={size} style={{ opacity: 0.16, ...style }} />;
}

/** The mark and name as the site's header draws them. */
export function OgBrand({ height = 46 }: { height?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={mark()} alt="" aria-hidden="true" width={Math.round(height * 1.017)} height={height} />
      <div style={{ display: "flex", marginLeft: Math.round(height * 0.26), fontSize: Math.round(height * 0.7), fontWeight: 800, letterSpacing: -0.6 }}>
        <span style={{ color: OG_INK }}>Rift</span>
        <span style={{ color: GREEN_LIGHT }}>Compare</span>
      </div>
    </div>
  );
}

/** A picture as a data URL: ours from disk or our own site, anyone else's over https. Null when it cannot be read or drawn. */
export async function inlinePhoto(src: string | null | undefined): Promise<string | null> {
  if (!src) return null;
  const path = src.startsWith(`${SITE_URL}/`) ? src.slice(SITE_URL.length) : src;
  try {
    if (path.startsWith("/")) {
      const p = join(process.cwd(), "public", path.split("?")[0]);
      if (existsSync(p)) {
        const type = /\.png$/i.test(p) ? "image/png" : "image/jpeg";
        return `data:${type};base64,${readFileSync(p).toString("base64")}`;
      }
    }
    const r = await fetch(path.startsWith("/") ? `${SITE_URL}${path}` : path, { signal: AbortSignal.timeout(5000) });
    const type = (r.headers.get("content-type") ?? "").split(";")[0];
    if (!r.ok || !/^image\/(jpeg|png)$/.test(type)) return null;
    return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

/** Width and height of a JPEG or PNG data URL, read off its header; null when it says neither. */
export function photoSize(dataUrl: string): { width: number; height: number } | null {
  const b = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  // JPEG: walk the segments to the frame header (SOF0 to SOF15, without the three that are tables).
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) {
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
  }
  return null;
}

// Riot's gallery art is a resizing proxy (lib/card-image-url.ts): the size drawn, as JPEG, is ~40 KB where the PNG is ~1.1 MB.
const RIOT_ART = /^(https:\/\/cmsassets\.rgpub\.io\/sanity\/images\/[^?#]+\.(?:png|jpe?g))(?:\?[^#]*)?$/i;

/** The address of a card's art at about `width` pixels, in a format satori draws; null when the card has none. */
export function ogArtUrl(card: CardImageUrls, width = 480): string | null {
  const src = cardImageForOg(card);
  const riot = src ? RIOT_ART.exec(src) : null;
  return riot ? `${riot[1]}?accountingTag=RB&fm=jpg&w=${width}` : src;
}

/** The art of each card, in order, as data URLs; null where it could not be read. */
export function ogArt(cards: readonly CardImageUrls[], width = 480): Promise<(string | null)[]> {
  return Promise.all(cards.map((c) => inlinePhoto(ogArtUrl(c, width))));
}

const DAY = 86_400;
/** For a picture whose cards or photos could not be read: asked for again in five minutes, not tomorrow. */
export const OG_RETRY = 300;

/**
 * The picture as a response: a JPEG (lib/og/jpeg.ts says why), and a day in the CDN (owner, 2026-10-14: a day or more). It is never
 * served stale while it is redrawn: Reddit, X and Discord copy a picture once, when the link is posted, and keep it.
 */
export function ogImage(element: React.ReactElement, seconds = DAY): Promise<Response> {
  return asJpeg(
    new ImageResponse(element, {
      ...OG_SIZE,
      fonts: ogFonts(),
      // Lower case on purpose: it replaces next/og's own year-long "cache-control" instead of being joined onto it.
      headers: { "cache-control": `public, max-age=${Math.min(seconds, 3600)}, s-maxage=${seconds}` },
    }),
  );
}

/**
 * For a picture that is drawn when it is asked for: if it cannot be, whoever asks gets the home page's own picture, for a minute, so a
 * link never goes out bare. The ops monitor counts that as broken (site:share-pictures). Not for a picture Next keeps itself
 * (`revalidate`): when one of those cannot be redrawn, Next goes on serving the last good one.
 */
export async function orHomePicture(draw: () => Promise<Response>): Promise<Response> {
  try {
    return await draw();
  } catch (e) {
    console.error("[og] a link picture could not be drawn", e);
    return new Response(null, { status: 302, headers: { location: HOME_OG_IMAGE, "cache-control": "public, max-age=0, s-maxage=60" } });
  }
}
