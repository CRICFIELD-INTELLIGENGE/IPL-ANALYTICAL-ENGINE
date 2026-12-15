import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import express from "express";
import auctionPlanRouter from "../src/routes/auction-plan";
import { buildState, ctx, TEAMS, type AuctionEvent } from "../src/services/auction-plan/plan";
import { buildPulseIntelligence, createEngineContext, queryTacticalMatches } from "../src/services/auction-plan/intelligence-engine";
import { appendOfficialEvent, loadOfficialAuctionState } from "../src/services/auction-plan/official-state";
import { matchTacticalCandidates } from "../src/services/auction-plan/tactical-matcher";
import { buildStateVersionMeta, rankFranchiseCandidates } from "../src/services/auction-plan/collective-intel";

function makeTempLog() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-master-engine-"));
  const file = path.join(dir, "updates.json");
  return { dir, file };
}

test("official mode strictly isolates scenario events from official state", () => {
  const c = ctx();
  const samplePlayer = c.players.find((p) => !p.overseas && p.reservePriceLakh <= 200)!;
  const fakeScenario: AuctionEvent[] = [{ type: "sold", srNo: samplePlayer.listSrNo, team: "CSK", priceLakh: samplePlayer.reservePriceLakh }];

  const officialEngine = createEngineContext("official", fakeScenario);
  const scenarioEngine = createEngineContext("scenario", fakeScenario);

  assert.equal(officialEngine.state.status.get(samplePlayer.listSrNo), "not_presented");
  assert.equal(scenarioEngine.state.status.get(samplePlayer.listSrNo), "sold");
  assert.notEqual(officialEngine.meta.stateVersion, scenarioEngine.meta.stateVersion);
});

test("tactical matcher enforces hard constraints before ranking and preserves approved rank", () => {
  const st = buildState([]);
  const res = matchTacticalCandidates(st, {
    team: "CSK",
    tags: ["middle_order", "left_handed"],
    nationality: "IND",
    matchMode: "all",
    availability: "available",
  });

  for (let i = 0; i < res.length; i++) {
    const r = res[i];
    assert.equal(r.overseas, false, "Indian filter must exclude overseas players before ranking");
    assert.equal(r.filteredRank, i + 1, "Filtered rank must be sequential 1..N");
    assert.ok(r.matchedTags.includes("middle_order") && r.matchedTags.includes("left_handed"));
    if (r.approvedTacticalRank != null) {
      assert.ok(r.approvedTacticalRank >= 1);
    }
  }
});

test("acceptance scenario: purchase updates purse, slots, mandates, competition, and next-best alternatives", () => {
  const baseline = buildState([]);
  const cskBefore = baseline.teams.CSK;
  const pacer = matchTacticalCandidates(baseline, {
    team: "CSK",
    tags: ["powerplay_pace"],
    nationality: "IND",
    availability: "available",
    limit: 1,
  })[0];
  assert.ok(pacer, "Expected at least one Indian powerplay pacer available");

  const paid = Math.max(pacer.reservePriceLakh, 1000);
  const after = buildState([{ type: "sold", srNo: pacer.srNo, team: "CSK", priceLakh: paid }]);
  assert.equal(after.teams.CSK.purse, cskBefore.purse - paid);
  assert.equal(after.teams.CSK.slots, cskBefore.slots - 1);
  assert.equal(after.status.get(pacer.srNo), "sold");

  // Sold player must no longer appear in available tactical matches
  const remainingPacers = matchTacticalCandidates(after, {
    team: "CSK",
    tags: ["powerplay_pace"],
    nationality: "IND",
    availability: "available",
  });
  assert.equal(remainingPacers.some((x) => x.srNo === pacer.srNo), false);

  // Next-best middle-order alternative is still retrieved dynamically
  const nextMid = matchTacticalCandidates(after, {
    team: "CSK",
    tags: ["middle_order", "left_handed"],
    nationality: "IND",
    availability: "available",
  });
  assert.ok(nextMid.length > 0);
});

test("official event log handles deduplication, corrections, and recall eligibility", () => {
  const { dir, file } = makeTempLog();
  const prevLog = process.env["AUCTION_LOG_PATH"];
  process.env["AUCTION_LOG_PATH"] = file;
  try {
    const c = ctx();
    const p1 = c.players.find((p) => !p.overseas && p.reservePriceLakh <= 200)!;
    const basePurseCSK = buildState([]).teams.CSK.purse;

    // 1. Sold event + duplicate eventId must only deduct once
    appendOfficialEvent({
      kind: "official_event",
      eventId: "ev-sale-1",
      eventType: "PLAYER_SOLD",
      srNo: p1.listSrNo,
      team: "CSK",
      priceLakh: 400,
      source: "test-feed",
      confirmed: true,
      timestamp: "2026-12-16T06:00:00.000Z",
    });
    appendOfficialEvent({
      kind: "official_event",
      eventId: "ev-sale-1",
      eventType: "PLAYER_SOLD",
      srNo: p1.listSrNo,
      team: "CSK",
      priceLakh: 400,
      source: "test-feed",
      confirmed: true,
      timestamp: "2026-12-16T06:00:01.000Z",
    });

    let st = buildState([]);
    assert.equal(st.teams.CSK.purse, basePurseCSK - 400);

    // 2. Result correction moves sale from CSK to MI cleanly
    appendOfficialEvent({
      kind: "official_event",
      eventId: "ev-corr-1",
      eventType: "RESULT_CORRECTED",
      srNo: p1.listSrNo,
      team: "MI",
      priceLakh: 500,
      source: "test-feed",
      confirmed: true,
      timestamp: "2026-12-16T06:01:00.000Z",
    });
    st = buildState([]);
    assert.equal(st.teams.CSK.purse, basePurseCSK);
    assert.equal(st.teams.MI.bought.some((b) => b.srNo === p1.listSrNo && b.priceLakh === 500), true);

    // 3. Unsold -> accelerated recall eligibility
    const p2 = c.players.find((p) => p.listSrNo !== p1.listSrNo && !p.overseas)!;
    appendOfficialEvent({
      kind: "official_event",
      eventId: "ev-unsold-2",
      eventType: "PLAYER_UNSOLD",
      srNo: p2.listSrNo,
      source: "test-feed",
      confirmed: true,
      timestamp: "2026-12-16T06:02:00.000Z",
    });
    appendOfficialEvent({
      kind: "official_event",
      eventId: "ev-recall-2",
      eventType: "PLAYER_RECALLED",
      srNo: p2.listSrNo,
      source: "test-feed",
      confirmed: true,
      timestamp: "2026-12-16T06:03:00.000Z",
    });
    const snap = loadOfficialAuctionState();
    assert.equal(snap.onBlock?.srNo, p2.listSrNo);
    const stAcc = buildState([]);
    assert.equal(stAcc.phase, "accelerated");
    assert.equal(stAcc.nominated.has(p2.listSrNo), true);
  } finally {
    if (prevLog === undefined) delete process.env["AUCTION_LOG_PATH"];
    else process.env["AUCTION_LOG_PATH"] = prevLog;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("all 10 franchise strategies and pulse intelligence evaluate coherently", () => {
  const pulse = buildPulseIntelligence();
  assert.equal(pulse.mode, "official");
  assert.equal(pulse.franchiseIntel.length, 10);
  const st = buildState([]);
  const meta = buildStateVersionMeta(st);
  assert.equal(pulse.stateMeta.stateVersion, meta.stateVersion);

  for (const t of TEAMS) {
    const cands = rankFranchiseCandidates(t, st);
    assert.ok(Array.isArray(cands), `Expected candidates array for ${t}`);
  }
});

test("API routes: /match, /pulse-intel, /live/advisor, and /official/event auth", async () => {
  const app = express();
  app.use(express.json());
  app.use("/api", auctionPlanRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
  try {
    const matchRes = await fetch(`${baseUrl}/api/auction-plan/match`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "official", team: "CSK", tags: ["middle_order"], nationality: "IND", limit: 5 }),
    });
    const matchBody = (await matchRes.json()) as { mode: string; results: unknown[] };
    assert.equal(matchRes.status, 200);
    assert.equal(matchBody.mode, "official");
    assert.ok(Array.isArray(matchBody.results));

    const pulseRes = await fetch(`${baseUrl}/api/auction-plan/pulse-intel`);
    const pulseBody = (await pulseRes.json()) as { franchiseIntel: unknown[] };
    assert.equal(pulseRes.status, 200);
    assert.equal(pulseRes.headers.get("cache-control"), "no-store");
    assert.equal(pulseBody.franchiseIntel.length, 10);

    const advisorRes = await fetch(`${baseUrl}/api/auction-plan/live/advisor`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ team: "CSK", question: "Which six players should we nominate?", events: [] }),
    });
    const advisorBody = (await advisorRes.json()) as { answer: string };
    assert.equal(advisorRes.status, 200);
    assert.ok(typeof advisorBody.answer === "string" && advisorBody.answer.length > 10);

    const unauthRes = await fetch(`${baseUrl}/api/auction-plan/official/event`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ eventId: "x1", eventType: "AUCTION_STARTED", source: "test" }),
    });
    assert.ok(unauthRes.status === 401 || unauthRes.status === 404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
