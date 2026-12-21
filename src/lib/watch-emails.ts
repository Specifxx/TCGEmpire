import type { Country } from "./country";
import { formatMoney } from "./format";
import { SITE_URL } from "./site";
import { emailBuyUrl } from "./affiliate";
import { alertListHeaders, checkedLabel, emailButton, emailShell, escapeHtml, sendEmail } from "./email";
import type { WatchActionLinks } from "./alert-actions";
import { MIN_CONDITION_PHRASE } from "./basket-condition";
import { SEALED_CHECK_CADENCE, SEALED_CHECK_SENTENCE } from "./alert-limits";
import { sealedPath } from "./sealed-slug";

// ─────────────────────────────────────────────────────────────────────────────
// THE DECK PRICE WATCH AND SEALED WATCH EMAILS (2026-09-29, "Premium works
// while you're away"). One email per watch, never a digest: each is about one
// list or one product, with its own stop / snooze links (lib/alert-actions.ts,
// kind "deck" / "sealed"). Same shell, same honesty rules as the card alerts:
// the figures are the run's own, "checked" names when the listing was seen,
// and the store's checkout is final.
// ─────────────────────────────────────────────────────────────────────────────

const utm = (campaign: string) => `utm_source=email&utm_medium=email&utm_campaign=${encodeURIComponent(campaign)}`;

// A watch email's List-Unsubscribe is what a mail client's "Unsubscribe" button
// uses, so it must STOP: its one-click POST (RFC 8058) deletes this one watch
// through the same signed route the confirmation page uses (the token is the
// watch's stop token, so it can do nothing else). The URL also answers a plain
// GET — mail clients that do not do one-click open it in a browser — with a
// redirect to the confirmation page, which changes nothing until its button is
// pressed (api/alerts/action). Snooze stays a link in the body.
function watchHeaders(links: WatchActionLinks): Record<string, string> {
  return alertListHeaders({ oneClick: `${SITE_URL}/api/alerts/action?t=${encodeURIComponent(new URL(links.stop).searchParams.get("t") ?? "")}` });
}

// The cadence a sealed watch is honestly sold at (lib/sealed-watch.ts,
// .github/workflows/sealed-refresh.yml): four store reads a day, so about every
// six hours; the scheduler can start one late. Never "instant". A Discord stock
// bot polls faster than a price site can, so the copy says so instead of
// pretending otherwise.
const SEALED_CADENCE_NOTE = SEALED_CHECK_SENTENCE;

function watchFooter(kind: "deck" | "sealed", links: WatchActionLinks, manage: string): string {
  const what = kind === "deck" ? "this list's delivered price" : "this sealed product";
  const cadence = kind === "deck" ? "it is checked after every price update" : `sealed products are checked ${SEALED_CHECK_CADENCE}`;
  return `<tr><td style="padding:16px 32px 26px;border-top:1px solid #233047;font-size:12px;line-height:1.6;color:#6b7585">
    You're getting this because you asked RiftCompare to watch ${what}${kind === "deck" ? " (Premium)" : ""}; ${cadence}.<br/>
    <a href="${escapeHtml(links.stop)}" style="color:#9aa4b2;text-decoration:underline">Stop watching</a>
    &nbsp;·&nbsp; <a href="${escapeHtml(links.snooze)}" style="color:#9aa4b2;text-decoration:underline">Snooze 30 days</a>
    &nbsp;·&nbsp; <a href="${escapeHtml(manage)}" style="color:#9aa4b2;text-decoration:underline">Manage your watches</a><br/>
    RiftCompare · Riftbound card price comparison.
  </td></tr>`;
}

export interface BuiltWatchEmail {
  subject: string;
  heading: string;
  preheader: string;
  html: string;
  text: string;
  headers: Record<string, string>;
}

// ── Deck price watch ─────────────────────────────────────────────────────────

export type DeckWatchKind = "deck_target" | "deck_drop";

export interface DeckWatchStoreLine {
  name: string;
  subtotalCents: number;
  shippingCents: number;
  items: number;
}

export interface DeckWatchItem {
  kind: DeckWatchKind;
  watchId: string;
  name: string;
  market: Country;
  currency: string;
  totalCents: number; // delivered: items + postage (+ any minimum-order top-up)
  itemsCents: number;
  shippingCents: number;
  storeCount: number;
  coveredCopies: number;
  requestedCopies: number;
  targetCents: number | null;
  // What the change is measured from: the total we last emailed (while live),
  // else the total the last run saw. null the first time.
  referenceCents: number | null;
  referenceBasis: "emailed" | "last" | null;
  // The watch's minimum condition (lib/basket-condition.ts); "any" or absent
  // prints nothing, "nm" / "lp" says cheaper played copies were left out.
  minCondition?: "nm" | "lp" | "any";
  stores: DeckWatchStoreLine[]; // the plan's stores, dearest first, at most 3
  checkedAt: Date;
  actions: WatchActionLinks | null;
}

/** The page that re-runs this watch's saved list for its owner. */
export function deckWatchBasketUrl(watchId: string, campaign = "deck-watch"): string {
  return `${SITE_URL}/tools/best-basket?watch=${encodeURIComponent(watchId)}&${utm(campaign)}`;
}

export function deckWatchCopy(item: DeckWatchItem): { subject: string; heading: string; preheader: string; changeLine: string } {
  const m = (c: number) => formatMoney(c, item.currency);
  const total = m(item.totalCents);
  const change =
    item.referenceCents != null && item.referenceCents > item.totalCents
      ? { cents: item.referenceCents - item.totalCents, pct: Math.round(((item.referenceCents - item.totalCents) / item.referenceCents) * 100) }
      : null;
  const changeLine =
    change && item.referenceBasis === "emailed"
      ? `${m(change.cents)} (${change.pct}%) less than the ${m(item.referenceCents!)} we last emailed you.`
      : change
        ? `${m(change.cents)} (${change.pct}%) less than the ${m(item.referenceCents!)} it was at our last check.`
        : item.referenceCents != null
          ? `Last check: ${m(item.referenceCents)}.`
          : "";
  const subject =
    item.kind === "deck_target"
      ? `${item.name} is now ${total} delivered (target ${m(item.targetCents ?? item.totalCents)})`
      : `${item.name} is now ${total} delivered${change ? `, ${change.pct}% less` : ""}`;
  return {
    subject,
    heading: item.kind === "deck_target" ? "Your deck is under your target" : "Your deck got cheaper",
    preheader: `${total} delivered from ${item.storeCount} ${item.storeCount === 1 ? "store" : "stores"} · checked ${checkedLabel(item.checkedAt, item.market)}`,
    changeLine,
  };
}

export function buildDeckWatchEmail(item: DeckWatchItem): BuiltWatchEmail {
  const m = (c: number) => formatMoney(c, item.currency);
  const { subject, heading, preheader, changeLine } = deckWatchCopy(item);
  const campaign = item.kind.replace("_", "-");
  const basket = deckWatchBasketUrl(item.watchId, campaign);
  const manage = `${SITE_URL}/watching?${utm(campaign)}`;
  const stores = item.stores.slice(0, 3);
  const coverage =
    item.coveredCopies < item.requestedCopies
      ? `This covers ${item.coveredCopies} of the ${item.requestedCopies} copies on the list; the rest have no in-stock copy at a store that posts to you.`
      : `Every copy on the list is in stock.`;
  const postage = item.shippingCents === 0 ? "free postage" : `${m(item.shippingCents)} postage`;
  // The floor the total was priced at, so the email and the page agree.
  const floorLine = item.minCondition && item.minCondition !== "any" ? `Priced at ${MIN_CONDITION_PHRASE[item.minCondition]}: cheaper copies in a lower condition are left out.` : "";
  const storeRows = stores
    .map(
      (s) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid #1b2433;font-size:13px;line-height:1.5;color:#b8c0cc"><strong style="color:#fff">${escapeHtml(s.name)}</strong> · ${s.items} ${s.items === 1 ? "card" : "cards"} · ${m(s.subtotalCents)}${s.shippingCents === 0 ? ", free postage" : ` + ${m(s.shippingCents)} postage`}</td></tr>`,
    )
    .join("");
  const actions = item.actions;
  const inner = `
    <tr><td style="padding:8px 32px 0;font-size:14px;line-height:1.6;color:#b8c0cc">
      <strong style="color:#fff;font-size:15px">${escapeHtml(item.name)}</strong> <span style="border:1px solid #233047;border-radius:6px;padding:0 5px;font-size:12px;color:#6b7585">${item.market}</span><br/>
      <span style="font-size:22px;font-weight:800;color:#34d17e">${total(m, item)}</span> delivered: ${m(item.itemsCents)} of cards + ${postage}, from ${item.storeCount} ${item.storeCount === 1 ? "store" : "stores"}.
      ${item.kind === "deck_target" && item.targetCents != null ? `<br/>Your target is ${m(item.targetCents)}.` : ""}
      ${changeLine ? `<br/>${escapeHtml(changeLine)}` : ""}
      <br/><span style="font-size:12px;color:#6b7585">${escapeHtml(coverage)}${floorLine ? ` ${escapeHtml(floorLine)}` : ""}</span>
    </td></tr>
    ${storeRows ? `<tr><td style="padding:10px 32px 0"><div style="font-size:12px;color:#6b7585;margin-bottom:2px">Where the plan buys${item.stores.length > 3 ? " (largest orders first)" : ""}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%">${storeRows}</table></td></tr>` : ""}
    <tr><td style="padding:14px 32px 4px">${emailButton(basket, "See the store-by-store plan")}</td></tr>
    <tr><td style="padding:4px 32px 16px;font-size:12px;line-height:1.7;color:#6b7585">
      Checked ${escapeHtml(checkedLabel(item.checkedAt, item.market))}. Prices and postage move, so the stores' checkouts are final.<br/>
      ${actions ? `<a href="${escapeHtml(actions.stop)}" style="color:#9aa4b2;text-decoration:underline">Stop watching this list</a> &nbsp;·&nbsp; <a href="${escapeHtml(actions.snooze)}" style="color:#9aa4b2;text-decoration:underline">Snooze 30 days</a>` : ""}
    </td></tr>`;
  const text = [
    heading,
    `${item.name} (${item.market}): ${m(item.totalCents)} delivered — ${m(item.itemsCents)} of cards + ${postage}, from ${item.storeCount} ${item.storeCount === 1 ? "store" : "stores"}.`,
    item.kind === "deck_target" && item.targetCents != null ? `Your target is ${m(item.targetCents)}.` : "",
    changeLine,
    coverage,
    floorLine,
    ...stores.map((s) => `  - ${s.name}: ${s.items} ${s.items === 1 ? "card" : "cards"}, ${m(s.subtotalCents)}${s.shippingCents === 0 ? ", free postage" : ` + ${m(s.shippingCents)} postage`}`),
    `See the store-by-store plan: ${basket}`,
    `Checked ${checkedLabel(item.checkedAt, item.market)}. Prices and postage move, so the stores' checkouts are final.`,
    ...(actions ? [`Stop watching this list: ${actions.stop}`, `Snooze 30 days: ${actions.snooze}`] : []),
    `Manage your watches: ${manage}`,
  ]
    .filter(Boolean)
    .join("\n");
  const links = actions ?? { stop: manage, snooze: manage };
  return {
    subject,
    heading,
    preheader,
    html: emailShell(heading, inner, watchFooter("deck", links, manage), preheader),
    text,
    headers: actions ? watchHeaders(actions) : {},
  };
}

function total(m: (c: number) => string, item: { totalCents: number }): string {
  return escapeHtml(m(item.totalCents));
}

export async function sendDeckWatchEmail(to: string, item: DeckWatchItem): Promise<boolean> {
  const e = buildDeckWatchEmail(item);
  return sendEmail(to, e.subject, e.html, { text: e.text, headers: e.headers });
}

// ── Sealed watch ─────────────────────────────────────────────────────────────

export type SealedWatchKind = "sealed_restock" | "sealed_rrp" | "sealed_target" | "sealed_drop";

export interface SealedWatchItem {
  kind: SealedWatchKind;
  watchId: string;
  groupKey: string;
  name: string;
  productType: string;
  setCode: string | null;
  market: Country;
  currency: string;
  priceCents: number; // the cheapest open listing at a real store
  rrpCents: number | null; // lib/msrp.ts, null when none is published
  store: { name: string; url: string; retailer: string }; // affiliate-tagged, loc /email-alert-sealed
  storeCount: number; // real stores with an open listing
  targetCents: number | null;
  referenceCents: number | null; // the price we last emailed (live), else the last price
  referenceBasis: "emailed" | "last" | null;
  soldOutAt: Date | null; // for a restock: since when
  checkedAt: Date; // the lead listing's last successful read
  actions: WatchActionLinks | null;
}

/** "A$118, RRP A$120 — A$2 under" / "A$150, RRP A$120 — A$30 over" / "" */
export function rrpGapText(priceCents: number, rrpCents: number | null, currency: string): string {
  if (rrpCents == null) return "";
  const m = (c: number) => formatMoney(c, currency);
  const diff = priceCents - rrpCents;
  if (diff === 0) return `${m(priceCents)}, at RRP (${m(rrpCents)})`;
  return `${m(priceCents)}, RRP ${m(rrpCents)} — ${m(Math.abs(diff))} ${diff < 0 ? "under" : "over"}`;
}

export function sealedWatchCopy(item: SealedWatchItem): { subject: string; heading: string; preheader: string } {
  const m = (c: number) => formatMoney(c, item.currency);
  const price = m(item.priceCents);
  const at = ` at ${item.store.name}`;
  const change =
    item.referenceCents != null && item.referenceCents > item.priceCents
      ? Math.round(((item.referenceCents - item.priceCents) / item.referenceCents) * 100)
      : 0;
  let subject: string;
  let heading: string;
  switch (item.kind) {
    case "sealed_restock":
      subject = `${item.name} is back in stock: ${price}${at}`;
      heading = "Back in stock";
      break;
    case "sealed_rrp":
      subject = `${item.name} is at RRP: ${price}${at}${item.rrpCents != null ? ` (RRP ${m(item.rrpCents)})` : ""}`;
      heading = "In stock at RRP";
      break;
    case "sealed_target":
      subject = `${item.name} hit your ${item.targetCents != null ? `${m(item.targetCents)} ` : ""}target: ${price}${at}`;
      heading = "Your target price is met";
      break;
    default:
      subject = `${item.name}: ${price}${at}${change > 0 ? `, ${change}% off` : ""}`;
      heading = "A sealed product you're watching got cheaper";
  }
  return { subject, heading, preheader: `${rrpGapText(item.priceCents, item.rrpCents, item.currency) || price} · checked ${checkedLabel(item.checkedAt, item.market)}` };
}

export function buildSealedWatchEmail(item: SealedWatchItem): BuiltWatchEmail {
  const m = (c: number) => formatMoney(c, item.currency);
  const { subject, heading, preheader } = sealedWatchCopy(item);
  const campaign = item.kind.replace("_", "-");
  const manage = `${SITE_URL}/watching?${utm(campaign)}`;
  const sealed = `${SITE_URL}/sealed?${utm(campaign)}`;
  const gap = rrpGapText(item.priceCents, item.rrpCents, item.currency);
  const changeLine =
    item.referenceCents != null && item.referenceCents !== item.priceCents
      ? `${item.referenceBasis === "emailed" ? "We last emailed you at" : "Our last check saw"} ${m(item.referenceCents)}.`
      : "";
  const since = item.kind === "sealed_restock" && item.soldOutAt ? `Sold out at every store we track since ${checkedLabel(item.soldOutAt, item.market)}.` : "";
  // When the store's page was last read, in the body and in bold: a restock is
  // only worth acting on while it is still true, and the reader should see how
  // old this reading is before they click, not in the small print.
  const checked = `Checked ${checkedLabel(item.checkedAt, item.market)} at ${item.store.name}.`;
  const actions = item.actions;
  const inner = `
    <tr><td style="padding:8px 32px 0;font-size:14px;line-height:1.6;color:#b8c0cc">
      <strong style="color:#fff;font-size:15px">${escapeHtml(item.name)}</strong> <span style="border:1px solid #233047;border-radius:6px;padding:0 5px;font-size:12px;color:#6b7585">${item.market}</span><br/>
      <span style="font-size:12px;color:#6b7585">${escapeHtml(item.productType)}${item.setCode ? ` · ${escapeHtml(item.setCode)}` : ""}</span><br/>
      <span style="font-size:22px;font-weight:800;color:#34d17e">${escapeHtml(m(item.priceCents))}</span> at <strong style="color:#fff">${escapeHtml(item.store.name)}</strong>${item.storeCount > 1 ? `, the cheapest of ${item.storeCount} stores with it in stock` : ""}.
      ${gap ? `<br/>${escapeHtml(gap)}.` : "<br/>No RRP is published for this product."}
      ${item.kind === "sealed_target" && item.targetCents != null ? `<br/>Your target is ${m(item.targetCents)}.` : ""}
      ${changeLine ? `<br/>${escapeHtml(changeLine)}` : ""}
      ${since ? `<br/>${escapeHtml(since)}` : ""}
      <br/><strong style="color:#fff">${escapeHtml(checked)}</strong> <span style="color:#9aa4b2">Stock can sell out again before you get there.</span>
    </td></tr>
    <tr><td style="padding:14px 32px 4px">${emailButton(item.store.url, `Buy at ${escapeHtml(item.store.name)}`)}
      <div style="margin-top:10px;font-size:13px"><a href="${escapeHtml(sealed)}" style="color:#34d17e;font-weight:700;text-decoration:none">Compare every store on /sealed →</a></div></td></tr>
    <tr><td style="padding:4px 32px 16px;font-size:12px;line-height:1.7;color:#6b7585">
      ${escapeHtml(SEALED_CADENCE_NOTE)} The store's checkout is final. RRP is the price Riot sets.<br/>
      ${actions ? `<a href="${escapeHtml(actions.stop)}" style="color:#9aa4b2;text-decoration:underline">Stop watching this product</a> &nbsp;·&nbsp; <a href="${escapeHtml(actions.snooze)}" style="color:#9aa4b2;text-decoration:underline">Snooze 30 days</a>` : ""}
    </td></tr>`;
  const text = [
    heading,
    `${item.name} (${item.productType}${item.setCode ? ` · ${item.setCode}` : ""} · ${item.market}): ${m(item.priceCents)} at ${item.store.name}${item.storeCount > 1 ? `, the cheapest of ${item.storeCount} stores with it in stock` : ""}.`,
    gap ? `${gap}.` : "No RRP is published for this product.",
    item.kind === "sealed_target" && item.targetCents != null ? `Your target is ${m(item.targetCents)}.` : "",
    changeLine,
    since,
    `${checked} Stock can sell out again before you get there.`,
    `Buy at ${item.store.name}: ${item.store.url}`,
    `Compare every store: ${sealed}`,
    `${SEALED_CADENCE_NOTE} The store's checkout is final. RRP is the price Riot sets.`,
    ...(actions ? [`Stop watching this product: ${actions.stop}`, `Snooze 30 days: ${actions.snooze}`] : []),
    `Manage your watches: ${manage}`,
  ]
    .filter(Boolean)
    .join("\n");
  const links = actions ?? { stop: manage, snooze: manage };
  return {
    subject,
    heading,
    preheader,
    html: emailShell(heading, inner, watchFooter("sealed", links, manage), preheader),
    text,
    headers: actions ? watchHeaders(actions) : {},
  };
}

export async function sendSealedWatchEmail(to: string, item: SealedWatchItem): Promise<boolean> {
  const e = buildSealedWatchEmail(item);
  return sendEmail(to, e.subject, e.html, { text: e.text, headers: e.headers });
}

// ── Sealed watch confirmation (2026-11-06, the sealed page's email form) ─────
// Sent once, when an address with no account starts watching a product: what
// we will email about, today's cheapest real-store price with its buy button
// (the confirmation is itself a way back to the listing), and the stop link.
// Capped with the card confirmations (lib/alert-confirmations.ts).

export interface SealedWatchConfirmation {
  watchId: string;
  groupKey: string;
  name: string;
  productType: string;
  market: Country;
  currency: string;
  /** Today's cheapest open real-store listing, affiliate-tagged (loc /email-alert-sealed-confirm); null when none is open. */
  open: { priceCents: number; storeName: string; url: string; storeCount: number; checkedAt: Date } | null;
  rrpCents: number | null;
  actions: WatchActionLinks | null;
}

export function buildSealedWatchConfirmationEmail(c: SealedWatchConfirmation): BuiltWatchEmail {
  const m = (x: number) => formatMoney(x, c.currency);
  const subject = `Watching ${c.name}: we'll email you when it drops`;
  const heading = "You're watching a sealed product";
  const preheader = c.open ? `${m(c.open.priceCents)} at ${c.open.storeName} today · checked ${SEALED_CHECK_CADENCE}` : `Sold out at every store we track · checked ${SEALED_CHECK_CADENCE}`;
  const product = `${SITE_URL}${sealedPath(c.groupKey)}?${utm("sealed-confirm")}`;
  const gap = c.open ? rrpGapText(c.open.priceCents, c.rrpCents, c.currency) : "";
  const today = c.open
    ? `<span style="font-size:22px;font-weight:800;color:#34d17e">${escapeHtml(m(c.open.priceCents))}</span> at <strong style="color:#fff">${escapeHtml(c.open.storeName)}</strong>${c.open.storeCount > 1 ? `, the cheapest of ${c.open.storeCount} stores with it in stock` : ""} today.${gap ? `<br/>${escapeHtml(gap)}.` : ""}<br/><strong style="color:#fff">Checked ${escapeHtml(checkedLabel(c.open.checkedAt, c.market))} at ${escapeHtml(c.open.storeName)}.</strong>`
    : `Sold out at every store we track right now. The restock email is the one most people are waiting for.`;
  const inner = `
    <tr><td style="padding:8px 32px 0;font-size:14px;line-height:1.6;color:#b8c0cc">
      <strong style="color:#fff;font-size:15px">${escapeHtml(c.name)}</strong> <span style="border:1px solid #233047;border-radius:6px;padding:0 5px;font-size:12px;color:#6b7585">${c.market}</span><br/>
      <span style="font-size:12px;color:#6b7585">${escapeHtml(c.productType)}</span><br/>
      ${today}
    </td></tr>
    ${c.open ? `<tr><td style="padding:14px 32px 4px">${emailButton(c.open.url, `Buy at ${c.open.storeName}`)}</td></tr>` : ""}
    <tr><td style="padding:10px 32px 16px;font-size:13px;line-height:1.7;color:#9aa4b2">
      We email you when it is back in stock after selling out everywhere, at RRP, or on a real price drop, at most once a day. ${escapeHtml(SEALED_CHECK_SENTENCE)}
      <div style="margin-top:8px"><a href="${escapeHtml(product)}" style="color:#34d17e;font-weight:700;text-decoration:none">Every store's price for it →</a></div>
    </td></tr>`;
  const text = [
    heading,
    `${c.name} (${c.productType} · ${c.market})`,
    c.open ? `${m(c.open.priceCents)} at ${c.open.storeName} today${gap ? ` (${gap})` : ""}. Buy: ${c.open.url}` : "Sold out at every store we track right now.",
    `We email you when it is back in stock after selling out everywhere, at RRP, or on a real price drop, at most once a day. ${SEALED_CHECK_SENTENCE}`,
    `Every store's price for it: ${product}`,
    ...(c.actions ? [`Stop watching: ${c.actions.stop}`] : []),
  ].join("\n");
  const links = c.actions ?? { stop: product, snooze: product };
  return {
    subject,
    heading,
    preheader,
    html: emailShell(heading, inner, watchFooter("sealed", links, `${SITE_URL}/watching?${utm("sealed-confirm")}`), preheader),
    text,
    headers: c.actions ? watchHeaders(c.actions) : {},
  };
}

export async function sendSealedWatchConfirmationEmail(to: string, c: SealedWatchConfirmation): Promise<boolean> {
  const e = buildSealedWatchConfirmationEmail(c);
  return sendEmail(to, e.subject, e.html, { text: e.text, headers: e.headers });
}

// ── Graded watch (2026-10-09, lib/graded-watch.ts, Plus) ─────────────────────
// One email per watch: one grade of one card made a material new low on eBay.

export interface GradedWatchItem {
  watchId: string;
  cardName: string;
  cardUrl: string;
  grade: string;
  market: Country;
  currency: string;
  priceCents: number;
  referenceCents: number | null;
  listingTitle: string;
  listingUrl: string;
  checkedAt: Date;
  actions: WatchActionLinks | null;
}

function simpleFooter(why: string, links: WatchActionLinks, manage: string, stopLabel: string): string {
  return `<tr><td style="padding:16px 32px 26px;border-top:1px solid #233047;font-size:12px;line-height:1.6;color:#6b7585">
    ${escapeHtml(why)}<br/>
    <a href="${escapeHtml(links.stop)}" style="color:#9aa4b2;text-decoration:underline">${escapeHtml(stopLabel)}</a>
    &nbsp;·&nbsp; <a href="${escapeHtml(links.snooze)}" style="color:#9aa4b2;text-decoration:underline">Snooze 30 days</a>
    &nbsp;·&nbsp; <a href="${escapeHtml(manage)}" style="color:#9aa4b2;text-decoration:underline">Manage your watches</a><br/>
    RiftCompare · Riftbound card price comparison.
  </td></tr>`;
}

export function buildGradedWatchEmail(item: GradedWatchItem): BuiltWatchEmail {
  const m = (c: number) => formatMoney(c, item.currency);
  const price = m(item.priceCents);
  const subject = `${item.cardName} ${item.grade}: new low ${price} on eBay`;
  const heading = "A graded card you're watching hit a new low";
  const preheader = `${item.grade} · ${price} · checked ${checkedLabel(item.checkedAt, item.market)}`;
  const manage = `${SITE_URL}/watching?${utm("graded-watch")}`;
  const card = `${item.cardUrl}${item.cardUrl.includes("?") ? "&" : "?"}${utm("graded-watch")}`;
  const before = item.referenceCents != null ? `Down from ${m(item.referenceCents)}.` : "";
  const checked = `Checked ${checkedLabel(item.checkedAt, item.market)}.`;
  const inner = `
    <tr><td style="padding:8px 32px 0;font-size:14px;line-height:1.6;color:#b8c0cc">
      <strong style="color:#fff;font-size:15px">${escapeHtml(item.cardName)}</strong> <span style="border:1px solid #233047;border-radius:6px;padding:0 5px;font-size:12px;color:#6b7585">${escapeHtml(item.grade)} · ${item.market}</span><br/>
      <span style="font-size:22px;font-weight:800;color:#34d17e">${escapeHtml(price)}</span> on eBay, the cheapest ${escapeHtml(item.grade)} listing we found.
      ${before ? `<br/>${escapeHtml(before)}` : ""}
      <br/><span style="font-size:12px;color:#6b7585">${escapeHtml(item.listingTitle)}</span>
      <br/><strong style="color:#fff">${escapeHtml(checked)}</strong> <span style="color:#9aa4b2">A listing can sell before you get there.</span>
    </td></tr>
    <tr><td style="padding:14px 32px 4px">${emailButton(emailBuyUrl(item.listingUrl, card), "See it on eBay")}
      <div style="margin-top:10px;font-size:13px"><a href="${escapeHtml(card)}" style="color:#34d17e;font-weight:700;text-decoration:none">Graded price history on RiftCompare →</a></div></td></tr>
    <tr><td style="padding:4px 32px 16px;font-size:12px;line-height:1.7;color:#6b7585">
      Graded listings are read from eBay once a day. The seller's grade and the slab are theirs to describe; check the photos before you buy.
    </td></tr>`;
  const text = [
    heading,
    `${item.cardName} (${item.grade} · ${item.market}): ${price} on eBay, the cheapest ${item.grade} listing we found.`,
    before,
    item.listingTitle,
    `${checked} A listing can sell before you get there.`,
    `See it on eBay: ${emailBuyUrl(item.listingUrl, card)}`,
    `Graded price history: ${card}`,
    ...(item.actions ? [`Stop watching this grade: ${item.actions.stop}`, `Snooze 30 days: ${item.actions.snooze}`] : []),
    `Manage your watches: ${manage}`,
  ]
    .filter(Boolean)
    .join("\n");
  const links = item.actions ?? { stop: manage, snooze: manage };
  return {
    subject,
    heading,
    preheader,
    html: emailShell(heading, inner, simpleFooter("You're getting this because you asked RiftCompare to watch this grade (Plus or Premium); graded listings are checked once a day.", links, manage, "Stop watching this grade"), preheader),
    text,
    headers: item.actions ? watchHeaders(item.actions) : {},
  };
}

export async function sendGradedWatchEmail(to: string, item: GradedWatchItem): Promise<boolean> {
  const e = buildGradedWatchEmail(item);
  return sendEmail(to, e.subject, e.html, { text: e.text, headers: e.headers });
}

// ── Auction alerts (2026-10-09, lib/auction-alerts.ts, Premium) ──────────────
// One digest per member per run: the live eBay auctions, ending within 24 hours,
// for cards on their watchlist in their market.

export interface AuctionAlertItem {
  cardName: string;
  cardUrl: string;
  title: string;
  url: string;
  currentBidCents: number;
  currency: string;
  bidCount: number;
  endsAt: Date;
  market: Country;
}

function endsIn(endsAt: Date, now: Date): string {
  const mins = Math.max(0, Math.round((endsAt.getTime() - now.getTime()) / 60000));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  return `${h} h ${mins % 60} min`;
}

export function buildAuctionAlertEmail(items: AuctionAlertItem[], actions: WatchActionLinks, now: Date = new Date()): BuiltWatchEmail {
  const first = items[0];
  const subject =
    items.length === 1
      ? `Auction ending soon: ${first.cardName}, ${formatMoney(first.currentBidCents, first.currency)} now`
      : `${items.length} auctions ending soon for cards you watch`;
  const heading = items.length === 1 ? "A card you watch is up for auction" : "Cards you watch are up for auction";
  const preheader = `Ending within 24 hours on eBay · ${first.cardName}${items.length > 1 ? ` and ${items.length - 1} more` : ""}`;
  const manage = `${SITE_URL}/watching?${utm("auction-alert")}`;
  const auctions = `${SITE_URL}/auctions?${utm("auction-alert")}`;
  const rows = items
    .map(
      (it) => `<tr><td style="padding:10px 32px 0;font-size:14px;line-height:1.55;color:#b8c0cc">
      <strong style="color:#fff">${escapeHtml(it.cardName)}</strong> <span style="border:1px solid #233047;border-radius:6px;padding:0 5px;font-size:12px;color:#6b7585">${it.market}</span><br/>
      <span style="font-size:18px;font-weight:800;color:#34d17e">${escapeHtml(formatMoney(it.currentBidCents, it.currency))}</span>
      current bid · ${it.bidCount} bid${it.bidCount === 1 ? "" : "s"} · ends in ${escapeHtml(endsIn(it.endsAt, now))}<br/>
      <span style="font-size:12px;color:#6b7585">${escapeHtml(it.title)}</span><br/>
      <a href="${escapeHtml(emailBuyUrl(it.url, it.cardUrl ? `${it.cardUrl}${it.cardUrl.includes("?") ? "&" : "?"}${utm("auction-alert")}` : auctions))}" style="color:#34d17e;font-weight:700;text-decoration:none">See it and bid →</a>
    </td></tr>`,
    )
    .join("");
  const inner = `${rows}
    <tr><td style="padding:16px 32px 4px;font-size:13px"><a href="${escapeHtml(auctions)}" style="color:#34d17e;font-weight:700;text-decoration:none">Every live Riftbound auction →</a></td></tr>
    <tr><td style="padding:4px 32px 16px;font-size:12px;line-height:1.7;color:#6b7585">
      Bids are as of our last sweep and move fast near the end. We match auctions to your cards by their eBay titles, so check the listing is the printing you want.
    </td></tr>`;
  const text = [
    heading,
    ...items.map(
      (it) => `${it.cardName} (${it.market}): ${formatMoney(it.currentBidCents, it.currency)} current bid, ${it.bidCount} bids, ends in ${endsIn(it.endsAt, now)}. ${it.title}. ${emailBuyUrl(it.url, it.cardUrl ? `${it.cardUrl}${it.cardUrl.includes("?") ? "&" : "?"}${utm("auction-alert")}` : auctions)}`,
    ),
    `Every live auction: ${auctions}`,
    "Bids are as of our last sweep. We match auctions to your cards by their eBay titles, so check the listing is the printing you want.",
    `Stop auction alerts: ${actions.stop}`,
    `Snooze 30 days: ${actions.snooze}`,
    `Manage your watches: ${manage}`,
  ].join("\n");
  return {
    subject,
    heading,
    preheader,
    html: emailShell(
      heading,
      inner,
      simpleFooter("You're getting this because you're on Premium and these cards are on your watchlist; live auctions are checked every few hours.", actions, manage, "Stop auction alerts"),
      preheader,
    ),
    text,
    headers: watchHeaders(actions),
  };
}

export async function sendAuctionAlertEmail(to: string, items: AuctionAlertItem[], actions: WatchActionLinks): Promise<boolean> {
  const e = buildAuctionAlertEmail(items, actions);
  return sendEmail(to, e.subject, e.html, { text: e.text, headers: e.headers });
}
