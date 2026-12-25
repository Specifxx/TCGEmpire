// Real product photos for the plan page's header: the dearest sealed product of up to five different sets, from the prepared
// Gold file (no query). Server-only (fs).
import { readGold } from "./gold-file";
import { DEFAULT_COUNTRY } from "./country";

export function planPhotos(market: string = DEFAULT_COUNTRY, max = 4): { src: string; name: string }[] {
  const sets = new Set<string>();
  const out: { src: string; name: string }[] = [];
  for (const r of [...(readGold(market)?.rows ?? [])].filter((r) => r.kind === "sealed" && r.img).sort((a, b) => b.stores - a.stores)) {
    if (sets.has(r.set ?? r.name)) continue;
    sets.add(r.set ?? r.name);
    out.push({ src: r.img as string, name: r.name });
    if (out.length >= max) break;
  }
  return out;
}
