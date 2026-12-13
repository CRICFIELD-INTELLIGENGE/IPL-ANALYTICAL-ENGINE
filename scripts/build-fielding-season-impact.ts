// Writes the static fallback for Squad HQ › Fielding Intelligence › Season Impact (used when /api/fielding/season-impact
// is unreachable, e.g. preview deployments without database access). Same computation as the API route.
// Run: CRICFIELD_DB_PATH=path/to/sqlite.db node scripts/build-fielding-season-impact.ts
import { DatabaseSync } from "node:sqlite";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { computeSeasonImpact, loadSeasonInputs, type OfficialRow } from "../artifacts/api-server/src/lib/fielding-season-impact.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = new DatabaseSync(process.env.CRICFIELD_DB_PATH ?? path.join(root, "sqlite.db"), { readOnly: true });
const pts = JSON.parse(readFileSync(path.join(root, "artifacts/api-server/data/points-tables.json"), "utf8")) as Record<string, OfficialRow[]>;
const playoffs = new Set(Object.keys(JSON.parse(readFileSync(path.join(root, "artifacts/ipl-analytics/src/data/ipl-match-stages.json"), "utf8"))));

// shortcut: single-franchise scenarios only for 2022-2026 (the 10-team era) to keep the file small; the API serves every season.
const SINGLE_TEAM_SEASONS = new Set(["2022", "2023", "2024", "2025", "2026"]);
const seasons: Record<string, unknown> = {};
const singleTeam: Record<string, Record<string, unknown>> = {};
for (const [season, official] of Object.entries(pts)) {
  const inputs = loadSeasonInputs(db, season, official, playoffs);
  seasons[season] = computeSeasonImpact(inputs);
  if (SINGLE_TEAM_SEASONS.has(season)) {
    singleTeam[season] = Object.fromEntries(official.map((o) => [o.teamCode, computeSeasonImpact({ ...inputs, onlyTeam: o.team })]));
  }
}
const out = path.join(root, "artifacts/ipl-analytics/public/data/fielding-season-impact.json");
writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString().slice(0, 10), seasons, singleTeam }) + "\n");
console.log(`Wrote ${out}`);
