"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createContext, useContext, useState, useTransition, type AriaAttributes, type MouseEvent, type ReactNode } from "react";

// A tap on /admin/earnings answers at once (2026-12-22, owner: "takes way too long to load stuff"): the tab lights up and
// the body turns into a skeleton (another view) or fades (another range) while the server draws, instead of the old
// screen sitting there unchanged. The links stay real links, so a long press or a new tab still works.

type Kind = "view" | "range" | "cur" | "fresh";
interface Nav {
  pending: { href: string; kind: Kind } | null;
  go: (href: string, kind: Kind) => void;
}
const NavContext = createContext<Nav>({ pending: null, go: () => {} });

export function EarningsNav({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [target, setTarget] = useState<Nav["pending"]>(null);
  const go = (href: string, kind: Kind) => {
    setTarget({ href, kind });
    start(() => router.push(href, { scroll: false }));
  };
  return <NavContext.Provider value={{ pending: busy ? target : null, go }}>{children}</NavContext.Provider>;
}

/** `href` with the range and split picked in the browser since the page was drawn (`remember` keeps them in the address). */
function useCarried(href: string, kind: Kind): string {
  const now = useSearchParams();
  const [path, query] = href.split("?");
  const q = new URLSearchParams(query);
  for (const k of kind === "range" ? ["split"] : ["range", "split"]) {
    const v = now?.get(k);
    if (v) q.set(k, v);
  }
  return `${path}?${q}`;
}

/** Keep a pick made in the browser in the address, so a reload, a shared link and the other tabs open on it. */
export function remember(name: "range" | "split", value: string) {
  const url = new URL(window.location.href);
  url.searchParams.set(name, value);
  url.searchParams.delete("fresh");
  window.history.replaceState(null, "", url);
}

export function NavLink({ href, kind, active, on, off = on, children, ...rest }: { href: string; kind: Kind; active?: boolean; on: string; off?: string; children: ReactNode } & AriaAttributes) {
  const { pending, go } = useContext(NavContext);
  const to = useCarried(href, kind);
  // While one is loading, the tab that was tapped is the active one of its row.
  const lit = pending?.kind === kind ? pending.href === to : active;
  const click = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    go(to, kind);
  };
  return (
    <Link {...rest} href={to} prefetch={false} scroll={false} onClick={click} aria-current={lit ? (kind === "view" ? "page" : "true") : undefined} className={lit ? on : off}>
      {children}
    </Link>
  );
}

export function NavBody({ children }: { children: ReactNode }) {
  const { pending } = useContext(NavContext);
  if (pending?.kind === "view") return <Skeleton />;
  return (
    <div aria-busy={!!pending} className={pending ? "opacity-50 transition-opacity" : ""}>
      {children}
    </div>
  );
}

/** The shape of a view while its figures load. */
export function Skeleton() {
  const box = "rounded-2xl border border-ink-700 bg-ink-900 motion-safe:animate-pulse";
  return (
    <div role="status" data-earnings-skeleton="">
      <span className="sr-only">Loading the figures</span>
      <div aria-hidden className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`h-24 ${box}`} />
        ))}
      </div>
      <div aria-hidden className={`mt-3 h-28 ${box}`} />
      <div aria-hidden className={`mt-6 h-80 ${box}`} />
      <div aria-hidden className={`mt-3 h-64 ${box}`} />
    </div>
  );
}
