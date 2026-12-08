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
