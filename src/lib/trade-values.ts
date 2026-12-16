import type { Country } from "./country";
export type Values = Record<string, number>;
export type TradeValues = Partial<Record<Country, Values>>;

// Values are always stored in the store market's currency, even when the
// country provider converts the displayed totals to another currency.
export function setTradeValue(all: TradeValues, market: Country, id: string, cents: number | null): TradeValues {
  const next = { ...all[market] };
  if (cents === null) delete next[id];
  else if (Number.isSafeInteger(cents) && cents >= 0) next[id] = cents;
  return { ...all, [market]: next };
}

// Older trade snapshots did not record a currency. Only assign those overrides
// after the visitor chooses their market. Preserve any subsequent edits.
export function restoreTradeValues(all: TradeValues, market: Country, legacy: Values): TradeValues {
  return { ...all, [market]: { ...legacy, ...all[market] } };
}

// Parse whole and fractional units without rounding a half-entered number.
export function tradeCents(raw: string): number | null {
  const m = /^(\d{1,8})(?:[.,](\d{1,2}))?$/.exec(raw.trim());
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
}
