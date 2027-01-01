"use client";

import { track } from "@vercel/analytics";
import { SITE_NAME, SITE_URL } from "@/lib/site";

// Google Favorites (called Preferred sources until late 2026): a reader who adds a site sees it more often, with a "Favorite" badge, in
// Top Stories, Discover, AI Overviews and AI Mode. Google's own address for the button, whole domains only. A plain link at the END of
// something a visitor has just read: no script from Google, no pop-up, and nothing is offered in return. 2027-01-01.
export function GoogleFavorite({ className = "" }: { className?: string }) {
  return (
    <a
      href={`https://www.google.com/preferences/favorites?q=${new URL(SITE_URL).hostname}`}
      target="_blank"
      rel="noopener noreferrer nofollow"
      onClick={() => {
        try {
          track("share", { medium: "google_favorite" });
        } catch {}
      }}
      className={`btn-ghost px-3 text-xs ${className}`}
    >
      Add {SITE_NAME} to your Google favorites
    </a>
  );
}
