// IPL 2027 auction registry + Recent Form Engine — build step.
//
//   node --import tsx scripts/auction-2027/build-registry.ts [--cutoff YYYY-MM-DD]
//
// Inputs (all read-only):
//   data/auction-2027/official-list.json          the parsed BCCI list (parse_official_pdf.py)
//   data/auction-2027/identity-decisions.json     reviewer decisions for ambiguous / unmatched names
//   lib/cricket-data/global/warehouse/global.db    Cricsheet T20 + T20I warehouse (refreshed by `pnpm --filter scripts global:sync`)
//   data/pressure/pressure-reliability.json        Pressure Reliability snapshot
//   data/retention/official-2027.json + ledger     retained / traded players (must never be in the pool)
// Output: data/auction-2027/registry.json, versioned by a hash of its content.
//
// Identity is exact-name only and needs independent corroboration (DOB, IPL 2026 franchise,
// T20I country, state association, IPL appearance count). A name with no corroboration, or
// more than one corroborated candidate, goes to the review list — it is never guessed.
// Recent form counts only matches dated on or before the cutoff.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { computePressureReliability, type Snapshot as PressureSnapshot } from "../../src/services/pressure/engine";
import { buildOfficialRoom, officialRelease } from "../../src/services/retention/official";
import { readLedger } from "../../src/services/retention/ledger";
import { TEAMS } from "../../src/services/intelligence/schema";
import { getSnapshot, getSnapshotPlayer } from "../../src/services/intelligence/service";
import { bestSide, incrementalValue, type SquadCandidate } from "../../src/services/intelligence/squad-optimizer";

const API = path.resolve(import.meta.dirname, "..", "..");
const ROOT = path.resolve(API, "..", "..");
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const cutoff = arg("--cutoff") ?? new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(cutoff)) throw new Error(`bad --cutoff ${cutoff}`);
const dbPath = process.env.CRICFIELD_SCOUT_DB_PATH ?? path.join(ROOT, "lib", "cricket-data", "global", "warehouse", "global.db");

const readJson = <T>(p: string): T => JSON.parse(fs.readFileSync(p, "utf8")) as T;
type OfficialRow = { listSrNo: number; setNo: number; setCode: string; displayName: string; firstName: string; surname: string; country: string; stateAssociation: string | null; dob: string | null; age: number | null; specialism: string; battingHand: string | null; bowlingStyle: string | null; testCaps: number | null; odiCaps: number | null; t20Caps: number | null; iplCaps: number | null; team2026: string | null; ipl2026Matches: number | null; cappedStatus: string; reservePriceLakh: number; page: number };
const official = readJson<{ source: Record<string, string>; count: number; players: OfficialRow[] }>(path.join(API, "data", "auction-2027", "official-list.json"));
type Decision = { listSrNo: number; name: string; cricsheetId: string | null; reason: string; decidedBy: string; decidedAt: string };
const decisions = readJson<{ decisions: Decision[] }>(path.join(API, "data", "auction-2027", "identity-decisions.json")).decisions;
const assoc = readJson<{ associations: Record<string, string[]>; iplTeams2025: Record<string, string> }>(path.join(ROOT, "lib", "cricket-data", "global", "manifests", "state-associations.json"));

export const normName = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const T20I_NAME: Record<string, string> = { USA: "United States of America" };

const db = new DatabaseSync(dbPath, { readOnly: true });
db.exec("PRAGMA query_only = ON");
const all = <T>(sql: string, ...a: (string | number)[]) => db.prepare(sql).all(...a) as T[];
const one = <T>(sql: string, ...a: (string | number)[]) => db.prepare(sql).get(...a) as T | undefined;

// ── Identity ───────────────────────────────────────────────────────────────
// Candidate sources. "exact" sources are a full-name equality against a name already tied to
// the register id; "initials" is Cricsheet's own initials-plus-surname convention ("SO Hetmyer")
// and needs stronger corroboration. Nothing here is a similarity score.
type Source = "register_name" | "intelligence_snapshot" | "cricbuzz_profile" | "initials_surname";
const candidatesByName = new Map<string, Map<number, Set<Source>>>();
const addCandidate = (name: string, key: number, source: Source) => {
  const k = normName(name);
  const m = candidatesByName.get(k) ?? candidatesByName.set(k, new Map()).get(k)!;
  (m.get(key) ?? m.set(key, new Set()).get(key)!).add(source);
};
for (const r of all<{ player_key: number; name: string }>("SELECT player_key, name FROM player_names")) addCandidate(r.name, r.player_key, "register_name");
// Cricbuzz profiles were linked to register ids by source id (exact), so their full name is a safe key.
for (const r of all<{ player_key: number; evidence: string }>("SELECT DISTINCT player_key, evidence FROM player_attributes WHERE link_method = 'registry_source_id'")) {
  const n = (JSON.parse(r.evidence) as { profile_name?: string }).profile_name;
  if (n) addCandidate(n, r.player_key, "cricbuzz_profile");
}
const keyOfCricsheet = (id: string) => one<{ player_key: number }>("SELECT player_key FROM players WHERE cricsheet_id = ?", id)?.player_key ?? null;
// The IPL intelligence snapshot names come from squad lists joined to Cricsheet ids exactly (services/intelligence/identity.ts).
{
  const pointer = readJson<{ version: string }>(path.join(API, "data", "intelligence", "current.json")).version;
  const snap = readJson<{ players: { id: string; name: string }[] }>(path.join(API, "data", "intelligence", pointer, "snapshot.json"));
  for (const p of snap.players) if (p.id.startsWith("cs:")) { const k = keyOfCricsheet(p.id.slice(3)); if (k != null) addCandidate(p.name, k, "intelligence_snapshot"); }
}
const registerBySurname = new Map<string, { key: number; initials: string }[]>();
for (const r of all<{ player_key: number; name: string }>("SELECT player_key, name FROM players WHERE name IS NOT NULL")) {
  const m = /^([A-Z]{1,4}) (.+)$/.exec(r.name); // "SO Hetmyer", "MG Bracewell", "M de Villiers"
  if (!m) continue;
  const sur = normName(m[2]);
  (registerBySurname.get(sur) ?? registerBySurname.set(sur, []).get(sur)!).push({ key: r.player_key, initials: m[1] });
}
function candidatesFor(r: OfficialRow): Map<number, Set<Source>> {
  const out = new Map<number, Set<Source>>();
  for (const [k, s] of candidatesByName.get(normName(r.displayName)) ?? []) out.set(k, new Set(s));
  const first = normName(r.firstName)[0];
  for (const c of registerBySurname.get(normName(r.surname)) ?? []) {
    if (first && c.initials[0].toLowerCase() === first) (out.get(c.key) ?? out.set(c.key, new Set()).get(c.key)!).add("initials_surname");
  }
  return out;
}
const playerRow = (key: number) => one<{ cricsheet_id: string; unique_name: string; name: string }>("SELECT cricsheet_id, unique_name, name FROM players WHERE player_key = ?", key)!;

// supports: true = agrees with the list, false = contradicts it, null = recorded but neutral.
type Evidence = { kind: string; detail: string; supports: boolean | null };
function evidenceFor(key: number, r: OfficialRow): Evidence[] {
  const ev: Evidence[] = [];
  // Dates of birth in global.db were copied from the 2026 list by name, so they are not independent evidence and are not used.
  const nat = all<{ value: string; source: string }>("SELECT value, source FROM player_attributes WHERE player_key = ? AND attribute = 'nationality' AND link_method = 'registry_source_id'", key);
  for (const n of nat) ev.push({ kind: "profile_country", supports: n.value === (T20I_NAME[r.country] ?? r.country) || n.value === r.country, detail: `Cricbuzz profile country ${n.value} vs list ${r.country}` });
  if (r.team2026 && (r.ipl2026Matches ?? 0) > 0) {
    const teamName = assoc.iplTeams2025[r.team2026];
    const n = one<{ n: number }>(`SELECT COUNT(*) n FROM match_players mp JOIN matches m USING (match_id) JOIN competitions c USING (competition_id) JOIN teams t ON t.team_id = mp.team_id
      WHERE mp.player_key = ? AND c.code = 'ipl' AND m.season_label = '2026' AND t.name = ?`, key, teamName ?? "")!.n;
    ev.push({ kind: "ipl_2026_team", supports: n > 0, detail: `${n} IPL 2026 appearances for ${teamName} (list: ${r.ipl2026Matches})` });
  }
  const country = T20I_NAME[r.country] ?? r.country;
  const t20i = one<{ n: number }>(`SELECT COUNT(*) n FROM match_players mp JOIN matches m USING (match_id) JOIN competitions c USING (competition_id) JOIN teams t ON t.team_id = mp.team_id
    WHERE mp.player_key = ? AND c.code = 't20i' AND t.name = ?`, key, country)!.n;
  if (t20i > 0) ev.push({ kind: "t20i_country", supports: true, detail: `${t20i} T20Is for ${country}` });
  // The list prints T20I caps; Cricsheet's count can trail by a match or two (abandoned games, late uploads).
  if ((r.t20Caps ?? 0) > 0 && t20i > 0) ev.push({ kind: "t20i_caps", supports: Math.abs(t20i - r.t20Caps!) <= 2 ? true : null, detail: `${t20i} T20Is in Cricsheet vs ${r.t20Caps} T20I caps on the list` });
  const otherT20i = all<{ name: string }>(`SELECT DISTINCT t.name FROM match_players mp JOIN matches m USING (match_id) JOIN competitions c USING (competition_id) JOIN teams t ON t.team_id = mp.team_id
    WHERE mp.player_key = ? AND c.code = 't20i' AND t.name <> ?`, key, country);
  // Players do switch countries (Wiese: South Africa then Namibia), so only T20Is solely for another country contradict.
  if (otherT20i.length) ev.push({ kind: "t20i_country", supports: t20i > 0 ? null : false, detail: `T20Is for ${otherT20i.map((x) => x.name).join(", ")}, list says ${r.country}` });
  const smat = all<{ name: string }>(`SELECT DISTINCT t.name FROM match_players mp JOIN matches m USING (match_id) JOIN competitions c USING (competition_id) JOIN teams t ON t.team_id = mp.team_id
    WHERE mp.player_key = ? AND c.code = 'smat'`, key).map((x) => x.name);
  if (r.stateAssociation && smat.length) {
    const want = assoc.associations[r.stateAssociation] ?? [];
    // Indian domestic players change states, so a different state is neutral, not a contradiction.
    ev.push({ kind: "state_association", supports: smat.some((s) => want.includes(s)) ? true : null, detail: `SMAT for ${smat.join(", ")}; list association ${r.stateAssociation} → ${want.join("/") || "unmapped"}` });
  }
  if ((r.iplCaps ?? 0) > 0) {
    const n = one<{ n: number }>("SELECT COALESCE(SUM(a.matches),0) n FROM agg_appearances a JOIN competitions c USING (competition_id) WHERE a.player_key = ? AND c.code = 'ipl'", key)!.n;
    ev.push({ kind: "ipl_caps", supports: Math.abs(n - (r.iplCaps ?? 0)) <= 2, detail: `${n} IPL appearances in Cricsheet vs ${r.iplCaps} IPL caps on the list` });
  }
  return ev;
}

type Identity = {
  status: "matched" | "review" | "ambiguous" | "unmatched";
  method: string;
  cricsheetId: string | null; canonicalId: string | null; registerName: string | null;
  evidence: Evidence[];
  candidates: { cricsheetId: string; registerName: string; sources: Source[]; supports: number; conflicts: number }[];
  note: string;
};
const SUPPORTS_NEEDED = (s: Set<Source>) => (s.has("initials_surname") && s.size === 1 ? 2 : 1);
function resolve(r: OfficialRow): { identity: Identity; key: number | null } {
  const manual = decisions.find((d) => d.listSrNo === r.listSrNo);
  if (manual && normName(manual.name) !== normName(r.displayName)) throw new Error(`identity decision ${manual.listSrNo} names ${manual.name}, list says ${r.displayName}`);
  if (manual) {
    const key = manual.cricsheetId ? keyOfCricsheet(manual.cricsheetId) : null;
    if (manual.cricsheetId && key == null) throw new Error(`identity decision ${manual.listSrNo}: ${manual.cricsheetId} not in global.db`);
    const p = key != null ? playerRow(key) : null;
    return { key, identity: { status: key != null ? "matched" : "unmatched", method: `reviewed: ${manual.decidedBy} ${manual.decidedAt}`, cricsheetId: p?.cricsheet_id ?? null, canonicalId: p ? `cs:${p.cricsheet_id}` : null, registerName: p?.unique_name ?? null, evidence: key != null ? evidenceFor(key, r) : [], candidates: [], note: manual.reason } };
  }
  const cands = [...candidatesFor(r)].map(([key, sources]) => {
    const ev = evidenceFor(key, r), p = playerRow(key);
    return { key, ev, p, sources, supports: ev.filter((e) => e.supports === true).length, conflicts: ev.filter((e) => e.supports === false).length };
  });
  const exactCands = cands.filter((c) => !(c.sources.size === 1 && c.sources.has("initials_surname")));
  const summary = cands.map((c) => ({ cricsheetId: c.p.cricsheet_id, registerName: c.p.unique_name, sources: [...c.sources], supports: c.supports, conflicts: c.conflicts }));
  const base = { cricsheetId: null, canonicalId: null, registerName: null, evidence: [] as Evidence[], candidates: summary };
  if (!cands.length) return { key: null, identity: { ...base, status: "unmatched", method: "exact_name+initials", note: "No warehouse player has this name or its initials-plus-surname form: no T20 record on Cricsheet." } };
  // Accept a candidate only with enough independent corroboration and nothing contradicting it.
  const ok = cands.filter((c) => c.conflicts === 0 && c.supports >= SUPPORTS_NEEDED(c.sources));
  const sourcesLabel = (c: (typeof cands)[number]) => [...c.sources].join("+");
  if (ok.length === 1) {
    const c = ok[0];
    // An exact-name candidate that also passes would have to be the same player; anything else is ambiguity.
    return { key: c.key, identity: { status: "matched", method: `${sourcesLabel(c)}+corroboration${cands.length > 1 ? " (others rejected)" : ""}`, cricsheetId: c.p.cricsheet_id, canonicalId: `cs:${c.p.cricsheet_id}`, registerName: c.p.unique_name, evidence: c.ev, candidates: summary, note: `${c.supports} independent field(s) agree with the official list, none contradict it.` } };
  }
  if (ok.length > 1) return { key: null, identity: { ...base, status: "ambiguous", method: "exact_name+initials", note: `${ok.length} warehouse players fit this entry with corroboration. Needs a reviewer decision.` } };
  const shown = exactCands.length === 1 ? exactCands[0] : cands.length === 1 ? cands[0] : null;
  return { key: null, identity: { ...base, status: "review", method: "exact_name+initials", evidence: shown?.ev ?? [],
    note: cands.some((c) => c.conflicts) ? "A candidate's record contradicts the official list (country or IPL team). Not linked."
      : exactCands.length ? "Name matches, but no independent field corroborates it. Not linked until reviewed."
      : "Only an initials-plus-surname candidate exists and it lacks two independent corroborations. Not linked until reviewed." } };
}

// ── Recent form ────────────────────────────────────────────────────────────
type Appearance = { id: number; date: string; comp: string; compName: string; season: string; team: string; opponent: string; venue: string | null; outcome: string };
type Bat = { runs: number; balls: number; fours: number; sixes: number; out: number };
type Bowl = { balls: number; runs: number; wkts: number };
const BOWLER_KINDS = "('bowled','caught','caught and bowled','lbw','stumped','hit wicket')";
function formFor(key: number) {
  const apps = all<Appearance>(`SELECT m.match_id id, m.start_date date, c.code comp, c.name compName, m.season_label season, t.name team, o.name opponent, v.name venue,
      CASE WHEN m.winner_id = mp.team_id THEN 'won' WHEN m.winner_id IS NOT NULL THEN 'lost' WHEN m.result = 'tie' THEN 'tied' ELSE 'no result' END outcome
    FROM match_players mp JOIN matches m ON m.match_id = mp.match_id JOIN competitions c ON c.competition_id = m.competition_id LEFT JOIN venues v ON v.venue_id = m.venue_id
    JOIN teams t ON t.team_id = mp.team_id JOIN teams o ON o.team_id = CASE WHEN m.team1_id = mp.team_id THEN m.team2_id ELSE m.team1_id END
    WHERE mp.player_key = ? AND m.start_date <= ? AND c.gender = 'male' ORDER BY m.start_date DESC, m.match_id DESC`, key, cutoff);
  const bat = new Map<number, Bat>(), bowl = new Map<number, Bowl>(), catches = new Map<number, number>(), stumpings = new Map<number, number>();
  const regular = "JOIN innings i ON i.match_id = d.match_id AND i.innings_no = d.innings_no AND i.super_over = 0";
  for (const r of all<Bat & { m: number }>(`SELECT d.match_id m, SUM(d.runs_batter) runs, SUM(CASE WHEN d.wides = 0 THEN 1 ELSE 0 END) balls,
      SUM(CASE WHEN d.runs_batter = 4 AND d.non_boundary = 0 THEN 1 ELSE 0 END) fours, SUM(CASE WHEN d.runs_batter = 6 AND d.non_boundary = 0 THEN 1 ELSE 0 END) sixes, 0 out
      FROM deliveries d ${regular} WHERE d.batter = ? GROUP BY d.match_id`, key)) bat.set(r.m, r);
  for (const r of all<{ m: number; n: number }>(`SELECT w.match_id m, COUNT(*) n FROM wickets w JOIN innings i ON i.match_id = w.match_id AND i.innings_no = w.innings_no AND i.super_over = 0
      WHERE w.player_out = ? AND w.kind NOT IN ('retired hurt','retired not out') GROUP BY w.match_id`, key)) {
    const b = bat.get(r.m) ?? { runs: 0, balls: 0, fours: 0, sixes: 0, out: 0 };
    b.out = r.n; bat.set(r.m, b);
  }
  for (const r of all<Bowl & { m: number }>(`SELECT d.match_id m, SUM(CASE WHEN d.wides = 0 AND d.noballs = 0 THEN 1 ELSE 0 END) balls, SUM(d.runs_batter + d.wides + d.noballs) runs, 0 wkts
      FROM deliveries d ${regular} WHERE d.bowler = ? GROUP BY d.match_id`, key)) bowl.set(r.m, r);
  for (const r of all<{ m: number; n: number }>(`SELECT d.match_id m, COUNT(*) n FROM deliveries d ${regular}
      JOIN wickets w ON w.match_id = d.match_id AND w.innings_no = d.innings_no AND w.over_no = d.over_no AND w.seq = d.seq
      WHERE d.bowler = ? AND w.kind IN ${BOWLER_KINDS} GROUP BY d.match_id`, key)) { const b = bowl.get(r.m); if (b) b.wkts = r.n; }
  for (const r of all<{ m: number; kind: string; n: number }>(`SELECT f.match_id m, w.kind, COUNT(*) n FROM wicket_fielders f
      JOIN wickets w ON w.match_id = f.match_id AND w.innings_no = f.innings_no AND w.over_no = f.over_no AND w.seq = f.seq AND w.n = f.n
      JOIN innings i ON i.match_id = f.match_id AND i.innings_no = f.innings_no AND i.super_over = 0
      WHERE f.player_key = ? AND f.substitute = 0 AND w.kind IN ('caught','stumped') GROUP BY f.match_id, w.kind`, key)) (r.kind === "stumped" ? stumpings : catches).set(r.m, r.n);
  // Caught-and-bowled has no separate fielder entry: the bowler took the catch.
  for (const r of all<{ m: number; n: number }>(`SELECT d.match_id m, COUNT(*) n FROM deliveries d ${regular}
      JOIN wickets w ON w.match_id = d.match_id AND w.innings_no = d.innings_no AND w.over_no = d.over_no AND w.seq = d.seq
      WHERE d.bowler = ? AND w.kind = 'caught and bowled' GROUP BY d.match_id`, key)) catches.set(r.m, (catches.get(r.m) ?? 0) + r.n);

  const daysBefore = (d: string) => (Date.parse(cutoff) - Date.parse(d)) / 86_400_000;
  const summarise = (list: Appearance[]) => {
    const b = { innings: 0, runs: 0, balls: 0, outs: 0, fours: 0, sixes: 0, fifties: 0 }, w = { innings: 0, balls: 0, runs: 0, wickets: 0 };
    let ct = 0, st = 0;
    for (const a of list) {
      const x = bat.get(a.id); if (x && (x.balls > 0 || x.out > 0)) { b.innings++; b.runs += x.runs; b.balls += x.balls; b.outs += x.out; b.fours += x.fours; b.sixes += x.sixes; if (x.runs >= 50) b.fifties++; }
      const y = bowl.get(a.id); if (y && y.balls + y.runs > 0) { w.innings++; w.balls += y.balls; w.runs += y.runs; w.wickets += y.wkts; }
      ct += catches.get(a.id) ?? 0; st += stumpings.get(a.id) ?? 0;
    }
    const r2 = (v: number) => Math.round(v * 100) / 100;
    return {
      matches: list.length, from: list.at(-1)?.date ?? null, to: list[0]?.date ?? null, competitions: [...new Set(list.map((a) => a.comp))],
      batting: { ...b, strikeRate: b.balls ? r2((100 * b.runs) / b.balls) : null, average: b.outs ? r2(b.runs / b.outs) : null },
      bowling: { ...w, economy: w.balls ? r2((6 * w.runs) / w.balls) : null, average: w.wickets ? r2(w.runs / w.wickets) : null, strikeRate: w.wickets ? r2(w.balls / w.wickets) : null },
      fielding: { catches: ct, stumpings: st },
    };
  };
  const within = (days: number) => apps.filter((a) => daysBefore(a.date) <= days);
  const last = apps[0] ?? null;
  return {
    totalMatches: apps.length,
    lastMatch: last ? { date: last.date, competition: last.compName, team: last.team, opponent: last.opponent } : null,
    windows: { last5: summarise(apps.slice(0, 5)), last10: summarise(apps.slice(0, 10)), last20: summarise(apps.slice(0, 20)), days30: summarise(within(30)), days90: summarise(within(90)), days180: summarise(within(180)), season1: summarise(within(365)), season3: summarise(within(1095)), career: summarise(apps) },
    log: apps.slice(0, 10).map((a) => {
      const x = bat.get(a.id), y = bowl.get(a.id);
      return { matchId: a.id, date: a.date, competition: a.comp, season: a.season, team: a.team, opponent: a.opponent, venue: a.venue, outcome: a.outcome,
        batting: x && (x.balls > 0 || x.out > 0) ? { runs: x.runs, balls: x.balls, out: x.out > 0 } : null,
        bowling: y && y.balls + y.runs > 0 ? { balls: y.balls, runs: y.runs, wickets: y.wkts } : null,
        catches: catches.get(a.id) ?? 0, stumpings: stumpings.get(a.id) ?? 0 };
    }),
  };
}

// ── Role DNA: the jobs a player actually does, and how well, by phase ───────
// Window: the 36 months to the cutoff, men's T20 in the warehouse, super overs excluded.
// Phases are overs 1-6 / 7-15 / 16-20 (over_no is 0-based). Batting position is the order in which
// a batter first appears at the crease in that innings (openers are both 1).
const ROLE_FROM = new Date(Date.parse(cutoff) - 1095 * 86_400_000).toISOString().slice(0, 10);
const PHASE_SQL = "CASE WHEN d.over_no < 6 THEN 0 WHEN d.over_no < 15 THEN 1 ELSE 2 END";
const inWindow = "JOIN matches m ON m.match_id = d.match_id JOIN innings i ON i.match_id = d.match_id AND i.innings_no = d.innings_no AND i.super_over = 0 WHERE m.gender = 'male' AND m.start_date BETWEEN ? AND ?";
const leagueBat = all<{ ph: number; runs: number; balls: number }>(`SELECT ${PHASE_SQL} ph, SUM(d.runs_batter) runs, SUM(CASE WHEN d.wides = 0 THEN 1 ELSE 0 END) balls FROM deliveries d ${inWindow} GROUP BY ph`, ROLE_FROM, cutoff);
const leagueBowl = all<{ ph: number; runs: number; balls: number }>(`SELECT ${PHASE_SQL} ph, SUM(d.runs_batter + d.wides + d.noballs) runs, SUM(CASE WHEN d.wides = 0 AND d.noballs = 0 THEN 1 ELSE 0 END) balls FROM deliveries d ${inWindow} GROUP BY ph`, ROLE_FROM, cutoff);
const r1 = (v: number) => Math.round(v * 10) / 10;
const league = {
  battingStrikeRate: [0, 1, 2].map((ph) => { const x = leagueBat.find((r) => r.ph === ph)!; return r1((100 * x.runs) / x.balls); }),
  bowlingEconomy: [0, 1, 2].map((ph) => { const x = leagueBowl.find((r) => r.ph === ph)!; return r1((6 * x.runs) / x.balls); }),
};
const PHASE_NAMES = ["Overs 1-6", "Overs 7-15", "Overs 16-20"] as const;
const BAT_JOBS = ["Top order", "Middle order", "Finisher"] as const; // positions 1-3, 4-5, 6-8
const BOWL_JOBS = ["New ball", "Middle overs", "Death"] as const;
function roleFor(key: number) {
  const bat = all<{ ph: number; runs: number; balls: number }>(`SELECT ${PHASE_SQL} ph, SUM(d.runs_batter) runs, SUM(CASE WHEN d.wides = 0 THEN 1 ELSE 0 END) balls FROM deliveries d ${inWindow} AND d.batter = ? GROUP BY ph`, ROLE_FROM, cutoff, key);
  const outs = all<{ ph: number; n: number }>(`SELECT CASE WHEN w.over_no < 6 THEN 0 WHEN w.over_no < 15 THEN 1 ELSE 2 END ph, COUNT(*) n FROM wickets w JOIN matches m ON m.match_id = w.match_id
      JOIN innings i ON i.match_id = w.match_id AND i.innings_no = w.innings_no AND i.super_over = 0
      WHERE w.player_out = ? AND w.kind NOT IN ('retired hurt','retired not out') AND m.gender = 'male' AND m.start_date BETWEEN ? AND ? GROUP BY ph`, key, ROLE_FROM, cutoff);
  const bowl = all<{ ph: number; runs: number; balls: number }>(`SELECT ${PHASE_SQL} ph, SUM(d.runs_batter + d.wides + d.noballs) runs, SUM(CASE WHEN d.wides = 0 AND d.noballs = 0 THEN 1 ELSE 0 END) balls FROM deliveries d ${inWindow} AND d.bowler = ? GROUP BY ph`, ROLE_FROM, cutoff, key);
  const wkts = all<{ ph: number; n: number }>(`SELECT ${PHASE_SQL} ph, COUNT(*) n FROM deliveries d JOIN wickets w ON w.match_id = d.match_id AND w.innings_no = d.innings_no AND w.over_no = d.over_no AND w.seq = d.seq
      ${inWindow} AND d.bowler = ? AND w.kind IN ${BOWLER_KINDS} GROUP BY ph`, ROLE_FROM, cutoff, key);
  const positions = all<{ pos: number; date: string }>(`WITH mine AS (SELECT DISTINCT d.match_id, d.innings_no FROM deliveries d ${inWindow} AND (d.batter = ? OR d.non_striker = ?)),
      firsts AS (SELECT d.match_id, d.innings_no, d.batter p, MIN(d.over_no * 1000 + d.seq) f FROM deliveries d JOIN mine USING (match_id, innings_no) GROUP BY 1, 2, 3
        UNION ALL SELECT d.match_id, d.innings_no, d.non_striker p, MIN(d.over_no * 1000 + d.seq) f FROM deliveries d JOIN mine USING (match_id, innings_no) GROUP BY 1, 2, 3),
      f2 AS (SELECT match_id, innings_no, p, MIN(f) f FROM firsts GROUP BY 1, 2, 3)
    SELECT 1 + (SELECT COUNT(*) FROM f2 b WHERE b.match_id = a.match_id AND b.innings_no = a.innings_no AND b.f < a.f) pos, (SELECT start_date FROM matches m WHERE m.match_id = a.match_id) date FROM f2 a WHERE a.p = ?`, ROLE_FROM, cutoff, key, key, key);
  const at = <T extends { ph: number }>(rows: T[], ph: number) => rows.find((r) => r.ph === ph);
  const phases = [0, 1, 2].map((ph) => {
    const b = at(bat, ph), o = at(outs, ph)?.n ?? 0, w = at(bowl, ph), k = at(wkts, ph)?.n ?? 0;
    return {
      phase: PHASE_NAMES[ph],
      batting: b && b.balls ? { balls: b.balls, runs: b.runs, outs: o, strikeRate: r1((100 * b.runs) / b.balls), leagueStrikeRate: league.battingStrikeRate[ph] } : null,
      bowling: w && w.balls ? { balls: w.balls, runs: w.runs, wickets: k, economy: r1((6 * w.runs) / w.balls), leagueEconomy: league.bowlingEconomy[ph] } : null,
    };
  });
  const innings = positions.length;
  const posBucket = [positions.filter((p) => p.pos <= 3).length, positions.filter((p) => p.pos >= 4 && p.pos <= 5).length, positions.filter((p) => p.pos >= 6 && p.pos <= 8).length];
  const bowlBalls = phases.map((p) => p.bowling?.balls ?? 0), totalBowl = bowlBalls.reduce((a, b) => a + b, 0);
  // Main job: at least 40% of innings (≥3) or 35% of balls bowled; also: at least 20% / 15%. Needs ≥5 innings or ≥60 balls.
  const main: string[] = [], also: string[] = [];
  if (innings >= 5) posBucket.forEach((n, i) => { const s = n / innings; if (s >= 0.4 && n >= 3) main.push(BAT_JOBS[i]); else if (s >= 0.2 && n >= 2) also.push(BAT_JOBS[i]); });
  if (totalBowl >= 60) bowlBalls.forEach((n, i) => { const s = n / totalBowl; if (s >= 0.35) main.push(BOWL_JOBS[i]); else if (s >= 0.15) also.push(BOWL_JOBS[i]); });
  // Role evolution: the same buckets over his last 10 innings, so a recent move (opener to No. 5) is visible.
  const last = [...positions].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10);
  const recent = { innings: last.length, top: last.filter((p) => p.pos <= 3).length, middle: last.filter((p) => p.pos >= 4 && p.pos <= 5).length, finisher: last.filter((p) => p.pos >= 6 && p.pos <= 8).length, from: last.at(-1)?.date ?? null };
  return { window: { from: ROLE_FROM, to: cutoff }, jobs: { main, also }, battingPositions: { innings, top: posBucket[0], middle: posBucket[1], finisher: posBucket[2], recent }, phases };
}

// ── Franchise fit against the real 2027 retained squads ─────────────────────
// Same squad optimizer as the intelligence snapshot (best XII, runs above replacement per match),
// but each team's squad is its 2027 post-retention core, not its 2026 squad. A player with no
// rating in the snapshot (no IPL record) is not scored.
const intel = getSnapshot();
if (!intel) throw new Error("intelligence snapshot missing: team fit needs it");
const squads2027 = Object.fromEntries(TEAMS.map((team) => {
  const room = buildOfficialRoom(team, officialRelease, readLedger().entries, null);
  const kept = room.players.filter((p) => p.decision === "retained" || p.decision === "traded_in");
  const cands = kept.map((p) => (p.canonicalId ? getSnapshotPlayer(p.canonicalId)?.candidate : undefined)).filter((c): c is SquadCandidate => !!c);
  const side = bestSide(cands);
  return [team, { squad: cands, unrated: kept.length - cands.length, retained: kept.length, slots: room.summary.slots, overseasSlots: Math.max(0, 8 - (room.summary.overseas ?? 0)), strength: side.strength, gaps: side.gaps }];
})) as Record<string, { squad: SquadCandidate[]; unrated: number; retained: number; slots: number; overseasSlots: number; strength: number; gaps: string[] }>;
function fitFor(canonicalId: string | null, overseas: boolean) {
  const sp = canonicalId ? getSnapshotPlayer(canonicalId) : null;
  if (!sp) return null;
  const teams = TEAMS.map((team) => {
    const s = squads2027[team];
    const blocked = overseas && s.overseasSlots <= 0;
    const v = incrementalValue(s.squad, sp.candidate);
    return { team, runsPerMatch: blocked ? 0 : v.increment, rawRunsPerMatch: v.increment, entersBestSide: !blocked && v.entersBestSide, replaces: blocked ? [] : v.replaces, gapsClosed: blocked ? [] : v.gapsClosed, overseasBlocked: blocked };
  }).sort((a, b) => b.runsPerMatch - a.runsPerMatch);
  return { model: intel!.version, rar: sp.candidate.rar, soldLikelihood: sp.soldLikelihood, teams };
}

// ── Pressure Reliability (only where the published sample gates pass) ───────
const pressure = readJson<PressureSnapshot>(path.join(API, "data", "pressure", "pressure-reliability.json"));
const PRI_GATE = { minBalls: 120, minMatches: 10 }; // same defaults as /api/ipl/pressure-reliability
const nameCount = new Map<string, number>();
for (const n of pressure.data.players as string[]) nameCount.set(n, (nameCount.get(n) ?? 0) + 1);
const pri = Object.fromEntries((["batting", "bowling"] as const).map((role) => {
  const r = computePressureReliability(pressure, { comps: pressure.competitions.map((c) => c.code), role, definition: "rules", minBalls: 1, minMatches: 1, lens: "all", limit: 1_000_000 });
  return [role, { scope: r.scope.replace("≥1 pressure balls, ≥1 matches", `≥${PRI_GATE.minBalls} pressure balls, ≥${PRI_GATE.minMatches} matches`), byName: new Map(r.players.map((p) => [p.player as string, p])) }];
})) as Record<"batting" | "bowling", { scope: string; byName: Map<string, ReturnType<typeof computePressureReliability>["players"][number]> }>;
function priFor(registerName: string) {
  if ((nameCount.get(registerName) ?? 0) > 1) return { status: "unavailable", reason: "Two players share this register name in the pressure snapshot; not attributed." };
  const out: Record<string, unknown> = {};
  for (const role of ["batting", "bowling"] as const) {
    const p = pri[role].byName.get(registerName);
    if (!p) { out[role] = { status: "no_sample", pressureBalls: 0 }; continue; }
    const ok = p.pressureBalls >= PRI_GATE.minBalls && p.pressureMatches >= PRI_GATE.minMatches;
    out[role] = ok
      ? { status: "qualified", adjustedPer100: p.adjustedPer100, interval90: p.interval90, pressureBalls: p.pressureBalls, pressureMatches: p.pressureMatches, rateLift: p.rateLift, competitions: p.competitions }
      : { status: "insufficient_sample", pressureBalls: p.pressureBalls, pressureMatches: p.pressureMatches };
  }
  return { status: "computed", ...out };
}

// ── Coverage gaps the warehouse cannot fill ─────────────────────────────────
const lastDate = Object.fromEntries(all<{ code: string; d: string }>("SELECT c.code, MAX(m.start_date) d FROM matches m JOIN competitions c USING (competition_id) GROUP BY c.code").map((r) => [r.code, r.d]));
function gapsFor(r: OfficialRow): string[] {
  const g: string[] = [];
  // shortcut: date check assumes the 2026-27 SMAT is the latest season; revisit after it ends.
  if (r.country === "India") g.push(lastDate.smat >= "2026-10-01"
    ? "Syed Mushtaq Ali Trophy 2025-26 is not on Cricsheet, so that season is missing."
    : `Syed Mushtaq Ali Trophy after the 2024-25 season is not in the warehouse (last match ${lastDate.smat}): Cricsheet has not published it and BCCI's scorecard API is disallowed by bcci.tv/robots.txt.`);
  if (r.country === "Afghanistan") g.push("Afghanistan T20Is are withheld from Cricsheet's archive, so they are missing here.");
  if (r.country === "USA") g.push("Minor League Cricket and other US domestic T20s are not ingested.");
  return g;
}

// ── Retained / traded players must not be in the official pool ──────────────
const ledger = readLedger().entries;
const retained = new Map<string, string>();
for (const team of TEAMS) for (const p of buildOfficialRoom(team, officialRelease, ledger, null).players)
  if (p.decision === "retained" || p.decision === "traded_in") retained.set(p.canonicalId ?? `name:${normName(p.name)}`, `${team} ${p.decision}`);

// ── Build ──────────────────────────────────────────────────────────────────
const players = official.players.map((r) => {
  const { identity, key } = resolve(r);
  const form = key != null ? formFor(key) : null;
  const retainedBy = (identity.canonicalId && retained.get(identity.canonicalId)) || retained.get(`name:${normName(r.displayName)}`) || null;
  const gaps = gapsFor(r);
  const lastAge = form?.lastMatch ? (Date.parse(cutoff) - Date.parse(form.lastMatch.date)) / 86_400_000 : null;
  const coverage = identity.status !== "matched" ? (identity.status === "unmatched" ? "unavailable" : "identity_review")
    : !form?.totalMatches ? "no_records"
    : lastAge! > 365 || gaps.length ? "partial" : "current";
  return {
    ...r,
    overseas: r.country !== "India",
    identity,
    retentionConflict: retainedBy,
    coverage: { status: coverage, ballByBall: true, scorecardOnlyMatches: 0, daysSinceLastMatch: lastAge == null ? null : Math.round(lastAge), gaps },
    form,
    role: key != null && form?.totalMatches ? roleFor(key) : null,
    fit: identity.status === "matched" ? fitFor(identity.canonicalId, r.country !== "India") : null,
    pressure: identity.registerName ? priFor(identity.registerName) : { status: "unavailable", reason: "Identity not linked to the warehouse." },
  };
});

const conflicts = players.filter((p) => p.retentionConflict);
if (conflicts.length) throw new Error(`retained/traded players found in the official pool: ${conflicts.map((p) => `${p.displayName} (${p.retentionConflict})`).join(", ")}`);
const dupIds = players.map((p) => p.identity.cricsheetId).filter(Boolean).filter((id, i, a) => a.indexOf(id) !== i);
if (dupIds.length) throw new Error(`two list entries resolved to the same warehouse player: ${dupIds.join(", ")}`);

const count = (f: (p: (typeof players)[number]) => boolean) => players.filter(f).length;
const body = {
  season: 2027,
  source: official.source,
  cutoff,
  warehouse: {
    name: "global.db (Cricsheet, ODC-BY 1.0)",
    lastIngest: one<{ d: string }>("SELECT MAX(finished_at) d FROM ingest_runs")!.d,
    latestMatchByCompetition: lastDate,
  },
  roleDna: { window: { from: ROLE_FROM, to: cutoff }, league, note: "Jobs from batting position and the phases bowled in the 36 months to the cutoff. League = all men's T20 in the warehouse, same window." },
  teams2027: Object.fromEntries(Object.entries(squads2027).map(([t, s]) => [t, { retained: s.retained, unrated: s.unrated, slots: s.slots, overseasSlots: s.overseasSlots, strength: s.strength, gaps: s.gaps }])),
  fitModel: { snapshot: intel.version, units: "runs per match added to the team's best XII", note: "Squad optimizer from the intelligence snapshot, run on each team's 2027 retained core. Measures fit, not wins: squad strength has not been shown to predict results." },
  pressure: { version: pressure.version, gate: PRI_GATE, scope: { batting: pri.batting.scope, bowling: pri.bowling.scope }, note: "Career-to-date pressure value since 2016 across the snapshot's competitions, not a recent-form window." },
  definitions: {
    windows: { last5: "Last 5 appearances", last10: "Last 10 appearances", last20: "Last 20 appearances", days30: "Matches in the 30 days to the cutoff", days90: "Matches in the 90 days to the cutoff", days180: "Matches in the 180 days to the cutoff", season1: "Matches in the 12 months to the cutoff (about one season)", season3: "Matches in the 36 months to the cutoff (about three seasons)", career: "Every men's T20 match in the warehouse up to the cutoff" },
    coverage: { current: "Linked, played within 12 months, no known source gap", partial: "Linked, but a known source gap applies or the last match is over 12 months old", no_records: "Linked, but no T20 match on or before the cutoff", identity_review: "Name found but not confirmed; no form shown", unavailable: "No matching warehouse record; no form shown" },
  },
  summary: {
    players: players.length,
    identity: { matched: count((p) => p.identity.status === "matched"), review: count((p) => p.identity.status === "review"), ambiguous: count((p) => p.identity.status === "ambiguous"), unmatched: count((p) => p.identity.status === "unmatched") },
    coverage: Object.fromEntries(["current", "partial", "no_records", "identity_review", "unavailable"].map((s) => [s, count((p) => p.coverage.status === s)])),
    pressureQualified: { batting: count((p) => (p.pressure as { batting?: { status: string } }).batting?.status === "qualified"), bowling: count((p) => (p.pressure as { bowling?: { status: string } }).bowling?.status === "qualified") },
  },
  players,
};
const version = `auction27.${crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 10)}`;
const out = path.join(API, "data", "auction-2027", "registry.json");
fs.writeFileSync(out, JSON.stringify({ version, builtAt: new Date().toISOString(), ...body }));
// Reviewer queue: every entry the build would not link, with its candidates and evidence.
const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(API, "data", "auction-2027", "identity-review.csv"), [
  "listSrNo,name,country,stateAssociation,dob,status,candidates,evidence,note",
  ...players.filter((p) => p.identity.status !== "matched").map((p) => [p.listSrNo, p.displayName, p.country, p.stateAssociation, p.dob, p.identity.status,
    p.identity.candidates.map((c) => `${c.registerName} [${c.cricsheetId}] +${c.supports}/-${c.conflicts}`).join("; "),
    p.identity.evidence.map((e) => `${e.supports === true ? "+" : e.supports === false ? "-" : "~"} ${e.detail}`).join("; "), p.identity.note].map(csv).join(",")),
].join("\n") + "\n");
// Compact copy for client-only pages (Pulse) that must show the official pool even when the API is offline.
fs.writeFileSync(path.join(ROOT, "artifacts", "ipl-analytics", "src", "data", "auction-2027-official-list.json"), JSON.stringify({
  version, source: { title: official.source.title, pdfUrl: official.source.pdfUrl, articleUrl: official.source.articleUrl },
  players: official.players.map((r) => ({ listSrNo: r.listSrNo, setNo: r.setNo, setCode: r.setCode, name: r.displayName, country: r.country, age: r.age, specialism: r.specialism, cappedStatus: r.cappedStatus, reservePriceLakh: r.reservePriceLakh, team2026: r.team2026 })),
}, null, 1) + "\n");
console.log(version, JSON.stringify(body.summary));
