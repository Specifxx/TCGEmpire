// AD PLACEMENT IMPRESSIONS (owner, 2026-12-18, boxes and cases plan W1: "no placement on any site sends an impression event, so no
// click rate per placement can be worked out"). The SAME FILE in every repo of the programme; pure browser code, no React.
//
// Any element that carries data-ad="<placement>" (an ad unit the phone dock yields to) or data-place="<placement>" (a placement
// the dock need not yield to) is a placement. One observer per page view watches them all: when a placement is at
// least half in view it sends ONE `ad_seen` {k: <placement>, w: 5} for that page view. Sampled: only 1 page view in AD_SEEN_SAMPLE
// sends anything (Vercel bills per event), so a reader multiplies by w. A hidden placement (display:none, the bx holdout) never
// intersects, so it is never counted. No placement code changes beyond the attribute.
export const AD_SEEN_SAMPLE = 5;

type Track = (name: string, params: Record<string, string | number | boolean | undefined>) => void;

/** Start watching this page view's placements; returns the stop function. A no-op outside the sample. */
export function watchAdPlacements(track: Track, random: () => number = Math.random): () => void {
  if (typeof window === "undefined" || typeof IntersectionObserver === "undefined" || typeof MutationObserver === "undefined") return () => {};
  if (random() >= 1 / AD_SEEN_SAMPLE) return () => {};
  const sent = new Set<string>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting || e.intersectionRatio < 0.5) continue;
        const el = e.target as HTMLElement;
        const k = el.dataset.place || el.dataset.ad;
        io.unobserve(e.target);
        if (!k || sent.has(k)) continue;
        sent.add(k);
        track("ad_seen", { k, w: AD_SEEN_SAMPLE });
      }
    },
    { threshold: [0.5] },
  );
  const watched = new WeakSet<Element>();
  const scan = () => {
    document.querySelectorAll<HTMLElement>("[data-place], [data-ad]").forEach((el) => {
      if (watched.has(el)) return;
      watched.add(el);
      io.observe(el);
    });
  };
  scan();
  let pending = 0;
  const mo = new MutationObserver(() => {
    if (pending) return;
    pending = window.setTimeout(() => {
      pending = 0;
      scan();
    }, 500);
  });
  mo.observe(document.body, { childList: true, subtree: true });
  return () => {
    io.disconnect();
    mo.disconnect();
    if (pending) window.clearTimeout(pending);
  };
}
