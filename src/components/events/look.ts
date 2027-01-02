// RiftCompare's classes for the events kit. The kit's own files never name a colour.
export const CX = {
  h2: "mb-3 font-display text-xl font-bold text-white",
  strong: "text-white",
  soft: "text-slate-300",
  faint: "text-slate-400",
  link: "text-brand-400 hover:underline",
  chip: "rounded-full border px-3 py-2 text-sm font-semibold leading-none transition-colors",
  chipOn: "border-brand-500 bg-brand-500/15 text-white",
  chipOff: "border-ink-700 text-slate-300 hover:border-slate-500 hover:text-white",
  input: "rounded-lg border border-ink-700 bg-ink-900 px-3 py-2.5 text-base text-white placeholder:text-slate-500 sm:text-sm",
  list: "divide-y divide-ink-800 rounded-xl border border-ink-800 bg-ink-900",
  row: "p-3 sm:p-4",
  date: "text-slate-400",
  ticket: "rounded-lg border border-ink-600 px-3 py-2 text-sm font-semibold leading-none text-white hover:border-brand-500",
  button: "w-full rounded-lg border border-ink-700 px-4 py-2.5 text-sm font-semibold text-white hover:border-slate-500 sm:w-auto",
  details: "rounded-xl border border-ink-800 bg-ink-900 p-4",
} as const;
