import { ImageResponse } from "next/og";
import { existsSync, readFileSync } from "node:fs";
import { currentGiveaway, sydneyDate } from "@/lib/giveaway";
import { join } from "node:path";
import sharp from "sharp";
import { asJpeg } from "@/lib/og/jpeg";

// /giveaway's share card (owner, 2026-11-19: "the link thumbnail should be really nice"). The prize itself, from the
// site's own card-art copy (assets/og/giveaway-mf-captain.jpg, made from public/card-art), so the image needs no
// network and no database and is prerendered once per build. No live count: every platform caches the image.
// Text stays inside x 60-1140, nothing essential below ~560 (Reddit and X overlay the domain there).
export const runtime = "nodejs";
export const revalidate = 86400; // rolls to the next round within a day of the close (owner, 2026-12-03)
export const alt = "Free Riftbound giveaway: win a Riftbound card. Worldwide, free to enter.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";

const GOLD = "#f5c451";
const BRAND = "#34d17e";

function file(...p: string[]): Buffer {
  return readFileSync(join(process.cwd(), ...p));
}

/** Satori draws only JPEG and PNG, so a fetched picture (a card's WebP, or a square product shot with a white border) is trimmed and re-encoded as PNG. */
async function fetchArt(url: string): Promise<{ src: string; ratio: number } | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok || !/^image\//.test(r.headers.get("content-type") ?? "")) return null;
    const raw = Buffer.from(await r.arrayBuffer());
    let out: Buffer;
    try {
      out = await sharp(raw).trim({ threshold: 12 }).resize({ height: 760, withoutEnlargement: true }).png().toBuffer();
    } catch {
      out = await sharp(raw).resize({ height: 760, withoutEnlargement: true }).png().toBuffer();
    }
    const m = await sharp(out).metadata();
    return { src: `data:image/png;base64,${out.toString("base64")}`, ratio: (m.width ?? 5) / (m.height ?? 7) };
  } catch {
    return null;
  }
}

export default async function OgImage() {
  const fontBuf = file("assets", "fonts", "Inter-ExtraBold.ttf");
  const font = fontBuf.buffer.slice(fontBuf.byteOffset, fontBuf.byteOffset + fontBuf.byteLength) as ArrayBuffer;
  const G = currentGiveaway();
  // The prize art is a copy in assets/og/giveaway-<key>.jpg; a round with no copy yet reads the card's own picture
  // (the round's imageUrl, then ogImageUrl) once, because this image is cached a day. Any failure draws the card without a picture.
  const artPath = join("assets", "og", G.key === "mf-captain-2026-12" ? "giveaway-mf-captain.jpg" : `giveaway-${G.key}.jpg`);
  let art: { src: string; ratio: number } | null = existsSync(join(process.cwd(), artPath))
    ? { src: `data:image/jpeg;base64,${file(artPath).toString("base64")}`, ratio: 340 / 475 }
    : null;
  for (const u of [G.imageUrl, G.ogImageUrl]) {
    if (art || !u) continue;
    art = await fetchArt(u);
  }
  const name = G.prize.split(" (")[0];
  const detail = G.prize.includes("(") ? G.prize.replace(/^[^(]*\(/, "").replace(/\)$/, "") : G.prizeShort;
  const closes = sydneyDate(G.closesAt).replace(/ 20\d\d$/, "").replace(/ (\w{3})\w+$/, " $1");
  const chip = (t: string) => (
    <div
      style={{
        display: "flex",
        padding: "9px 18px",
        marginRight: 12,
        borderRadius: 12,
        background: "rgba(255,255,255,0.09)",
        border: "2px solid rgba(255,255,255,0.22)",
        color: "#ffffff",
        fontSize: 24,
        fontWeight: 800,
        letterSpacing: 1,
      }}
    >
      {t}
    </div>
  );
  return asJpeg(new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "radial-gradient(circle at 76% 46%, #8a3d12 0%, #3a1a14 34%, #0b0f17 78%)",
          fontFamily: "Inter",
          padding: "48px 60px 76px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 680 }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 50,
                height: 50,
                borderRadius: 14,
                background: BRAND,
                color: "#1e3043",
                fontSize: 32,
                fontWeight: 800,
                marginRight: 14,
              }}
            >
              R
            </div>
            <div style={{ display: "flex", fontSize: 36, fontWeight: 800, letterSpacing: -1 }}>
              <span style={{ color: "#ffffff" }}>Rift</span>
              <span style={{ color: BRAND }}>Compare</span>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                display: "flex",
                alignSelf: "flex-start",
                padding: "8px 18px",
                borderRadius: 999,
                background: GOLD,
                color: "#1b1206",
                fontSize: 24,
                fontWeight: 800,
                letterSpacing: 2,
              }}
            >
              FREE GIVEAWAY · WORLDWIDE
            </div>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 20, color: "#ffffff", lineHeight: 1, letterSpacing: -2 }}>
              <span style={{ fontSize: 56, color: GOLD }}>WIN</span>
              <span style={{ fontSize: name.length > 22 ? 70 : name.length > 14 ? 92 : 112, marginTop: 4 }}>{name}</span>
            </div>
            <div style={{ display: "flex", marginTop: 16, fontSize: 30, color: "#fde7b0" }}>{detail}</div>
          </div>

          <div style={{ display: "flex" }}>
            {chip("FREE ENTRY")}
            {chip("SHIPPED FREE")}
            {chip(`ENDS ${closes.toUpperCase()}`)}
          </div>
        </div>

        {art && (
          <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
            <div
              style={{
                display: "flex",
                borderRadius: 26,
                padding: 7,
                background: `linear-gradient(160deg, ${GOLD} 0%, #ff8a3d 55%, ${BRAND} 100%)`,
                boxShadow: "0 0 110px rgba(255,150,50,0.7)",
                transform: "rotate(5deg)",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={art.src} alt={G.prize} width={Math.round(500 * Math.min(art.ratio, 1))} height={500} style={{ borderRadius: 20 }} />
            </div>
          </div>
        )}
      </div>
    ),
    { ...size, fonts: [{ name: "Inter", data: font, weight: 800, style: "normal" }] },
  ));
}
