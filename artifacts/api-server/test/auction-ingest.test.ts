import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Isolated ledger: the real desk log is never touched.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-ingest-"));
process.env["AUCTION_LOG_PATH"] = path.join(dir, "log.json");

const { ingest, pollOnce, registerProvider, clearProviders, feedStatus, liveFeedView, RateLimited } = await import("../src/services/auction-ingest/hub");
const { buildState, ctx } = await import("../src/services/auction-plan/plan");

const via = { via: "sim", provenance: "observed" as const };
const lots = ctx().players.filter((p) => !p.overseas && p.reservePriceLakh <= 100);
const A = lots[0]!, B = lots[1]!;
const ev = (id: string, o: object) => ({ eventId: id, ...o });

test("simulated lot: bids, duplicates, stale and invalid messages", () => {
  const start = buildState([]).teams.CSK.purse;
  assert.equal(ingest(ev("1", { eventType: "PLAYER_ON_BLOCK", srNo: A.listSrNo, player: A.displayName }), via).status, "accepted");
  assert.equal(ingest(ev("1", { eventType: "PLAYER_ON_BLOCK", srNo: A.listSrNo }), via).status, "duplicate");
  assert.equal(ingest(ev("2", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "MI", priceLakh: 200 }), via).status, "accepted");
  // a gap in the feed (200 -> 400) is not filled in
  assert.equal(ingest(ev("3", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "CSK", priceLakh: 400 }), via).status, "accepted");
  assert.equal(ingest(ev("4", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "MI", priceLakh: 300 }), via).reason, "stale_bid");
  assert.equal(ingest(ev("5", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "MI", priceLakh: 400 }), via).reason, "stale_bid");
  assert.equal(ingest(ev("6", { eventType: "PLAYER_SOLD", srNo: A.listSrNo, team: "CSK", priceLakh: 300 }), via).reason, "sold_below_last_bid");
  assert.equal(ingest(ev("7", { eventType: "BID_UPDATED", srNo: 999, team: "MI", priceLakh: 500 }), via).reason, "invalid_event");
  assert.equal(ingest(ev("8", { eventType: "BID_UPDATED", srNo: A.listSrNo, player: B.displayName, team: "MI", priceLakh: 500 }), via).reason, "lot_player_mismatch");
  assert.equal(ingest(ev("9", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "MI" }), via).reason, "missing_team_or_price");

  const view = liveFeedView();
  assert.deepEqual(view.onBlock?.bids.map((b) => [b.team, b.priceLakh, b.provenance]), [["MI", 200, "observed"], ["CSK", 400, "observed"]]);
  assert.equal(view.onBlock?.currentBidLakh, 400);

  // hammer: purse, slots and status move together and the on-block lot clears
  assert.equal(ingest(ev("10", { eventType: "PLAYER_SOLD", srNo: A.listSrNo, team: "CSK", priceLakh: 400 }), via).status, "accepted");
  const st = buildState([]);
  assert.equal(st.teams.CSK.purse, start - 400);
  assert.equal(st.status.get(A.listSrNo), "sold");
  assert.equal(st.onBlock, null);
  assert.equal(liveFeedView().lastEvent?.provenance, "observed");
  // late bids and a second hammer for a sold lot are refused
  assert.equal(ingest(ev("11", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "MI", priceLakh: 600 }), via).reason, "lot_already_final");
  assert.equal(ingest(ev("12", { eventType: "PLAYER_SOLD", srNo: A.listSrNo, team: "MI", priceLakh: 600 }), via).reason, "lot_already_final");
});

test("a hammer the model cannot hold is refused and leaves state untouched", () => {
  const before = buildState([]).officialHash;
  const r = ingest(ev("20", { eventType: "PLAYER_SOLD", srNo: B.listSrNo, team: "GT", priceLakh: 5000 }), via);
  assert.equal(r.status, "rejected");
  assert.match(r.reason ?? "", /^sale_not_applicable/);
  assert.equal(buildState([]).officialHash, before);
  assert.equal(buildState([]).status.get(B.listSrNo), "not_presented");
});

test("unsold lots can be recalled; only unsold or deferred", () => {
  assert.equal(ingest(ev("30", { eventType: "PLAYER_RECALLED", srNo: B.listSrNo }), via).reason, "not_recall_eligible");
  assert.equal(ingest(ev("31", { eventType: "PLAYER_UNSOLD", srNo: B.listSrNo }), via).status, "accepted");
  assert.equal(ingest(ev("32", { eventType: "BID_UPDATED", srNo: B.listSrNo, team: "MI", priceLakh: 300 }), via).reason, "lot_already_final");
  assert.equal(ingest(ev("33", { eventType: "PLAYER_RECALLED", srNo: B.listSrNo }), via).status, "accepted");
  assert.equal(ingest(ev("34", { eventType: "BID_UPDATED", srNo: B.listSrNo, team: "MI", priceLakh: 300 }), via).status, "accepted");
});

test("provider: out-of-order batch, rate limit, backoff and automatic recovery", async () => {
  clearProviders();
  const C = lots[2]!;
  let call = 0;
  registerProvider({
    id: "fake", provenance: "verified", intervalMs: 1000,
    async fetch() {
      call++;
      if (call === 1) throw new Error("boom");
      if (call === 2) throw new RateLimited(30_000);
      return [
        ev("b2", { eventType: "BID_UPDATED", srNo: C.listSrNo, team: "MI", priceLakh: 300, observedAt: "2026-12-16T05:31:00.000Z" }),
        ev("b1", { eventType: "PLAYER_ON_BLOCK", srNo: C.listSrNo, observedAt: "2026-12-16T05:30:00.000Z" }),
        ev("b1", { eventType: "PLAYER_ON_BLOCK", srNo: C.listSrNo, observedAt: "2026-12-16T05:30:00.000Z" }),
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

test("routes: operator entry needs the admin token; the public feed view does not", async () => {
  process.env["ADMIN_API_TOKEN"] = "t".repeat(32);
  const [{ default: express }, { default: router }] = await Promise.all([import("express"), import("../src/routes/auction-ingest")]);
  const app = express().use(express.json()).use(router);
  const server = app.listen(0);
  try {
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/auction-plan`;
    const body = JSON.stringify({ events: [ev("r1", { eventType: "AUCTION_STARTED" })] });
    const headers = { "content-type": "application/json" };
    assert.equal((await fetch(`${base}/ingest/events`, { method: "POST", headers, body })).status, 401);
    const ok = await fetch(`${base}/ingest/events`, { method: "POST", headers: { ...headers, "x-admin-token": "t".repeat(32) }, body });
    assert.equal(ok.status, 200);
    assert.equal(((await ok.json()) as { results: { status: string }[] }).results[0]!.status, "accepted");
    const view = (await (await fetch(`${base}/live-feed`)).json()) as { operatorFallback: boolean; auctionStarted: boolean; feed: { liveFeedConnected: boolean } };
    assert.deepEqual([view.operatorFallback, view.auctionStarted, view.feed.liveFeedConnected], [true, true, false]);
  } finally { server.close(); }
});
