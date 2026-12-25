import { cardArtThumb, cardImageSrc, type CardImageUrls } from "@/lib/card-image-url";

/**
 * The light behind a card, box or set page (owner, 2026-12-25: "change the design of like the homepage and all the other pages as well"):
 * the page's own picture, enlarged and blurred across the top, so every page takes its colour from what it is about. Decorative: hidden
 * from readers, behind the content, and it takes no space. `src` is a picture the page draws anyway, so it is one small extra file at most.
 * Styles: globals.css, `show:start`.
 */
export function PageStage({ src: given, card }: { src?: string | null; card?: CardImageUrls }) {
  const src = card ? cardImageSrc(card) : given;
  if (!src) return null;
  return (
    <div className="page-stage" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cardArtThumb(src)} alt="" aria-hidden="true" width={320} height={447} loading="lazy" decoding="async" className="show-glow" />
    </div>
  );
}

/** Three of the set's cards fanned at the side of its heading, from md up (a phone never downloads them). Decorative. */
export function PageFan({ srcs }: { srcs: (string | null | undefined)[] }) {
  const art = srcs.filter((s): s is string => Boolean(s)).slice(0, 3);
  if (art.length < 3) return null;
  return (
    <div className="page-fan" aria-hidden="true">
      {art.map((s, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={s} src={cardArtThumb(s)} alt="" aria-hidden="true" width={320} height={447} loading="lazy" decoding="async" style={{ "--i": i - 1 } as React.CSSProperties} />
      ))}
    </div>
  );
}
