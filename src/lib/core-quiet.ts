// CORE UPDATE QUIET MODE (owner, 2026-12-11: "For the one or two days of the google core update make sure we get rid of any ads or
// anything that will affect the page ranks of our sites"; then "switch it off only for the core update"). OFF until Google's Search
// Status Dashboard shows the December 2026 core update rolling out; then set true and release urgently. While CORE_QUIET is true:
//   • the phone top strip (components/PhoneTopAd.tsx, 2026-12-10) is off: nothing paid sits between the header and the page's content on a
//     phone, the "ads above the content" pattern Google's page-layout and helpful-content signals count against a page;
//   • phones get the TCGplayer strip below the page's content again (the 2026-12-08 placement, InlineAds PHONE_TCG_HIDE), so the strip
//     is moved, not lost;
//   • the offer bar under the header (components/BfModeBar.tsx) carries no paid link, and the slim "Christmas deals" ad bar is not drawn.
//     Price rows, eBay/Amazon/TCGplayer rows, side rails and the daily price release are untouched.
// AFTER THE ROLLOUT: set CORE_QUIET = false (one line) once Google's Search Status Dashboard marks the December 2026 core update complete
// and two more days have passed; release with the next daily data commit. Playbook: TCGEmpire docs/core-update-playbook.md.
export const CORE_QUIET = false;
