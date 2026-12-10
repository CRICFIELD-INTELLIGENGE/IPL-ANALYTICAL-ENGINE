// Draws the hand-labelling sample used to measure fielding-incident accuracy per season.
// Strata per season: "strong" (chance/error words, 20 balls), "weak" (any other fielding word, 15 balls); plus 150 balls
// pooled across seasons with neither ("other"), to estimate what the filters miss. Each row carries its stratum size so
// estimates are re-weighted to the full season.
// Seeded, so re-running gives the same sample. Writes data/fielding-gold/sample-v1.jsonl (labels filled in by hand).
// Usage: CRICFIELD_DB_PATH=... node scripts/fielding-gold-sample.ts
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const STRONG_RE = /\b(?:drop(?:s|ped)? (?:it|him|the|a)\b|chance|misfield|fumbl|overthrow|fluff|shell|spill|put (?:it |him )?down|a life|another life|should(?: have|'ve)|could(?: have|'ve)|mess|sloppy|grass|palm|parr(?:y|ies|ied)|through (?:his|the) (?:hands|legs|fingers)|hold on|missed (?:a |the )?(?:run[- ]?out|stumping|catch))/i;
export const HINT_RE = /\b(?:drop|catch|caught|chance|misfield|fumbl|overthrow|throw|run[- ]?out|stump|fluff|shell|spill|put (?:it |him )?down|life|keeper|bye|div(?:e|es|ed|ing)|parr(?:y|ies|ied)|palm|through (?:his|the) (?:hands|legs|fingers)|mess|sloppy|slip(?:s|ped)? (?:through|out)|should(?: have|'ve)|could(?: have|'ve)|grass|let(?:s)? (?:it )?(?:slip|go))/i;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = new DatabaseSync(process.env.CRICFIELD_DB_PATH ?? path.join(root, "sqlite.db"), { readOnly: true });

let seed = 20261210;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T>(xs: T[], n: number) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };

type Row = { id: number; season: string; date: string; ball: string; fielding: string; batting: string; runs: number; batterRuns: number; text: string };
const rows = db.prepare(`
  SELECT d.delivery_id id, m.season_id season, m.date, d.over_num || '.' || d.ball_num ball,
         bt.name fielding, ba.name batting, d.total_runs runs, d.batter_runs batterRuns, dc.commentary text
  FROM deliveries d JOIN matches m ON m.match_id = d.match_id JOIN innings i ON i.innings_id = d.innings_id
  JOIN teams bt ON bt.team_id = i.bowling_team_id JOIN teams ba ON ba.team_id = i.batting_team_id
  JOIN delivery_commentary dc ON dc.delivery_id = d.delivery_id
  WHERE i.innings_number <= 2 ORDER BY d.delivery_id`).all() as Row[];

const bySeason = new Map<string, { strong: Row[]; weak: Row[]; other: Row[] }>();
for (const r of rows) {
  const s = bySeason.get(r.season) ?? { strong: [], weak: [], other: [] };
  (STRONG_RE.test(r.text) ? s.strong : HINT_RE.test(r.text) ? s.weak : s.other).push(r);
  bySeason.set(r.season, s);
}
const out: string[] = [];
const otherPool: Row[] = [];
for (const [season, s] of [...bySeason].sort()) {
  for (const r of pick(s.strong, 20)) out.push(JSON.stringify({ ...r, stratum: "strong", stratumSize: s.strong.length }));
  for (const r of pick(s.weak, 15)) out.push(JSON.stringify({ ...r, stratum: "weak", stratumSize: s.weak.length }));
  otherPool.push(...s.other);
  console.log(season, "strong", s.strong.length, "weak", s.weak.length, "other", s.other.length);
}
for (const r of pick(otherPool, 150)) out.push(JSON.stringify({ ...r, stratum: "other", stratumSize: otherPool.length }));

const dir = path.join(root, "data/fielding-gold");
mkdirSync(dir, { recursive: true });
writeFileSync(path.join(dir, "sample-v1.jsonl"), out.join("\n") + "\n");
console.log("wrote", out.length, "balls");
