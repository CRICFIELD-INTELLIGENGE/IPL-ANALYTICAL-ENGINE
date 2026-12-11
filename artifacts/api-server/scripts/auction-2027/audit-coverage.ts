// 282-player coverage audit (internal engineering check, not a site page). One row per official player, joined on the
// official list number only, across the published snapshots the site serves. Separates "not applicable" (a real
// cricket answer, e.g. no open role fits) from a mapping failure (the player is missing where he should be).
// Usage: tsx scripts/auction-2027/audit-coverage.ts [label]   -> docs/auction-2027/coverage-audit-<label>.json
import fs from "node:fs";
import path from "node:path";
import { registryPath } from "../../src/services/auction-2027/registry";

const label = process.argv[2] ?? "current";
const pub = path.resolve(path.dirname(registryPath()), "../../../ipl-analytics/public/data");
const read = <T>(f: string): T => JSON.parse(fs.readFileSync(path.join(pub, f), "utf8"));
const reg = JSON.parse(fs.readFileSync(registryPath(), "utf8")) as { version: string; players: { listSrNo: number; displayName: string; setNo: number; setCode: string; reservePriceLakh: number; overseas: boolean; country: string | null }[] };
const show = read<{ players: { auction_serial: number; player: string; set_number: number; set_code: string; roles: unknown[] }[]; rankings: { sr: number; role: string; status: string }[] }>("auction-showcase.json");
const cls = read<{ meta: { registryVersion: string }; players: { listSrNo: number; matrix: unknown[] }[] }>("auction-classification.json");
const nav = read<{ meta: { registryVersion: string; nexusVersion: string }; players: Record<string, { listSrNo: number; roleStatus?: unknown }>; positions: { id: string; candidates: { listSrNo: number; fit: number | null; status?: string }[] }[] }>("auction-navigator.json");
const comp = read<{ meta: { registryVersion: string; nexusVersion: string }; players: { listSrNo: number; byTeam: { team: string; level: string; reason?: string }[] }[]; sets: { setNo: number; byTeam: { team: string; primary: number; secondary: number; backup: number; opportunistic: number; targets: unknown[] }[] }[] }>("auction-competition.json");
const led = read<{ players: { srNo: number; teams: unknown[]; assessments?: unknown[] }[] }>("auction-ledger.json");
const nex = read<{ version: string; registryVersion: string; players: { id: number; price: unknown; basis?: string }[] }>("auction-nexus.json");

const by = <T, K>(xs: T[], k: (x: T) => K) => new Map(xs.map((x) => [k(x), x]));
const S = by(show.players, (x) => x.auction_serial), C = by(cls.players, (x) => x.listSrNo), P = by(comp.players, (x) => x.listSrNo), L = by(led.players, (x) => x.srNo), N = by(nex.players, (x) => x.id);
const navIn = new Set(Object.values(nav.players).map((x) => x.listSrNo));
const navPos = new Map<number, { roles: number; credible: number }>();
for (const p of nav.positions) for (const c of p.candidates) { const x = navPos.get(c.listSrNo) ?? { roles: 0, credible: 0 }; x.roles++; if ((c.fit ?? 0) >= 50) x.credible++; navPos.set(c.listSrNo, x); }
const ranks = new Map<number, number>(); for (const r of show.rankings) ranks.set(r.sr, (ranks.get(r.sr) ?? 0) + 1);
const ACTIVE = ["primary", "secondary", "backup", "opportunistic"];

const rows = reg.players.map((p) => {
  const s = S.get(p.listSrNo), cp = P.get(p.listSrNo), l = L.get(p.listSrNo), n = N.get(p.listSrNo), pos = navPos.get(p.listSrNo);
  const issues: string[] = [], na: string[] = [];
  if (!s) issues.push("showcase: missing"); else {
    if (s.set_number !== p.setNo || s.set_code !== p.setCode) issues.push(`showcase: set ${s.set_code} vs registry ${p.setCode}`);
  }
  if (!C.has(p.listSrNo)) issues.push("classification: missing");
  if (!navIn.has(p.listSrNo)) issues.push("navigator: no identity record");
  const toConfirm = s && Object.keys(s.roles as Record<string, string>).every((r) => r === "Role / phase to confirm");
  if (!pos) (toConfirm ? na : ranks.get(p.listSrNo) ? issues : na).push(toConfirm ? "navigator: showcase role is \"to confirm\" (owner validation needed before a role list)" : ranks.get(p.listSrNo) ? "navigator: in no role list though the showcase ranks him" : "navigator: no role list (no showcase rank either)");
  if (!cp) issues.push("competition: missing"); else if (cp.byTeam.length !== 10) issues.push(`competition: ${cp.byTeam.length} teams`);
  if (!l) issues.push("ledger: missing"); else if (!l.teams.length && !(l.assessments?.length === 10)) issues.push("ledger: no franchise assessment");
  if (!n) issues.push("market: missing"); else if (n.price == null) na.push("market: reserve basis (rarely sold in simulation)");
  const active = cp?.byTeam.filter((b) => ACTIVE.includes(b.level)).map((b) => `${b.team}:${b.level}`) ?? [];
  if (cp && !active.length) na.push("no franchise has an active interest level");
  return { srNo: p.listSrNo, name: p.displayName, set: p.setCode, setNo: p.setNo,
    present: { registry: true, showcase: !!s, showcaseRanks: ranks.get(p.listSrNo) ?? 0, classification: C.has(p.listSrNo), navigatorIdentity: navIn.has(p.listSrNo), navigatorRoles: pos?.roles ?? 0, navigatorCredible: pos?.credible ?? 0,
      competition: !!cp, competitionTeams: cp?.byTeam.length ?? 0, ledger: !!l, ledgerTeams: l?.teams.length ?? 0, market: !!n, marketModel: n?.price != null, dossier: true },
    activeInterest: active, issues, notApplicable: na };
});

// Set x team cells: active players in the set for that team vs the names the cell shows.
let cells = 0, hidden = 0;
for (const s of comp.sets) for (const b of s.byTeam) { cells++; const active = b.primary + b.secondary + b.backup + b.opportunistic; if (active > b.targets.length) hidden++; }
const ids = reg.players.map((p) => p.listSrNo);
const summary = {
  label, builtAt: new Date().toISOString(), registryVersion: reg.version,
  versions: { classification: cls.meta.registryVersion, navigator: `${nav.meta.registryVersion}/${nav.meta.nexusVersion}`, competition: `${comp.meta.registryVersion}/${comp.meta.nexusVersion}`, nexus: `${nex.registryVersion}/${nex.version}` },
  counts: {
    registry: reg.players.length, uniqueSerials: new Set(ids).size, sets: new Set(reg.players.map((p) => p.setNo)).size,
    showcase: rows.filter((r) => r.present.showcase).length, classification: rows.filter((r) => r.present.classification).length,
    navigatorIdentity: rows.filter((r) => r.present.navigatorIdentity).length, navigatorInAnyRole: rows.filter((r) => r.present.navigatorRoles > 0).length, navigatorCredible: rows.filter((r) => r.present.navigatorCredible > 0).length,
    competition: rows.filter((r) => r.present.competition).length, playerTeamAssessments: comp.players.reduce((a, p) => a + p.byTeam.length, 0),
    setTeamCells: cells, setTeamCellsHidingActivePlayers: hidden,
    ledger: rows.filter((r) => r.present.ledger).length, ledgerWithoutFranchiseAssessment: rows.filter((r) => r.issues.includes("ledger: no franchise assessment")).length,
    market: rows.filter((r) => r.present.market).length, marketModelPrice: rows.filter((r) => r.present.marketModel).length,
    withActiveInterest: rows.filter((r) => r.activeInterest.length).length,
    onlyBackupOrOpportunistic: rows.filter((r) => r.activeInterest.length && r.activeInterest.every((x) => /backup|opportunistic/.test(x))).length,
    withMappingIssues: rows.filter((r) => r.issues.length).length,
  },
  missing: {
    navigatorIdentity: rows.filter((r) => !r.present.navigatorIdentity).map((r) => r.srNo),
    navigatorRoleDespiteShowcaseRank: rows.filter((r) => r.issues.some((i) => i.startsWith("navigator: in no role"))).map((r) => r.srNo),
    ledgerFranchiseAssessment: rows.filter((r) => r.issues.includes("ledger: no franchise assessment")).map((r) => r.srNo),
    setConflicts: rows.filter((r) => r.issues.some((i) => i.startsWith("showcase: set"))).map((r) => r.srNo),
    roleToConfirm: rows.filter((r) => r.notApplicable.some((i) => i.includes("to confirm"))).map((r) => r.srNo),
  },
};
const out = path.resolve(path.dirname(registryPath()), "../../../../docs/auction-2027", `coverage-audit-${label}.json`);
fs.writeFileSync(out, JSON.stringify({ summary, rows }, null, 1));
console.log(JSON.stringify(summary.counts));
console.log("missing navigator identity:", summary.missing.navigatorIdentity.length, "| ledger without assessment:", summary.missing.ledgerFranchiseAssessment.length, "| set conflicts:", summary.missing.setConflicts.length);
console.log("wrote", out);
