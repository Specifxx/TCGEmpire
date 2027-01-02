// The RiftCompare card scanner on Apple's App Store (owner, 2027-01-02: "Once our app goes live make sure we have on our website the
// download on app store link"). Empty until Apple has put the app live: then set the number in the app's App Store address
// ("id6739222650" -> "6739222650") and Apple's badge, and Safari's own app banner on an iPhone, show on every page.
export const APP_STORE_ID: string = "";

export const appStoreUrl = (id: string = APP_STORE_ID): string | null => (/^\d{8,12}$/.test(id) ? `https://apps.apple.com/app/id${id}` : null);

/** Apple asks for this line wherever its badge is used. */
export const APPLE_CREDIT = "Apple, the Apple logo and iPhone are trademarks of Apple Inc. App Store is a service mark of Apple Inc.";
