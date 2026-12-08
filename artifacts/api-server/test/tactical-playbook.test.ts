import assert from "node:assert/strict";
import { test } from "node:test";
import { F_LEGAL, getBallColumns } from "../src/services/decision/ball-context";
import { bowlingCombinations } from "../src/services/decision/combinations";
import { bowlingForecast } from "../src/services/decision/bowling-forecast";
import { playerDeployment } from "../src/services/decision/deployment";
import { getPlayerMeta, isWarehouseReady } from "../src/services/decision/player-profiles";
import { resolveFranchise } from "../src/services/decision/stats-engine";

const skip = !isWarehouseReady() && "warehouse not available";
const idOf = (name: string) => [...getPlayerMeta().values()].find((m) => m.name === name)?.playerId;

test("every legal ball a side bowls in a season lands in exactly one pair", { skip }, () => {
  const c = getBallColumns();
  const csk = new Set(resolveFranchise("CSK")!.teamIds);
  let direct = 0, runs = 0;
  for (let i = 0; i < c.n; i++) {
    if (c.season[i] !== 2025 || !csk.has(c.bowlingTeam[i])) continue;
    runs += c.totalRuns[i];
    if (c.flags[i] & F_LEGAL) direct++;
  }
  const r = bowlingCombinations({ team: "CSK", seasonFrom: 2025, seasonTo: 2025, limit: 10_000 });
  assert.ok(direct > 1000);
  assert.equal(r.rows.reduce((s, x) => s + x.balls, 0), direct);
  assert.equal(r.rows.reduce((s, x) => s + x.runs, 0), runs);
  assert.equal(r.sample.balls, direct);
  for (const row of r.rows) {
    assert.ok(row.dotPct >= 0 && row.dotPct <= 100 && row.boundaryPct <= 100);
    assert.equal(row.enoughSample, row.balls >= 60);
  }
});

test("a partnership filter counts only balls with both batters at the crease", { skip }, () => {
  const head = idOf("TM Head"), abhishek = idOf("Abhishek Sharma");
  assert.ok(head && abhishek, "Head and Abhishek resolve");
  const c = getBallColumns();
  let direct = 0;
  for (let i = 0; i < c.n; i++) {
    const both = (c.batter[i] === head && c.nonStriker[i] === abhishek) || (c.batter[i] === abhishek && c.nonStriker[i] === head);
    if (both && c.flags[i] & F_LEGAL && c.season[i] >= 2024) direct++;
  }
  const r = bowlingCombinations({ partnership: [head!, abhishek!], seasonFrom: 2024, limit: 10_000 });
  assert.ok(direct > 200);
  assert.equal(r.rows.reduce((s, x) => s + x.balls, 0), direct);
  const byType = bowlingCombinations({ partnership: [head!, abhishek!], seasonFrom: 2024, groupBy: "archetypes", limit: 100 });
  assert.ok(byType.rows.every((x) => / \+ /.test(x.key)));
  assert.ok(byType.sample.balls <= direct); // unknown bowling types are left out, never guessed
});

test("unknown teams are rejected", { skip }, () => {
  assert.throws(() => bowlingCombinations({ team: "XYZ" }), /unknown_team/);
  assert.throws(() => bowlingForecast({ team: "XYZ" }), /unknown_team/);
  assert.throws(() => bowlingForecast({}), /team_or_players_required/);
});

test("forecast: exactly one bowler bowls each innings' first over", { skip }, () => {
  const f = bowlingForecast({ team: "SRH", seasonFrom: 2025, seasonTo: 2025 });
  assert.equal(f.mode, "historical");
  assert.ok(f.sample.innings >= 13);
  const firstOver = f.bowlers.reduce((s, b) => s + b.overChance[0] * b.innings, 0);
  assert.ok(Math.abs(firstOver - f.sample.innings) < 0.05 * f.bowlers.length, `${firstOver} vs ${f.sample.innings}`);
  for (const b of f.bowlers) {
    assert.ok(b.oversPerInnings > 0 && b.oversPerInnings <= 4);
    assert.ok(b.overChance.every((p) => p >= 0 && p <= 1));
    const share = b.phaseShare.powerplay + b.phaseShare.middle + b.phaseShare.death;
    assert.ok(Math.abs(share - 1) < 0.02);
    if (b.keptOnAfterExpensive) assert.ok(b.keptOnAfterExpensive.rate <= 1);
  }
  assert.ok(f.spin!.inningsWithSpin <= f.sample.innings);
});

test("forecast: projected mode uses only the listed bowlers", { skip }, () => {
  const hist = bowlingForecast({ team: "CSK", seasonFrom: 2025, seasonTo: 2025 });
  const ids = hist.bowlers.slice(0, 3).map((b) => b.id);
  const p = bowlingForecast({ players: ids, seasonFrom: 2024 });
  assert.equal(p.mode, "projected");
  assert.ok(p.note);
  assert.deepEqual(new Set(p.bowlers.map((b) => b.id)), new Set(ids));
});

test("deployment: slots and usage add up to the same innings, verdicts follow the sample rule", { skip }, () => {
  const tilak = idOf("Tilak Varma") ?? idOf("N Tilak Varma");
  assert.ok(tilak, "Tilak Varma resolves");
  const d = playerDeployment(tilak!, 2021);
  assert.ok(d.sample.innings >= 40, `innings ${d.sample.innings}`);
  assert.equal(d.slots.reduce((s, x) => s + x.innings, 0), d.sample.innings);
  assert.equal(d.usage.reduce((s, x) => s + x.innings, 0), d.sample.innings);
  assert.ok(d.usage.some((u) => u.context.startsWith("IPL · ")));
  assert.ok(d.usage.some((u) => !u.context.startsWith("IPL · "))); // SMAT; T20I rows wait on a scout-table rebuild
  for (const s of d.slots) if (s.innings < 5) assert.equal(s.verdict, "insufficient");
  const acc = d.iplAcceleration!;
  assert.ok(acc.innings > 20 && acc.first10Balls <= acc.innings * 10);
  assert.throws(() => playerDeployment("no-such-player"), /unknown_player/);
});

// ── Increments 2–7: season review, war room, captaincy, dossier, gaps, brain map ──
import { matchCaseStudy, seasonReview, seasonsPlayed } from "../src/services/decision/season-review";
import { warRoom } from "../src/services/decision/war-room";
import { captaincySeason } from "../src/services/decision/captaincy-season";
import { playerTactical } from "../src/services/decision/player-tactical";
import { gapDiagnosis } from "../src/services/decision/gap-diagnosis";
import { brainMap } from "../src/services/decision/brain-map";

const TEAMS = ["CSK", "MI", "RCB", "KKR", "DC", "RR", "PBKS", "SRH", "GT", "LSG"];
const latest = () => Math.max(...seasonsPlayed("CSK"));

test("season review: record adds up and every match row is the team's", { skip }, () => {
  const r = seasonReview("CSK", latest());
  const rows = [...r.league, ...r.playoffs];
  assert.equal(rows.length, r.record.played);
  assert.equal(r.record.won + r.record.lost + r.record.noResult, r.record.played);
  assert.equal(new Set(r.matchIds).size, r.matchIds.length);
  for (const k of r.recurring) assert.equal(k.recurring, k.matches >= 4);
  const m = rows[0];
  const cs = matchCaseStudy(m.matchId, "CSK");
  assert.ok(cs.matchIds.includes(m.matchId));
  assert.throws(() => matchCaseStudy(m.matchId, m.opponent === "MI" ? "RR" : "MI"), /team_not_in_match/);
});

test("war room: five matrix rows, rejects same team, works for every opponent", { skip }, () => {
  assert.throws(() => warRoom("CSK", "CSK"), /same_team/);
  for (const opp of TEAMS.filter((t) => t !== "CSK")) {
    const w = warRoom("CSK", opp);
    assert.equal(w.historical.matrix.length, 5, opp);
    assert.equal(w.historical.overBoundaryRisk.length, 20, opp);
  }
});

test("captaincy and gaps: percentages bounded, mandates only for structural or departure gaps", { skip }, () => {
  for (const t of TEAMS) {
    const c = captaincySeason(t, latest());
    for (const v of Object.values(c.observed.ours)) if (typeof v === "number" && v !== null) assert.ok(v >= 0, `${t} ${v}`);
    const g = gapDiagnosis(t, latest());
    for (const f of g.findings) {
      assert.equal(f.questions.length, 6, `${t} ${f.dimension}`);
      assert.equal(!!f.mandate, /Structural|Departure/.test(f.class), `${t} ${f.dimension} ${f.class}`);
    }
  }
});

test("player dossier keeps the four roles as separate records", { skip }, () => {
  const p = playerTactical(idOf("S Dube")!);
  assert.deepEqual(Object.keys(p.roles).sort(), ["actual", "optimal", "projected", "registered"]);
});

test("brain map: seasons ascending, percentiles within 0–100", { skip }, () => {
  const b = brainMap("PBKS");
  const s = b.seasons.map((x) => x.season);
  assert.deepEqual(s, [...s].sort((a, b) => a - b));
  for (const i of b.identity) for (const v of [i.allTimePercentile, i.recentPercentile]) if (v !== null) assert.ok(v >= 0 && v <= 100);
});

// ── Missing-items round: toss, Impact Player, promotions, squad building, batting order, pressure ──
import { battingPromotions, impactPlayerSeason, tossSeason } from "../src/services/decision/match-decisions";
import { franchiseBuilding } from "../src/services/decision/franchise-building";
import { battingOrderPlan, MIN_BALLS } from "../src/services/decision/batting-order";

test("toss: field + bat choices equal tosses won; promotions sit 2+ above the usual slot", { skip }, () => {
  for (const t of TEAMS) {
    const x = tossSeason(t, latest());
    assert.equal(x.ours.choseField + x.ours.choseBat, x.ours.tossesWon, t);
    assert.ok(x.ours.tossesWon <= x.ours.played);
    for (const r of battingPromotions(t, latest()).rows) assert.ok(r.batted <= r.usualSlot - 2, `${t} ${r.player}`);
  }
});

test("Impact Player: unavailable before 2023, never more than two swaps per match per side", { skip }, () => {
  assert.equal(impactPlayerSeason("CSK", 2022).available, false);
  const ip = impactPlayerSeason("CSK", latest());
  if (!ip.available) return; // raw match files not on this machine
  const perMatch = new Map<string, number>();
  for (const m of ip.matches) perMatch.set(m.matchId, (perMatch.get(m.matchId) ?? 0) + 1);
  for (const [id, n] of perMatch) assert.ok(n <= 2, id);
  assert.equal(ip.ours.subs, ip.matches.length);
});

test("squad building: every franchise found in the squads file, shares bounded", { skip }, () => {
  for (const t of TEAMS) {
    const b = franchiseBuilding(t)!;
    assert.ok(b.seasons.length >= 5, t);
    for (const s of b.seasons) for (const v of [s.overseasPct, s.overseasSpendPct, s.top3SpendPct]) if (v !== null) assert.ok(v >= 0 && v <= 100, `${t} ${s.season}`);
  }
});

test("batting order: the pick is from the preferred XI, candidates meet the ball minimum and are ranked", { skip }, () => {
  for (const t of TEAMS) {
    const p = battingOrderPlan(t);
    for (const s of p.situations) {
      if (s.best) assert.notEqual(s.best.xiPosition, null);
      for (const c of [s.best, ...s.alternatives].filter((x) => x !== null)) assert.ok(c.balls >= MIN_BALLS);
      for (let i = 1; i < s.alternatives.length; i++) assert.ok(s.alternatives[i - 1].runsAbovePar100 >= s.alternatives[i].runsAbovePar100);
      // No XI batter outside the alternatives beats the pick.
      for (const a of s.alternatives) if (s.best && a.xiPosition !== null) assert.ok(s.best.runsAbovePar100 >= a.runsAbovePar100);
    }
    for (const pr of p.promotions) assert.ok(pr.xiPosition > pr.promoteTo);
  }
});

test("dossier carries a pressure reading for a regular batter", { skip }, () => {
  const p = playerTactical(idOf("S Dube")!);
  assert.ok(p.pressure.batting && p.pressure.batting.pressure.balls > 0);
});

test("squad names resolve to scorecard names", async () => {
  const { nameMatches } = await import("../src/services/decision/player-summary");
  assert.ok(nameMatches("dasun shanaka", "md shanaka", "madagamagamage dasun shanaka"));
  assert.ok(nameMatches("varun chakaravarthy", "cv varun", "varun chakravarthy vinod"));
  assert.ok(nameMatches("smaran ravichandran", "r smaran", null));
  assert.ok(!nameMatches("rohit sharma", "is sodhi", "inderbir singh sodhi"));
  assert.ok(!nameMatches("abhishek sharma", "r sharma", null));
});
