/** Change in percent, or null when there is nothing to compare with. */
export const pctChange = (now: number, before: number): number | null => (before > 0 ? Math.round(((now - before) / before) * 100) : null);
