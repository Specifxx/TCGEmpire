"use client";
// "Add to home screen" in the phone menu (UI pass 2026-12-16, round 5). An entry the visitor taps, never a pop-up, so it takes no
// prompt slot. Android Chrome and Edge: the browser's own install prompt (the beforeinstallprompt event, kept from page load; the
// listener is at module scope because this file loads with the header). iPhone and iPad Safari have no such prompt: the tap shows
// the two steps (Share, then Add to Home Screen). Hidden when the site is already open as an installed app, and on browsers that
// offer neither. Event `a2hs` {k: prompt | ok | no | ios}; nothing else is sent.
import { useEffect, useState } from "react";
import { track } from "@vercel/analytics";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIP | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BIP;
    window.dispatchEvent(new Event("a2hs-ready"));
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
  });
}

function send(k: string) {
  try {
    track("a2hs", { k });
  } catch {
    /* analytics never gets in the way */
  }
}

function standalone(): boolean {
  try {
    return window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

function iosSafari(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
}

export function InstallApp({ name }: { name: string }) {
  const [way, setWay] = useState<"prompt" | "ios" | null>(null);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    if (standalone()) return;
    const pick = () => setWay(deferred ? "prompt" : iosSafari() ? "ios" : null);
    pick();
    window.addEventListener("a2hs-ready", pick);
    return () => window.removeEventListener("a2hs-ready", pick);
  }, []);
  if (!way) return null;
  const tap = async () => {
    if (way === "ios") {
      setHelp((h) => !h);
      if (!help) send("ios");
      return;
    }
    const e = deferred;
    if (!e) return;
    send("prompt");
    await e.prompt();
    const { outcome } = await e.userChoice;
    send(outcome === "accepted" ? "ok" : "no");
    deferred = null;
    setWay(null);
  };
  return (
    <div className="rounded-lg border border-ink-800 bg-ink-850 px-3 py-2">
      <button type="button" onClick={tap} aria-expanded={way === "ios" ? help : undefined} className="flex min-h-11 w-full items-center gap-3 text-left">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-brand-400">
          <path d="M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
          <path d="M12 8v6M9 11h6" />
        </svg>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-5 text-slate-100">Add {name} to your home screen</span>
          <span className="block text-xs text-slate-400">Opens like an app, one tap from your home screen.</span>
        </span>
      </button>
      {help && (
        <ol className="mt-2 list-decimal space-y-1 pl-9 text-xs text-slate-400">
          <li>
            Tap <strong className="text-slate-100">Share</strong> (the square with an arrow) in Safari&apos;s toolbar.
          </li>
          <li>
            Choose <strong className="text-slate-100">Add to Home Screen</strong>, then <strong className="text-slate-100">Add</strong>.
          </li>
        </ol>
      )}
    </div>
  );
}
