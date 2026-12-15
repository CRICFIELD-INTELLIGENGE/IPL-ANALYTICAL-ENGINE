// The official IPL page is a Tier-1 source, but its sold-row layout is unverified until a real sale appears, so an event is
// produced only when the row maps to one registry lot AND its price equals that team's official purse drop.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-official-"));
process.env["AUCTION_LOG_PATH"] = path.join(dir, "log.json");
delete process.env["UPSTASH_REDIS_REST_URL"];
delete process.env["KV_REST_API_URL"];

const { parseOfficialPage, eventsFromSnapshot, officialProvider, officialReconciliation } = await import("../src/services/auction-ingest/official-ipl");
const { ingest, pollOnce, registerProvider, clearProviders, feedStatus } = await import("../src/services/auction-ingest/hub");
const { buildState, ctx, TEAMS } = await import("../src/services/auction-plan/plan");

const NAMES: Record<string, string> = { CSK: "Chennai Super Kings", DC: "Delhi Capitals", GT: "Gujarat Titans", KKR: "Kolkata Knight Riders", LSG: "Lucknow Super Giants", MI: "Mumbai Indians", PBKS: "Punjab Kings", RR: "Rajasthan Royals", RCB: "Royal Challengers Bengaluru", SRH: "Sunrisers Hyderabad" };
/** Page HTML in the same escaped form the real page uses (state embedded in a JS string). */
function page(purseLakhByTeam: Record<string, number>, soldPlayers: unknown[] = [], added: Record<string, number> = {}): string {
  const teams = TEAMS.map((t) => {
    const s = buildState([]).teams[t], held = new Set(s.bought.map((b) => ctx().bySr.get(b.srNo)!.name));
    const fresh = new Set((soldPlayers as { playerName?: string; teamShortName?: string }[]).filter((r) => r.teamShortName === t && r.playerName && !held.has(r.playerName)).map((r) => r.playerName));
    const extra = added[t] ?? fresh.size;
    return { id: "1", name: NAMES[t], shortName: t, purseRemaining: purseLakhByTeam[t]! / 100, totalPlayers: 25 - s.slots + extra, playersBought: 0, overseas: 8 - s.overseasSlots };
  });
  const json = JSON.stringify({ soldPlayers, topBuys: [], teams, seasonYear: 2027 });
  return `<html><script>self.__next_f.push([1,"${json.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"])</script></html>`;
}
const purses = () => Object.fromEntries(TEAMS.map((t) => [t, buildState([]).teams[t].purse])) as Record<string, number>;
const players = ctx().players.filter((p) => !p.overseas && p.reservePriceLakh <= 100 && p.listSrNo > 60);
const [A, B] = [players[0]!, players[1]!];

test("an untouched official page agrees with the ledger and produces no events", () => {
  const snap = parseOfficialPage(page(purses()))!;
  assert.equal(snap.teams.length, 10);
  assert.deepEqual(eventsFromSnapshot(snap), []);
  assert.ok(Object.values(officialReconciliation().purseDeltaLakh).every((d) => d === 0));
});

test("a purse drop with no sold row is reported, never turned into a hammer", () => {
  const p = purses(); p["MI"] = p["MI"]! - 250;
  assert.deepEqual(eventsFromSnapshot(parseOfficialPage(page(p))!), []);
  assert.equal(officialReconciliation().purseDeltaLakh.MI, -250);
});

test("a sold row is accepted only when its price equals the team's purse drop (any unit)", () => {
  for (const price of [{ priceDisplay: "₹2 Cr" }, { price: 2 }, { price: 200 }, { price: 20000000 }]) {
    const p = purses(); p["CSK"] = p["CSK"]! - 200;
    const ev = eventsFromSnapshot(parseOfficialPage(page(p, [{ playerName: A.displayName, teamShortName: "CSK", ...price }]))!);
    assert.equal(ev.length, 1, JSON.stringify(price));
    assert.equal((ev[0] as { priceLakh: number }).priceLakh, 200);
  }
  const p = purses(); p["CSK"] = p["CSK"]! - 200;
  const bad = eventsFromSnapshot(parseOfficialPage(page(p, [{ playerName: A.displayName, teamShortName: "CSK", priceDisplay: "₹3 Cr" }]))!);
  assert.deepEqual(bad, []);
  assert.match(officialReconciliation().unresolved[0]!.reason, /price_does_not_match_purse_drop/);
});

test("unknown players and unreadable rows are flagged, not guessed", () => {
  const p = purses(); p["RR"] = p["RR"]! - 100;
  assert.deepEqual(eventsFromSnapshot(parseOfficialPage(page(p, [{ playerName: "Someone Not Listed", teamShortName: "RR", priceDisplay: "₹1 Cr" }, { teamShortName: "RR" }]))!), []);
  assert.deepEqual(officialReconciliation().unresolved.map((u) => u.reason).sort(), ["not_in_registry", "team_or_name_unreadable"]);
});

test("provider -> ledger: the sale lands once, repeats are idempotent, the purse moves once", async () => {
  clearProviders();
  const start = buildState([]).teams.CSK.purse;
  let body = page(purses(), []);
  registerProvider(officialProvider({ intervalMs: 1, fetchImpl: (async () => new Response(body, { status: 200 })) as typeof fetch }));
  const p = purses(); p["CSK"] = p["CSK"]! - 200;
  body = page(p, [{ playerName: A.displayName, teamShortName: "CSK", priceDisplay: "₹2 Cr" }]);
  await pollOnce("ipl-official");
  assert.equal(feedStatus().providers[0]!.lastBatch?.accepted, 1);
  assert.equal(buildState([]).teams.CSK.purse, start - 200);
  assert.equal(buildState([]).status.get(A.listSrNo), "sold");
  // the same page again (and from "another instance") must not deduct twice
  await pollOnce("ipl-official", Date.now() + 10);
  assert.equal(buildState([]).teams.CSK.purse, start - 200);
  assert.equal((await ingest({ eventId: `sold:${A.listSrNo}:CSK:200`, eventType: "PLAYER_SOLD", srNo: A.listSrNo, team: "CSK", priceLakh: 200 }, { via: "ipl-official", provenance: "verified" })).status, "duplicate");
});

test("source failure backs off and recovers by itself; rate limits are honoured", async () => {
  clearProviders();
  let mode: "429" | "500" | "ok" = "429";
  registerProvider(officialProvider({ intervalMs: 1000, fetchImpl: (async () => mode === "ok" ? new Response(page(purses()), { status: 200 }) : new Response("", { status: mode === "429" ? 429 : 500, headers: { "retry-after": "90" } })) as typeof fetch }));
  const t0 = Date.now();
  await pollOnce("ipl-official", t0);
  assert.equal(feedStatus(t0).providers[0]!.lastError, "rate_limited");
  await pollOnce("ipl-official", t0 + 10_000); // inside Retry-After: not polled
  assert.equal(feedStatus(t0 + 10_000).providers[0]!.lastOkAt, null);
  mode = "500";
  await pollOnce("ipl-official", t0 + 100_000);
  assert.equal(feedStatus(t0 + 100_000).providers[0]!.failures, 1);
  mode = "ok";
  await pollOnce("ipl-official", t0 + 200_000);
  assert.equal(feedStatus(t0 + 200_000).providers[0]!.failures, 0);
  assert.ok(feedStatus(t0 + 200_000).providers[0]!.lastOkAt);
  void B;
});

test("duplicate, contradicting and incomplete rows are held, never double counted", () => {
  const base = buildState([]).teams.MI.purse;
  const row = { playerName: B.displayName, teamShortName: "MI", priceDisplay: "₹1 Cr" };
  const p = purses(); p["MI"] = base - 100;
  assert.equal(eventsFromSnapshot(parseOfficialPage(page(p, [row, row], { MI: 1 }))!).length, 1);
  assert.deepEqual(eventsFromSnapshot(parseOfficialPage(page(p, [row, { ...row, priceDisplay: "₹2 Cr" }], { MI: 1 }))!), []);
  assert.equal(officialReconciliation().unresolved[0]!.reason, "conflicting_duplicate_rows");
  assert.deepEqual(eventsFromSnapshot(parseOfficialPage(page(p, [row], { MI: 2 }))!), []); // a second buy is missing from the list
  assert.match(officialReconciliation().unresolved[0]!.reason, /squad_count_does_not_match/);
});

test("an official row that contradicts the ledger is flagged; a blank purse is unreadable", () => {
  assert.deepEqual(eventsFromSnapshot(parseOfficialPage(page(purses(), [{ playerName: A.displayName, teamShortName: "DC", priceDisplay: "₹2 Cr" }], { DC: 0 }))!), []);
  assert.match(officialReconciliation().unresolved[0]!.reason, /conflicts_with_ledger\(CSK\)/);
  assert.equal(parseOfficialPage(page(purses()).replace(/purseRemaining\\":[\d.]+/, 'purseRemaining\\":null')), null);
});
