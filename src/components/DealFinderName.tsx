import { Fragment, type ReactNode } from "react";

// dfn1 (lib/deal-finder-name-boot.ts): the tool's name as the visitor's arm reads it. The server HTML is always "Deal Finder"; in
// the flip and arb arms globals.css hides that text and draws the arm's name in its place (`.dfn::before`), before the first paint.
// Server-safe, no hooks.
export function DealFinderName() {
  return (
    <span className="dfn">
      <span>Deal Finder</span>
    </span>
  );
}

/** A label string with every "Deal Finder" in it drawn as <DealFinderName />. Other strings come back unchanged. */
export function withDealFinderName(text: string): ReactNode {
  if (!text.includes("Deal Finder")) return text;
  const parts = text.split("Deal Finder");
  return parts.map((p, i) => (
    <Fragment key={i}>
      {p}
      {i < parts.length - 1 && <DealFinderName />}
    </Fragment>
  ));
}
