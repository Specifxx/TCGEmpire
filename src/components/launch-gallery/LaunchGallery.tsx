"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import s from "./launch-gallery.module.css";

// The launch card gallery (2026-12-30, owner: "a card gallery that has pretty much all the leaks that is formatted in a much
// nicer way ... the best quality card gallery"). Big pictures, a few filters, and a full-screen viewer with the card's text
// beside it. Every tile is in the server's HTML as a plain link, so it reads and works without script.
//
// The same file on every site that has a launch gallery; only the colours at the top of the CSS differ. It names no game.

export interface LaunchCard {
  /** Unique, url-safe: also the #hash that opens the card in the viewer. */
  id: string;
  name: string;
  number?: string;
  /** Type, cost, stats: one line. */
  line?: string;
  text?: string;
  /** Colours, domains, inks: the first row of filters. */
  colours?: string[];
  /** Unit, Spell, Legend: the second filter. */
  kind?: string;
  /** Not confirmed by the publisher. Always said beside the card, never left to a colour alone. */
  leaked?: boolean;
  /** Tile picture (about 600 px) and full-screen picture. No picture out yet: the card is drawn from its words, and says so. */
  img?: string;
  full?: string;
  /** The card's own page here, if it has one. */
  href?: string;
  hrefLabel?: string;
  /** The link is a tagged shop link: marked as an ad, opened in a new tab, and never the tile's own link. */
  ad?: boolean;
  /** For the site's click counter: data-* attributes on that link. */
  adData?: Record<`data-${string}`, string>;
  credit?: string;
  creditUrl?: string;
  note?: string;
  /** Sort key for "Newest": ISO date. */
  date?: string;
}

export interface LaunchGalleryProps {
  cards: LaunchCard[];
  /** What the first filter is: "Domain", "Colour", "Ink". */
  colourLabel?: string;
  /** Dot colour per value; a value without one shows no dot. */
  swatches?: Record<string, string>;
  /** Alt text after the card's name: "Riftbound Legacy card". */
  altSuffix: string;
  /** Pictures loaded at once; the rest wait until they are near. */
  eager?: number;
  /** What the order the cards arrive in is called. */
  givenLabel?: string;
  /** The second filter's "everything" line: "All types", "All rarities". */
  kindLabel?: string;
  /** A site whose own link component counts clicks draws a card's shop link with it (from a client component). */
  buy?: (card: LaunchCard, className: string) => ReactNode;
  /** Tiles drawn before "Show all" (all of them stay in the HTML). */
  first?: number;
  /** One block across the grid after the first few cards (`insetAfter`), while no filter is on: the set's box prices. */
  inset?: ReactNode;
  insetAfter?: number;
}

/** A card shown by name before a clean picture of it exists: its own facts, never made-up art. */
function Words({ card, dot }: { card: LaunchCard; dot?: string }) {
  return (
    <span className={s.words} style={dot ? { borderTopColor: dot } : undefined}>
      <span className={s.wordsName}>{card.name}</span>
      {card.line && <span className={s.wordsLine}>{card.line}</span>}
      {card.text && <span className={s.wordsText}>{card.text}</span>}
      <span className={s.wordsFoot}>Picture to come</span>
    </span>
  );
}

const collate = (a: LaunchCard, b: LaunchCard) => (a.number ?? "").localeCompare(b.number ?? "", "en", { numeric: true });

export function LaunchGallery({ cards, colourLabel = "Colour", swatches = {}, altSuffix, eager = 4, first = 60, givenLabel = "Newest first", kindLabel = "All types", buy, inset, insetAfter = 6 }: LaunchGalleryProps) {
  const [q, setQ] = useState("");
  const [colour, setColour] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState<"" | "official" | "leaked">("");
  const [sort, setSort] = useState<"given" | "number">("given");
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const colours = useMemo(() => [...new Set(cards.flatMap((c) => c.colours ?? []))], [cards]);
  const kinds = useMemo(() => [...new Set(cards.map((c) => c.kind).filter((k): k is string => !!k))].sort(), [cards]);
  const leaks = cards.filter((c) => c.leaked).length;

  const shown = useMemo(() => {
    const words = q.trim().toLowerCase();
    const list = cards.filter(
      (c) =>
        (!colour || c.colours?.includes(colour)) &&
        (!kind || c.kind === kind) &&
        (!status || (status === "leaked") === !!c.leaked) &&
        (!words || `${c.name} ${c.number ?? ""} ${c.line ?? ""} ${c.text ?? ""}`.toLowerCase().includes(words)),
    );
    return sort === "number" ? [...list].sort(collate) : list;
  }, [cards, q, colour, kind, status, sort]);

  const filtered = !!(q.trim() || colour || kind || status);
  const limit = all || filtered ? shown.length : first;
  const at = open ? shown.findIndex((c) => c.id === open) : -1;
  const card = at >= 0 ? shown[at] : null;

  const step = useCallback(
    (by: number) => {
      if (at >= 0 && shown.length) setOpen(shown[(at + by + shown.length) % shown.length].id);
    },
    [at, shown],
  );

  // A shared link (#card-id) opens that card.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id && cards.some((c) => c.id === id)) setOpen(id);
  }, [cards]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (open) window.history.replaceState(window.history.state, "", `#${open}`);
    else if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }, [open]);

  // The neighbours' pictures, so next and previous are instant.
  useEffect(() => {
    if (at < 0 || shown.length < 2) return;
    for (const by of [1, -1]) {
      const c = shown[(at + by + shown.length) % shown.length];
      const src = c.full ?? c.img;
      if (src) new Image().src = src;
    }
  }, [at, shown]);

  const chip = (on: boolean) => `${s.chip} ${on ? s.on : ""}`;

  return (
    <div className={s.root}>
      <div className={s.bar}>
        <input
          type="search"
          className={s.search}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search a name, number or card text"
          aria-label="Search these cards"
        />
        <div className={s.row}>
          {leaks > 0 && leaks < cards.length && (
            <div className={s.group} role="group" aria-label="Official or leaked">
              <button type="button" className={chip(!status)} aria-pressed={!status} onClick={() => setStatus("")}>All {cards.length}</button>
              <button type="button" className={chip(status === "official")} aria-pressed={status === "official"} onClick={() => setStatus("official")}>Official {cards.length - leaks}</button>
              <button type="button" className={chip(status === "leaked")} aria-pressed={status === "leaked"} onClick={() => setStatus("leaked")}>Leaked {leaks}</button>
            </div>
          )}
          {colours.length > 1 && (
            <div className={s.group} role="group" aria-label={colourLabel}>
              {colours.map((c) => (
                <button key={c} type="button" className={chip(colour === c)} aria-pressed={colour === c} onClick={() => setColour(colour === c ? "" : c)}>
                  {swatches[c] && <span className={s.dot} style={{ background: swatches[c] }} aria-hidden="true" />}
                  {c}
                </button>
              ))}
            </div>
          )}
          <div className={s.group}>
            {kinds.length > 1 && (
              <select className={s.select} value={kind} onChange={(e) => setKind(e.target.value)} aria-label={kindLabel}>
                <option value="">{kindLabel}</option>
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            )}
            <select className={s.select} value={sort} onChange={(e) => setSort(e.target.value as "given" | "number")} aria-label="Order">
              <option value="given">{givenLabel}</option>
              <option value="number">Card number</option>
            </select>
          </div>
        </div>
      </div>

      <p className={s.count} aria-live="polite">
        {filtered ? `${shown.length} of ${cards.length} cards` : `${cards.length} cards`} · tap one to see it full screen
      </p>

      {shown.length === 0 && <p className={s.none}>No card here matches that. Try fewer filters.</p>}
      <ul className={s.grid}>
        {shown.map((c, n) => (
          <Fragment key={c.id}>
          {inset && !filtered && n === insetAfter && <li className={s.inset}>{inset}</li>}
          <li hidden={n >= limit}>
            <a
              className={s.tile}
              href={(!c.ad && c.href) || c.full || c.img || `#${c.id}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                setOpen(c.id);
              }}
            >
              {c.img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className={s.art}
                  src={c.img}
                  alt={`${c.name}${c.number ? ` ${c.number}` : ""}, ${c.leaked ? "leaked " : ""}${altSuffix}`}
                  width={600}
                  height={838}
                  loading={n < eager ? "eager" : "lazy"}
                  decoding="async"
                  {...(n < 2 ? { fetchPriority: "high" as const } : {})}
                />
              ) : (
                <Words card={c} dot={swatches[c.colours?.[0] ?? ""]} />
              )}
              {c.img && <span className={s.name}>{c.name}</span>}
              <span className={s.meta}>
                {c.leaked && <span className={s.leak}>Leaked</span>}
                {[c.number, c.kind].filter(Boolean).join(" · ")}
              </span>
            </a>
          </li>
          </Fragment>
        ))}
      </ul>
      {limit < shown.length && (
        <button type="button" className={s.more} onClick={() => setAll(true)}>
          Show all {shown.length} cards
        </button>
      )}

      <dialog
        ref={dialog}
        className={s.viewer}
        aria-label={card ? card.name : "Card"}
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === dialog.current && setOpen(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
      >
        {card && (
          <div className={s.sheet}>
            <div
              className={s.stage}
              onTouchStart={(e) => {
                touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
              }}
              onTouchEnd={(e) => {
                const from = touch.current;
                touch.current = null;
                if (!from || (window.visualViewport?.scale ?? 1) > 1.05) return;
                const dx = e.changedTouches[0].clientX - from.x;
                const dy = e.changedTouches[0].clientY - from.y;
                if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
              }}
            >
              {/* The tile's picture shows until the large one has loaded, or for good if it never does. */}
              {card.img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={card.id}
                  className={s.big}
                  src={card.full ?? card.img}
                  alt={`${card.name}, ${card.leaked ? "leaked " : ""}${altSuffix}`}
                  width={1200}
                  height={1676}
                  style={{ backgroundImage: `url("${card.img}")` }}
                  onError={(e) => {
                    if (card.img && !e.currentTarget.src.endsWith(card.img)) e.currentTarget.src = card.img;
                  }}
                />
              ) : (
                <div className={s.bigWords}>
                  <Words card={card} dot={swatches[card.colours?.[0] ?? ""]} />
                </div>
              )}
            </div>
            <div className={s.panel}>
              <p className={s.where}>
                {at + 1} of {shown.length}
              </p>
              <h2 className={s.title}>{card.name}</h2>
              {(card.number || card.line) && <p className={s.line}>{[card.number, card.line].filter(Boolean).join(" · ")}</p>}
              {card.leaked && <p className={s.warn}>Leaked, not confirmed. The final card can differ.</p>}
              {card.text && card.img && <p className={s.text}>{card.text}</p>}
              {card.note && <p className={s.note}>{card.note}</p>}
              {card.credit && (
                <p className={s.note}>
                  {card.creditUrl ? (
                    <a href={card.creditUrl} target="_blank" rel="nofollow noopener">
                      {card.credit}
                    </a>
                  ) : (
                    card.credit
                  )}
                </p>
              )}
              {card.href &&
                (card.ad && buy ? (
                  buy(card, s.go)
                ) : (
                  <a className={s.go} href={card.href} {...(card.ad ? { target: "_blank", rel: "sponsored nofollow noopener", ...card.adData } : {})}>
                    {card.hrefLabel ?? "Open the card's page"}
                  </a>
                ))}
            </div>
            <button type="button" className={`${s.nav} ${s.prev}`} onClick={() => step(-1)} aria-label="Previous card">‹</button>
            <button type="button" className={`${s.nav} ${s.next}`} onClick={() => step(1)} aria-label="Next card">›</button>
            <button type="button" className={s.close} onClick={() => setOpen(null)} aria-label="Close">×</button>
          </div>
        )}
      </dialog>
    </div>
  );
}
