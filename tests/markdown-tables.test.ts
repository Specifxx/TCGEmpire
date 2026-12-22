import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { Markdown, fitsPhone } from "../src/components/Markdown";
import { ARTICLES } from "../src/lib/articles";

// An article table keeps a 32rem floor and scrolls sideways on a phone unless its cells are short (2026-12-22): the floor hid
// the release dates of "Every Riftbound set, in order", the one thing that guide is searched for.

const html = (content: string) => renderToStaticMarkup(React.createElement(Markdown, { content }));

test("a table of short cells fits the phone; one of long cells scrolls and can be reached by keyboard", () => {
  const short = html("| Set | Cards | Released |\n| --- | --- | --- |\n| Origins | 298 | 31 October 2025 |");
  assert.doesNotMatch(short, /min-w-\[32rem\]|tabindex/i);
  const long = html("| Card | What it does | Why it matters |\n| --- | --- | --- |\n| Lux | Gives every spell and ability you play Repeat during a showdown | Pays you for attacking with a group of units |");
  assert.match(long, /min-w-\[32rem\]/);
  assert.match(long, /tabindex="0"/i);
});

test("a card link counts the price chip it is drawn with", () => {
  const fits = (href: string) => fitsPhone(["Card", "Number", "Printing"], [[`[Riven, Resilient](${href})`, "n".repeat(14), "p".repeat(14)]]);
  assert.equal(fits("/champions/riven"), true);
  assert.equal(fits("/card/riven-resilient-rad-183s-167"), false);
});

test("the two tables visitors come for are whole on a phone: every set's date, and Legacy's size", () => {
  for (const [slug, head] of [["riftbound-sets-in-order", "| Set | Cards + Showcase | Released |"], ["riftbound-legacy-spoilers-set-6", "| Set | Numbered | Showcase | Total |"]]) {
    const body = ARTICLES.find((a) => a.slug === slug)!.body;
    const rows = body.slice(body.indexOf(head)).split("\n\n")[0].split("\n").map((r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
    assert.ok(body.includes(head), slug);
    assert.equal(fitsPhone(rows[0], rows.slice(2)), true, slug);
  }
});
