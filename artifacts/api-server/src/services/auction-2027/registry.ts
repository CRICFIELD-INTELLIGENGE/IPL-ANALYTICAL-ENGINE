// IPL 2027 official auction registry — serving. Reads the published registry.json only; never
// queries the warehouse at request time. Build: node --import tsx scripts/auction-2027/build-registry.ts
//
// Every consumer (Auction hub, AI Analyst, Scout Lab, Auction Room, Retention Room) reads the
// official pool through this file, so they all see the same players, order and reserve prices.

import fs from "node:fs";
import path from "node:path";
import { getProjectRoot } from "../decision/db";
import { getSnapshotPlayer, getSnapshot } from "../intelligence/service";
import { normName } from "../intelligence/identity";
import { marketFor } from "../auction-nexus/market";
import { getPlayerV10Profile, getV10Meta } from "./v10-rankings";
import { buildTacticalProfile, type TacticalProfile } from "./tactical-master";
import { attachSourced, type SourcedEvidence } from "./sourced-evidence";
import { aliasesOf, applyOfficialRevision, isWithdrawn, type LateAddition } from "./late-additions";
import { SHOWCASE_SORTS, resolutions, listParam, showcaseComparator, showcaseCounts, showcaseMatch, showcaseRow, type ShowcaseSort } from "./showcase";

export type CoverageStatus = "current" | "partial" | "no_records" | "identity_review" | "unavailable";
type Totals = { matches: number; from: string | null; to: string | null; competitions: string[]; batting: { innings: number; runs: number; balls: number; outs: number; fours: number; sixes: number; fifties: number; strikeRate: number | null; average: number | null }; bowling: { innings: number; balls: number; runs: number; wickets: number; economy: number | null; average: number | null; strikeRate: number | null }; fielding: { catches: number; stumpings: number } };
export type WindowKey = "last5" | "last10" | "last20" | "days30" | "days90" | "days180" | "season1" | "season3" | "career";
type PressureRole = { status: "qualified"; adjustedPer100: number; interval90: [number, number]; pressureBalls: number; pressureMatches: number; rateLift: number | null; competitions: string[] } | { status: "insufficient_sample" | "no_sample"; pressureBalls: number; pressureMatches?: number };
export interface RegistryPlayer {
  listSrNo: number; setNo: number; setCode: string; displayName: string; firstName: string; surname: string; country: string; overseas: boolean;
  stateAssociation: string | null; dob: string | null; age: number | null; specialism: string; battingHand: string | null; bowlingStyle: string | null;
  /** The auction register's bowling style when an owner resolution sets a different tactical one (bowlingStyle). */
  bowlingStyleRegister?: string | null;
  testCaps: number | null; odiCaps: number | null; t20Caps: number | null; iplCaps: number | null; team2026: string | null; ipl2026Matches: number | null;
  cappedStatus: string; reservePriceLakh: number; page: number;
  identity: { status: "matched" | "review" | "ambiguous" | "unmatched"; method: string; cricsheetId: string | null; canonicalId: string | null; registerName: string | null; evidence: { kind: string; detail: string; supports: boolean | null }[]; candidates: { cricsheetId: string; registerName: string; sources: string[]; supports: number; conflicts: number }[]; note: string };
  retentionConflict: string | null;
  coverage: { status: CoverageStatus; ballByBall: boolean; scorecardOnlyMatches: number; daysSinceLastMatch: number | null; gaps: string[] };
  form: null | { totalMatches: number; lastMatch: { date: string; competition: string; team: string; opponent: string } | null; windows: Record<WindowKey, Totals>; log: { matchId: number; date: string; competition: string; season: string; team: string; opponent: string; venue?: string | null; outcome?: string; batting: { runs: number; balls: number; out: boolean } | null; bowling: { balls: number; runs: number; wickets: number } | null; catches: number; stumpings: number }[] };
  pressure: { status: "computed"; batting: PressureRole; bowling: PressureRole } | { status: "unavailable"; reason: string };
  role?: RoleDna | null;
  fit?: TeamFit | null;
  /** Owner's 122-player audit (external/verification-audit-v5), verified by the owner on 2026-12-09. Only for players with no Cricsheet form. */
  external?: ExternalForm | null;
  /** Reconciled 282-player tactical master profile (multi-role, phase, review status, identity safeguards). */
  tactical?: TacticalProfile;
  /** Owner-supplied sourced evidence for players outside Cricsheet (external/player-evidence-17). Display only. */
  sourced?: SourcedEvidence | null;
  /** Present when added by the official revised list (serials 283+). */
  late?: LateAddition;
}
type Form = NonNullable<RegistryPlayer["form"]>;
export type ExternalForm = {
  source: string; verifiedOn: string; unresolved: string | null; introduction: string | null; rows: number;
  /** The audit's match rows in the same shape as Cricsheet form (12-month window only, scorecards, no ball-by-ball). */
  form: Form | null;
  season1: null | { matches: number; from: string; to: string; competitions: string[]; batting: { innings: number; runs: number; balls: number; strikeRate: number | null }; bowling: { innings: number; balls: number; runs: number; wickets: number; economy: number | null } };
};
function attachExternal(players: RegistryPlayer[], registryFile: string) {
  const fp = path.join(path.dirname(registryFile), "external", "verification-audit-v5", "evidence.json");
  if (!fs.existsSync(fp)) return;
  const ev = JSON.parse(fs.readFileSync(fp, "utf8")) as { source: { file: string; cutoff: string }; players: { listSrNo: number; name: string; introduction: string | null; unresolved: string | null; season1: ExternalForm["season1"]; rows: AuditRow[] }[] };
  const by = new Map(ev.players.map((x) => [x.listSrNo, x]));
  for (const p of players) {
    const x = by.get(p.listSrNo);
    // Same lot and same listed name, and never on top of a Cricsheet record.
    if (!x || x.name !== p.displayName || p.form) continue;
    const form = auditForm(x.listSrNo, x.rows, ev.source.cutoff);
    p.external = { source: ev.source.file, verifiedOn: AUDIT_VERIFIED_ON, unresolved: x.unresolved, introduction: x.introduction, rows: x.rows.length, season1: x.season1, form };
    if (form?.lastMatch) {
      // Coverage reflects the verified audit; the Cricsheet identity link (p.identity) is untouched.
      p.coverage = { ...p.coverage, status: x.unresolved ? p.coverage.status : "current", daysSinceLastMatch: Math.round((Date.parse(ev.source.cutoff) - Date.parse(form.lastMatch.date)) / 864e5),
        gaps: [...p.coverage.gaps, "Form from CricField's verified 122-player audit: scorecards from the last 12 months, no ball-by-ball, boundaries or fielding"] };
    }
  }
}
/** The owner confirmed the V5 audit as verified on this date (the workbook itself still says HOLD). */
export const AUDIT_VERIFIED_ON = "2026-12-09";
type AuditRow = { date: string; competition: string; team: string; opponent: string; runs: number | null; balls: number | null; notOut: boolean | null; wickets: number | null; runsConceded: number | null; legalBalls: number | null; usedForForm: boolean };
/** Builds Cricsheet-shaped windows from audit rows. Blank cells stay out of the totals; boundaries and fielding are not in the audit and read 0. */
function auditForm(srNo: number, rows: AuditRow[], cutoff: string): Form | null {
  const used = rows.filter((r) => r.usedForForm).sort((a, b) => b.date.localeCompare(a.date));
  if (!used.length) return null;
  const log: Form["log"] = used.map((r, i) => ({
    matchId: -(srNo * 1000 + i), date: r.date, competition: r.competition, season: r.date.slice(0, 4), team: r.team, opponent: r.opponent,
    batting: r.runs != null && r.balls != null ? { runs: r.runs, balls: r.balls, out: r.notOut === false } : null,
    bowling: r.legalBalls != null && r.runsConceded != null ? { balls: r.legalBalls, runs: r.runsConceded, wickets: r.wickets ?? 0 } : null,
    catches: 0, stumpings: 0,
  }));
  const tot = (xs: Form["log"]): Totals => {
    const bat = xs.filter((m) => m.batting), bowl = xs.filter((m) => m.bowling);
    const runs = bat.reduce((a, m) => a + m.batting!.runs, 0), balls = bat.reduce((a, m) => a + m.batting!.balls, 0), outs = bat.filter((m) => m.batting!.out).length;
    const bb = bowl.reduce((a, m) => a + m.bowling!.balls, 0), br = bowl.reduce((a, m) => a + m.bowling!.runs, 0), bw = bowl.reduce((a, m) => a + m.bowling!.wickets, 0);
    const r2 = (v: number) => Math.round(v * 100) / 100;
    return {
      matches: xs.length, from: xs.at(-1)?.date ?? null, to: xs[0]?.date ?? null, competitions: [...new Set(xs.map((m) => m.competition))],
      batting: { innings: bat.length, runs, balls, outs, fours: 0, sixes: 0, fifties: bat.filter((m) => m.batting!.runs >= 50).length, strikeRate: balls ? r2((100 * runs) / balls) : null, average: outs ? r2(runs / outs) : null },
      bowling: { innings: bowl.length, balls: bb, runs: br, wickets: bw, economy: bb ? r2((6 * br) / bb) : null, average: bw ? r2(br / bw) : null, strikeRate: bw ? r2(bb / bw) : null },
      fielding: { catches: 0, stumpings: 0 },
    };
  };
  const end = Date.parse(cutoff), since = (d: number) => log.filter((m) => end - Date.parse(m.date) <= d * 864e5);
  // shortcut: the audit covers 12 months only, so season3 and career repeat the 12-month totals.
  const year = tot(log);
  const h = used[0];
  return {
    totalMatches: log.length, lastMatch: { date: h.date, competition: h.competition, team: h.team, opponent: h.opponent },
    windows: { last5: tot(log.slice(0, 5)), last10: tot(log.slice(0, 10)), last20: tot(log.slice(0, 20)), days30: tot(since(30)), days90: tot(since(90)), days180: tot(since(180)), season1: year, season3: year, career: year },
    log: log.slice(0, 10), // same as Cricsheet form: last ten matches, newest first
  };
}
/** A player's form: Cricsheet when linked, otherwise the owner's verified audit. */
export const formOf = (p: RegistryPlayer) => p.form ?? p.external?.form ?? null;
type PhaseRow = { phase: string; batting: { balls: number; runs: number; outs: number; strikeRate: number; leagueStrikeRate: number } | null; bowling: { balls: number; runs: number; wickets: number; economy: number; leagueEconomy: number } | null };
export type RoleDna = { window: { from: string; to: string }; jobs: { main: string[]; also: string[] }; battingPositions: { innings: number; top: number; middle: number; finisher: number; recent?: { innings: number; top: number; middle: number; finisher: number; from: string | null } }; phases: PhaseRow[] };
export type TeamFit = { model: string; rar: number; soldLikelihood: number | null; teams: { team: string; runsPerMatch: number; rawRunsPerMatch?: number; entersBestSide: boolean; replaces: string[]; gapsClosed: string[]; overseasBlocked: boolean }[] };
export interface Registry {
  version: string; builtAt: string; season: number; cutoff: string;
  source: { title: string; publisher: string; articleUrl: string; pdfUrl: string; pdfSha256: string; retrievedAt: string; parser: string };
  warehouse: { name: string; lastIngest: string; latestMatchByCompetition: Record<string, string> };
  pressure: { version: string; gate: { minBalls: number; minMatches: number }; scope: { batting: string; bowling: string }; note: string };
  definitions: { windows: Record<WindowKey, string>; coverage: Record<CoverageStatus, string> };
  summary: Record<string, unknown>;
  roleDna?: { window: { from: string; to: string }; league: { battingStrikeRate: number[]; bowlingEconomy: number[] }; note: string };
  teams2027?: Record<string, { retained: number; unrated: number; slots: number; overseasSlots: number; strength: number; gaps: string[] }>;
  fitModel?: { snapshot: string; units: string; note: string };
  players: RegistryPlayer[];
}

let cache: { mtime: number; registry: Registry; byCanonical: Map<string, RegistryPlayer>; byName: Map<string, RegistryPlayer[]> } | null = null;
// getRegistry runs per player inside plan builds, so the file is re-checked at most every 2 s, not on every call.
let checked: { env: string | undefined; at: number } | null = null;
export function registryPath(): string {
  if (process.env.AUCTION_REGISTRY_PATH) return path.resolve(process.env.AUCTION_REGISTRY_PATH);
  const fp = path.join(getProjectRoot(), "artifacts", "api-server", "data", "auction-2027", "registry.json");
  return fs.existsSync(fp) ? fp : path.join(process.cwd(), "data", "auction-2027", "registry.json");
}
/** The published registry, or null when it has not been built (callers must say so, never substitute another pool). */
export function getRegistry(): Registry | null {
  const env = process.env.AUCTION_REGISTRY_PATH;
  if (cache && checked?.env === env && Date.now() - checked!.at < 2000) return cache.registry;
  checked = { env, at: Date.now() };
  const fp = registryPath();
  let mtime: number;
  try { mtime = fs.statSync(fp).mtimeMs; } catch { return (cache = null); }
  if (cache?.mtime === mtime) return cache.registry;
  const registry = JSON.parse(fs.readFileSync(fp, "utf8")) as Registry;
  attachExternal(registry.players, fp);
  attachSourced(registry.players, fp);
  // Owner style resolutions: the tactical style drives eligibility; the register's value is kept beside it.
  for (const p of registry.players) {
    const r = resolutions().get(p.listSrNo);
    if (!r?.tactical_bowling_style || normName(r.player) !== normName(p.displayName) || r.set_code !== p.setCode) continue;
    p.bowlingStyleRegister = p.bowlingStyle;
    p.bowlingStyle = r.tactical_bowling_style;
  }
  for (const p of registry.players) p.tactical = buildTacticalProfile(p);
  // After the 282-row tactical master and form attachments, which only cover the first register.
  applyOfficialRevision(registry);
  // The audit can move players to "current" coverage: recount so the summary matches the players.
  const cov = registry.summary.coverage as Record<string, number> | undefined;
  if (cov) { for (const k of Object.keys(cov)) cov[k] = 0; for (const p of registry.players) cov[p.coverage.status] = (cov[p.coverage.status] ?? 0) + 1; }
  const byName = new Map<string, RegistryPlayer[]>();
  for (const p of registry.players) for (const n of [p.displayName, ...aliasesOf(p.listSrNo)]) { const k = normName(n); byName.set(k, [...(byName.get(k) ?? []), p]); }
  cache = { mtime, registry, byCanonical: new Map(registry.players.filter((p) => p.identity.canonicalId).map((p) => [p.identity.canonicalId!, p])), byName };
  return registry;
}
export const registryByCanonical = (id: string) => (getRegistry(), cache?.byCanonical.get(id) ?? null);
/** Exact (normalised) listed-name lookup; several hits are returned so callers can ask for clarification. */
export const registryByName = (name: string) => (getRegistry(), cache?.byName.get(normName(name)) ?? []);
export const registryBySrNo = (n: number) => getRegistry()?.players.find((p) => p.listSrNo === n) ?? null;

export const ROLE_OF: Record<string, "BAT" | "WK" | "AR" | "BOWL"> = { BATTER: "BAT", WICKETKEEPER: "WK", "ALL-ROUNDER": "AR", BOWLER: "BOWL" };
const SPIN = /spin|orthodox|unorthodox|chinaman|leg|off/i;
export const bowlingGroup = (p: RegistryPlayer) => (!p.bowlingStyle ? null : SPIN.test(p.bowlingStyle) ? "spin" : "pace");

/** Which official-room need groups this player can cover (same keys as buildOfficialRoom's composition). */
export function needGroups(p: RegistryPlayer): string[] {
  const g: string[] = [];
  if (p.specialism === "BATTER") g.push("batter");
  if (p.specialism === "WICKETKEEPER") g.push("wicketkeeper", "batter");
  if (p.specialism === "ALL-ROUNDER") g.push("all-rounder");
  if (p.specialism === "BOWLER" || p.specialism === "ALL-ROUNDER") { const b = bowlingGroup(p); if (b) g.push(b); g.push("bowler"); }
  return g;
}

function jobsOf(p: RegistryPlayer): { main: string[]; also: string[] } | null {
  const baseMain = p.role?.jobs.main ?? [];
  const baseAlso = p.role?.jobs.also ?? [];
  if (baseMain.length > 0) return { main: baseMain, also: baseAlso };
  const tac = p.tactical;
  if (!tac) return p.role?.jobs ?? null;

  const main = new Set<string>();
  const also = new Set<string>(baseAlso);
  const styleStr = [...tac.functionalBowlingStyles, tac.primarySkill, tac.secondarySkill].filter(Boolean).join(" ").toLowerCase();
  const isPace = /fast|medium|pace|seam/.test(styleStr) || /fast|medium/i.test(p.bowlingStyle ?? "");

  if (!tac.excludeFromBowlingPools) {
    for (const ph of tac.primaryBowlPhases) {
      if (ph === "pp") main.add(isPace ? "New ball" : "Middle overs");
      if (ph === "mid") main.add("Middle overs");
      if (ph === "death") main.add("Death");
    }
    for (const ph of tac.altBowlPhases) {
      if (ph === "pp") also.add(isPace ? "New ball" : "Middle overs");
      if (ph === "mid") also.add("Middle overs");
      if (ph === "death") also.add("Death");
    }
  }
  const addBat = (posList: string[], target: Set<string>) => {
    const s = posList.join(" ");
    if (/\b1\b|\b2\b|\b3\b|1[–-]2|2[–-]3|1[–-]3|opener|top/i.test(s)) target.add("Top order");
    if (/\b4\b|\b5\b|4[–-]5|3[–-]5|middle/i.test(s)) target.add("Middle order");
    if (/\b6\b|\b7\b|\b8\b|6[–-]7|5[–-]7|finish/i.test(s)) target.add("Finisher");
  };
  addBat(tac.primaryBatPositions, main);
  addBat(tac.altBatPositions, also);

  for (const m of main) also.delete(m);
  if (main.size === 0 && also.size === 0) return p.role?.jobs ?? null;
  return { main: [...main], also: [...also] };
}

/** Compact row for lists of all 282 players (no match logs or evidence). */
export function compactRow(p: RegistryPlayer) {
  const w = formOf(p)?.windows;
  const pr = p.pressure.status === "computed" ? p.pressure : null;
  const q = (r?: PressureRole) => (r?.status === "qualified" ? { value: r.adjustedPer100, balls: r.pressureBalls } : r ? { value: null, balls: r.pressureBalls } : null);
  return {
    listSrNo: p.listSrNo, setNo: p.setNo, setCode: p.setCode, name: p.displayName, country: p.country, overseas: p.overseas, age: p.age,
    specialism: p.specialism, role: ROLE_OF[p.specialism], battingHand: p.battingHand, bowlingStyle: p.bowlingStyle, bowlingStyleRegister: p.bowlingStyleRegister ?? null, cappedStatus: p.cappedStatus,
    reservePriceLakh: p.reservePriceLakh, team2026: p.team2026, iplCaps: p.iplCaps, t20Caps: p.t20Caps,
    identity: p.identity.status, canonicalId: p.identity.canonicalId,
    coverage: p.coverage.status, daysSinceLastMatch: p.coverage.daysSinceLastMatch, lastMatch: formOf(p)?.lastMatch ?? null,
    last10: w ? { matches: w.last10.matches, runs: w.last10.batting.runs, strikeRate: w.last10.batting.strikeRate, wickets: w.last10.bowling.wickets, economy: w.last10.bowling.economy } : null,
    season1Matches: w?.season1.matches ?? null,
    pressure: pr ? { batting: q(pr.batting), bowling: q(pr.bowling) } : null,
    // Shared market estimate (Auction Nexus), the same figure every auction page shows.
    expectedLakh: (() => { const m = marketFor(p); return m.source === "forecast" ? m.p50 : null; })(),
    jobs: jobsOf(p),
    soldLikelihood: marketFor(p).sold,
    fitTop: p.fit ? p.fit.teams.filter((t) => t.runsPerMatch > 0).slice(0, 3).map((t) => ({ team: t.team, runsPerMatch: t.runsPerMatch })) : null,
    v10: getPlayerV10Profile(p.listSrNo),
    last10Series: formOf(p)?.log.map((m) => ({ runs: m.batting?.runs ?? null, wickets: m.bowling ? m.bowling.wickets : null, outcome: m.outcome ?? null })) ?? null,
  };
}

/** Model valuation from the published intelligence snapshot, when the player is in it. Always labelled an estimate. */
export function modelValuation(p: RegistryPlayer) {
  const s = p.identity.canonicalId ? getSnapshotPlayer(p.identity.canonicalId) : null;
  if (!s) return null;
  return { modelVersion: getSnapshot()?.version ?? null, label: "Model estimate, not a prediction of the auction result", marketLakh: s.market.lakh, lowLakh: s.market.low, highLakh: s.market.high, factors: s.market.factors };
}

export interface RegistryQuery {
  q?: string; set?: string; role?: string; country?: string; overseas?: boolean; capped?: string; coverage?: string; identity?: string;
  need?: string; minMatches?: number; pressure?: "batting" | "bowling"; job?: string; bowling?: "pace" | "spin"; batHand?: "LHB" | "RHB"; bowlArm?: "left" | "right"; maxExpected?: number; fitTeam?: string; roles?: string; cohort?: string; sort?: "showcase" | "showcaseForm" | "youngTalent" | "stalwarts" | "list" | "reserve" | "runs" | "wickets" | "pressure" | "recent" | "value" | "fit" | "age"; page?: number; pageSize?: number;
}
/** The registry's filter semantics, shared by the registry list and Scout Lab. */
export function filterPlayers(players: RegistryPlayer[], query: RegistryQuery) {
  const q = query.q ? normName(query.q) : "";
  return players.filter((p) =>
    !isWithdrawn(p.listSrNo) &&
    (!q || normName(p.displayName).includes(q)) &&
    (!query.set || p.setCode === query.set || String(p.setNo) === query.set) &&
    (!query.role || ROLE_OF[p.specialism] === query.role || p.specialism === query.role) &&
    (!query.country || p.country === query.country) &&
    (query.overseas == null || p.overseas === query.overseas) &&
    (!query.capped || p.cappedStatus === query.capped) &&
    (!query.coverage || p.coverage.status === query.coverage) &&
    (!query.identity || p.identity.status === query.identity) &&
    (!query.need || needGroups(p).includes(query.need)) &&
    (!query.minMatches || (formOf(p)?.windows.season3.matches ?? 0) >= query.minMatches) &&
    (!query.pressure || (p.pressure.status === "computed" && p.pressure[query.pressure].status === "qualified")) &&
    (!query.job || !!jobsOf(p)?.main.includes(query.job)) &&
    (!query.bowling || bowlingGroup(p) === query.bowling) &&
    (!query.batHand || (p.battingHand ?? "").toUpperCase().startsWith(query.batHand === "LHB" ? "L" : "R")) &&
    (!query.bowlArm || (query.bowlArm === "left" ? /left/i.test(p.bowlingStyle ?? "") : !!p.bowlingStyle && !/left/i.test(p.bowlingStyle))) &&
    (query.maxExpected == null || (modelValuation(p)?.marketLakh ?? p.reservePriceLakh) <= query.maxExpected) &&
    showcaseMatch(p.listSrNo, listParam(query.roles), listParam(query.cohort)));
}
export function queryRegistry(query: RegistryQuery) {
  const r = getRegistry();
  if (!r) return null;
  let rows = filterPlayers(r.players, query);
  const fitOf = (p: RegistryPlayer) => (query.fitTeam ? p.fit?.teams.find((t) => t.team === query.fitTeam)?.runsPerMatch : p.fit?.teams[0]?.runsPerMatch) ?? -99;
  const last10 = (p: RegistryPlayer) => formOf(p)?.windows.last10;
  const pv = (p: RegistryPlayer) => { const x = p.pressure.status === "computed" ? p.pressure[query.pressure ?? "batting"] : null; return x?.status === "qualified" ? x.adjustedPer100 : -Infinity; };
  const sorters: Record<string, (a: RegistryPlayer, b: RegistryPlayer) => number> = {
    list: (a, b) => a.listSrNo - b.listSrNo,
    reserve: (a, b) => b.reservePriceLakh - a.reservePriceLakh || a.listSrNo - b.listSrNo,
    runs: (a, b) => (last10(b)?.batting.runs ?? -1) - (last10(a)?.batting.runs ?? -1) || a.listSrNo - b.listSrNo,
    wickets: (a, b) => (last10(b)?.bowling.wickets ?? -1) - (last10(a)?.bowling.wickets ?? -1) || (last10(a)?.bowling.economy ?? 99) - (last10(b)?.bowling.economy ?? 99),
    pressure: (a, b) => pv(b) - pv(a) || a.listSrNo - b.listSrNo,
    value: (a, b) => (modelValuation(b)?.marketLakh ?? -1) - (modelValuation(a)?.marketLakh ?? -1) || a.listSrNo - b.listSrNo,
    fit: (a, b) => fitOf(b) - fitOf(a) || a.listSrNo - b.listSrNo,
    age: (a, b) => (a.age ?? 99) - (b.age ?? 99) || a.listSrNo - b.listSrNo,
    recent: (a, b) => (a.coverage.daysSinceLastMatch ?? 1e9) - (b.coverage.daysSinceLastMatch ?? 1e9) || a.listSrNo - b.listSrNo,
  };
  const sort = query.sort ?? "list";
  if (sort in SHOWCASE_SORTS) { const cmp = showcaseComparator(sort as ShowcaseSort, listParam(query.roles)); rows = [...rows].sort((a, b) => cmp(a.listSrNo, b.listSrNo)); }
  else rows = [...rows].sort(sorters[sort] ?? sorters.list);
  const showcaseFacets = showcaseCounts({ forRoles: filterPlayers(r.players, { ...query, roles: undefined }).map((p) => p.listSrNo), forCohorts: filterPlayers(r.players, { ...query, cohort: undefined }).map((p) => p.listSrNo) });
  const pageSize = Math.min(400, Math.max(1, query.pageSize ?? 50)), page = Math.max(1, query.page ?? 1);
  const facet = (f: (p: RegistryPlayer) => string) => Object.entries(r.players.reduce<Record<string, number>>((m, p) => ((m[f(p)] = (m[f(p)] ?? 0) + 1), m), {})).map(([value, count]) => ({ value, count }));
  return {
    meta: meta(r),
    total: rows.length, page, pageSize, pages: Math.max(1, Math.ceil(rows.length / pageSize)),
    facets: {
      sets: [...new Map(r.players.map((p) => [p.setCode, { value: p.setCode, setNo: p.setNo }])).values()],
      showcase: showcaseFacets, roles: facet((p) => ROLE_OF[p.specialism]), countries: facet((p) => p.country), capped: facet((p) => p.cappedStatus), coverage: facet((p) => p.coverage.status), identity: facet((p) => p.identity.status),
    },
    rows: rows.slice((page - 1) * pageSize, page * pageSize).map((p) => ({ ...compactRow(p), showcase: showcaseRow(p.listSrNo) })),
  };
}

export function meta(r: Registry) {
  return { version: r.version, builtAt: r.builtAt, cutoff: r.cutoff, source: r.source, warehouse: r.warehouse, pressure: r.pressure, definitions: r.definitions, summary: r.summary, count: r.players.length, roleDna: r.roleDna ?? null, teams2027: r.teams2027 ?? null, fitModel: r.fitModel ?? null };
}

export function dossier(srNo: number) {
  const r = getRegistry();
  const p = r?.players.find((x) => x.listSrNo === srNo);
  if (!r || !p) return null;
  return { meta: meta(r), player: p, valuation: modelValuation(p), market: marketFor(p), showcase: showcaseRow(p.listSrNo) };
}
