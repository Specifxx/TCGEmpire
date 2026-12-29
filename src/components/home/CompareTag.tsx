import type { ReactNode } from "react";

/**
 * What this site is, in one line above the headline at every width (owner, 2026-12-29: "I want people to know we are a price comparison
 * website not a store"). Above the h1, never after it: assistants keep about 200 characters from the h1, and those are today's price.
 * Drawn by `.cmp-tag` (globals.css). Never a count that differs from the page's own.
 */
export function CompareTag({ children }: { children: ReactNode }) {
  return (
    <p className="cmp-tag">
      <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
        <path d="M2 3.5h12M2 8h8.5M2 12.5h5" />
      </svg>
      <span>{children}</span>
    </p>
  );
}
