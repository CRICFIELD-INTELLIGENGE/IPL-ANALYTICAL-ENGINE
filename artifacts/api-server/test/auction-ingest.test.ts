import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Isolated file ledger: the real desk log is never touched.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-ingest-"));
process.env["AUCTION_LOG_PATH"] = path.join(dir, "log.json");
process.env["AUCTION_OFFICIAL_SOURCE"] = "off"; // tests never call the real IPL site
delete process.env["UPSTASH_REDIS_REST_URL"];
delete process.env["KV_REST_API_URL"];

const { ingest, pollOnce, registerProvider, clearProviders, feedStatus, liveFeedView, RateLimited } = await import("../src/services/auction-ingest/hub");
const { simulatedProvider } = await import("../src/services/auction-ingest/providers");
const { buildState, ctx } = await import("../src/services/auction-plan/plan");

const via = { via: "sim", provenance: "observed" as const };
const lots = ctx().players.filter((p) => !p.overseas && p.reservePriceLakh <= 100);
const A = lots[0]!, B = lots[1]!, C = lots[2]!, D = lots[3]!;
const ev = (id: string, o: object) => ({ eventId: id, ...o });
const I = (id: string, o: object) => ingest(ev(id, o), via);

test("simulated lot: bids, duplicates, stale and invalid messages", async () => {
  const start = buildState([]).teams.CSK.purse;
  assert.equal((await I("1", { eventType: "PLAYER_ON_BLOCK", srNo: A.listSrNo, player: A.displayName })).status, "accepted");
  assert.equal((await I("1", { eventType: "PLAYER_ON_BLOCK", srNo: A.listSrNo })).status, "duplicate");
  assert.equal((await I("2", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "MI", priceLakh: 200 })).status, "accepted");
  // a gap in the feed (200 -> 400) is not filled in
  assert.equal((await I("3", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "CSK", priceLakh: 400 })).status, "accepted");
  assert.equal((await I("4", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "MI", priceLakh: 300 })).reason, "stale_bid");
  assert.equal((await I("5", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "MI", priceLakh: 400 })).reason, "stale_bid");
  assert.equal((await I("6", { eventType: "PLAYER_SOLD", srNo: A.listSrNo, team: "CSK", priceLakh: 300 })).reason, "sold_below_last_bid");
  assert.equal((await I("7", { eventType: "BID_UPDATED", srNo: 999, team: "MI", priceLakh: 500 })).reason, "invalid_event");
  assert.equal((await I("8", { eventType: "BID_UPDATED", srNo: A.listSrNo, player: B.displayName, team: "MI", priceLakh: 500 })).reason, "lot_player_mismatch");
  assert.equal((await I("9", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "MI" })).reason, "missing_team_or_price");

  const view = liveFeedView();
  assert.deepEqual(view.onBlock?.bids.map((b) => [b.team, b.priceLakh, b.provenance]), [["MI", 200, "observed"], ["CSK", 400, "observed"]]);
  assert.equal(view.onBlock?.currentBidLakh, 400);

  // hammer: purse, slots and status move together and the on-block lot clears
  assert.equal((await I("10", { eventType: "PLAYER_SOLD", srNo: A.listSrNo, team: "CSK", priceLakh: 400 })).status, "accepted");
  const st = buildState([]);
  assert.equal(st.teams.CSK.purse, start - 400);
  assert.equal(st.status.get(A.listSrNo), "sold");
  assert.equal(st.onBlock, null);
  assert.equal(liveFeedView().lastEvent?.provenance, "observed");
  // late bids and a second hammer for a sold lot are refused
  assert.equal((await I("11", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "MI", priceLakh: 600 })).reason, "lot_already_final");
  assert.equal((await I("12", { eventType: "PLAYER_SOLD", srNo: A.listSrNo, team: "MI", priceLakh: 600 })).reason, "lot_already_final");
});

test("a confirmed hammer our model cannot hold is kept and flagged for reconciliation, not lost", async () => {
  const before = buildState([]).teams.GT;
  const r = await I("20", { eventType: "PLAYER_SOLD", srNo: B.listSrNo, team: "GT", priceLakh: 5000 });
  assert.equal(r.status, "accepted");
  assert.ok(r.warnings?.some((w) => w.startsWith("needs_reconciliation")));
  const st = buildState([]);
  assert.equal(st.status.get(B.listSrNo), "sold");
  assert.equal(st.teams.GT.purse, 0); // clamped, never negative
  assert.equal(st.teams.GT.slots, before.slots - 1);
  assert.deepEqual(st.discrepancies.map((d) => [d.srNo, d.team, d.priceLakh]), [[B.listSrNo, "GT", 5000]]);
  assert.equal(liveFeedView().discrepancies.length, 1);
  // a scenario (what-if) is still held to the strict rules
  assert.throws(() => buildState([{ type: "sold", srNo: C.listSrNo, team: "GT", priceLakh: 5000 }]));
});

test("unsold lots can be recalled; only unsold or deferred", async () => {
  assert.equal((await I("30", { eventType: "PLAYER_RECALLED", srNo: C.listSrNo })).reason, "not_recall_eligible");
  assert.equal((await I("31", { eventType: "PLAYER_UNSOLD", srNo: C.listSrNo })).status, "accepted");
  assert.equal((await I("32", { eventType: "BID_UPDATED", srNo: C.listSrNo, team: "MI", priceLakh: 300 })).reason, "lot_already_final");
  assert.equal((await I("33", { eventType: "PLAYER_RECALLED", srNo: C.listSrNo })).status, "accepted");
  assert.equal((await I("34", { eventType: "BID_UPDATED", srNo: C.listSrNo, team: "MI", priceLakh: 300 })).status, "accepted");
});

test("undo: a voided bid or sale disappears from state; the original stays in the ledger", async () => {
  await I("40", { eventType: "PLAYER_ON_BLOCK", srNo: D.listSrNo });
  await I("41", { eventType: "BID_UPDATED", srNo: D.listSrNo, team: "RR", priceLakh: 200 });
  const bid = await I("42", { eventType: "BID_UPDATED", srNo: D.listSrNo, team: "RCB", priceLakh: 300 });
  assert.equal(liveFeedView().onBlock?.currentBidLakh, 300);
  assert.equal((await I("43", { eventType: "EVENT_VOIDED", targetEventId: bid.eventId })).status, "accepted");
  assert.equal(liveFeedView().onBlock?.currentBidLakh, 200);
  assert.deepEqual(liveFeedView().onBlock?.bids.map((b) => b.team), ["RR"]);
  assert.equal(liveFeedView().recentEvents.find((e) => e.eventId === bid.eventId)?.voided, true);
  assert.equal((await I("44", { eventType: "EVENT_VOIDED", targetEventId: bid.eventId })).reason, "already_voided");
  assert.equal((await I("45", { eventType: "EVENT_VOIDED", targetEventId: "sim:nope" })).reason, "unknown_target");
  // the voided 300 can be re-entered, and a sale can be undone
  assert.equal((await I("46", { eventType: "BID_UPDATED", srNo: D.listSrNo, team: "RCB", priceLakh: 300 })).status, "accepted");
  const purse = buildState([]).teams.RCB.purse;
  const sale = await I("47", { eventType: "PLAYER_SOLD", srNo: D.listSrNo, team: "RCB", priceLakh: 300 });
  assert.equal(buildState([]).teams.RCB.purse, purse - 300);
  await I("48", { eventType: "EVENT_VOIDED", targetEventId: sale.eventId });
  assert.equal(buildState([]).teams.RCB.purse, purse);
  assert.equal(buildState([]).status.get(D.listSrNo), "not_presented");
});

test("provider: out-of-order batch, rate limit, backoff and automatic recovery", async () => {
  clearProviders();
  const E = lots[4]!;
  let call = 0;
  registerProvider({
    id: "fake", provenance: "verified", intervalMs: 1000,
    async fetch() {
      call++;
      if (call === 1) throw new Error("boom");
      if (call === 2) throw new RateLimited(30_000);
      return [
        ev("b2", { eventType: "BID_UPDATED", srNo: E.listSrNo, team: "MI", priceLakh: 300, observedAt: "2026-12-16T05:31:00.000Z" }),
        ev("b1", { eventType: "PLAYER_ON_BLOCK", srNo: E.listSrNo, observedAt: "2026-12-16T05:30:00.000Z" }),
        ev("b1", { eventType: "PLAYER_ON_BLOCK", srNo: E.listSrNo, observedAt: "2026-12-16T05:30:00.000Z" }),
      ];
    },
  });
  await pollOnce("fake", 0);
  assert.equal(feedStatus(0).providers[0]!.failures, 1);
  assert.equal(feedStatus(0).liveFeedConnected, false);
  await pollOnce("fake", 1000); // still backing off (2s)
  assert.equal(call, 1);
  await pollOnce("fake", 2000);
  assert.equal(feedStatus(2000).providers[0]!.lastError, "rate_limited");
  await pollOnce("fake", 10_000); // honouring Retry-After (until 32s)
  assert.equal(call, 2);
  await pollOnce("fake", 40_000);
  const s = feedStatus(40_000);
  assert.deepEqual(s.providers[0]!.lastBatch, { accepted: 2, duplicate: 1, rejected: 0 });
  assert.equal(s.liveFeedConnected, true);
  assert.equal(feedStatus(45_000).providers[0]!.delayed, true);
  assert.equal(liveFeedView().onBlock?.bids[0]?.provenance, "verified");
  clearProviders();
});

test("simulated source is interchangeable with a real one", async () => {
  clearProviders();
  const F = lots[5]!;
  registerProvider(simulatedProvider([
    ev("s1", { eventType: "PLAYER_ON_BLOCK", srNo: F.listSrNo }),
    ev("s2", { eventType: "BID_UPDATED", srNo: F.listSrNo, team: "DC", priceLakh: 250 }),
  ], { id: "simulator", perPoll: 2 }));
  await pollOnce("simulator", 0);
  assert.equal(liveFeedView().onBlock?.currentBidLakh, 250);
  assert.equal(liveFeedView().onBlock?.bids[0]?.provenance, "observed");
  clearProviders();
});

test("routes: every write needs the admin token and goes through validation", async () => {
  process.env["ADMIN_API_TOKEN"] = "t".repeat(32);
  const [{ default: express }, { default: ingestRouter }, { default: planRouter }] = await Promise.all([
    import("express"), import("../src/routes/auction-ingest"), import("../src/routes/auction-plan"),
  ]);
  const app = express().use(express.json()).use(ingestRouter).use(planRouter);
  const server = app.listen(0);
  try {
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/auction-plan`;
    const headers = { "content-type": "application/json" };
    const admin = { ...headers, "x-admin-token": "t".repeat(32) };
    const G = lots[6]!;
    const body = (id: string, o: object) => JSON.stringify({ events: [ev(id, o)] });
    assert.equal((await fetch(`${base}/ingest/events`, { method: "POST", headers, body: body("r1", { eventType: "AUCTION_STARTED" }) })).status, 401);
    assert.equal((await fetch(`${base}/operator/session`)).status, 401);
    assert.equal((await fetch(`${base}/operator/session`, { headers: admin })).status, 200);
    const ok = await fetch(`${base}/ingest/events`, { method: "POST", headers: admin, body: body("r1", { eventType: "AUCTION_STARTED" }) });
    assert.equal(ok.status, 200);
    assert.equal(((await ok.json()) as { results: { status: string }[] }).results[0]!.status, "accepted");
    const pub = await fetch(`${base}/live-feed`);
    assert.match(pub.headers.get("cache-control") ?? "", /s-maxage=2/);
    const view = (await pub.json()) as { operatorFallback: boolean; auctionStarted: boolean; feed: { liveFeedConnected: boolean } };
    assert.deepEqual([view.operatorFallback, view.auctionStarted, view.feed.liveFeedConnected], [true, true, false]);
    // the older admin routes no longer write on their own: they hit the same checks
    const old = (o: object) => fetch(`${base}/official/event`, { method: "POST", headers: admin, body: JSON.stringify({ confirmed: true, source: "x", ...o }) });
    assert.equal((await old({ eventId: "old-1", eventType: "PLAYER_ON_BLOCK", srNo: G.listSrNo })).status, 201);
    assert.equal((await old({ eventId: "old-2", eventType: "BID_UPDATED", srNo: G.listSrNo, team: "MI", priceLakh: 300 })).status, 201);
    assert.equal((await old({ eventId: "old-3", eventType: "BID_UPDATED", srNo: G.listSrNo, team: "CSK", priceLakh: 200 })).status, 409);
    assert.equal((await old({ eventId: "old-2", eventType: "BID_UPDATED", srNo: G.listSrNo, team: "MI", priceLakh: 300 })).status, 200);
  } finally { server.close(); }
});

test("the desk summary behind Pulse rows reads the same ledger (sold lots, totals, voided entries excluded)", async () => {
  const { getAuctionDeskSnapshot } = await import("../src/routes/auction-2027");
  const snap = getAuctionDeskSnapshot();
  const sold = snap.lots.find((l) => l.lot === A.listSrNo);
  assert.deepEqual([sold?.status, sold?.team, sold?.priceLakhs], ["sold", "CSK", 400]);
  // D's sale was voided in the undo test, so it must not appear as sold
  assert.notEqual(snap.lots.find((l) => l.lot === D.listSrNo)?.status, "sold");
  assert.ok(snap.teams.find((t) => t.team === "CSK")!.spentLakhs >= 400);
});
