// Usage: node --import tsx scripts/auction-2027/build-navigator.ts
// Writes the site's static copy of GET /api/auction-2027/navigator (fallback when the API is unreachable).
// Run after build-competition.ts and after any registry, mandate or Nexus rebuild.
import fs from "node:fs";
import path from "node:path";
import { navigatorSnapshot } from "../../src/services/auction-2027/navigator";

const snap = navigatorSnapshot();
if (!snap) throw new Error("registry, competition index or nexus.json missing");
const out = path.resolve(import.meta.dirname, "..", "..", "..", "ipl-analytics", "public", "data", "auction-navigator.json");
fs.writeFileSync(out, JSON.stringify(snap));
console.log(`wrote ${out} (${snap.positions.length} positions, ${Object.keys(snap.players).length} players, ${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
