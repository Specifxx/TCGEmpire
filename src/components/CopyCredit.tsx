"use client";

import { useState } from "react";

/**
 * The credit line of a page other sites quote (2026-12-30): its name and address in one tap, as text any editor takes. Our dated news
 * posts and card galleries are what earned links from outside, and some of those credits name us with no address. Nothing is asked for
 * in return and nothing is counted. With no clipboard the line is there to select.
 */
export function CopyCredit({ text, className = "" }: { text: string; className?: string }) {
  const [said, setSaid] = useState("");
  const copy = () =>
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => setSaid("Copied"),
        () => setSaid("Select the line above to copy it"),
      );
  return (
    <aside data-copy-credit className={`card-surface p-4 text-sm ${className}`}>
      <p className="font-semibold text-white">Quoting this page?</p>
      <p className="mt-1.5 select-all break-words leading-relaxed text-slate-400">{text}</p>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" onClick={copy} className="chip border border-ink-700 px-3 py-1.5 text-slate-200 transition-colors hover:border-brand-500">
          Copy the credit
        </button>
        <span role="status" className="text-slate-400">
          {said}
        </span>
      </div>
    </aside>
  );
}
