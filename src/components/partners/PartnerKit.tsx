"use client";

import { useEffect, useState } from "react";

// The partner kit's copy-paste snippets (/partners/kit). The code comes from ?code= (the dashboard
// links here with it) or the box; every snippet updates as it changes.

/** The opening of an image tag in a copy-paste snippet (kept out of JSX-looking text). */
const IMG_OPEN = "<" + "img";
const SITES = [
  { key: "rift", name: "RiftCompare", url: "https://riftcompare.com", pages: [["Home", "/"], ["Sealed product prices", "/sealed"], ["Legacy pre-orders", "/legacy-preorders"]] },
  { key: "dex", name: "DexCompare", url: "https://dexcompare.io", pages: [["Home (US)", "/us"], ["Pokémon deals (US)", "/us/deals"]] },
  { key: "mtg", name: "MTG Compare", url: "https://mtgcompare.app", pages: [["Home", "/"]] },
  { key: "op", name: "OP Compare", url: "https://opcompare.app", pages: [["Home", "/"], ["Sealed", "/sealed"]] },
  { key: "tcgprices", name: "TCG Prices", url: "https://tcgprices.app", pages: [["Home", "/"]] },
] as const;
const SIZES = ["728x90", "300x250", "320x100"] as const;

function Snippet({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-1 flex items-start gap-2">
      <pre className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all rounded bg-ink-900 p-2 text-xs text-slate-300">{text}</pre>
      <button type="button" className="shrink-0 rounded-lg border border-ink-600 px-2 py-1 text-xs text-slate-200" onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true))}>
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function PartnerKit() {
  const [code, setCode] = useState("yourcode");
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("code");
    if (c && /^[a-z][a-z0-9-]{2,19}$/i.test(c)) setCode(c.toLowerCase());
  }, []);
  const via = (url: string) => `${url}${url.includes("?") ? "&" : "?"}via=${code}`;
  return (
    <div>
      <label className="block max-w-xs text-sm font-semibold text-slate-200">
        Your code
        <input value={code} onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 20))} className="input mt-1 w-full text-base sm:text-sm" />
      </label>

      <h2 className="mt-8 text-xl font-extrabold text-white">Ready-made links</h2>
      {SITES.map((s) => (
        <div key={s.key} className="mt-3">
          <p className="text-sm font-semibold text-slate-200">{s.name}</p>
          {s.pages.map(([label, path]) => (
            <div key={path} className="mt-1">
              <p className="text-xs text-slate-400">{label}</p>
              <Snippet text={via(`${s.url}${path}`)} />
            </div>
          ))}
        </div>
      ))}
      <p className="mt-2 text-xs text-slate-400">Any other page works too: add ?via={code} to its address (or &amp;via={code} if it already has a ?).</p>

      <h2 className="mt-8 text-xl font-extrabold text-white">Live price card (Riftbound)</h2>
      <p className="mt-1 text-sm text-slate-400">
        Shows a card&apos;s cheapest live price across stores and updates on its own. Replace CARD-SLUG with the end of the card&apos;s address on RiftCompare (riftcompare.com/card/<strong>this-part</strong>).
      </p>
      <Snippet text={`<iframe src="https://riftcompare.com/embed/card/CARD-SLUG?via=${code}" width="100%" height="150" style="border:0" loading="lazy" title="Riftbound card price"></iframe>`} />
      <p className="mt-2 text-xs text-slate-400">
        Other free widgets: riftcompare.com/embed and opcompare.app/embed (Riftbound and One Piece), dexcompare.io/widgets (Pokémon), mtgcompare.app/embed (Magic), tcgprices.app/embed. When
        you copy one, add ?via={code} to the link inside it.
      </p>

      <h2 className="mt-8 text-xl font-extrabold text-white">Banners</h2>
      {SITES.map((s) => (
        <div key={s.key} className="mt-4">
          <p className="text-sm font-semibold text-slate-200">{s.name}</p>
          <div className="mt-2 flex flex-wrap items-end gap-3">
            {SIZES.map((z) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={z} src={`/partners/banners/${s.key}-${z}.svg`} alt={`${s.name} banner ${z}`} className="max-w-full" style={{ height: z === "300x250" ? 125 : 45 }} />
            ))}
          </div>
          {SIZES.map((z) => {
            const [w, h] = z.split("x");
            return (
              <Snippet
                key={z}
                text={`<a href="${via(s.url + "/")}" rel="sponsored noopener" target="_blank">${IMG_OPEN} src="https://riftcompare.com/partners/banners/${s.key}-${z}.svg" width="${w}" height="${h}" alt="${s.name}: compare prices across every store" style="max-width:100%;height:auto"></a>`}
              />
            );
          })}
        </div>
      ))}

      <h2 className="mt-8 text-xl font-extrabold text-white">Disclosure lines</h2>
      <Snippet text="Affiliate link: I earn a small fee if you shop through it, at no cost to you." />
      <Snippet text="Prices: live comparison on RiftCompare (affiliate link)." />
      <Snippet text="#ad · Links in this description are affiliate links." />
    </div>
  );
}
