// One request per card for the quick view (2026-12-25): the answer asked for while a mouse rests on a card link, or by a plain link's
// click, is the one the pop-up then draws, instead of asking the server a second time. Kept for a minute, failures never.
const KEEP_MS = 60_000;
const KEEP_MAX = 40;

type Held = { at: number; answer: Promise<Response | null> };
const held = new Map<string, Held>();

export const cardApi = (ref: string) => `/api/card/${ref}`;

/** Ask for a card's prices now, so they are here (or on their way) when the pop-up opens. */
export function warmCard(ref: string, now: number = Date.now()): void {
  const url = cardApi(ref);
  const have = held.get(url);
  if (have && now - have.at < KEEP_MS) return;
  if (held.size >= KEEP_MAX) held.delete(held.keys().next().value as string);
  const entry: Held = {
    at: now,
    answer: fetch(url)
      .then((r) => (r.ok ? r : null))
      .catch(() => null),
  };
  held.set(url, entry);
  void entry.answer.then((r) => {
    if (!r && held.get(url) === entry) held.delete(url);
  });
}

/** `fetch` for a card's prices: the held answer when there is one, else (or when that one failed) a request of its own. */
export const cardFetch: typeof fetch = async (input, init) => {
  const have = held.get(String(input));
  const signal = init?.signal;
  if (have && Date.now() - have.at < KEEP_MS && !signal?.aborted) {
    const stopped = new Promise<never>((_, reject) => signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true }));
    const r = await Promise.race([have.answer, stopped]);
    if (r) return r.clone();
  }
  return fetch(input, init);
};
