// Maps the Hammer XI public snapshot (data/hub-2027.json, saved by hand to
// data/auction-2027/external/hammer-xi/hub-2027.raw.json) onto the 282 official lots.
// Keeps factual fields only (identity, styles, SMAT 2026/27 aggregates); drops their
// ratings, price estimates and team fits. Never changes registry.json: it writes a
// separate evidence file and checks their SMAT numbers against Cricsheet.
//   node --import tsx scripts/auction-2027/import-hammer-xi.ts
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const API = path.resolve(import.meta.dirname, "..", "..");
const ROOT = path.resolve(API, "..", "..");
const DIR = path.join(API, "data", "auction-2027");
const RAW = path.join(DIR, "external", "hammer-xi", "hub-2027.raw.json");
const rawText = fs.readFileSync(RAW, "utf8");
const hub = JSON.parse(rawText);
const reg = JSON.parse(fs.readFileSync(path.join(DIR, "registry.json"), "utf8"));
const db = new DatabaseSync(process.env.CRICFIELD_SCOUT_DB_PATH ?? path.join(ROOT, "lib", "cricket-data", "global", "warehouse", "global.db"), { readOnly: true });

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z]/g, "");
const playerOf = db.prepare("SELECT player_key, unique_name FROM players WHERE cricsheet_id = ?");
const REG = "JOIN innings i ON i.match_id = d.match_id AND i.innings_no = d.innings_no AND i.super_over = 0 JOIN matches m ON m.match_id = d.match_id JOIN competitions c ON c.competition_id = m.competition_id AND c.code = 'smat' AND m.season_label = '2026/27'";
const batQ = db.prepare(`SELECT COUNT(DISTINCT d.match_id) inns, SUM(d.runs_batter) runs, SUM(CASE WHEN d.wides = 0 THEN 1 ELSE 0 END) balls FROM deliveries d ${REG} WHERE d.batter = ?`);
const bowlQ = db.prepare(`SELECT COUNT(DISTINCT d.match_id) inns, SUM(CASE WHEN d.wides = 0 AND d.noballs = 0 THEN 1 ELSE 0 END) balls, SUM(d.runs_batter + d.wides + d.noballs) runs FROM deliveries d ${REG} WHERE d.bowler = ?`);
const wktQ = db.prepare(`SELECT COUNT(*) n FROM deliveries d ${REG} JOIN wickets w ON w.match_id = d.match_id AND w.innings_no = d.innings_no AND w.over_no = d.over_no AND w.seq = d.seq
  WHERE d.bowler = ? AND w.kind NOT IN ('run out','retired hurt','retired not out','obstructing the field','retired out')`);
const appQ = db.prepare(`SELECT COUNT(*) n FROM match_players mp JOIN matches m ON m.match_id = mp.match_id JOIN competitions c ON c.competition_id = m.competition_id AND c.code = 'smat' AND m.season_label = '2026/27' WHERE mp.player_key = ?`);

function cricsheetSmat(key: number) {
  const b = batQ.get(key) as any, w = bowlQ.get(key) as any;
  return { matches: Number((appQ.get(key) as any).n), bat: { inns: b.inns, runs: b.runs ?? 0, balls: b.balls ?? 0 }, bowl: { inns: w.inns, balls: w.balls ?? 0, runs: w.runs ?? 0, wkts: Number((wktQ.get(key) as any).n) } };
}
// agree = same totals; *_behind = one side has fewer matches so far; differs = same match count, different numbers.
function compare(h: any, c: ReturnType<typeof cricsheetSmat>) {
  const hm = Math.max(h.bat?.mat ?? 0, h.bowl?.mat ?? 0);
  const same = (h.bat ? h.bat.runs === c.bat.runs && h.bat.balls === c.bat.balls : true) && (h.bowl ? h.bowl.runs === c.bowl.runs && h.bowl.wkts === c.bowl.wkts && h.bowl.balls === c.bowl.balls : true);
  if (same) return "agree";
  if (c.matches < hm) return "cricsheet_behind";
  if (c.matches > hm) return "hammer_behind";
  return "differs";
}

const byLot = new Map<number, any>(hub.players.filter((p: any) => p.lot).map((p: any) => [p.lot, p]));
const rows = reg.players.map((r: any) => {
  const h = byLot.get(r.listSrNo);
  if (!h) return { listSrNo: r.listSrNo, name: r.displayName, found: false };
  const nameCheck = norm(h.name) === norm(r.displayName) ? "exact" : "variant";
  const ours = r.identity.cricsheetId as string | null;
  const p = h.cricsheetId ? (playerOf.get(h.cricsheetId) as any) : null;
  const idCheck = !h.cricsheetId ? "none" : !ours ? (p ? "hint_for_review" : "id_not_in_warehouse") : ours === h.cricsheetId ? "agree" : "conflict";
  const theirDob = h.dob ? h.dob.split("-").reverse().join("/") : null; // theirs is ISO, the list is DD/MM/YYYY
  const key = ours ? (playerOf.get(ours) as any)?.player_key : p?.player_key;
  const cs = h.smat && key != null ? cricsheetSmat(key) : null;
  return {
    listSrNo: r.listSrNo, name: r.displayName, found: true, hammerName: h.name, nameCheck,
    cricsheetId: { ours, hammer: h.cricsheetId ?? null, hammerRegisterName: p?.unique_name ?? null, check: idCheck },
    dobCheck: !theirDob || !r.dob ? "n/a" : theirDob === r.dob ? "agree" : "conflict",
    stateAssociation: { official: r.stateAssociation, hammer: h.association ?? null },
    styles: { bat: h.bat ?? null, bowl: h.bowl ?? null },
    smat2026_27: h.smat ? { hammer: h.smat, cricsheet: cs, check: cs ? compare(h.smat, cs) : "no_cricsheet_identity" } : null,
    stats: statsOf(h),
  };
});

// Per-player files (data/hub/<slug>.json) add last-2-year T20I/league totals and IPL phases.
// Factual blocks only; their form ratings, estimates, fits and comparable contracts are left out.
function statsOf(h: any) {
  const f = path.join(path.dirname(RAW), "players", `${h.slug}.json`);
  const d = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null;
  return {
    iplCareer: h.career ?? null,
    iplRecent: h.recent ?? null,
    iplSeasons: d?.seasons ?? h.seasons ?? [],
    iplPhases: d?.phases ?? h.phases ?? null,
    t20iLast2y: d?.t20?.t20i ?? null,
    leaguesLast2y: d?.t20 ? { ...d.t20.leagues, comps: d.t20.comps } : null,
    smat2026_27: h.smat ?? null,
    hasPlayerFile: !!d,
  };
}

const tally = (f: (x: any) => string | undefined) => rows.reduce((a: any, x: any) => { const k = f(x); if (k) a[k] = (a[k] ?? 0) + 1; return a; }, {});
const out = {
  source: { name: "Hammer XI public snapshot", url: "https://hammer-xi.onrender.com/data/hub-2027.json", fetchedAt: fs.statSync(RAW).mtime.toISOString(), generatedAt: hub.generatedAt, sha256: crypto.createHash("sha256").update(rawText).digest("hex"), statedSources: hub.sources,
    caveat: "Unofficial fan site with no published data licence. Its SMAT figures name no source. Third-party evidence only: it never overrides Cricsheet or the official list, and never links an identity by itself." },
  registryVersion: reg.version,
  summary: { lotsFound: rows.filter((x: any) => x.found).length, names: tally((x) => x.nameCheck), cricsheetId: tally((x) => x.cricsheetId?.check), dob: tally((x) => x.dobCheck), smat: tally((x) => x.smat2026_27?.check) },
  players: rows,
};
(out.summary as any).playerFiles = rows.filter((x: any) => x.stats?.hasPlayerFile).length;
(out.summary as any).withAnyStats = rows.filter((x: any) => x.stats && (x.stats.iplCareer || x.stats.t20iLast2y || x.stats.leaguesLast2y || x.stats.smat2026_27)).length;
fs.writeFileSync(path.join(DIR, "external", "hammer-xi", "evidence.json"), JSON.stringify(out, null, 1) + "\n");

// Flat sheet: one row per lot, one column group per competition block.
const esc = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const blk = (p: string, b: any) => ({
  [`${p}_m`]: b?.matches ?? b?.bat?.mat ?? b?.bowl?.mat ?? "", [`${p}_runs`]: b?.bat?.runs ?? "", [`${p}_sr`]: b?.bat?.sr ?? "", [`${p}_avg`]: b?.bat?.avg ?? "",
  [`${p}_wkts`]: b?.bowl?.wkts ?? "", [`${p}_econ`]: b?.bowl?.econ ?? "",
});
const sheet = rows.map((x: any) => ({
  list_sr_no: x.listSrNo, name: x.name, cricsheet_id_ours: x.cricsheetId?.ours ?? "", cricsheet_id_hammer: x.cricsheetId?.hammer ?? "", id_check: x.cricsheetId?.check ?? "",
  ...blk("ipl_career", x.stats?.iplCareer), ...blk("ipl_recent", x.stats?.iplRecent), ...blk("t20i_2y", x.stats?.t20iLast2y),
  ...blk("leagues_2y", x.stats?.leaguesLast2y), leagues_2y_comps: (x.stats?.leaguesLast2y?.comps ?? []).join(" "), ...blk("smat_26_27", x.stats?.smat2026_27),
  smat_check: x.smat2026_27?.check ?? "",
}));
fs.mkdirSync(path.join(DIR, "reports"), { recursive: true });
fs.writeFileSync(path.join(DIR, "reports", "hammer_xi_player_stats.csv"), [Object.keys(sheet[0]).join(","), ...sheet.map((r: any) => Object.values(r).map(esc).join(","))].join("\n") + "\n");
console.log(JSON.stringify(out.summary, null, 1));
