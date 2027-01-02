// Which provider sends a sister site's alert mail. DexCompare has its own Brevo
// account (owner, 2026-11-10: its mail should not eat RiftCompare's Resend
// quota), authenticated for dexcompare.app. With DEX_BREVO_API_KEY set, a Dex
// mail goes out from alerts@dexcompare.app through it; if that send fails, or
// no key exists, it falls back to the shared Resend sender exactly as before.
import { getLastEmailError, sendEmail, sendEmailBrevoAccount } from "../email";
import { OWN_SENDER_DOMAINS, sharedFromFor } from "./email";
import { sisterSite } from "./sites";

export interface SisterMailExtras {
  text: string;
  headers?: Record<string, string>;
  from: string;
}

export const DEX_BREVO_KEY_ENV = "DEX_BREVO_API_KEY";
export const DEX_FROM_DEFAULT = "DexCompare alerts <alerts@dexcompare.app>";

export async function sendSisterMail(
  siteKey: string | undefined,
  to: string,
  subject: string,
  html: string,
  extras: SisterMailExtras,
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  const key = env[DEX_BREVO_KEY_ENV]?.trim();
  if (siteKey === "dex" && key) {
    const from = env.DEX_EMAIL_FROM ?? DEX_FROM_DEFAULT;
    if (await sendEmailBrevoAccount(key, DEX_BREVO_KEY_ENV, from, to, subject, html, { ...extras, from })) return true;
  }
  if (await sendEmail(to, subject, html, extras)) return true;
  // The provider answered and refused the site's own address (a domain that lapsed, or a key not allowed to use it): once more from the
  // shared address, so an alert or a sign-in link is never lost to a sender setting. Never after a timeout, which may have been sent.
  const site = siteKey && OWN_SENDER_DOMAINS[siteKey] ? sisterSite(siteKey) : undefined;
  if (!site || !/^(Resend|Brevo) 4\d\d/.test(getLastEmailError() ?? "")) return false;
  return sendEmail(to, subject, html, { ...extras, from: sharedFromFor(site, env) });
}
