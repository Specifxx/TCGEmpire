// A price can still be compared if the importer has no usable product URL.
export function storeProduct(url: string, base: string, cents: number): boolean {
  if (!Number.isSafeInteger(cents) || cents <= 0) return false;
  try {
    const u = new URL(url);
    const host = (v: URL) => v.hostname.replace(/^www\./, "");
    return u.protocol === "https:" && !u.port && !u.username && !u.password &&
      host(u) === host(new URL(base)) && !/^\/(?:cart|checkout|checkouts|search)(?:\/|$)/i.test(u.pathname) &&
      u.pathname !== "/" && u.pathname !== new URL(base).pathname;
  } catch {
    return false;
  }
}
