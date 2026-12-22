// Printed rules text for reading, not for playing off the card (2026-12-22): our captures write the icons as letters
// (docs/legacy-reveal-capture.md: [S] Might, [T] exhaust, [1] energy, [A] one Power of any domain) and keywords in brackets.
// The icons become words here; a keyword we explain becomes a link target, any other stays bold.
import { KEYWORDS } from "./keywords";

export interface RulesPart {
  text: string;
  /** Printed in brackets: a keyword. */
  keyword?: boolean;
  /** Its page, when we have one. */
  href?: string;
}

const COST_RUN = /(?:\[(?:\d+|A)\])+/g;
const KEYWORD = /\[([A-Z][A-Za-z]+)( \d+)?\]/g;

function costWords(run: string): string {
  const energy = [...run.matchAll(/\[(\d+)\]/g)].reduce((sum, m) => sum + Number(m[1]), 0);
  const power = (run.match(/\[A\]/g) ?? []).length;
  return [energy ? `${energy} energy` : "", power ? `${power} Power` : ""].filter(Boolean).join(" + ");
}

export function rulesParts(printed: string): RulesPart[] {
  const words = printed.replace(COST_RUN, costWords).replace(/\[S\]/g, "Might").replace(/\[T\]/g, "Exhaust");
  const out: RulesPart[] = [];
  let at = 0;
  for (const m of words.matchAll(KEYWORD)) {
    if (m.index! > at) out.push({ text: words.slice(at, m.index) });
    const slug = KEYWORDS.find((k) => k.name === m[1])?.slug;
    out.push({ text: `${m[1]}${m[2] ?? ""}`, keyword: true, ...(slug ? { href: `/keywords/${slug}` } : {}) });
    at = m.index! + m[0].length;
  }
  if (at < words.length) out.push({ text: words.slice(at) });
  return out;
}
