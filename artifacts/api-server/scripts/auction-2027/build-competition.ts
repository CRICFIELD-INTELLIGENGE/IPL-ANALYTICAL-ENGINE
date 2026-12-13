// Usage: node --import tsx scripts/auction-2027/build-competition.ts
// Writes the site's static copy of GET /api/auction-2027/competition (fallback when the API is unreachable).
// Run after any registry, mandate, classification or Nexus rebuild.
import fs from "node:fs";
import path from "node:path";
import { competitionSnapshot } from "../../src/services/auction-2027/competition-index";

const snap = competitionSnapshot();
if (!snap) throw new Error("registry, player evidence or nexus.json missing");
const out = path.resolve(import.meta.dirname, "..", "..", "..", "ipl-analytics", "public", "data", "auction-competition.json");
fs.writeFileSync(out, JSON.stringify(snap));
console.log(`wrote ${out} (${snap.players.length} players, ${snap.roles.length} roles, ${snap.sets.length} sets, ${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
