// The guide and blog share image (1200x630): a REAL card or product photo beside the title (owner, 2026-12-18:
// every guide and blog post shows an actual product or card, its link preview included). The photo is
// lib/article-photo.ts articleSharePhoto(): the article's own photo hero, else its entry in
// src/content/article-photos.ts. It is inlined as a data URL (satori draws JPG and PNG, not WebP); a photo that
// cannot be read draws the old text card, never a broken image.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE_URL } from "@/lib/site";

const BRAND = "#34d17e"; // lib/brand.ts ORANGE_LIGHT (2026-10-16 rebrand)
export const ARTICLE_OG_SIZE = { width: 1200, height: 630 };

export async function inlinePhoto(src: string | undefined): Promise<string | null> {
  if (!src) return null;
  try {
    if (src.startsWith("/")) {
      const p = join(process.cwd(), "public", src.split("?")[0]);
      if (existsSync(p)) {
        const type = /\.png$/i.test(p) ? "image/png" : "image/jpeg";
        return `data:${type};base64,${readFileSync(p).toString("base64")}`;
      }
    }
    const r = await fetch(src.startsWith("/") ? `${SITE_URL}${src}` : src, { signal: AbortSignal.timeout(5000) });
    const type = (r.headers.get("content-type") ?? "").split(";")[0];
    if (!r.ok || !/^image\/(jpeg|png)$/.test(type)) return null;
    return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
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
    if (photo) { photoSrc = src; break; }
  }
  // TCGplayer's product photos sit on white; card art and our own photos sit on the page's dark ground.
  const plate = /tcgplayer-cdn/.test(photoSrc) ? "#ffffff" : "rgba(255,255,255,0.04)";
  const textWidth = photo ? 660 : 1056;
  const titleSize = o.title.length > 60 ? 44 : o.title.length > 40 ? 52 : 62;
  const excerpt = o.excerpt.length > (photo ? 110 : 120) ? `${o.excerpt.slice(0, photo ? 107 : 117)}...` : o.excerpt;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          padding: "56px 64px",
          background: "linear-gradient(135deg, #04131c 0%, #062436 55%, #013951 100%)",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: textWidth }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 52,
                height: 52,
                borderRadius: 14,
                background: BRAND,
                color: "#1e3043",
                fontSize: 32,
                fontWeight: 800,
                marginRight: 16,
              }}
            >
              R
            </div>
            <div style={{ display: "flex", color: "#e2e8f0", fontSize: 28, fontWeight: 700, marginRight: 22 }}>RiftCompare</div>
            <div
              style={{
                display: "flex",
                padding: "6px 16px",
                borderRadius: 999,
                background: "rgba(30,166,92,0.15)",
                border: `2px solid ${BRAND}`,
                color: BRAND,
                fontSize: 20,
                fontWeight: 800,
                textTransform: "uppercase",
                letterSpacing: 2,
              }}
            >
              {o.kicker}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center", marginTop: 16 }}>
            <div style={{ display: "flex", color: "#ffffff", fontSize: titleSize, fontWeight: 800, lineHeight: 1.1, letterSpacing: -1 }}>
              {o.title}
            </div>
            {excerpt && (
              <div style={{ display: "flex", color: "#94a3b8", fontSize: 26, lineHeight: 1.4, marginTop: 18 }}>{excerpt}</div>
            )}
          </div>
          <div style={{ display: "flex", color: "#64748b", fontSize: 24, fontWeight: 600 }}>{o.footer}</div>
        </div>
        {photo && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginLeft: 36,
              width: 376,
              height: 518,
              borderRadius: 20,
              background: plate,
              padding: 14,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt={o.title} width={348} height={490} style={{ objectFit: "contain", borderRadius: 12 }} />
          </div>
        )}
      </div>
    ),
    ARTICLE_OG_SIZE,
  );
}
