import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const { parseGoogleNewsRss, extractCandidates, discoverNews, resetNewsDiscovery } = await import("../src/services/auction-ingest/news-discovery");
const { getRegistry } = await import("../src/services/auction-2027/registry");

const [P1, P2] = getRegistry()!.players;
const rss = (...items: string[]) => `<rss><channel>${items.join("")}</channel></rss>`;
const item = (title: string, o: { link?: string; source?: string; date?: string } = {}) =>
  `<item><title><![CDATA[${title} - ${o.source ?? "Wire A"}]]></title><link>${o.link ?? "https://x.test/" + encodeURIComponent(title)}</link><pubDate>${o.date ?? "Tue, 15 Dec 2026 12:00:00 GMT"}</pubDate><source url="https://a.test">${o.source ?? "Wire A"}</source></item>`;
const cands = (titles: string[], source = "Wire A") =>
  extractCandidates(parseGoogleNewsRss(rss(...titles.map((t) => item(t, { source })))));

test("parses the real Google News fixture", () => {
  const items = parseGoogleNewsRss(fs.readFileSync(new URL("./fixtures/google-news-auction.xml", import.meta.url), "utf8"));
  assert.equal(items.length, 5);
  for (const i of items) {
    assert.ok(i.title && i.link.startsWith("https://") && i.source);
    assert.ok(!i.title.endsWith(` - ${i.source}`));
    assert.match(i.publishedAt!, /^\d{4}-\d\d-\d\dT.*Z$/);
  }
  assert.deepEqual(extractCandidates(items), []); // preview headlines are never sales
});

test("RSS parsing: CDATA, entities, bad items, bad dates", () => {
  const items = parseGoogleNewsRss(rss(
    `<item><title>A &amp; B &#8377;5 &lt;x&gt;</title><link>https://x.test/1</link><pubDate>garbage</pubDate></item>`,
    `<item><title></title><link>https://x.test/2</link></item>`,
    `<item><title>no link</title></item>`,
    `<item><title>bad link</title><link>javascript:alert(1)</link></item>`,
  ));
  assert.equal(items.length, 1);
  assert.equal(items[0]!.title, "A & B ₹5 <x>");
  assert.equal(items[0]!.publishedAt, null);
  assert.equal(items[0]!.source, null);
});

test("completed sale becomes an awaiting-confirmation candidate; crore converts to lakh", () => {
  const [c] = cands([`${P1!.displayName} sold to Chennai Super Kings for ₹2.5 crore`]);
  assert.ok(c);
  assert.deepEqual([c.srNo, c.team, c.priceLakh, c.tier, c.status, c.independentlyVerified], [P1!.listSrNo, "CSK", 250, 3, "awaiting_confirmation", false]);
  assert.equal(cands([`${P1!.displayName} bought by MI for Rs 75 lakh`])[0]!.priceLakh, 75);
  assert.equal(cands([`${P1!.displayName} roped in by Punjab Kings for INR 1 crore`])[0]!.priceLakh, 100);
  assert.equal(cands([`Royal Challengers Bengaluru snapped up by ${P1!.displayName}`, `${P1!.displayName} snapped up by RCB for ₹1.2 Cr`])[0]!.team, "RCB");
});

test("speculation, questions, ambiguity and unknowns are rejected", () => {
  const n = P1!.displayName, m = P2!.displayName;
  assert.deepEqual(cands([
    `CSK eyes ${n}, could be sold to them for ₹2 crore`,
    `${n} likely to be bought by MI for ₹3 crore`,
    `Will ${n} be sold to RCB for ₹2 crore?`,
    `${n} sold to CSK for ₹2 crore predict analysts`,
    `MI interested in ${n}, bid for ₹2 crore`,
    `${n} and ${m} sold to CSK for ₹2 crore`, // two players
    `${n} sold to CSK and MI for ₹2 crore`, // two teams
    `${n} sold to CSK`, // no price
    `${n} sold to CSK for ₹2 crore or ₹3 crore`, // two prices
    `Nobody Real sold to CSK for ₹2 crore`, // unknown player
    `${n} sold to Nowhere FC for ₹2 crore`, // no franchise
    `${n} signs for CSK at ₹2 crore`, // no completed-sale verb
  ]), []);
});

test("repeat reports merge, list publishers, and never become verified", () => {
  const t = `${P1!.displayName} sold to Chennai Super Kings for ₹2.5 crore`;
  const out = extractCandidates(parseGoogleNewsRss(rss(
    item(t, { source: "Wire A", link: "https://x.test/a" }), item(t, { source: "Wire B", link: "https://x.test/b" }), item(t, { source: "Wire A", link: "https://x.test/c" }),
    item(`${P1!.displayName} sold to CSK for ₹3 crore`, { source: "Wire C" }),
  )));
  assert.equal(out.length, 2);
  assert.deepEqual(out[0]!.corroboratingSources, ["Wire A", "Wire B"]);
  assert.ok(out.every((c) => c.independentlyVerified === false && c.status === "awaiting_confirmation"));
});

// ---- discoverNews --------------------------------------------------------------------------------------------------
const okFetch = (calls: string[], body = rss(item("Headline one"), item("Headline two"))) =>
  (async (url: string | URL | Request) => { calls.push(String(url)); return new Response(body, { status: 200 }); }) as typeof fetch;

test("unsold is a suggestion without team or price; historical headlines are ignored", () => {
  const n = P1!.displayName;
  const [c] = cands([`${n} goes unsold in IPL 2027 auction`]);
  assert.deepEqual([c!.kind, c!.team, c!.priceLakh, c!.label], ["unsold", null, null, "Awaiting confirmation"]);
  assert.deepEqual(cands([`${n} sold to CSK for ₹2 crore in 2025`, `${n} went unsold last year`]), []);
});

test("publisher feeds without a source tag are named by the feed", () => {
  assert.equal(parseGoogleNewsRss(rss(`<item><title>x</title><link>https://x.test/1</link></item>`), "Sportstar")[0]!.source, "Sportstar");
});

test("fetches every source, dedupes by link, caches, and sends the user agent", async () => {
  resetNewsDiscovery();
  const calls: string[] = [], heads: string[] = [];
  const f = (async (url: string, init?: RequestInit) => { heads.push((init!.headers as Record<string, string>)["user-agent"]!); return okFetch(calls)(url, init); }) as unknown as typeof fetch;
  const a = await discoverNews({ fetchImpl: f, now: 1_000_000 });
  assert.equal(calls.length, 7);
  assert.ok(calls[0]!.startsWith("https://news.google.com/rss/search?q=IPL%202027%20auction&hl=en-IN&gl=IN&ceid=IN%3Aen"));
  assert.ok(heads.every((h) => h === "CricField-auction-tracker/1.0 (+https://www.cricfield.in)"));
  assert.equal(a.items.length, 2);
  assert.equal(a.cached, false);
  const b = await discoverNews({ fetchImpl: f, now: 1_050_000 });
  assert.equal(calls.length, 7);
  assert.deepEqual([b.cached, b.items.length, b.fetchedAt], [true, 2, a.fetchedAt]);
  assert.equal((await discoverNews({ fetchImpl: f, now: 1_100_000 })).cached, false); // ttl (90 s) elapsed
  assert.equal(calls.length, 14);
});

test("a failing query does not fail the others; a failed refresh keeps the last good result", async () => {
  resetNewsDiscovery();
  let n = 0;
  const partial = (async () => { if (++n === 2) throw new Error("boom"); return new Response(rss(item(`Story ${n}`)), { status: 200 }); }) as typeof fetch;
  const a = await discoverNews({ fetchImpl: partial, now: 5_000_000 });
  assert.equal(a.items.length, 6);
  assert.equal(a.errors.length, 1);
  const dead = (async () => { throw new Error("offline"); }) as typeof fetch;
  const b = await discoverNews({ fetchImpl: dead, now: 6_000_000 });
  assert.equal(b.items.length, 6);
  assert.equal(b.cached, true);
  assert.equal(b.errors.length, 7);
});

test("HTTP 429 stops querying and backs off for 120 s", async () => {
  resetNewsDiscovery();
  let calls = 0;
  const limited = (async () => { calls++; return new Response("", { status: 429 }); }) as typeof fetch;
  const a = await discoverNews({ fetchImpl: limited, now: 9_000_000 });
  assert.equal(calls, 1);
  assert.deepEqual([a.items.length, a.fetchedAt], [0, null]);
  assert.match(a.errors[0]!, /429/);
  await discoverNews({ fetchImpl: limited, now: 9_100_000 });
  assert.equal(calls, 1); // still backing off
  await discoverNews({ fetchImpl: limited, now: 9_121_000 });
  assert.equal(calls, 2);
});
