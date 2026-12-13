// Usage: node --import tsx scripts/auction-2027/build-playbook.ts
// Writes the site's static copy of GET /api/auction-plan/playbook (fallback when the API is unreachable).
// Rerun after build-war-room.ts and after any registry, mandate, Nexus or official-results change.
import fs from "node:fs";
import path from "node:path";
import { playbook } from "../../src/services/auction-plan/playbook";

const out = path.resolve(import.meta.dirname, "..", "..", "..", "ipl-analytics", "public", "data", "auction-playbook.json");
fs.writeFileSync(out, JSON.stringify(playbook()));
console.log(`wrote ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
