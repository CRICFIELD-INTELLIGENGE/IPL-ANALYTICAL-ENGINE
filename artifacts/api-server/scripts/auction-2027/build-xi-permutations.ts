// Writes Squad HQ's Playing-XI permutations (retained squads, before the auction) as a static file.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { xiPermutations } from "../../src/services/auction-plan/xi-permutations";

const out = resolve(import.meta.dirname, "../../../ipl-analytics/public/data/xi-permutations.json");
const r = xiPermutations();
writeFileSync(out, JSON.stringify(r));
console.log(`wrote ${out} (${r.teams.length} teams, ${Math.round(JSON.stringify(r).length / 1024)} KB)`);
