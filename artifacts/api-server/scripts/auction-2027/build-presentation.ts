// Presentation odds before the auction: the Nexus simulation in presentation mode (regular rounds through player 87,
// then franchise nominations). Writes data/auction-2027/presentation.json. Model frequencies from simulated events, not
// calibrated probabilities. The canonical price file (nexus.json) is not touched. Scenario odds are simulated on demand
// from the same engine (auction-plan/plan.ts presentationAt).
// Usage: tsx scripts/auction-2027/build-presentation.ts [runs] [nominationsPerTeam]
import fs from "node:fs";
import path from "node:path";
import { buildInputs, readObserved } from "../../src/services/auction-nexus/build";
import { DEFAULT_CONFIG, presentationOdds, TEAMS, type Config } from "../../src/services/auction-nexus/engine";
import { FORMAT } from "../../src/services/auction-plan/timing";
import { registryPath } from "../../src/services/auction-2027/registry";

const runs = Number(process.argv[2] ?? 2000), perTeam = process.argv[3] ? Number(process.argv[3]) : undefined;
const { lots, teams } = buildInputs();
const cfg: Config = { ...DEFAULT_CONFIG, runs, seed: 2027, regularThrough: FORMAT.regularThroughPlayer, nominationsPerTeam: perTeam };
const t0 = Date.now();
const { valid, players } = presentationOdds(lots, teams, cfg, readObserved());
const out = { builtAt: new Date().toISOString(), runs: { requested: runs, valid, ms: Date.now() - t0 }, assumptions: {
  regularThroughPlayer: FORMAT.regularThroughPlayer, basis: FORMAT.basis, nominationsPerTeam: perTeam ?? "2 x open slots",
  note: "Regular rounds through player 87 are the reported format, not a confirmed rule. Each franchise nominates the players it values most, twice its open slots" + (perTeam ? " (capped at " + perTeam + ")" : "") + ": an assumption. Frequencies are simulation outputs, not calibrated probabilities." },
  teams: TEAMS, players };
const file = path.join(path.dirname(registryPath()), "presentation.json");
fs.writeFileSync(file, JSON.stringify(out));
const acc = players.filter((p) => p.accelerated);
console.log("wrote", file, "valid", valid, "ms", Date.now() - t0, "| accelerated players", acc.length, "| mean presented", (acc.reduce((a, p) => a + p.presented, 0) / acc.length).toFixed(2));
