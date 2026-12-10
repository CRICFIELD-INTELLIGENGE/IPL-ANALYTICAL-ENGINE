// Usage: node --import tsx scripts/auction-2027/build-classification.ts
// Writes the site's static copy of GET /api/auction-2027/classification (fallback when the API is unreachable).
// Run after build-player-evidence.ts and after any registry, mandate or Nexus rebuild.
import fs from "node:fs";
import path from "node:path";
import { classificationSnapshot } from "../../src/services/auction-2027/classification";

const snap = classificationSnapshot();
if (!snap) throw new Error("registry or player-evidence.json missing");
const out = path.resolve(import.meta.dirname, "..", "..", "..", "ipl-analytics", "public", "data", "auction-classification.json");
fs.writeFileSync(out, JSON.stringify(snap));
console.log(`wrote ${out} (${snap.players.length} players, ${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
