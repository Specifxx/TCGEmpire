"use client";

import type { ReactNode } from "react";
import { AVATAR_PRESETS, type AvatarPreset } from "@/lib/avatars";

// PROFILE PICTURES (owner, 2026-11-30: "having a profile picture could be good as well"). The same file on every card site of the
// shared account. A member picks one of these drawings, or the photo their Google or Discord account gave us; the pick is kept by
// the shared account (lib/avatars.ts, whose ids this file draws) so it follows them to every site. Our own drawings only: no
// outside art. Since 2026-12-11 a member may also use their own photo ("upload", lib/profile-extras.ts), shown only to them. With nothing picked, the photo shows when there is one, else the first letter of their name.

export { AVATAR_PRESETS };
export type { AvatarPreset };
export type AvatarPick = AvatarPreset | "photo" | "upload" | null;

const w = { fill: "#fff" };
const s = { fill: "none", stroke: "#fff", strokeWidth: 3.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const AVATAR_ART: Record<AvatarPreset, { label: string; from: string; to: string; art: () => ReactNode }> = {
  penny: {
    label: "Penny the cat",
    from: "#f59e0b",
    to: "#ea580c",
    art: () => (
      <>
        <path d="M17 44V22l9 8h12l9-8v22c0 7-7 11-15 11s-15-4-15-11Z" {...w} />
        <circle cx="26" cy="40" r="2.6" fill="#7c2d12" />
        <circle cx="38" cy="40" r="2.6" fill="#7c2d12" />
        <path d="M30 46h4l-2 2.4Z" fill="#7c2d12" />
      </>
    ),
  },
  dragon: {
    label: "Dragon",
    from: "#10b981",
    to: "#047857",
    art: () => (
      <>
        <path d="M18 46c2-12 9-20 20-22l-4-8 9 6 3-7 2 10c4 3 6 8 5 13-6-3-12-2-16 3-5-3-12-1-19 5Z" {...w} />
        <circle cx="41" cy="33" r="2.4" fill="#065f46" />
      </>
    ),
  },
  flame: {
    label: "Flame",
    from: "#f43f5e",
    to: "#be123c",
    art: () => <path d="M32 14c3 8 12 12 12 24a12 12 0 0 1-24 0c0-6 3-9 6-12 0 5 2 8 4 8-2-8 0-14 2-20Z" {...w} />,
  },
  bolt: {
    label: "Lightning",
    from: "#facc15",
    to: "#ca8a04",
    art: () => <path d="M35 12 20 36h11l-3 16 16-25H33l2-15Z" {...w} />,
  },
  crown: {
    label: "Crown",
    from: "#8b5cf6",
    to: "#5b21b6",
    art: () => (
      <>
        <path d="M16 24l8 9 8-13 8 13 8-9-3 20H19l-3-20Z" {...w} />
        <rect x="19" y="46" width="26" height="4" rx="2" {...w} />
      </>
    ),
  },
  gem: {
    label: "Gem",
    from: "#06b6d4",
    to: "#0e7490",
    art: () => (
      <>
        <path d="M22 18h20l8 10-18 22-18-22 8-10Z" {...w} />
        <path d="M14 28h36M26 18l-4 10 10 22 10-22-4-10" fill="none" stroke="#0e7490" strokeWidth="1.8" strokeLinejoin="round" />
      </>
    ),
  },
  moon: {
    label: "Moon",
    from: "#6366f1",
    to: "#312e81",
    art: () => (
      <>
        <path d="M38 14a18 18 0 1 0 12 30A15 15 0 0 1 38 14Z" {...w} />
        <circle cx="45" cy="20" r="1.8" {...w} />
        <circle cx="50" cy="29" r="1.2" {...w} />
      </>
    ),
  },
  star: {
    label: "Star",
    from: "#ec4899",
    to: "#9d174d",
    art: () => <path d="m32 13 5.6 12.2 13.4 1.5-10 9 2.8 13.1L32 42.1l-11.8 6.7 2.8-13.1-10-9 13.4-1.5Z" {...w} />,
  },
  leaf: {
    label: "Leaf",
    from: "#84cc16",
    to: "#3f6212",
    art: () => (
      <>
        <path d="M18 46c0-18 12-30 30-30 0 18-12 30-30 30Z" {...w} />
        <path d="M18 46 38 26" fill="none" stroke="#3f6212" strokeWidth="2.4" strokeLinecap="round" />
      </>
    ),
  },
  wave: {
    label: "Wave",
    from: "#3b82f6",
    to: "#1e3a8a",
    art: () => (
      <>
        <path d="M12 38c5-6 10-6 15 0s10 6 15 0 7-5 10-3" {...s} />
        <path d="M12 28c5-6 10-6 15 0s10 6 15 0 7-5 10-3" {...s} />
      </>
    ),
  },
  shield: {
    label: "Shield",
    from: "#64748b",
    to: "#1e293b",
    art: () => (
      <>
        <path d="M32 13 48 19v12c0 10-7 17-16 20-9-3-16-10-16-20V19l16-6Z" {...w} />
        <path d="m25 32 5 5 9-10" fill="none" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
  comet: {
    label: "Comet",
    from: "#14b8a6",
    to: "#134e4a",
    art: () => (
      <>
        <circle cx="40" cy="24" r="8" {...w} />
        <path d="M34 30 16 48M30 24 18 36M40 34 28 46" {...s} />
      </>
    ),
  },
};

function initialOf(who: string): string {
  const c = (who || "").trim().replace(/^@/, "").charAt(0);
  return /[a-z0-9]/i.test(c) ? c.toUpperCase() : "★";
}

/** The member's picture: their pick, else their photo, else their initial. Square with rounded corners, `size` in px. */
export function Avatar({ pick, photo, upload, who, size = 72, fluid = false, className = "" }: { pick: AvatarPick; photo?: string | null; upload?: string | null; who: string; size?: number; fluid?: boolean; className?: string }) {
  const box = `relative grid shrink-0 place-items-center overflow-hidden rounded-[28%] ${className}`;
  // fluid: fills its cell (the picker's grid on a narrow phone), square.
  const dim = fluid ? { width: "100%", aspectRatio: "1 / 1" } : { width: size, height: size };
  const preset = pick && pick !== "photo" && pick !== "upload" ? AVATAR_ART[pick] : null;
  if (preset)
    return (
      <span className={box} style={{ ...dim, background: `linear-gradient(135deg, ${preset.from}, ${preset.to})` }} role="img" aria-label={preset.label}>
        <svg viewBox="0 0 64 64" className="h-[78%] w-[78%]" aria-hidden>
          {preset.art()}
        </svg>
      </span>
    );
  // The member's own photo: a data URL from their account (lib/profile-extras.ts checkAvatarUpload), only ever drawn for them.
  if (pick === "upload" && upload?.startsWith("data:image/"))
    return (
      <span className={box} style={dim}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={upload} alt="Your photo" width={size} height={size} className="h-full w-full object-cover" />
      </span>
    );
  // Here the pick is "photo" or nothing: either way the photo shows when the account has one.
  if (photo)
    return (
      <span className={box} style={dim}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo} alt="Profile photo" width={size} height={size} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
      </span>
    );
  return (
    <span className={`${box} bg-brand-500 font-black text-white`} style={{ ...dim, fontSize: Math.round(size * 0.42) }} aria-hidden>
      {initialOf(who)}
    </span>
  );
}

// The header (UserMenu) reads the member's own uploaded photo from this browser, so the session never carries it (lib/auth.ts selects
// no avatarImage). Written by the profile card after it loads; tied to the signed-in address, so another account never shows it.
const UPLOAD_KEY = "acct_upload_v1";
export function readUploadCache(email: string): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(UPLOAD_KEY) || "null") as { email: string; image: string } | null;
    return v && v.email === email && v.image.startsWith("data:image/") ? v.image : null;
  } catch {
    return null;
  }
}
export function writeUploadCache(email: string, image: string | null) {
  try {
    if (image) localStorage.setItem(UPLOAD_KEY, JSON.stringify({ email, image }));
    else localStorage.removeItem(UPLOAD_KEY);
    window.dispatchEvent(new Event("acct-avatar"));
  } catch {
    /* private mode: the header shows the account photo or initial */
  }
}
