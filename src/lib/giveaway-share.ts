// Reads an entrant's shared post once, when they paste it (lib/giveaway.ts checkShareUrl / judgeSharePage, owner 2026-12-10).
// Server only. One GET, 8 seconds, at most 1.5 MB, an honest User-Agent, redirects followed by hand (at most 3) and every hop
// checked: https, a public name, and no address that resolves to a private, loopback or link-local range, so a pasted link can
// never make us read our own network. A page we can't read is null (judgeSharePage decides what that means).
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { checkShareUrl } from "./giveaway";

const UA = "RiftCompareGiveawayCheck/1.0 (+https://riftcompare.com/giveaway; checks one post an entrant shared)";
const MAX_BYTES = 1_500_000;

export function privateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:");
}

async function publicHost(host: string): Promise<boolean> {
  try {
    const addrs = await lookup(host, { all: true });
    return addrs.length > 0 && addrs.every((a) => !privateAddress(a.address));
  } catch {
    return false;
  }
}

/** The page's HTML, or null when it can't be read. */
export async function readSharedPage(url: string): Promise<string | null> {
  let next = url;
  for (let hop = 0; hop < 4; hop++) {
    const c = checkShareUrl(next);
    if (!c.ok || !(await publicHost(new URL(c.url).hostname))) return null;
    let r: Response;
    try {
      r = await fetch(c.url, { redirect: "manual", headers: { "user-agent": UA, accept: "text/html" }, signal: AbortSignal.timeout(8_000) });
    } catch {
      return null;
    }
    if (r.status >= 300 && r.status < 400) {
      const loc = r.headers.get("location");
      if (!loc) return null;
      next = new URL(loc, c.url).toString();
      continue;
    }
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("html") || !r.body) return null;
    const reader = r.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    await reader.cancel().catch(() => undefined);
    return new TextDecoder().decode(Buffer.concat(chunks));
  }
  return null;
}
