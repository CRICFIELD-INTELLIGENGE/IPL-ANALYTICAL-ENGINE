// Usage: node --import tsx scripts/auction-2027/build-classification.ts
// Writes the site's static copy of GET /api/auction-2027/classification (fallback when the API is unreachable).
// Run after build-player-evidence.ts and after any registry, mandate or Nexus rebuild.
import fs from "node:fs";
import path from "node:path";
import { classificationSnapshot } from "../../src/services/auction-2027/classification";
import { getRegistry } from "../../src/services/auction-2027/registry";

const snap = classificationSnapshot();
if (!snap) throw new Error("registry or player-evidence.json missing");
const out = path.resolve(import.meta.dirname, "..", "..", "..", "ipl-analytics", "public", "data", "auction-classification.json");
fs.writeFileSync(out, JSON.stringify(snap));
console.log(`wrote ${out} (${snap.players.length} players, ${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);

// The owner's sourced evidence for players outside Cricsheet, for the player panel (display only).
const sourced = Object.fromEntries(getRegistry()!.players.filter((p) => p.sourced).map((p) => [p.listSrNo, p.sourced]));
const out2 = path.join(path.dirname(out), "auction-sourced-evidence.json");
fs.writeFileSync(out2, JSON.stringify({ players: sourced }));
console.log(`wrote ${out2} (${Object.keys(sourced).length} players)`);
