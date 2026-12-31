// CASES FIRST (owner, 2026-12-31: "More booster boxes and cases need buy click links pls. We need to advertise those. Cases first as
// well. Big ticket items"). Every shop ad opens with a sealed case, then a box, and so on in turn. Until today it was the other way
// round ("nobody is met by a US$1,000 case first"). A cut-off name hides that a product is a case, so its tile says "Case" on the photo
// (isCaseName). The SAME FILE on every card site: pure, it names no game.

/** Cases dearer than this (in the ad's own currency) wait at the end: an out-of-print US$15,000 case sells nothing. */
export const CASE_AD_MAX_CENTS = 400_000;

/** The items to push (owner, the same day: "a big push for big ticket items worth $600+ like cases"): these lead, cheaper cases after them. */
export const BIG_TICKET_CENTS = 60_000;

const NOT_A_SEALED_CASE = /\b(?:carrying|storage|card|acrylic|magnetic|hard|protect\w*|plastic|empty|half|no)\s+(?:display\s+)?case\b|\bcase[\s-]+(?:fresh|files?)\b|\bmini case set\b(?!.*\bcase\b)|\b(?:from|out of)\s+(?:an?\s+|the\s+)?(?:sealed\s+)?case\b|\b(?:ultimate guard|gamegenic|ultra pro|deck box)\b|\bw(?:ith|\/)\s+(?:an?\s+)?(?:\w+\s+)?case\b/i;

/** Is this product or listing name a sealed case? "Booster Display Case" is one; "acrylic case", "case fresh" Lorcana's "Case File Cards" and One Piece's "Mini Case Set" are not. */
export const isCaseName = (name: string): boolean => /\bcase\b/i.test(name) && !NOT_A_SEALED_CASE.test(name);

/**
 * A big one, something else, a big one, something else… each side in the order it came (most popular first). Big: a sealed case, or any
 * sealed product at BIG_TICKET_CENTS or more; those at that price lead the cheaper cases. Past CASE_AD_MAX_CENTS: last. With no price
 * known, a case is a case. Give it sealed rows only: a dear single card is not what this is for.
 */
export function casesFirst<T>(rows: readonly T[], name: (row: T) => string, cents: (row: T) => number | null = () => null): T[] {
  const big: T[] = [], cases: T[] = [], dear: T[] = [], rest: T[] = [];
  for (const r of rows) {
    const c = cents(r) ?? 0;
    (c > CASE_AD_MAX_CENTS ? dear : c >= BIG_TICKET_CENTS ? big : isCaseName(name(r)) ? cases : rest).push(r);
  }
  const lead = [...big, ...cases];
  const out: T[] = [];
  for (let i = 0; i < Math.max(lead.length, rest.length); i++) {
    if (i < lead.length) out.push(lead[i]);
    if (i < rest.length) out.push(rest[i]);
  }
  return [...out, ...dear];
}

/** The case an ad may lead with, or null: the first at BIG_TICKET_CENTS or more, else the first. */
export function leadCase<T>(rows: readonly T[], name: (row: T) => string, cents: (row: T) => number | null = () => null): T | null {
  const open = rows.filter((r) => isCaseName(name(r)) && (cents(r) ?? 0) <= CASE_AD_MAX_CENTS);
  return open.find((r) => (cents(r) ?? 0) >= BIG_TICKET_CENTS) ?? open[0] ?? null;
}
