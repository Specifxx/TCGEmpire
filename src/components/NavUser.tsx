"use client";

import { UserMenu } from "./UserMenu";
import { useMe } from "@/lib/use-me";

// Client shell around UserMenu: fetches the session via
// /api/me after mount so the Navbar (and therefore every page) can be
// server-rendered without reading the session cookie — the read that used to
// force the whole site dynamic. Renders a fixed-size, empty placeholder until
// the session resolves so a signed-in user never sees the signed-out icon
// flash. The bell only renders once signed in — notifications are account-bound.
//
// THE PLACEHOLDER IS SIZED FOR THE SIGNED-OUT CONTROL (2026-09-23), because
// signed-out visitors are the majority. It was `h-11 w-11 sm:h-9 sm:w-9`, 36px
// wide from sm, which then became the 115px "Log in / Sign up" CTA, so every
// control to its left jumped once per page load: the market trigger moved
// -79px at 640, 844x390 and 1440 (and -4px at 390, where the coarse icon is
// 48px). From sm, 7.25rem (116px) reserves the CTA's measured 115px.
// Trade-off, accepted:
// returning signed-in visitors see one ~80px shift the other way.
export function NavUser() {
  const { user, loaded } = useMe();
  // Below sm the space is an unseen copy of the "Sign up" button itself (2026-12-26): the 48px icon box it replaced was 6 to 14px
  // too narrow, so the Premium button beside it stepped sideways when the account answered, sometimes under a finger.
  if (!loaded)
    return (
      <>
        <span aria-hidden className="btn-primary invisible whitespace-nowrap px-1.5 py-1.5 text-xs min-[430px]:px-2.5 sm:hidden">
          <span>Sign up</span>
        </span>
        <div aria-hidden className="hidden sm:block sm:h-9 sm:w-[7.25rem]" />
      </>
    );
  return (
    <>
      {/* THE NOTIFICATION BELL IS GONE FROM THE HEADER ENTIRELY (2026-09-19),
          not just hidden below sm as it had been since "get rid of the
          notification icon so we make more space for the profile icon". Asked
          for directly alongside bringing the Database link back: this row could
          not carry both, and Database is the more valuable of the two.

          It also ends an ambiguity: HeaderWatchButton draws a heart for the
          watchlist, and between sm and lg a signed-in visitor saw two bells
          side by side, distinguishable only by fill and badge.

          WHAT THIS COSTS, stated plainly because nothing replaces it:
          NotificationBell was an in-place dropdown with no page equivalent —
          there is no /notifications route — so unread notifications currently
          have no surface at all. The component and use-unread.ts are left in
          the tree deliberately; if notifications matter, the fix is a real page
          linked from the menu overlay, not squeezing the bell back into a row
          that has already lost this argument twice. */}
      <UserMenu user={user} />
    </>
  );
}
