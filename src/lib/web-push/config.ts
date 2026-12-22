// WEB PUSH ALERTS for the sister sites (owner, 2026-12-21; DECISIONS.md "Web push alerts"): DexCompare's MSRP and pre-order pages
// first, a two-week trial. The browser subscribes on the site (a click, never automatic), /api/sister-push keeps the subscription, and
// the web-push.yml job calls /api/cron/web-push twice a day, which reads the site's /push-feed.json and sends. No address is kept.
import { SISTER_ALERT_SITES, type SisterAlertSite } from "../sister-alerts/sites";

export interface PushSite {
  key: string;
  topics: readonly string[];
}

/** The sites that may use push, and their topics: Dex (the 21 Dec trial) and MTG Compare (22 Dec). A topic is a list in the site's feed. */
export const PUSH_SITES: readonly PushSite[] = [
  { key: "dex", topics: ["msrp", "preorders"] },
  { key: "mtg", topics: ["restock", "preorders"] },
];
export const PUSH_SITE_KEYS = PUSH_SITES.map((s) => s.key) as [string, ...string[]];

export const pushSite = (key: string): PushSite | null => PUSH_SITES.find((s) => s.key === key) ?? null;
export const alertSiteFor = (key: string): SisterAlertSite | null => SISTER_ALERT_SITES.find((s) => s.key === key) ?? null;

/** A subscription lives six months, like a price alert. */
export const SUBSCRIPTION_TTL_MS = 183 * 24 * 60 * 60 * 1000;
/** At most one notification per subscriber in this window. */
export const MIN_GAP_MS = 20 * 60 * 60 * 1000;
export const MAX_FAILS = 5;
/** A feed older than this is not trusted (the site's CDN copy is purged by every import, twice a day). */
export const FEED_MAX_AGE_MS = 36 * 60 * 60 * 1000;

/** Only the push services' own hosts: the sender POSTs to the stored endpoint, so an address a stranger types must never be reached. */
const PUSH_HOST = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com|push\.microsoft\.com)$/;
export function isPushEndpoint(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !u.port && !u.username && PUSH_HOST.test(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** What a site's button may ask for (GET /api/sister-push): the PUBLIC key and each site's topics, or null while push is off. */
export function publicPushConfig(env: Record<string, string | undefined> = process.env): { key: string; sites: Record<string, readonly string[]> } | null {
  const keys = vapidKeys(env);
  return keys ? { key: keys.publicKey, sites: Object.fromEntries(PUSH_SITES.map((s) => [s.key, s.topics])) } : null;
}

/** The VAPID keys from Vercel's environment; null until the owner sets them (the job is a green no-op, the route refuses sign-ups). */
export function vapidKeys(env: Record<string, string | undefined> = process.env): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = (env.VAPID_PUBLIC_KEY ?? "").trim();
  const privateKey = (env.VAPID_PRIVATE_KEY ?? "").trim();
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: (env.VAPID_SUBJECT ?? "https://riftcompare.com").trim() };
}
