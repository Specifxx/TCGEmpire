// A card set's checklist file (2027-01-02, after the set pages people like on other sites). Pure.

const cell = (v: string | null | undefined): string => {
  const s = v ?? "";
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Number, card, rarity, and an empty "Have" column to fill in. Opens in any spreadsheet. Never a price: it would be old the next day. */
export function checklistCsv(cards: readonly { number: string; name: string; rarity: string | null }[]): string {
  return ["Number,Card,Rarity,Have", ...cards.map((c) => `${cell(c.number)},${cell(c.name)},${cell(c.rarity)},`)].join("\r\n") + "\r\n";
}
