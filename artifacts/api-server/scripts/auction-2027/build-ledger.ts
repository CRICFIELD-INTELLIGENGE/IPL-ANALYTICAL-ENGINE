// Writes the target ledger (every player's place in every team's ranked lists) as the site's static fallback.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { ledger } from "../../src/services/auction-plan/target-ledger";

const out = resolve(import.meta.dirname, "../../../ipl-analytics/public/data/auction-ledger.json");
const l = ledger();
writeFileSync(out, JSON.stringify(l));
console.log(`wrote ${out} (${l.roles.length} roles, ${l.players.filter((p) => p.teams.length).length} players on a list, ${Math.round(JSON.stringify(l).length / 1024)} KB)`);
