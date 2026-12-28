"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { track } from "@vercel/analytics";
import { DOMAIN_KEYS, SETS, domainInfo, type DomainKey } from "@/lib/constants";
import { hrefWith } from "@/lib/filter-params";
import { SYMBOL } from "@/lib/format";
import { Filters } from "../Filters";

// The card database's filters (owner, 2026-12-25: the CSFloat/Skinport column can go, "there is probably a better design"). The three
// questions a buyer asks first are one tap each, in view: which set, which domain, how much. Everything else (rarity, type, printing, an
// exact price, a name) is the same Filters panel as before, in a sheet behind "All filters", so the cards get the page's whole width.
// Below 1024px the pills would run off the side of the screen (a phone showed 2 of 12, a visitor could not find the rest, 2026-12-28), so
// there each question is one named button, all in view, and opens the sheet at its own part.
// It writes the same query string as the panel (lib/filter-params.ts); nothing here is a new URL shape.

/** One drawn mark per domain, so a filter reads without its word. */
const MARK: Record<string, string> = {
  Fury: "M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.6 1 2.3 2 2.5C10.5 8.5 10.8 5.5 12 3Z",
  Calm: "M5 19C4 10 10 5 19 5c0 9-5 14.5-12 12.5M5 19c2-5 5-8 9-9.5",
  Mind: "M3 12c3-5 6-7 9-7s6 2 9 7c-3 5-6 7-9 7s-6-2-9-7Zm9-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  Body: "M12 3l7 4v6c0 4-3 6.5-7 8-4-1.5-7-4-7-8V7l7-4Zm0 5v8m-3.5-4h7",
  Chaos: "M12 12a2 2 0 1 1 2 2 5 5 0 1 1 3-6.5M12 12a2 2 0 1 1-2-2 5 5 0 1 1-3 6.5",
  Order: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4",
  Colorless: "M12 4l8 8-8 8-8-8 8-8Z",
};

const BUCKETS: { min?: string; max?: string }[] = [{ max: "1" }, { min: "1", max: "5" }, { min: "5", max: "20" }, { min: "20", max: "100" }, { min: "100" }];

export function FilterDeck({ basePath = "/browse", currency, hideSet = false }: { basePath?: string; currency: string; /** A set's own page: no set pills. */ hideSet?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const url = params.toString();
  const [, startTransition] = useTransition();
  // A pill flips the moment it is pressed; the URL's own state replaces the copy when the navigation lands (as in Filters.tsx).
  const [optimistic, setOptimistic] = useState(url);
  useEffect(() => setOptimistic(url), [url]);
  const sp = useMemo(() => new URLSearchParams(optimistic), [optimistic]);
  const sheet = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  const openAt = (facet?: string) => {
    setOpened(true);
    sheet.current?.showModal();
    // Once the panel is drawn (its first open) bring the part that was asked for to the top of the sheet.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!sheet.current) return;
      const part = facet ? sheet.current.querySelector(`[data-facet="${facet}"]`) : null;
      if (part) part.scrollIntoView({ block: "start" });
      else sheet.current.scrollTop = 0;
    }));
  };

  function update(facet: string, mutate: (p: URLSearchParams) => void) {
    const next = new URLSearchParams(optimistic);
    mutate(next);
    next.delete("page");
    setOptimistic(next.toString());
    track("filter_change", { facet });
    startTransition(() => router.push(hrefWith(basePath, next), { scroll: false }));
    // From far down the list, the new results start at their first row.
    const results = document.getElementById("results");
    if (results && results.getBoundingClientRect().top < 0) results.scrollIntoView({ block: "start" });
  }
  const has = (key: string, value: string) => (sp.get(key) ?? "").split(",").includes(value);
  const toggle = (key: string, value: string) =>
    update(key, (p) => {
      const now = new Set((p.get(key) ?? "").split(",").filter(Boolean));
      if (!now.delete(value)) now.add(value);
      if (now.size) p.set(key, Array.from(now).join(","));
      else p.delete(key);
    });

  const sym = SYMBOL[currency] ?? "$";
  // The first pill names the currency in full ("Under US$1"); the ones after it need only the sign.
  const short = sym.slice(-1);
  const bucketOn = (b: (typeof BUCKETS)[number]) => (sp.get("min") ?? "") === (b.min ?? "") && (sp.get("max") ?? "") === (b.max ?? "");
  const bucketLabel = (b: (typeof BUCKETS)[number]) => (!b.min ? `Under ${sym}${b.max}` : !b.max ? `${short}${b.min}+` : `${short}${b.min}–${b.max}`);
  const count = (...keys: string[]) => keys.reduce((n, k) => n + (sp.get(k)?.split(",").filter(Boolean).length ?? 0), 0);
  const printings = count("variant", "sig", "over", "ult", "promo", "printing");
  const hidden = count("rarity", "type", "priced") + printings;
  const facets: { key: string; label: string; n: number }[] = [
    ...(hideSet ? [] : [{ key: "set", label: "Set", n: count("set") }]),
    { key: "domain", label: "Domain", n: count("domain") },
    { key: "price", label: "Price", n: (sp.get("min") || sp.get("max") ? 1 : 0) + count("priced") },
    { key: "rarity", label: "Rarity", n: count("rarity") },
    { key: "type", label: "Type", n: count("type") },
    // A set's page has room for it; on the whole list it is in the sheet and counted on "All filters".
    ...(hideSet ? [{ key: "printing", label: "Printing", n: printings }] : []),
  ];
  const buckets = (
    <div className="deck-group" role="group" aria-label={`Price in ${currency}`}>
      {BUCKETS.map((b) => (
        <button
          key={`${b.min ?? ""}-${b.max ?? ""}`}
          type="button"
          aria-pressed={bucketOn(b)}
          onClick={() => {
            const on = bucketOn(b);
            update("price", (p) => {
              p.delete("min");
              p.delete("max");
              if (on) return;
              if (b.min) p.set("min", b.min);
              if (b.max) p.set("max", b.max);
            });
          }}
          className="deck-price"
        >
          {bucketLabel(b)}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <div className="deck-facets" role="group" aria-label="Filters">
        {facets.map((f) => (
          <button key={f.key} type="button" className="deck-facet" aria-haspopup="dialog" data-on={f.n > 0 || undefined} onClick={() => openAt(f.key)}>
            {f.label}
            {f.n > 0 ? <i>{f.n}</i> : <svg aria-hidden viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg>}
          </button>
        ))}
        <button type="button" className="deck-facet" aria-haspopup="dialog" onClick={() => openAt()}>
          All filters
          {!hideSet && printings > 0 && <i>{printings}</i>}
        </button>
      </div>
      {!hideSet && <div className="deck-sets" role="group" aria-label="Set">
        {SETS.map((s) => (
          <button key={s.code} type="button" aria-pressed={has("set", s.code)} onClick={() => toggle("set", s.code)} className="deck-set">
            <b>{s.name}</b>
            <span>{s.code}</span>
          </button>
        ))}
      </div>}
      <div className="deck-bar">
        <div className="deck-row">
          <div className="deck-group" role="group" aria-label="Domain">
            {DOMAIN_KEYS.map((k) => {
              const d = domainInfo(k);
              return (
                <button key={k} type="button" aria-pressed={has("domain", k)} onClick={() => toggle("domain", k)} className="deck-domain" style={{ "--dc": d.color, "--dc2": d.color2 } as React.CSSProperties}>
                  <svg aria-hidden viewBox="0 0 24 24"><path d={MARK[k as DomainKey] ?? MARK.Colorless} /></svg>
                  {d.label}
                </button>
              );
            })}
          </div>
          {buckets}
        </div>
        <button
          type="button"
          className="deck-all"
          aria-haspopup="dialog"
          onClick={() => openAt()}
        >
          <svg aria-hidden viewBox="0 0 24 24"><path d="M4 7h10m4 0h2M4 17h2m4 0h10M14 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM6 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z" /></svg>
          All filters
          {hidden > 0 && <i>{hidden}</i>}
        </button>
      </div>
      <dialog
        ref={sheet}
        aria-label="All filters"
        className="deck-sheet"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        {opened && <Filters basePath={basePath} hideSet={hideSet} currency={currency} priceQuick={buckets} onDone={() => sheet.current?.close()} />}
      </dialog>
    </>
  );
}
