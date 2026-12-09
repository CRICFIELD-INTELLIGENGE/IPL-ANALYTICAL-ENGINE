import { test } from "node:test";
import assert from "node:assert/strict";
import { articleHtml, playerHtml, resolveTokens } from "./crawl-html";

test("article tokens resolve and text is escaped", () => {
  assert.equal(resolveTokens("Run rate {{ev:rr}} , source {{src:x}}.", { rr: { display: "8.16" } }), "Run rate 8.16, source.");
  const html = articleHtml({ title: "A <b>", sections: [{ heading: "H", body: ["One {{ev:rr}}", "Two"] }] }, { rr: { display: "9" } });
  assert.match(html, /<h1>A &lt;b&gt;<\/h1>/);
  assert.match(html, /<p>One 9<\/p><p>Two<\/p>/);
});

test("player page includes batting and bowling lines only when present", () => {
  const html = playerHtml("Virat Kohli", { team: "RCB", matches: 283, runs: 9336, avg: 40.42, sr: 134.8, fifties: 68, hundreds: 9, highest: 113, fours: 845, sixes: 317 });
  assert.match(html, /9336 runs in 283 matches/);
  assert.doesNotMatch(html, /Bowling/);
});
