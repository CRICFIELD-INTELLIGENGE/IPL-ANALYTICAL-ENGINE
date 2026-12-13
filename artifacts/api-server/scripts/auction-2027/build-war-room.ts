// Usage: node --import tsx scripts/auction-2027/build-war-room.ts
// Precomputes each mandate's budget and Plan A–C for the live War Room (a full re-plan is too slow per request).
// Rerun after any registry, mandate, Nexus or official-results change.
import fs from "node:fs";
import path from "node:path";
import { registryPath } from "../../src/services/auction-2027/registry";
import { computeBaseline } from "../../src/services/auction-plan/war-room";

const b = computeBaseline();
const out = path.join(path.dirname(registryPath()), "war-room-baseline.json");
fs.writeFileSync(out, JSON.stringify(b));
console.log(`wrote ${out} (${Object.keys(b.mandates).length} mandates, ${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
