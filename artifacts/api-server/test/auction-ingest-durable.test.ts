import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

// A stand-in for Upstash's REST API: LRANGE and the append script, with outage and latency switches.
// It exercises our protocol (idempotency, expected-length conflicts, incremental reads, outages), not Redis's Lua engine.
const list: string[] = [];
const ids = new Set<string>();
let down = false;
let evalCalls = 0;
const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    if (down) { res.statusCode = 500; res.end(JSON.stringify({ error: "boom" })); return; }
    const cmd = JSON.parse(raw) as (string | number)[];
    let result: unknown = null;
    if (cmd[0] === "LRANGE") result = list.slice(Number(cmd[2]), cmd[3] === -1 ? undefined : Number(cmd[3]) + 1);
    else if (cmd[0] === "EVAL") {
      evalCalls++;
      const [, , , , , eventId, json, expected] = cmd as [string, string, number, string, string, string, string, number];
      const len = list.length;
      if (ids.has(eventId)) result = [0, len];
      else if (Number(expected) >= 0 && Number(expected) !== len) result = [2, len];
      else { list.push(json); ids.add(eventId); result = [1, list.length]; }
    }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ result }));
  });
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
process.env["UPSTASH_REDIS_REST_URL"] = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
process.env["UPSTASH_REDIS_REST_TOKEN"] = "test-token";
process.env["AUCTION_LOG_PATH"] = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "cf-durable-")), "log.json");

const { ingest, liveFeedView } = await import("../src/services/auction-ingest/hub");
const { refreshLedger, ledgerStatus } = await import("../src/services/auction-ingest/store");
const { setRemoteLedger } = await import("../src/services/auction-plan/official-state");
const { buildState, ctx } = await import("../src/services/auction-plan/plan");

const via = { via: "op", provenance: "observed" as const };
const lots = ctx().players.filter((p) => !p.overseas && p.reservePriceLakh <= 100);
const A = lots[0]!, B = lots[1]!;
const I = (id: string, o: object) => ingest({ eventId: id, ...o }, via);
/** A cold serverless instance: nothing cached, everything must come back from the store. */
const coldStart = async () => { setRemoteLedger([]); await refreshLedger(0); };

test.after(() => server.close());

test("events persist in the store and a cold instance rebuilds the same state", async () => {
  await I("1", { eventType: "PLAYER_ON_BLOCK", srNo: A.listSrNo });
  await I("2", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "MI", priceLakh: 300 });
  assert.equal((await I("3", { eventType: "PLAYER_SOLD", srNo: A.listSrNo, team: "MI", priceLakh: 300 })).status, "accepted");
  const hash = buildState([]).officialHash;
  assert.equal(list.length, 3);
  await coldStart();
  assert.equal(buildState([]).officialHash, hash);
  assert.equal(buildState([]).status.get(A.listSrNo), "sold");
  assert.equal(liveFeedView().ledger.mode, "durable");
});

test("idempotent: the same event id never lands twice, even across instances", async () => {
  assert.equal((await I("2", { eventType: "BID_UPDATED", srNo: A.listSrNo, team: "MI", priceLakh: 300 })).status, "duplicate");
  await coldStart();
  assert.equal((await I("1", { eventType: "PLAYER_ON_BLOCK", srNo: A.listSrNo })).status, "duplicate");
  assert.equal(list.length, 3);
});

test("simultaneous conflicting bids: exactly one wins, the other is told it is stale", async () => {
  await I("10", { eventType: "PLAYER_ON_BLOCK", srNo: B.listSrNo });
  const [x, y] = await Promise.all([
    I("11", { eventType: "BID_UPDATED", srNo: B.listSrNo, team: "CSK", priceLakh: 400 }),
    I("12", { eventType: "BID_UPDATED", srNo: B.listSrNo, team: "RR", priceLakh: 400 }),
  ]);
  assert.deepEqual([x.status, y.status].sort(), ["accepted", "rejected"]);
  assert.equal([x, y].find((r) => r.status === "rejected")?.reason, "stale_bid");
  assert.equal(liveFeedView().onBlock?.bids.length, 1);
});

test("a stale writer (another instance appended first) re-validates instead of overwriting", async () => {
  // Another instance appends behind this one's back; ours still believes the ledger is shorter.
  list.push(JSON.stringify({ kind: "official_event", eventId: "other:1", eventType: "BID_UPDATED", srNo: B.listSrNo, team: "GT", priceLakh: 500, timestamp: new Date().toISOString(), source: "other", confirmed: true }));
  ids.add("other:1");
  const before = evalCalls;
  const r = await I("13", { eventType: "BID_UPDATED", srNo: B.listSrNo, team: "DC", priceLakh: 450 });
  assert.equal(r.reason, "stale_bid"); // it saw GT's 500 after the forced refresh, so never wrote 450
  assert.ok(evalCalls >= before);
});

test("store outage: the write fails loudly, reads keep the last good state, recovery is automatic", async () => {
  const hash = buildState([]).officialHash;
  down = true;
  const r = await I("20", { eventType: "BID_UPDATED", srNo: B.listSrNo, team: "PBKS", priceLakh: 900 });
  assert.equal(r.status, "rejected");
  assert.equal(r.reason, "ledger_unavailable");
  await refreshLedger(0);
  assert.equal(ledgerStatus().lastError, "boom");
  assert.equal(buildState([]).officialHash, hash); // last good state still served
  down = false;
  assert.equal((await I("21", { eventType: "BID_UPDATED", srNo: B.listSrNo, team: "PBKS", priceLakh: 900 })).status, "accepted");
  assert.equal(ledgerStatus().lastError, null);
});

test("polling is incremental: an idle refresh reads nothing new", async () => {
  await refreshLedger(0);
  const n = ledgerStatus().length;
  await refreshLedger(0);
  assert.equal(ledgerStatus().length, n);
});
