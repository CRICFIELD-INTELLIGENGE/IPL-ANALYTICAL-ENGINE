// Usage: node --import tsx scripts/auction-2027/build-franchise-dna-static.ts
// Writes the site's static copy of GET /api/auction-2027/franchise-dna (fallback when the API is unreachable).
// Run after build-franchise-dna.ts and after any registry, mandate or Nexus rebuild.
import fs from "node:fs";
import path from "node:path";
import { franchiseDnaSnapshot } from "../../src/services/auction-2027/franchise-dna";

const snap = franchiseDnaSnapshot();
if (!snap) throw new Error("registry or franchise-dna.json missing");
const out = path.resolve(import.meta.dirname, "..", "..", "..", "ipl-analytics", "public", "data", "franchise-dna.json");
fs.writeFileSync(out, JSON.stringify(snap));
console.log(`wrote ${out} (${snap.players.length} players, ${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
