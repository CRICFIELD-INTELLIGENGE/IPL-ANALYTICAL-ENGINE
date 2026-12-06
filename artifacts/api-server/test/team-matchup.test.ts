// Tactical Board — Team vs Team Matchup Centre, checked against independent warehouse recounts (read-only).

import { test } from "node:test";
import assert from "node:assert/strict";
import { queryAll } from "../src/services/decision/db";
import { buildTeamMatchup } from "../src/services/decision/team-matchup";

const d = buildTeamMatchup({ team: "RR", opponent: "MI", venue: "wankhede", window: "all" });

test("head to head adds up and is symmetric", () => {
  const h = d.headToHead;
  assert.equal(h.allTime.won + h.allTime.lost + h.allTime.noResult, h.allTime.played);
  assert.equal(h.teamBattingFirst.played + h.teamChasing.played, h.window.played);
  const rev = buildTeamMatchup({ team: "MI", opponent: "RR", window: "all" }).headToHead.allTime;
  assert.deepEqual([rev.won, rev.lost, rev.played], [h.allTime.lost, h.allTime.won, h.allTime.played]);
  assert.ok(h.atVenue && h.atVenue.played <= h.allTime.played);
});

test("meetings in the phase matrix match a SQL recount of RR batting against MI", () => {
  const [{ balls }] = queryAll<{ balls: number }>(`
    SELECT COUNT(*) balls FROM deliveries d JOIN innings i ON i.innings_id = d.innings_id
    JOIN teams bt ON bt.team_id = i.batting_team_id JOIN teams ft ON ft.team_id = i.bowling_team_id
    WHERE bt.name LIKE 'Rajasthan Royals' AND ft.name LIKE 'Mumbai Indians' AND d.is_wide = 0 AND d.is_noball = 0 AND i.innings_number IN (1, 2)`);
  const ours = d.phaseBattles.ab.phases.reduce((s, p) => s + p.meetings.balls, 0);
  assert.equal(ours, balls);
});

test("edges, battles and vulnerabilities respect their evidence floors", () => {
  for (const p of [...d.phaseBattles.ab.phases, ...d.phaseBattles.ba.phases]) {
    assert.ok(p.meetings.balls <= p.batting.balls && p.batting.balls <= p.league.balls);
    if (p.edge === "insufficient") assert.equal(p.projected.runRate, null);
  }
  for (const s of [d.playerBattles.ab, d.playerBattles.ba]) {
    for (const b of [...s.batterWins, ...s.bowlerWins]) assert.ok(b.balls >= 10);
    for (const p of s.projections) assert.ok(p.balls >= 30);
  }
  for (const v of d.vulnerabilities) if (v.side !== "results") assert.ok(v.balls >= 120, v.title);
});

test("rejects the same team twice", () => {
  assert.throws(() => buildTeamMatchup({ team: "RR", opponent: "Rajasthan Royals" }), /same_team/);
});
