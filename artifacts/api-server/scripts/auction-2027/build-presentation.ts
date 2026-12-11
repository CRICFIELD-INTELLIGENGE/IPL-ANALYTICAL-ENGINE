// Presentation odds: the Nexus simulation in presentation mode (regular rounds through player 87, then franchise
// nominations). Writes data/auction-2027/presentation.json. Model frequencies from simulated events, not calibrated
// probabilities. The canonical price file (nexus.json) is not touched.
// Usage: tsx scripts/auction-2027/build-presentation.ts [runs] [nominationsPerTeam]
import fs from "node:fs";
import path from "node:path";
import { buildInputs, readObserved } from "../../src/services/auction-nexus/build";
import { DEFAULT_CONFIG, rng, runOnce, TEAMS, type Config } from "../../src/services/auction-nexus/engine";
import { FORMAT } from "../../src/services/auction-plan/timing";
import { registryPath } from "../../src/services/auction-2027/registry";

const runs = Number(process.argv[2] ?? 2000), perTeam = process.argv[3] ? Number(process.argv[3]) : undefined;
const { lots, teams } = buildInputs();
const cfg: Config = { ...DEFAULT_CONFIG, runs, seed: 2027, regularThrough: FORMAT.regularThroughPlayer, nominationsPerTeam: perTeam };
const r = rng(cfg.seed), observed = readObserved();
const acc = new Map(lots.map((l) => [l.id, { sold: 0, presentedUnsold: 0, unpresented: 0, nominatedBy: {} as Record<string, number> }]));
let valid = 0;
for (let i = 0; i < runs; i++) {
  const res = runOnce(lots, teams, cfg, r, observed);
  if (res.violations.length) continue;
  valid++;
  for (const s of res.sales) {
    const a = acc.get(s.id)!;
    if (s.round === "unpresented") a.unpresented++; else if (s.team) a.sold++; else a.presentedUnsold++;
    if (s.round === "accelerated" && s.team) a.nominatedBy[s.team] = (a.nominatedBy[s.team] ?? 0) + 1;
  }
}
const pct = (n: number) => Math.round((n / Math.max(1, valid)) * 1000) / 1000;
const players = lots.map((l) => {
  const a = acc.get(l.id)!, presented = valid - a.unpresented;
  return { srNo: l.id, accelerated: l.id > FORMAT.regularThroughPlayer,
    presented: pct(presented), notPresented: pct(a.unpresented), sold: pct(a.sold), presentedUnsold: pct(a.presentedUnsold),
    soldIfPresented: presented ? Math.round((a.sold / presented) * 1000) / 1000 : null,
    // Teams that bought him in the accelerated round, as a share of runs (a proxy for who wanted to nominate him).
    acceleratedBuyers: Object.fromEntries(Object.entries(a.nominatedBy).map(([t, n]) => [t, pct(n)])) };
});
for (const p of players) if (Math.abs(p.sold + p.presentedUnsold + p.notPresented - 1) > 0.002) throw new Error(`outcomes do not add up for #${p.srNo}`);
const out = { builtAt: new Date().toISOString(), runs: { requested: runs, valid }, assumptions: {
  regularThroughPlayer: FORMAT.regularThroughPlayer, basis: FORMAT.basis, nominationsPerTeam: perTeam ?? "2 x open slots",
  note: "Regular rounds through player 87 are the reported format, not a confirmed rule. Each franchise nominates the players it values most, twice its open slots" + (perTeam ? " (capped at " + perTeam + ")" : "") + ": an assumption. Frequencies are simulation outputs, not calibrated probabilities." },
  teams: TEAMS, players };
const file = path.join(path.dirname(registryPath()), "presentation.json");
fs.writeFileSync(file, JSON.stringify(out));
const acc2 = players.filter((p) => p.accelerated);
console.log("wrote", file, "valid", valid, "| accelerated players", acc2.length, "| mean presented", (acc2.reduce((a, p) => a + p.presented, 0) / acc2.length).toFixed(2));
