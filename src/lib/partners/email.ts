// Partner programme emails: the welcome (with the private dashboard link) and a new link on request.
// Transactional only (the partner asked for it); never a marketing send.
import { emailShell, escapeHtml, sendEmail } from "@/lib/email";
import { MIN_PAYOUT_CENTS, PARTNER_SITES, formatAud } from "./rules";

const p = (html: string) => `<tr><td style="padding:6px 32px;font-size:14px;line-height:1.6;color:#b8c0cc">${html}</td></tr>`;
const button = (href: string, label: string) =>
  `<tr><td style="padding:12px 32px 20px"><a href="${href}" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px">${label}</a></td></tr>`;
const footer = `<tr><td style="padding:16px 32px 26px;border-top:1px solid #233047;font-size:12px;color:#6b7585">Compare Empire partner programme · Reply to this email with any question.</td></tr>`;

export function partnerWelcomeHtml(name: string, code: string, dashboardUrl: string): string {
  const example = `${PARTNER_SITES[0].url}/?via=${code}`;
  return emailShell(
    "You're a partner",
    p(`Hi ${escapeHtml(name)}, thanks for joining. Your code is <strong style="color:#fff">${escapeHtml(code)}</strong>.`) +
      p(`Add <strong style="color:#fff">?via=${escapeHtml(code)}</strong> to any link to our sites (${PARTNER_SITES.map((s) => s.name).join(", ")}), for example ${escapeHtml(example)}.`) +
      p(`You earn for every reader who opens a store link on our sites within 30 days of clicking yours. Your dashboard has a link maker, banners, live price cards, your numbers and your balance. Payouts by PayPal or Wise from ${formatAud(MIN_PAYOUT_CENTS)}.`) +
      button(dashboardUrl, "Open your dashboard") +
      p(`Keep this email: the button is your private login. Please add a short disclosure where you use the link (for example "affiliate link").`),
    footer,
    `Your partner code is ${code}`,
  );
}

export async function sendPartnerWelcome(to: string, name: string, code: string, dashboardUrl: string): Promise<boolean> {
  return sendEmail(to, `Your Compare Empire partner link (${code})`, partnerWelcomeHtml(name, code, dashboardUrl));
}

export async function sendPartnerNewLink(to: string, code: string, dashboardUrl: string): Promise<boolean> {
  return sendEmail(
    to,
    `Your partner dashboard link (${code})`,
    emailShell("Your dashboard link", p(`Here is a new private link to your partner dashboard for <strong style="color:#fff">${escapeHtml(code)}</strong>. Older links no longer work.`) + button(dashboardUrl, "Open your dashboard"), footer),
  );
}
