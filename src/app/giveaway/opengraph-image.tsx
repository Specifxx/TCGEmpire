import { ImageResponse } from "next/og";
import { existsSync, readFileSync } from "node:fs";
import { currentGiveaway, sydneyDate } from "@/lib/giveaway";
import { join } from "node:path";

// /giveaway's share card (owner, 2026-11-19: "the link thumbnail should be really nice"). The prize itself, from the
// site's own card-art copy (assets/og/giveaway-mf-captain.jpg, made from public/card-art), so the image needs no
// network and no database and is prerendered once per build. No live count: every platform caches the image.
// Text stays inside x 60-1140, nothing essential below ~560 (Reddit and X overlay the domain there).
export const runtime = "nodejs";
export const revalidate = 86400; // rolls to the next round within a day of the close (owner, 2026-12-03)
export const alt = "Free Riftbound giveaway: win a Riftbound card. Worldwide, free to enter.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const GOLD = "#f5c451";
const BRAND = "#34d17e";

function file(...p: string[]): Buffer {
  return readFileSync(join(process.cwd(), ...p));
}

export default async function OgImage() {
  const fontBuf = file("assets", "fonts", "Inter-ExtraBold.ttf");
  const font = fontBuf.buffer.slice(fontBuf.byteOffset, fontBuf.byteOffset + fontBuf.byteLength) as ArrayBuffer;
  const G = currentGiveaway();
  // The prize art is a copy in assets/og/giveaway-<key>.jpg; a round with no copy yet draws the card without its picture.
  const artPath = join("assets", "og", G.key === "mf-captain-2026-12" ? "giveaway-mf-captain.jpg" : `giveaway-${G.key}.jpg`);
  let art: string | null = existsSync(join(process.cwd(), artPath)) ? `data:image/jpeg;base64,${file(artPath).toString("base64")}` : null;
  if (!art && G.ogImageUrl) {
    // No copy yet: read the prize's JPEG once (this image is cached a day) and inline it. Any failure draws the card without a picture.
    try {
      const r = await fetch(G.ogImageUrl, { signal: AbortSignal.timeout(4000) });
      const type = r.headers.get("content-type") ?? "";
      if (r.ok && /^image\/(jpeg|png)/.test(type)) art = `data:${type.split(";")[0]};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
    } catch {
      /* no picture */
    }
  }
  const lead = G.title.replace(/^Win an? /, "");
  const closes = sydneyDate(G.closesAt).replace(/ 20\d\d$/, "").replace(/ (\w{3})\w+$/, " $1");
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "radial-gradient(circle at 80% 50%, #5a2a10 0%, #24161a 38%, #0b0f17 100%)",
          fontFamily: "Inter",
          padding: "52px 64px 72px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 700 }}>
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
                background: "rgba(245,196,81,0.16)",
                border: `2px solid ${GOLD}`,
                color: GOLD,
                fontSize: 24,
                fontWeight: 800,
                letterSpacing: 2,
              }}
            >
              FREE GIVEAWAY · WORLDWIDE
            </div>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 22, color: "#ffffff", lineHeight: 1.02, letterSpacing: -2 }}>
              <span style={{ fontSize: 58, color: "#cbd5e1" }}>Win</span>
              <span style={{ fontSize: lead.length > 22 ? 64 : 84 }}>{lead.split(" (")[0]}</span>
            </div>
            <div style={{ display: "flex", marginTop: 18, fontSize: 30, color: GOLD }}>{G.prize.replace(/^[^(]*\(/, "").replace(/\)$/, "")}</div>
          </div>

          <div style={{ display: "flex", fontSize: 26, color: "#cbd5e1" }}>Free entry · shipping on us · closes {closes}</div>
        </div>

        {art && (
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
          <div
            style={{
              display: "flex",
              borderRadius: 22,
              padding: 6,
              background: `linear-gradient(160deg, ${GOLD} 0%, ${BRAND} 100%)`,
              boxShadow: "0 0 80px rgba(245,151,51,0.55)",
              transform: "rotate(4deg)",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={art} alt={G.prize} width={340} height={475} style={{ borderRadius: 17 }} />
          </div>
        </div>
      )}
      </div>
    ),
    { ...size, fonts: [{ name: "Inter", data: font, weight: 800, style: "normal" }] },
  );
}
