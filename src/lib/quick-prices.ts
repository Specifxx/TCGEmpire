// The card quick view's one price request (owner's recovery brief, 2026-12-20). Before, any failure (a 404, a 429, a
// 500, a body that was not JSON, a hung connection) became `setPrices([])`, which the modal draws as "No in-stock
// listings right now" and an "Email me when it's in stock" alert: a false sold-out on a card that had stores. Now every
// outcome is named, a hung request is cut at `timeoutMs`, and the modal shows a retry and the full card page instead.
//
// Pure apart from the injected fetch and timers, so tests/quick-offer.test.ts drives it with mocks (no browser).
import type { FetchRows } from "./fetchtcg";

export type PriceFailure = "http" | "malformed" | "timeout" | "network" | "aborted";

export interface QuickPrices<R, A, G> {
  retailerPrices: R[];
  ebayAdListings: A[];
  ebayGradedListings: G[];
  ebayCheckedAt: string | null;
  fetchRows: FetchRows | null;
}

export type PriceLoad<R, A, G> = { ok: true; data: QuickPrices<R, A, G> } | { ok: false; reason: PriceFailure; status?: number };

export const QUICK_PRICES_TIMEOUT_MS = 12_000;

/** The response body, or null when it is not the shape the modal needs (retailerPrices must be an array). */
export function parseQuickPrices<R, A, G>(body: unknown): QuickPrices<R, A, G> | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (!Array.isArray(b.retailerPrices)) return null;
  const fr = b.fetchRows as { rows?: unknown } | null | undefined;
  return {
    retailerPrices: b.retailerPrices as R[],
    ebayAdListings: Array.isArray(b.ebayAdListings) ? (b.ebayAdListings as A[]) : [],
    ebayGradedListings: Array.isArray(b.ebayGradedListings) ? (b.ebayGradedListings as G[]) : [],
    ebayCheckedAt: typeof b.ebayCheckedAt === "string" ? b.ebayCheckedAt : null,
    fetchRows: fr && typeof fr === "object" && Array.isArray(fr.rows) ? (fr as FetchRows) : null,
  };
}

export async function loadQuickPrices<R, A, G>(
  url: string,
  opts: {
    signal?: AbortSignal;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
    setTimer?: (fn: () => void, ms: number) => unknown;
    clearTimer?: (id: unknown) => void;
  } = {},
): Promise<PriceLoad<R, A, G>> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = opts.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  const controller = new AbortController();
  let timedOut = false;
  const onOuterAbort = () => controller.abort();
  if (opts.signal?.aborted) return { ok: false, reason: "aborted" };
  opts.signal?.addEventListener("abort", onOuterAbort, { once: true });
  const timer = setTimer(() => {
    timedOut = true;
    controller.abort();
  }, opts.timeoutMs ?? QUICK_PRICES_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) return { ok: false, reason: "http", status: res.status };
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      if (timedOut) return { ok: false, reason: "timeout" };
      if (opts.signal?.aborted) return { ok: false, reason: "aborted" };
      return { ok: false, reason: "malformed" };
    }
    const data = parseQuickPrices<R, A, G>(body);
    return data ? { ok: true, data } : { ok: false, reason: "malformed" };
  } catch {
    if (timedOut) return { ok: false, reason: "timeout" };
    if (opts.signal?.aborted) return { ok: false, reason: "aborted" };
    return { ok: false, reason: "network" };
  } finally {
    clearTimer(timer);
    opts.signal?.removeEventListener("abort", onOuterAbort);
  }
}
