// Scout Lab 3.0 serving: everything is computed once per registry version (282 players × 10 franchises)
// and answered from memory. Reads only published files: registry.json, the intelligence snapshot and the
// official retention release, so it runs on Vercel without a database.

import { getRegistry, filterPlayers, compactRow, modelValuation, needGroups, ROLE_OF, type RegistryPlayer, type RegistryQuery, type Registry } from "../auction-2027/registry";
import { officialRoom } from "../retention/official";
import { getSnapshot, getSnapshotPlayer } from "../intelligence/service";
import {
  TEAMS, WEIGHTS, FORM_GATE, identityClass, playerScores, impactReference, ffiFor, feasibility, verdict, scarcity, strategyPlans,
  type Team, type TeamState, type Ffi, type Feasibility, type IdentityClass, type PlayerScores,
} from "./engine";

type Lots = Map<number, { status: string; team: string | null; priceLakhs: number | null; sourceUrl: string; conflict?: string }>;
interface Ctx {
  version: string; reg: Registry; teams: Record<Team, TeamState>; scores: Map<number, PlayerScores>; impactRef: number;
  idc: Map<number, IdentityClass>; ffi: Map<number, Record<Team, Ffi>>; price: Map<number, { lakh: number; basis: "model" | "reserve" }>;
}
let ctx: Ctx | null = null;

function teamStates(reg: Registry): Record<Team, TeamState> {
  return Object.fromEntries(TEAMS.map((team) => {
    // Same call as /api/retention/2027/franchises/:team/official, so needs match the Retention Room exactly.
    const room = officialRoom(2027, team)!;
    const t27 = reg.teams2027?.[team];
    const claim = room.purse.claims.find((c) => c.valueLakh === room.purse.valueLakh);
    return [team, {
      team, slots: t27?.slots ?? room.summary.slots, overseasSlots: t27?.overseasSlots ?? Math.max(0, room.summary.overseasSlots ?? 0), retained: room.summary.retained + room.summary.tradedIn,
      purseLakh: room.purse.status === "verified" ? room.purse.valueLakh : null, purseStatus: room.purse.status, purseSource: claim?.source.url ?? null,
      needs: room.needs.map((n) => ({ role: n.role, remaining: n.remaining, departures: n.departures, priority: n.priority })),
    }];
  })) as Record<Team, TeamState>;
}

export function scoutCtx(): Ctx | null {
  const reg = getRegistry();
  if (!reg) return null;
  if (ctx?.version === reg.version) return ctx;
  const teams = teamStates(reg);
  const scores = playerScores(reg.players);
  const impactRef = impactReference(reg.players);
  const ffi = new Map<number, Record<Team, Ffi>>(), idc = new Map<number, IdentityClass>(), price = new Map<number, { lakh: number; basis: "model" | "reserve" }>();
  for (const p of reg.players) {
    idc.set(p.listSrNo, identityClass(p));
    ffi.set(p.listSrNo, Object.fromEntries(TEAMS.map((t) => [t, ffiFor(p, teams[t], scores.get(p.listSrNo)!, impactRef)])) as Record<Team, Ffi>);
    const m = modelValuation(p);
    price.set(p.listSrNo, m ? { lakh: m.marketLakh, basis: "model" } : { lakh: p.reservePriceLakh, basis: "reserve" });
  }
  return (ctx = { version: reg.version, reg, teams, scores, impactRef, idc, ffi, price });
}

const sets = (c: Ctx) => [...new Map(c.reg.players.map((p) => [p.setCode, p.setNo])).entries()].map(([code, no]) => {
  const ps = c.reg.players.filter((p) => p.setCode === code);
  return { setCode: code, setNo: no, players: ps.length, overseas: ps.filter((p) => p.overseas).length, capped: ps.filter((p) => p.cappedStatus === "Capped").length,
    roles: Object.fromEntries(["BAT", "WK", "AR", "BOWL"].map((r) => [r, ps.filter((p) => ROLE_OF[p.specialism] === r).length])), firstSrNo: Math.min(...ps.map((p) => p.listSrNo)) };
}).sort((a, b) => a.setNo - b.setNo);

/** Counts are derived from the parsed official list and the verified retention room, never typed in. */
export function verifiedCounts(c: Ctx) {
  const ps = c.reg.players;
  return { players: ps.length, sets: new Set(ps.map((p) => p.setCode)).size, indian: ps.filter((p) => !p.overseas).length, overseas: ps.filter((p) => p.overseas).length,
    slots: TEAMS.reduce((s, t) => s + c.teams[t].slots, 0), overseasSlots: TEAMS.reduce((s, t) => s + c.teams[t].overseasSlots, 0) };
}

const validation = () => {
  const v = getSnapshot()?.governance.validation.auction;
  return v ? { model: getSnapshot()!.version, holdoutSeasons: v.holdout.seasons, maeCr: v.holdout.maeCr, medianAeCr: v.holdout.medianAeCr, interval: v.intervalCoverage } : null;
};

export function overview(team: Team, lots: Lots) {
  const c = scoutCtx(); if (!c) return null;
  const idCounts = Object.fromEntries(["verified", "high_confidence", "ambiguous", "unmatched"].map((k) => [k, [...c.idc.values()].filter((v) => v === k).length]));
  const sold = [...lots.values()].filter((l) => l.status === "sold").length;
  return {
    version: c.version, registryBuiltAt: c.reg.builtAt, cutoff: c.reg.cutoff, source: c.reg.source, warehouse: c.reg.warehouse,
    counts: verifiedCounts(c), identity: idCounts, coverage: c.reg.summary.coverage, auction: { sold, recorded: lots.size },
    teams: TEAMS.map((t) => ({ ...c.teams[t], strength: c.reg.teams2027?.[t]?.strength ?? null, candidates: Object.fromEntries(["batter", "wicketkeeper", "all-rounder", "pace", "spin"].map((g) => [g, c.reg.players.filter((p) => needGroups(p).includes(g) && feasibility(p, c.teams[t], lots.get(p.listSrNo)).status !== "blocked").length])) })),
    mandate: c.teams[team],
    scarcity: scarcity(c.reg.players, TEAMS.map((t) => c.teams[t]), c.scores),
    sets: sets(c),
    method: { weights: WEIGHTS, formGate: FORM_GATE, impactReference: c.impactRef, priceValidation: validation(), pressureGate: c.reg.pressure.gate },
  };
}

function row(c: Ctx, p: RegistryPlayer, team: Team, lots: Lots) {
  const f = c.ffi.get(p.listSrNo)![team];
  const fe = feasibility(p, c.teams[team], lots.get(p.listSrNo));
  const s = c.scores.get(p.listSrNo)!;
  const w = p.form?.windows;
  const pick = (k: "last5" | "last10" | "last20" | "days180" | "career") => (w ? { m: w[k].matches, runs: w[k].batting.runs, sr: w[k].batting.strikeRate, wk: w[k].bowling.wickets, eco: w[k].bowling.economy } : null);
  const sp = p.identity.canonicalId ? getSnapshotPlayer(p.identity.canonicalId) : null;
  const pr = c.price.get(p.listSrNo)!;
  return {
    ...compactRow(p), identityClass: c.idc.get(p.listSrNo)!, auction: lots.get(p.listSrNo) ?? { status: "shortlisted" },
    ffi: { score: f.score, status: f.status, parts: Object.fromEntries(f.components.map((x) => [x.key, x.score])) },
    feasibility: fe.status, formScore: s.form?.score ?? null, pressureScore: s.pressure?.score ?? null,
    windows: { last5: pick("last5"), last10: pick("last10"), last20: pick("last20"), days180: pick("days180"), career: pick("career") },
    price: { reserveLakh: p.reservePriceLakh, modelLakh: pr.basis === "model" ? pr.lakh : null, lastPaid: sp?.history.at(-1) ?? null, basis: pr.basis },
    valuePerCr: f.score != null ? Math.round((f.score / (pr.lakh / 100)) * 10) / 10 : null,
  };
}

export type ScoutSort = "list" | "ffi" | "form" | "pressure" | "value" | "reserve" | "model" | "recent";
export function candidates(team: Team, query: Omit<RegistryQuery, "sort"> & { sort?: string; identityClass?: IdentityClass; feasible?: boolean; minFfi?: number }, lots: Lots) {
  const c = scoutCtx(); if (!c) return null;
  const { sort, page = 1, pageSize = 50, ...filters } = query;
  let ps = filterPlayers(c.reg.players, filters);
  if (query.identityClass) ps = ps.filter((p) => c.idc.get(p.listSrNo) === query.identityClass);
  if (query.feasible) ps = ps.filter((p) => feasibility(p, c.teams[team], lots.get(p.listSrNo)).status !== "blocked");
  if (query.minFfi != null) ps = ps.filter((p) => (c.ffi.get(p.listSrNo)![team].score ?? -1) >= query.minFfi!);
  const ffiOf = (p: RegistryPlayer) => c.ffi.get(p.listSrNo)![team].score ?? -1;
  const sc = (p: RegistryPlayer) => c.scores.get(p.listSrNo)!;
  const val = (p: RegistryPlayer) => { const f = c.ffi.get(p.listSrNo)![team].score; return f == null ? -1 : f / c.price.get(p.listSrNo)!.lakh; };
  const by: Record<string, (p: RegistryPlayer) => number> = {
    ffi: (p) => -ffiOf(p), form: (p) => -(sc(p).form?.score ?? -1), pressure: (p) => -(sc(p).pressure?.score ?? -1), value: (p) => -val(p),
    reserve: (p) => -p.reservePriceLakh, model: (p) => -(c.price.get(p.listSrNo)!.basis === "model" ? c.price.get(p.listSrNo)!.lakh : -1), recent: (p) => p.coverage.daysSinceLastMatch ?? 1e9, list: () => 0,
  };
  const k = by[sort ?? "list"] ?? by.list;
  ps = [...ps].sort((a, b) => k(a) - k(b) || a.listSrNo - b.listSrNo);
  const size = Math.min(300, Math.max(1, pageSize));
  return { version: c.version, team, total: ps.length, page, pageSize: size, pages: Math.max(1, Math.ceil(ps.length / size)), rows: ps.slice((page - 1) * size, page * size).map((p) => row(c, p, team, lots)) };
}

export function playerDossier(srNo: number, team: Team, lots: Lots) {
  const c = scoutCtx(); if (!c) return null;
  const p = c.reg.players.find((x) => x.listSrNo === srNo); if (!p) return null;
  const f = c.ffi.get(srNo)!;
  const fe = Object.fromEntries(TEAMS.map((t) => [t, feasibility(p, c.teams[t], lots.get(srNo))])) as Record<Team, Feasibility>;
  const sp = p.identity.canonicalId ? getSnapshotPlayer(p.identity.canonicalId) : null;
  const mv = modelValuation(p);
  const groups = needGroups(p);
  const alternatives = c.reg.players.filter((x) => x.listSrNo !== srNo && needGroups(x).some((g) => groups[0] === g) && c.ffi.get(x.listSrNo)![team].score != null
      && feasibility(x, c.teams[team], lots.get(x.listSrNo)).status !== "blocked")
    .sort((a, b) => c.ffi.get(b.listSrNo)![team].score! - c.ffi.get(a.listSrNo)![team].score! || a.listSrNo - b.listSrNo).slice(0, 6)
    .map((x) => ({ listSrNo: x.listSrNo, name: x.displayName, setCode: x.setCode, ffi: c.ffi.get(x.listSrNo)![team].score, ffiStatus: c.ffi.get(x.listSrNo)![team].status, price: c.price.get(x.listSrNo), cheaper: c.price.get(x.listSrNo)!.lakh < c.price.get(srNo)!.lakh }));
  return {
    version: c.version, team, player: p, identityClass: c.idc.get(srNo), auction: lots.get(srNo) ?? { status: "shortlisted" },
    scores: c.scores.get(srNo), ffi: f, feasibility: fe, verdict: verdict(p, c.teams[team], f[team], fe[team], c.idc.get(srNo)!),
    value: {
      reserveLakh: p.reservePriceLakh, model: mv ? { lakh: mv.marketLakh, low: mv.lowLakh, high: mv.highLakh, factors: mv.factors, label: mv.label } : null,
      noModelReason: mv ? null : "No validated price model for this player: the auction model only covers players with an IPL record in the intelligence snapshot.",
      history: sp?.history ?? [], validation: validation(),
    },
    alternatives,
  };
}

export function strategy(team: Team, lots: Lots) {
  const c = scoutCtx(); if (!c) return null;
  const rows = c.reg.players.map((p) => ({ p, ffi: c.ffi.get(p.listSrNo)![team], fe: feasibility(p, c.teams[team], lots.get(p.listSrNo)), priceLakh: c.price.get(p.listSrNo)!.lakh, priceBasis: c.price.get(p.listSrNo)!.basis }));
  const plans = strategyPlans(c.teams[team], rows);
  const cost = (k: "planA" | "planB" | "planC") => plans.reduce((s, n) => s + n[k].reduce((x, t) => x + t.priceLakh, 0), 0);
  return { version: c.version, team: c.teams[team], plans, totals: { planA: cost("planA"), planB: cost("planB"), planC: cost("planC") }, sets: sets(c),
    note: "Targets rank by FFI among players who cover each departed role group and are not blocked. Prices are the model estimate where one exists, else the reserve; they are not bid recommendations." };
}

export function heatmap() {
  const c = scoutCtx(); if (!c) return null;
  return { version: c.version, teams: TEAMS, rows: c.reg.players.map((p) => ({ listSrNo: p.listSrNo, name: p.displayName, setCode: p.setCode, role: ROLE_OF[p.specialism],
    cells: TEAMS.map((t) => { const f = c.ffi.get(p.listSrNo)![t]; return f.score == null ? null : [f.score, f.status === "full" ? 1 : 0]; }) })) };
}

/** Identity and form-coverage reports, including the list of players with no usable form. */
export function report() {
  const c = scoutCtx(); if (!c) return null;
  const ps = c.reg.players;
  const by = (k: IdentityClass) => ps.filter((p) => c.idc.get(p.listSrNo) === k).map((p) => ({ listSrNo: p.listSrNo, name: p.displayName, country: p.country, method: p.identity.method, note: p.identity.note }));
  const missing = ps.filter((p) => !c.scores.get(p.listSrNo)!.form).map((p) => ({ listSrNo: p.listSrNo, name: p.displayName, country: p.country, coverage: p.coverage.status,
    matches12m: p.form?.windows.season1.matches ?? null, reason: c.scores.get(p.listSrNo)!.formReason, gaps: p.coverage.gaps }));
  return { version: c.version, cutoff: c.reg.cutoff, counts: verifiedCounts(c),
    identity: { verified: by("verified"), high_confidence: by("high_confidence"), ambiguous: by("ambiguous"), unmatched: by("unmatched") },
    coverage: c.reg.summary.coverage, windows: c.reg.definitions.windows, formScored: ps.length - missing.length, missingForm: missing,
    pressure: { batting: ps.filter((p) => p.pressure.status === "computed" && p.pressure.batting.status === "qualified").length, bowling: ps.filter((p) => p.pressure.status === "computed" && p.pressure.bowling.status === "qualified").length },
    ffi: Object.fromEntries(["full", "partial", "insufficient"].map((s) => [s, ps.reduce((n, p) => n + TEAMS.filter((t) => c.ffi.get(p.listSrNo)![t].status === s).length, 0)])) };
}

export { TEAMS };
