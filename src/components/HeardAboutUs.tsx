"use client";

import { useEffect, useState } from "react";
import { useMe } from "@/lib/use-me";
import { trackEvent } from "@/lib/analytics";
import { isSignupSession } from "@/lib/signup-session";
import { HEARD_KEY, HEARD_OPTIONS, type HeardFrom } from "@/lib/heard-about";

// One optional tap for a new account (lib/heard-about.ts): inline on /dashboard and /profile beside the welcome
// checklist, never a pop-up, gone for good once answered or skipped. Same first-week window as WelcomeChecklist.
const WELCOME_KEY = "rc_welcome_at";
const ELIGIBLE_MS = 7 * 24 * 60 * 60 * 1000;

export function HeardAboutUs() {
  const { user, loaded } = useMe();
  const [show, setShow] = useState(false);
  const [thanks, setThanks] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(HEARD_KEY)) return;
      const stamp = Number(localStorage.getItem(WELCOME_KEY));
      if ((Number.isFinite(stamp) && stamp > 0 && Date.now() - stamp < ELIGIBLE_MS) || isSignupSession()) setShow(true);
    } catch {
      /* private mode: no question */
    }
  }, []);

  if (!loaded || !user || (!show && !thanks)) return null;

  function answer(from: HeardFrom | "skip") {
    try {
      localStorage.setItem(HEARD_KEY, from);
    } catch {
      /* best-effort */
    }
    if (from !== "skip") {
      trackEvent("heard", { from });
      setThanks(true);
    }
    setShow(false);
  }

  if (thanks) {
    return (
      <p className="mt-4 text-sm text-slate-400" role="status">
        Thanks, that helps us reach more collectors like you.
      </p>
    );
  }

  return (
    <section className="card-surface mt-4 p-4" aria-labelledby="heard-q">
      <div className="flex items-center justify-between gap-2">
        <h2 id="heard-q" className="text-sm font-semibold text-white">
          One quick question: how did you find us?
        </h2>
        <button onClick={() => answer("skip")} className="text-xs text-slate-500 hover:text-slate-300">
          Skip
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {HEARD_OPTIONS.map((o) => (
          <button key={o.key} type="button" onClick={() => answer(o.key)} className="btn-ghost text-sm">
            {o.label}
          </button>
        ))}
      </div>
    </section>
  );
}
