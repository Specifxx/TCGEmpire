"use client";

import type { ReactNode } from "react";
import { MemberHome } from "@/components/plans/MemberHome";
import { PlanPage } from "@/components/plans/PlanPage";
import type { MemberInfo } from "@/components/plans/plan-adapter";

/** Rift's member dashboard on /premium: the shared MemberHome, with this member's own cards and alerts (drawn on the server) in it. */
export function MemberDashboard({ member, photos, region, silver, note, passes, guarantee, checkoutLive, children }: {
  member: MemberInfo;
  photos: { src: string; name: string }[];
  region: string;
  silver: { month: number; year: number };
  note: ReactNode;
  passes: boolean;
  guarantee: string;
  checkoutLive: boolean;
  children: ReactNode;
}) {
  return (
    <MemberHome
      member={member}
      photos={photos}
      region={region}
      views={[
        { href: "/watching", label: "Watchlist" },
        { href: "/portfolio", label: "Portfolio" },
        { href: "/portfolio/sets", label: "Set checklist" },
        { href: "/profile", label: "Profile" },
      ]}
      extra={children}
      plans={(m) => (
        <PlanPage embedded silver={silver} photos={photos} member={m} note={note} passes={passes} guarantee={guarantee} checkoutLive={checkoutLive} />
      )}
    />
  );
}
