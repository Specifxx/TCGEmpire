// The invite reward, in a module with no server imports so client components (ShareButton, ReferralLinkCard) can name it.
// lib/premium.ts re-exports it.
//
// Bill, 5 Dec 2026: "stop giving premium for referring a friend; give points only. That's the only lever now." So a referral
// no longer grants Premium to either side. The inviter earns INVITE.points (lib/loyalty.ts) once the friend has confirmed
// their email and checked in on INVITE.qualifyDays days, and the friend's own welcome week is off too. Set a day count
// here to bring a week back (the copy and the account page follow it); the two constants are kept, not deleted, so a
// later decision is one line.
export const REFERRAL_PREMIUM_DAYS: number = 0;
export const REFERRED_PREMIUM_DAYS: number = 0;
