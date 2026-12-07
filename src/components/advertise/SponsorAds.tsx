"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { pageKind, tierAtLeast, tierNeeded } from "@/lib/sister-ads/packages";

// THE ADVERTISERS' BOX (owner, 2026-12-07; DECISIONS.md "Advertise with us"). One mount above the
// footer on every page. It reads the site's approved ads from the shared service in the browser
// after the page is idle, keeps the company packages (a single weekly listing belongs to the site's
// own featured box) whose tier covers this kind of page (Bronze: browse
// pages, Silver: the home page too, Gold: product pages too, shown first), and draws up to three.
// Nothing shows and no space is held while there are none. It is an ad and says so; it is never a
// price row, a best price or a deal. Self-styled, so the same file runs in every card site's repo.

interface Ad { id: string; pkg?: boolean; tier?: string; title: string; blurb: string | null; url: string; image: string; price: string | null; region: string; startsAt: string; endsAt: string }

const CSS = `
.sp-ads{max-width:60rem;margin:2rem auto 1rem;padding:0 1rem}
.sp-ads .sp-row{display:grid;gap:.75rem;grid-template-columns:repeat(auto-fit,minmax(16rem,1fr))}
.sp-ads a.sp-ad{display:flex;gap:.75rem;align-items:center;border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:.8rem;padding:.7rem;text-decoration:none;color:inherit}
.sp-ads a.sp-ad:hover{border-color:color-mix(in srgb,currentColor 45%,transparent)}
.sp-ads img{width:4.5rem;height:4.5rem;object-fit:contain;border-radius:.5rem;background:#fff;flex:none}
.sp-ads .sp-t{font-weight:700;line-height:1.25}
.sp-ads .sp-s{font-size:.82rem;opacity:.75;margin-top:.15rem}
.sp-ads .sp-tag{font-size:.65rem;font-weight:700;border:1px solid color-mix(in srgb,currentColor 35%,transparent);border-radius:.3rem;padding:0 .3rem;opacity:.7;margin-right:.35rem}
.sp-ads .sp-foot{font-size:.72rem;opacity:.6;margin-top:.4rem;text-align:right}
.sp-ads .sp-foot a{text-decoration:underline;color:inherit}
`;

function host(u: string): string {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function event(name: string, ad: Ad) {
  try {
    (window as unknown as { va?: (e: string, p: unknown) => void }).va?.("event", { name, data: { ad: ad.id, tier: ad.tier ?? "bronze" } });
  } catch {
    /* analytics is optional */
  }
}

export function SponsorAds({ site, api = "https://riftcompare.com", sealedIsProduct = false }: { site: string; api?: string; sealedIsProduct?: boolean }) {
  const path = usePathname() ?? "/";
  const need = tierNeeded(pageKind(path, sealedIsProduct));
  const [all, setAll] = useState<Ad[] | null>(null);

  useEffect(() => {
    let live = true;
    const run = () =>
      fetch(`${api}/api/sister-ads/${site}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => live && setAll(Array.isArray(j?.ads) ? j.ads : []))
        .catch(() => {});
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => void };
    if (w.requestIdleCallback) w.requestIdleCallback(run);
    else setTimeout(run, 1200);
    return () => {
      live = false;
    };
  }, [api, site]);

  const now = Date.now();
  const ads = need
    ? (all ?? [])
        .filter((a) => a && a.pkg === true && typeof a.id === "string" && typeof a.title === "string" && /^https:\/\//.test(a.url ?? "") && /^https:\/\//.test(a.image ?? ""))
        .filter((a) => Date.parse(a.startsAt) <= now && now < Date.parse(a.endsAt) && tierAtLeast(a.tier, need))
        .slice(0, 3)
    : [];
  const shown = ads.map((a) => a.id).join(",");

  useEffect(() => {
    for (const a of ads) event("sponsor_seen", a);
    // One count per page view per set of ads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, path]);

  if (ads.length === 0) return null;
  return (
    <aside className="sp-ads" aria-label="Advertisements" data-sponsor-ads>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="sp-row">
        {ads.map((a) => (
          <a key={a.id} className="sp-ad" href={a.url} target="_blank" rel="sponsored nofollow noopener noreferrer" onClick={() => event("sponsor_click", a)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.image} alt={a.title} width={72} height={72} loading="lazy" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = "none")} />
            <span>
              <span className="sp-t" style={{ display: "block" }}>{a.title}</span>
              {a.blurb && <span className="sp-s" style={{ display: "block" }}>{a.blurb}</span>}
              <span className="sp-s" style={{ display: "block" }}>
                <span className="sp-tag">Ad</span>
                {a.price ? `${a.price} · ` : ""}{host(a.url)}
              </span>
            </span>
          </a>
        ))}
      </div>
      <p className="sp-foot">Ads are not part of the price comparison. <a href="/advertise">Advertise here</a></p>
    </aside>
  );
}
