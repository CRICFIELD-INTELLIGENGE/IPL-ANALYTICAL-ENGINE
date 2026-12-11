// Imports the owner's role showcase (external/role-showcase) and the 172 manual scouting ratings (external/manual-scouting)
// → ipl-analytics/public/data/auction-showcase.json, for the site's player card, pool order and team ranks.
// The server reads the same two files for fits (src/services/auction-2027/showcase.ts); prices never use them.
// Every player in both files must join the official list on serial, name and set, or the import stops.
// Usage: node --import tsx scripts/auction-2027/import-showcase.ts
import fs from "node:fs";
import path from "node:path";
import { OWNER_FIT, resolutions, scouting, scoutToFit } from "../../src/services/auction-2027/showcase";

const API = path.resolve(import.meta.dirname, "..", "..");
const SRC = path.join(API, "data", "auction-2027", "external", "role-showcase", "CricField_282_Role_Showcase.json");
const OUT = path.join(API, "..", "ipl-analytics", "public", "data", "auction-showcase.json");

type View = "balanced" | "form" | "young_talent" | "stalwarts";
type Row = { role: string; filter_cohort: string; view: View; rank: number; auction_serial: number; role_status: string; ordering_score: number };
type P = Record<string, unknown> & { auction_serial: number; player: string; set_number: number; set_code: string; cohort: string; roles: Record<string, string>; showcase_score: number | null };
const f = JSON.parse(fs.readFileSync(SRC, "utf8")) as { metadata: { purpose: string; snapshot_cutoff: string; rules: string[]; counts: Record<string, unknown> }; players: P[]; role_rankings: Row[] };
const official = JSON.parse(fs.readFileSync(path.join(API, "data", "auction-2027", "official-list.json"), "utf8")) as { players: { listSrNo: number; displayName: string; setNo: number; setCode: string }[] };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const bySr = new Map(official.players.map((p) => [p.listSrNo, p]));
const errors: string[] = [];
for (const p of f.players) {
  const o = bySr.get(p.auction_serial);
  if (!o) errors.push(`#${p.auction_serial} ${p.player}: not on the official list`);
  else if (norm(o.displayName) !== norm(p.player) || o.setCode !== p.set_code || o.setNo !== p.set_number) errors.push(`#${p.auction_serial} ${p.player} (${p.set_code}): official says ${o.displayName} (${o.setCode})`);
}
if (f.players.length !== official.players.length || new Set(f.players.map((p) => p.auction_serial)).size !== official.players.length) errors.push(`expected ${official.players.length} unique players, got ${f.players.length}`);
if (new Set(f.players.map((p) => p.set_code)).size !== new Set(official.players.map((p) => p.setCode)).size) errors.push("set count differs from the official list");
// The site filters categories itself from the "All" rows; that is only valid if a category row never orders differently.
const all = new Map(f.role_rankings.filter((r) => r.filter_cohort === "All").map((r) => [`${r.role}|${r.view}|${r.auction_serial}`, r.ordering_score]));
for (const r of f.role_rankings) if (r.filter_cohort !== "All" && all.get(`${r.role}|${r.view}|${r.auction_serial}`) !== r.ordering_score) errors.push(`${r.role}/${r.view}/${r.filter_cohort} #${r.auction_serial}: category score differs from All`);
const SCOUT = path.join(API, "data", "auction-2027", "external", "manual-scouting", "CricField_172_Manual_Scouting_Ratings.json");
const sf = JSON.parse(fs.readFileSync(SCOUT, "utf8")) as { players: { auction_serial: number; player: string; set_code: string; group: string }[] };
for (const p of sf.players) {
  const o = bySr.get(p.auction_serial);
  if (!o || norm(o.displayName) !== norm(p.player) || o.setCode !== p.set_code) errors.push(`scouting #${p.auction_serial} ${p.player} (${p.set_code}): official says ${o?.displayName} (${o?.setCode})`);
}
if (new Set(sf.players.map((p) => p.auction_serial)).size !== sf.players.length) errors.push("scouting file repeats a player");
for (const r of resolutions().values()) {
  const o = bySr.get(r.auction_serial);
  if (!o || norm(o.displayName) !== norm(r.player) || o.setCode !== r.set_code) errors.push(`owner resolution #${r.auction_serial} ${r.player} (${r.set_code}): official says ${o?.displayName} (${o?.setCode})`);
}
if (errors.length) { console.error(errors.slice(0, 20).join("\n")); process.exit(1); }
const group = new Map(sf.players.map((p) => [p.auction_serial, p.group]));

const KEEP = ["auction_serial", "set_number", "set_code", "player", "country", "origin", "capped_status", "cohort", "age", "official_role", "registry_primary", "registry_alternative", "bowling_style",
  "roles", "registry_source_status", "registry_source_type", "matrix_evidence", "recent_matches", "recent_runs", "recent_bat_innings", "recent_strike_rate", "recent_wickets", "recent_bowl_innings", "recent_economy",
  "ipl_caps", "t20i_caps", "form_score", "form_basis", "experience_index", "development_index", "development_pathway", "cross_format_context_index", "showcase_score", "score_status", "production_gate",
  "bat_signal", "bowl_signal", "source_urls", "scouting_context", "published_evidence", "supplementary_evidence", "evidence_patch", "display_rank", "form_rank", "young_talent_rank", "stalwarts_rank"];
const players = f.players.map((p) => {
  const s = scouting().get(p.auction_serial);
  // On the showcase scale too (inverse of OWNER_FIT), so team ranks can fall back to it like a showcase score.
  const sc = s && { ...s, group: group.get(p.auction_serial), fit: +scoutToFit(s.best).toFixed(1), showcaseScale: +((scoutToFit(s.best) - OWNER_FIT.a) / OWNER_FIT.b).toFixed(1) };
  return { ...Object.fromEntries(KEEP.map((k) => [k, p[k] ?? null])), scouting: sc ?? null };
});
const rankings = f.role_rankings.filter((r) => r.filter_cohort === "All").map((r) => ({ role: r.role, view: r.view, rank: r.rank, sr: r.auction_serial, status: r.role_status, score: r.ordering_score }));
fs.writeFileSync(OUT, JSON.stringify({ source: "external/role-showcase/CricField_282_Role_Showcase.json", purpose: f.metadata.purpose, cutoff: f.metadata.snapshot_cutoff, rules: f.metadata.rules, players, rankings }) + "\n");
console.log(`ok: ${players.length} players, ${players.filter((p) => p.scouting).length} with manual scouting, ${new Set(players.map((p) => p.set_code)).size} sets, ${rankings.length} role rows, ${players.filter((p) => p.showcase_score == null).length} unassessed`);
