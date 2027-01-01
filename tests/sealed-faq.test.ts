// GEO (Bill, 18 Dec 2026): the sealed page's questions come only from its answer line's store rows (lib/sealed-answer.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { sealedFaq, type SealedAnswer } from "../src/lib/sealed-answer";

const answer: SealedAnswer = {
  market: "US",
  currency: "USD",
  sentence: "The Origins Booster Box costs from US$99.00 in the United States (checked 18 Dec 2026). 2 of the 3 stores we track have it in stock.",
  rows: [
    { store: "Store A", priceCents: 9900, price: "US$99.00" },
    { store: "Store B", priceCents: 12000, price: "US$120.00" },
  ],
  aggregate: { lowCents: 9900, highCents: 12000, count: 2 },
};

test("no answer, no questions", () => {
  assert.deepEqual(sealedFaq("X", null, { preorder: false }), []);
});

test("the first answer is the answer line itself, and the range is the store rows'", () => {
  const faq = sealedFaq("Origins Booster Box", answer, { preorder: false });
  assert.equal(faq[0].a, answer.sentence);
  assert.match(faq[1].a, /From US\$99\.00 to US\$120\.00 across 2 in-stock offers/);
  assert.match(faq[2].a, /eBay and Amazon rows are labelled ads and are never counted as the cheapest/);
});

test("one offer: no range question", () => {
  const faq = sealedFaq("Origins Booster Box", { ...answer, aggregate: { lowCents: 9900, highCents: 9900, count: 1 } }, { preorder: false });
  assert.equal(faq.length, 2);
});

test("the MSRP question: only with a published list price for this product in this market", () => {
  assert.equal(sealedFaq("Origins Booster Box", answer, { preorder: false, msrpCents: null }).some((f) => /MSRP/.test(f.q)), false);
  const f = sealedFaq("Origins Booster Box", answer, { preorder: false, msrpCents: 12000 }).find((x) => /MSRP/.test(x.q))!;
  assert.equal(f.q, "What is the MSRP of the Origins Booster Box?");
  assert.equal(f.a, "US$120.00 is the published list price in the United States. Stores we track ask from US$99.00 today. Stores set their own prices.");
});
