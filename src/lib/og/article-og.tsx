// The guide and blog share image (1200x630): a REAL card or product photo beside the title (owner, 2026-12-18: every guide and
// blog post shows an actual product or card, its link preview included). The photo is lib/article-photo.ts articleSharePhotos():
// the article's own photo hero, else its entry in src/content/article-photos.ts. A photo that cannot be read leaves the words on
// their own, never a broken image. Drawn with the pieces every link picture shares (lib/og/kit-og.tsx).
import React from "react";
import type { ImageResponse } from "next/og";
import { inlinePhoto, OG_GROUND, OG_INK, OG_MUTED, OG_RETRY, OgBrand, ogImage, photoSize } from "@/lib/og/kit-og";

/** At most `max` characters, cut between words. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const room = max - 1; // the ellipsis takes one
  const end = /\w/.test(text[room]) ? text.lastIndexOf(" ", room) : room;
  return `${text.slice(0, Math.max(end, 1)).replace(/[\s,;:.–-]+$/, "")}…`;
}

/** The photo as large as its shape allows: a tall card fills the height, a wide photo takes more of the width. */
export function photoBox(size: { width: number; height: number } | null, product: boolean): { width: number; height: number } {
  const { width: w, height: h } = size ?? { width: 744, height: 1039 };
  const max = product ? { width: 380, height: 400 } : w > h ? { width: 560, height: 420 } : { width: 384, height: 526 };
  const scale = Math.min(max.width / w, max.height / h);
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

export async function articleOgImage(o: {
  kicker: string;
  title: string;
  excerpt: string;
  footer: string;
  /** Real photos, best first; the first one that can be read is drawn. */
  photoSrcs: string[];
}): Promise<ImageResponse> {
  let photo: string | null = null;
  let photoSrc = "";
  for (const src of o.photoSrcs) {
    photo = await inlinePhoto(src);
    if (photo) {
      photoSrc = src;
      break;
    }
  }
  // TCGplayer's and the stores' product photos sit on white, so they get a white plate; card art and our own photos stand on the ground.
  const product = /\/\/(tcgplayer-cdn\.tcgplayer|cdn\.shopify)\.com\//.test(photoSrc);
  const box = photo ? photoBox(photoSize(photo), product) : { width: 0, height: 0 };
  const plate = product ? 24 : 0;
  const right = box.width + 2 * plate;
  const words = photo ? 1200 - 60 - right - 56 - 48 : 1080;
  const titleSize = words < 520 ? (o.title.length > 60 ? 42 : 48) : o.title.length > 70 ? 46 : o.title.length > 42 ? 54 : 64;
  return ogImage(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: OG_GROUND, fontFamily: "Geist" }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: words, height: 630, marginLeft: 60, padding: "52px 0 46px" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <OgBrand />
          <div style={{ display: "flex", marginLeft: 18, marginTop: 3, fontSize: 28, fontWeight: 600, color: OG_MUTED }}>{o.kicker}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", color: OG_INK, fontSize: titleSize, fontWeight: 800, lineHeight: 1.08, letterSpacing: -titleSize * 0.03 }}>{o.title}</div>
          {o.excerpt && <div style={{ display: "flex", marginTop: 18, color: OG_MUTED, fontSize: 27, fontWeight: 600, lineHeight: 1.34 }}>{clip(o.excerpt, photo ? 116 : 150)}</div>}
        </div>
        <div style={{ display: "flex", color: OG_MUTED, fontSize: 24, fontWeight: 600 }}>{o.footer}</div>
      </div>
      {photo && (
        <div
          style={{
            display: "flex",
            marginLeft: 48,
            padding: plate,
            borderRadius: product ? 24 : 18,
            background: product ? "#ffffff" : "transparent",
            boxShadow: "0 14px 30px rgba(0,0,0,0.45)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" aria-hidden="true" width={box.width} height={box.height} style={{ borderRadius: product ? 0 : 18 }} />
        </div>
      )}
    </div>,
    photo || !o.photoSrcs.length ? undefined : OG_RETRY,
  );
}
