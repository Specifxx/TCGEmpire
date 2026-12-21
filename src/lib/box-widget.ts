import { COUNTRIES, type Country } from "./country";
import { formatMoney } from "./format";
import { SITE_URL } from "./site";
import type { boxPrices } from "./box-prices";

function escapeText(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function boxWidget(rows: ReturnType<typeof boxPrices>, market: Country) {
  const currency = COUNTRIES[market].currency;
  const link = (path: string) => escapeText(SITE_URL + path + "?utm_source=embed&utm_medium=widget&utm_campaign=booster-boxes&utm_content=" + market);
  const body = rows.slice(0, 3).map((row) =>
    '<a class="row" target="_blank" rel="noopener nofollow" href="' + link(row.path) + '"><span>' +
    escapeText(row.name.replace(/ Booster Box$/, "")) + '<small>' + row.count + (row.count === 1 ? ' store' : ' stores') +
    '</small></span><strong>' + escapeText(formatMoney(row.low, currency)) + ' ↗</strong></a>'
  ).join("");
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Riftbound booster boxes · ' + market + '</title><style>' +
    '*{box-sizing:border-box}body{margin:0;background:#101828;color:#f9fafb;padding:14px;font:14px/1.35 system-ui,sans-serif}' +
    'h1{font-size:16px;margin:0 0 4px}a{color:#89e8ce;text-decoration:none}a:hover,a:focus-visible{text-decoration:underline}' +
    '.row{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:8px 0;border-bottom:1px solid #344054;flex-wrap:wrap}' +
    'span{font-weight:650;color:white;overflow-wrap:anywhere}small{display:block;color:#b7c5d7;font-weight:400;font-size:12px}footer{margin-top:12px}' +
    '</style></head><body><h1>Riftbound booster boxes · ' + market + '</h1><small>Lowest listed prices in ' +
    currency + ' before shipping</small>' + (body || '<p>No recent in-stock prices available.</p>') +
    '<footer><a href="' + link("/sealed") + '" target="_blank" rel="noopener nofollow">Compare all boxes on RiftCompare ↗</a></footer></body></html>';
}
