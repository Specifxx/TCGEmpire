"use client";
// f1, the store fold A/B (lib/fold-test.ts, 18 Dec 2026 to 1 Jan 2027): a list's first `keep` rows (the paid rows and the cheapest
// store) always show; in the "fold" arm the rest waits behind "Compare N more stores", hidden by CSS (globals.css .f1-rest) so both
// arms are one tree and the control draws exactly as before.
import { Children, cloneElement, isValidElement, useEffect, useState, type ReactElement, type ReactNode } from "react";
import { f1Opened, f1Seen } from "@/lib/fold-test";

export function F1FoldRows({ rows, keep, others, total, preorder = false }: { rows: ReactNode[]; keep: number; others: number; total: number; preorder?: boolean }) {
  const [open, setOpen] = useState(false);
  const foldable = rows.length > keep;
  useEffect(() => {
    if (foldable) f1Seen();
  }, [foldable]);
  const fold = (n: ReactNode): ReactNode =>
    Children.map(n, (el) =>
      isValidElement(el) ? cloneElement(el as ReactElement<{ className?: string; "data-open"?: true }>, { className: `${(el.props as { className?: string }).className ?? ""} f1-rest`, "data-open": open || undefined }) : el,
    );
  const more = total - keep;
  return (
    <>
      {rows.slice(0, keep)}
      {foldable && !open && (
        <li key="f1-more" className="f1-more list-none py-1.5">
          <button
            type="button"
            aria-expanded={false}
            className="btn-ghost min-h-11 w-full justify-center rounded-lg border border-ink-700 text-sm font-semibold text-slate-200"
            onClick={() => {
              setOpen(true);
              f1Opened();
            }}
          >
            {others > 0 ? `Compare ${others} more ${preorder ? "" : "in-stock "}${others === 1 ? "store" : "stores"}` : `Show ${more} more ${more === 1 ? "store" : "stores"}`} ▾
          </button>
        </li>
      )}
      {rows.slice(keep).map((n) => fold(n))}
    </>
  );
}
