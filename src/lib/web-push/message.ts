// The words of a push notification (pure). One notification per subscriber per run: the MSRP news first, with a line for new
// pre-orders when both happened. Links go to the site's own pages and carry utm_source=push, which DexCompare's analytics counts as a
// visit and, through campaign_buy, as the buy clicks that followed (utm_campaign push-msrp / push-preorders).
import { alertSiteFor } from "./config";

export interface SiteFeed {
  v: 1;
  site: string;
  generatedAt: string;
  msrp: { id: string; n: string; u: string; p: number; m: number }[];
  preorders: { id: string; n: string; u: string; d: string }[];
  /** MTG Compare: products no US store had in one daily check and a store has again. Absent from a site without the topic. */
  restock?: { id: string; n: string; u: string; p: number }[];
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export function tagged(siteKey: string, path: string, campaign: string): string {
  const site = alertSiteFor(siteKey);
  const base = site ? site.url : "";
  const sep = path.includes("?") ? "&" : "?";
  return `${base}${path}${sep}utm_source=push&utm_medium=webpush&utm_campaign=${campaign}`;
}

/** The notification for a subscriber with these topics, given the NEW items, or null when nothing they follow is new. */
export function buildMessage(siteKey: string, topics: readonly string[], fresh: SiteFeed): PushPayload | null {
  if (siteKey === "mtg") return mtgMessage(topics, fresh);
  if (siteKey !== "dex") return null;
  const msrp = topics.includes("msrp") ? fresh.msrp : [];
  const pre = topics.includes("preorders") ? fresh.preorders : [];
  if (msrp.length) {
    const first = msrp[0]!;
    const preLine = pre.length ? ` New pre-orders: ${pre[0]!.n}.` : "";
    if (msrp.length === 1) {
      return {
        title: "In stock near MSRP",
        body: `${first.n}: ${usd(first.p)} at a US store (MSRP ${usd(first.m)}). Stock moves fast.${preLine}`,
        url: tagged(siteKey, first.u, "push-msrp"),
        tag: "dex-msrp",
      };
    }
    return {
      title: `${msrp.length} Pokémon products in stock near MSRP`,
      body: `${first.n} from ${usd(first.p)} and ${msrp.length - 1} more. Stock moves fast.${preLine}`,
      url: tagged(siteKey, "/us/in-stock-at-msrp", "push-msrp"),
      tag: "dex-msrp",
    };
  }
  if (pre.length) {
    const first = pre[0]!;
    return {
      title: pre.length === 1 ? "New pre-orders open" : `${pre.length} sets have pre-orders open`,
      body: pre.length === 1 ? `${first.n} pre-orders are open at US stores. Compare them before they sell out.` : `${first.n} and ${pre.length - 1} more. Compare US stores before they sell out.`,
      url: tagged(siteKey, pre.length === 1 ? first.u : "/us/releases", "push-preorders"),
      tag: "dex-preorders",
    };
  }
  return null;
}

/** MTG Compare: new pre-orders first (they happen a few times a season), then what came back into stock. */
function mtgMessage(topics: readonly string[], fresh: SiteFeed): PushPayload | null {
  const pre = topics.includes("preorders") ? fresh.preorders : [];
  const back = topics.includes("restock") ? fresh.restock ?? [] : [];
  const first = back[0];
  const more = back.length - 1;
  if (pre.length) {
    const set = pre[0]!;
    const backLine = first ? ` Back in stock: ${first.n}.` : "";
    return {
      title: pre.length === 1 ? `${set.n} pre-orders are open` : `${pre.length} Magic sets have pre-orders open`,
      body: `${pre.length === 1 ? "Compare every US store we track." : `${set.n} and ${pre.length - 1} more. Compare every US store we track.`}${backLine}`,
      url: tagged("mtg", pre.length === 1 ? set.u : "/us/releases", "push-preorders"),
      tag: "mtg-preorders",
    };
  }
  if (!first) return null;
  return {
    title: more ? `${back.length} Magic products back in stock` : "Back in stock",
    body: more ? `${first.n} from ${usd(first.p)} and ${more} more at US stores.` : `${first.n} from ${usd(first.p)} at a US store. Stock moves fast.`,
    url: tagged("mtg", more ? "/us/back-in-stock" : first.u, "push-restock"),
    tag: "mtg-restock",
  };
}
