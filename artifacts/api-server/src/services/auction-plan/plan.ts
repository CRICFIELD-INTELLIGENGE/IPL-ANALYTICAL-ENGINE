import { HANDBOOKS, HANDBOOK_VERSION, recruitmentCap, setReason, paceCombinations, recallProximity } from "./handbook";
// Dynamic Auction Planning — the one shared auction-intelligence service (Squad HQ, Scout Lab, War Room, Squad Builder).
// Builds on: the official registry (players, sets, reserves, cricket evidence), the Auction Nexus Monte Carlo
// (market price ranges, likely buyers, order effect) and the curated franchise mandates. It adds the mandate layer:
// who fits which requirement, budgets, set roadmaps, the demand matrix, ripple effects and accelerated shortlists.
// Official state and scenario events are kept apart: a scenario never changes the official squads.
import { AUCTION_PROCEDURE } from "./auction-procedure";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getRegistry, registryPath, needGroups, type RegistryPlayer } from "../auction-2027/registry";
import { DEFAULT_CONFIG, increment, MANDATE_PULL, presentationOdds, type Observed, type PresentationOdds } from "../auction-nexus/engine";
import { buildInputs, readObserved } from "../auction-nexus/build";
import { evaluatePathways, type PathwayResult } from "./pathways";
import { getSnapshotPlayer, retained2027 } from "../intelligence/service";
import type { SquadCandidate } from "../intelligence/squad-optimizer";
import { evaluate as evaluatePolicy, POLICY_SHARES, recommendPolicy, type PolicyKey, type PolicyResult, type PolicyEval } from "./policy";
import { optimiseCombo, type ComboCand, type ComboRole } from "./combo";
import intelJson from "../../../data/retention/franchise-intelligence-2027.json";
import { parseMandate, suitability, keyMetrics, battingSlots, slotText, candidateGroup, GROUP_ORDER, GROUP_LABEL, type Group, type Mandate, type Metric, type Requirement, type Suitability, nexusGroup } from "./requirement";
import { boardSplitForRequirement } from "../auction-2027/v10-rankings";
import { computeDynamicBudget } from "./war-room-engine";
import { getFranchiseStrategy } from "./franchise-strategy";
import { resolveBaseline, type BaselineContingencies, type ResolvedBaseline } from "./baseline";
import { loadOfficialAuctionState, unlistedResults, type OfficialOnBlock } from "./official-state";
export type { BaselineContingencies, ResolvedBaseline };

export const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"] as const;
export type Team = (typeof TEAMS)[number];
export const isTeam = (t: string): t is Team => (TEAMS as readonly string[]).includes(t);
export const STRATEGIES = ["balanced", "aggressive", "hybrid", "premium-first", "value-first", "specialist", "youth", "overseas", "indian-core"] as const;
export type Strategy = (typeof STRATEGIES)[number];

export type PlayerStatus = "not_presented" | "sold" | "unsold" | "withdrawn" | "deferred";
export type AuctionEvent = (
  | { type: "sold"; srNo: number; team: Team; priceLakh: number }
  | { type: "unsold"; srNo: number }
  | { type: "withdrawn"; srNo: number }
  | { type: "deferred"; srNo: number }
  | { type: "nominated"; srNos: number[] }
  | { type: "phase"; phase: "regular" | "accelerated" | "complete" }
) & { eventId?: string };
export class ScenarioError extends Error {}

const MIN_BID = 30; // lowest reserve on the official list (lakh)
export { PRIO_W } from "./requirement";
import { PRIO_W, rankKey, alternativeRoutesOf } from "./requirement";
const STRETCH = { P0: 1.6, P1: 1.3, P2: 1.1, P3: 1 } as const;
/** A budget policy choice: a standard Priority–Flexibility split, or a custom priority share (0–1). Absent = the recommended policy. */
export type PolicyChoice = { key: PolicyKey; share?: number } | null;

// ---- inputs ---------------------------------------------------------------------------------------
// The market estimate is the shared one (Auction Nexus, Scout Lab, valuation pages read the same).
import { marketFor, type Market, type Widen } from "../auction-nexus/market";
export type { Market };
type NexusTeam = { team: Team; purseLakh: number; squad: number; overseas: number; slots: number; overseasSlots: number; sim?: { mandateFill?: Record<string, Fill> } };
/** How Auction Nexus filled one priority across its simulated auctions. */
export interface Fill { filled: number; by: { id: number; name: string; set: string; setNo: number; share: number; priceP50: number }[] }
type NexusPlayer = { id: number; sold: number; price: { p10: number | null; p50: number | null; p90: number | null } | null; buyers: { team: string; share: number }[]; bidders: number; war: number; order?: { earlyPrice: number | null; latePrice: number | null }; orderSensitivity: number | null };

let nexusCache: { mtime: number; checked: number; version: string; teams: Map<Team, NexusTeam>; players: Map<number, NexusPlayer>; market: Map<number, Market> } | null = null;
function nexus() {
  if (nexusCache && Date.now() - nexusCache.checked < 5000) return nexusCache; // re-stat at most every 5 s
  const fp = path.join(path.dirname(registryPath()), "nexus.json");
  const mtime = fs.statSync(fp).mtimeMs;
  if (!nexusCache || nexusCache.mtime !== mtime) {
    const raw = JSON.parse(fs.readFileSync(fp, "utf8")) as { version: string; teams: NexusTeam[]; players: NexusPlayer[] };
    nexusCache = { mtime, checked: Date.now(), version: raw.version, teams: new Map(raw.teams.map((t) => [t.team, t])), players: new Map(raw.players.map((p) => [p.id, p])), market: new Map() };
  }
  nexusCache.checked = Date.now();
  return nexusCache;
}
// Publish gates from the 2026 replay (scripts/auction-nexus/build.ts). Missing file = nothing validated.
export interface Gates { saleChance: boolean; pricePoint: boolean; priceRange: boolean; likelyBuyer: boolean; teamSpendRange: boolean }
let gateCache: { mtime: number; gates: Gates; widen: Widen } | null = null;
export function validation() {
  const fp = path.join(path.dirname(registryPath()), "backtest-2026.json");
  const mtime = fs.existsSync(fp) ? fs.statSync(fp).mtimeMs : 0;
  if (!gateCache || gateCache.mtime !== mtime) {
    const raw = mtime ? (JSON.parse(fs.readFileSync(fp, "utf8")) as { gates: Gates; range: { widenLow?: number; widenHigh?: number; widenHighCheap?: number } }) : null;
    gateCache = { mtime, gates: raw?.gates ?? { saleChance: false, pricePoint: false, priceRange: false, likelyBuyer: false, teamSpendRange: false }, widen: { low: raw?.range.widenLow ?? 1, high: raw?.range.widenHigh ?? 1, highCheap: raw?.range.widenHighCheap ?? raw?.range.widenHigh ?? 1 } };
  }
  return gateCache;
}
const marketMemo = new WeakMap<RegistryPlayer, { v: string; m: Market }>();
/** Canonical price, reused per player object until the Nexus file changes. */
export const marketOf = (p: RegistryPlayer): Market => { const v = nexus().version, hit = marketMemo.get(p); if (hit?.v === v) return hit.m; const m = marketFor(p); marketMemo.set(p, { v, m }); return m; };

// ---- scenario intelligence ------------------------------------------------------------------------
// One versioned result per auction state, read by plans, the ledger, Buy Now, Competition Index and Price Lab: prices
// reconciled with financially credible demand, and presentation odds simulated from that same state.

let floorMemo: { v: string; m: Map<string, number> } | null = null;
/** Cheapest credible (50+) low-end canonical price for a role: what the team must keep back to still fill it. */
function mandateFloor(q: Requirement): number {
  const c = ctx();
  if (floorMemo?.v !== c.version) floorMemo = { v: c.version, m: new Map() };
  let f = floorMemo.m.get(q.mandateId);
  if (f == null) {
    f = Infinity;
    for (const [sr, s] of c.suit.get(q.mandateId) ?? []) if (s.score >= 50) f = Math.min(f, marketOf(c.bySr.get(sr)!).p10);
    if (!Number.isFinite(f)) f = MIN_BID;
    floorMemo.m.set(q.mandateId, f);
  }
  return f;
}
/**
 * The most a team can pay for him now without breaking its other must-have roles: purse, minus the floors of its other
 * open P0/P1 roles he does not fill, minus the minimum price for every other slot it still has to fill. Null when a hard
 * rule stops it: no squad or overseas slot, he is gone, or he fits none of its open roles at 50+.
 */
const teamOpenMemo = new WeakMap<State, Map<Team, { open: Requirement[]; floor: Map<string, number> }>>();
function teamOpen(st: State, t: Team, c: Ctx) {
  let m = teamOpenMemo.get(st); if (!m) { m = new Map(); teamOpenMemo.set(st, m); }
  let x = m.get(t);
  if (!x) { const open = (c.reqs.get(t) ?? []).filter((q) => st.teams[t].filled[q.mandateId] == null); x = { open, floor: new Map(open.map((q) => [q.mandateId, mandateFloor(q)])) }; m.set(t, x); }
  return x;
}
export function bidCeiling(st: State, t: Team, sr: number, c: Ctx = ctx()): number | null {
  const p = c.bySr.get(sr)!, ts = st.teams[t];
  if (!available(st, sr) || ts.slots < 1 || (p.overseas && ts.overseasSlots < 1)) return null;
  const { open, floor } = teamOpen(st, t, c);
  const fits = open.filter((q) => (c.suit.get(q.mandateId)?.get(sr)?.score ?? 0) >= 50);
  if (!fits.length) return null;
  const others = open.filter((q) => !fits.includes(q) && (q.priority === "P0" || q.priority === "P1"));
  const keep = others.reduce((a, q) => a + floor.get(q.mandateId)!, 0) + MIN_BID * Math.max(0, ts.slots - 1 - others.length);
  return recruitmentCap(t, p.overseas, needGroups(p), marketOf(p).p50, Math.max(0, ts.purse - keep), ts.bought.map(b => { const player = c.bySr.get(b.srNo)!; return {groups:needGroups(player),overseas:player.overseas,price:b.priceLakh}; }));
}
export type Afford = "comfortable" | "feasible" | "stretch" | "inaccessible";
/** Comfortable: his high-end price fits the ceiling; feasible: the median does; stretch: only the low end does. */
export const affordClass = (ceiling: number, m: { p10: number; p50: number; p90: number }): Afford =>
  m.p90 <= ceiling ? "comfortable" : m.p50 <= ceiling ? "feasible" : m.p10 <= ceiling ? "stretch" : "inaccessible";
/** One franchise as a bidder for one player in this state. blocked = a hard rule stops it (he is gone, no squad or
 *  overseas slot, or his reserve leaves too little purse to fill the squad at base price); afford null = no open role he
 *  fits at 50+. Otherwise the ceiling against this state's price range. */
export type Bidder = { ceilingLakh: number | null; afford: Afford | "blocked" | null };
export function bidderAt(st: State, t: Team, sr: number, c: Ctx = ctx()): Bidder {
  const p = c.bySr.get(sr)!, ts = st.teams[t];
  if (!available(st, sr) || ts.slots < 1 || (p.overseas && ts.overseasSlots < 1) || p.reservePriceLakh > ts.purse - MIN_BID * Math.max(0, ts.slots - 1)) return { ceilingLakh: null, afford: "blocked" };
  const cap = bidCeiling(st, t, sr, c);
  return cap == null ? { ceilingLakh: null, afford: null } : { ceilingLakh: cap, afford: affordClass(cap, marketAt(st, p)) };
}
/** Financially credible demand: teams with an open role he fits at 50+ whose ceiling reaches his low-end price. */
function demandAt(st: State, sr: number, p10: number, c: Ctx = ctx()) { let n = 0; for (const t of TEAMS) { const cap = bidCeiling(st, t, sr, c); if (cap != null && cap >= p10) n++; } return n; }
export const effectiveDemand = (st: State, sr: number, c: Ctx = ctx()) => demandAt(st, sr, marketOf(c.bySr.get(sr)!).p10, c);

export const RECONCILE = { maxIterations: 6, toleranceLakh: 1, bounds: [0.5, 1.5] as const };
export type ScenarioMarket = Market & { scenario?: { demand: number; officialDemand: number; factor: number } };
export interface ScenarioIntel { version: string; scenarioEvents: number; iterations: number; converged: boolean; ms: number; price: Map<number, ScenarioMarket>; demand: Map<number, number> }
const intelMemo = new WeakMap<State, ScenarioIntel>();
let officialDemand: { key: string; m: Map<number, number> } | null = null;
const scenarioOnly = (st: State) => st.events.filter((e) => e.source === "scenario");
const stateKey = (st: State) => `${ctx().version}|${JSON.stringify(st.events.map((e) => [e.source, e.type, (e as { srNo?: number }).srNo ?? (e as { srNos?: number[] }).srNos ?? (e as { phase?: string }).phase ?? null, (e as { team?: string }).team ?? null, (e as { priceLakh?: number }).priceLakh ?? null]))}`;

/**
 * Bounded price-demand reconciliation for one auction state. Official state: the canonical Nexus prices. Scenario:
 * start from canonical; demand_k = teams whose ceiling reaches price_k's low end; price_k+1 = the canonical range above
 * reserve scaled by (demand_k + 1) / (official demand + 1), bounded; stop when no median moves more than the tolerance,
 * or after maxIterations (the last prices are kept and marked not converged). Ceilings never read prices, so the loop
 * cannot feed back into plans, and plans read its result.
 * shortcut: scales the simulated range rather than re-simulating prices per scenario; rebuild the Nexus for real results.
 */
export function scenarioIntel(st: State): ScenarioIntel {
  const hit = intelMemo.get(st); if (hit) return hit;
  const t0 = Date.now(), c = ctx();
  const price = new Map<number, ScenarioMarket>(), demand = new Map<number, number>();
  let iterations = 0, converged = true;
  if (st.events.length) {
    const hasScenario = scenarioOnly(st).length > 0;
    const ref = hasScenario ? buildState() : ({ ...st, events: [], phase: "regular" as const, status: new Map(c.players.map((p) => [p.listSrNo, "not_presented" as PlayerStatus])), nominated: new Set<number>(), teams: Object.fromEntries(TEAMS.map((t) => { const b = st.baseline.teams[t]; return [t, { purse: b.purseLakh, slots: b.slots, overseasSlots: b.overseasSlots, bought: [], filled: {} }]; })) as unknown as Record<Team, TeamState> });
    const okey = hasScenario ? `${c.version}|${ref.officialHash}|${ref.events.length}` : `${c.version}|baseline`;
    if (officialDemand?.key !== okey) officialDemand = { key: okey, m: new Map(c.players.map((p) => [p.listSrNo, effectiveDemand(ref, p.listSrNo, c)])) };
    const live = c.players.filter((p) => available(st, p.listSrNo));
    for (const p of live) price.set(p.listSrNo, marketOf(p));
    converged = false;
    while (iterations < RECONCILE.maxIterations) {
      iterations++;
      let moved = 0;
      for (const p of live) {
        const sr = p.listSrNo, base = marketOf(p), d = demandAt(st, sr, price.get(sr)!.p10, c), d0 = officialDemand.m.get(sr) ?? 0;
        demand.set(sr, d);
        const f = Math.max(RECONCILE.bounds[0], Math.min(RECONCILE.bounds[1], (d + 1) / (d0 + 1))), r = p.reservePriceLakh;
        const adj = (x: number) => Math.max(r, Math.round(r + (x - r) * f));
        const next: ScenarioMarket = d === d0 ? base : { ...base, p10: adj(base.p10), p50: adj(base.p50), p90: adj(base.p90), scenario: { demand: d, officialDemand: d0, factor: +f.toFixed(2) } };
        if (Math.abs(next.p50 - price.get(sr)!.p50) > RECONCILE.toleranceLakh) moved++;
        price.set(sr, next);
      }
      if (!moved) { converged = true; break; }
    }
  }
  const out: ScenarioIntel = { version: "intel." + crypto.createHash("sha256").update(stateKey(st)).digest("hex").slice(0, 10), scenarioEvents: scenarioOnly(st).length, iterations, converged, ms: Date.now() - t0, price, demand };
  intelMemo.set(st, out);
  return out;
}
/** The one price every module reads for this state. */
export function marketAt(st: State, p: RegistryPlayer): ScenarioMarket { return scenarioIntel(st).price.get(p.listSrNo) ?? marketOf(p); }

export type Presentation = PresentationOdds;
let presMemo: Map<number, Presentation> | null | undefined;
/** Pre-auction simulated presentation odds (scripts/auction-2027/build-presentation.ts); null when not built. */
export function presentationOf(sr: number): Presentation | null {
  if (presMemo === undefined) {
    const f = path.join(path.dirname(registryPath()), "presentation.json");
    presMemo = fs.existsSync(f) ? new Map((JSON.parse(fs.readFileSync(f, "utf8")).players as Presentation[]).map((x) => [x.srNo, x])) : null;
  }
  return presMemo?.get(sr) ?? null;
}
export const SCENARIO_SIM = { runs: 300, seed: 2027, regularThrough: AUCTION_PROCEDURE.regularThroughLot };
const presCache = new Map<string, { ms: number; valid: number; odds: Map<number, Presentation> }>();
let inputsMemo: { v: string; inputs: ReturnType<typeof buildInputs> } | null = null;
/**
 * Presentation odds for this state. Official: the pre-auction file. Scenario: the rest of the auction simulated from the
 * official results plus the scenario's (same engine, presentation mode), so nomination demand follows what each team has
 * bought, lost and can still afford. Cached per state. Model frequencies, not calibrated probabilities.
 */
export function presentationAt(st: State): { scenario: boolean; ms: number; valid: number; odds: Map<number, Presentation> } | null {
  if (!scenarioOnly(st).length) { presentationOf(0); return presMemo ? { scenario: false, ms: 0, valid: 0, odds: presMemo } : null; }
  const key = stateKey(st);
  let hit = presCache.get(key);
  if (!hit) {
    const t0 = Date.now(), c = ctx();
    if (inputsMemo?.v !== c.version) inputsMemo = { v: c.version, inputs: buildInputs() };
    const gone = new Set(scenarioOnly(st).filter((e) => e.type === "withdrawn").map((e) => e.srNo));
    const observed: Observed[] = [...readObserved(), ...scenarioOnly(st).flatMap((e): Observed[] =>
      e.type === "sold" ? [{ id: e.srNo, team: e.team as Observed["team"], price: e.priceLakh }] : e.type === "unsold" ? [{ id: e.srNo, team: null, price: null }] : [])];
    const { lots, teams } = inputsMemo.inputs;
    const r = presentationOdds(lots.filter((l) => !gone.has(l.id)), teams, { ...DEFAULT_CONFIG, runs: SCENARIO_SIM.runs, seed: SCENARIO_SIM.seed, regularThrough: SCENARIO_SIM.regularThrough }, observed);
    hit = { ms: Date.now() - t0, valid: r.valid, odds: new Map(r.players.map((x) => [x.srNo, x])) };
    if (presCache.size > 20) presCache.clear();
    presCache.set(key, hit);
  }
  return { scenario: true, ...hit };
}
/** Chance he comes up from here: gone = 0; nominated, or still due in the regular rounds = 1; unsold = recall odds;
 *  otherwise the simulated presentation odds for this state. Actual nominations override the forecast. */
export function presentedChance(st: State, sr: number): number {
  const s = st.status.get(sr);
  if (s === "sold" || s === "withdrawn") return 0;
  if (st.nominated.has(sr)) return 1;
  const pr = presentationAt(st)?.odds.get(sr);
  if (!pr) return 1; // shortcut: no odds built = treat as callable
  if (s === "unsold" || s === "deferred") return pr.recalled ?? pr.presented;
  if (!pr.accelerated && st.phase === "regular" && s === "not_presented") return 1;
  return pr.presented;
}

type Ctx = { version: string; players: RegistryPlayer[]; bySr: Map<number, RegistryPlayer>; reqs: Map<Team, Requirement[]>; suit: Map<string, Map<number, Suitability>>; sets: { setNo: number; code: string }[] };
let ctxCache: Ctx | null = null;
/** Registry + mandates + the full mandate × player suitability table, built once per registry/nexus version. */
export function ctx(): Ctx {
  const reg = getRegistry();
  if (!reg) throw new Error("Auction registry missing");
  const version = `${reg.version}|${nexus().version}`;
  if (ctxCache?.version === version) return ctxCache;
  const reqs = new Map<Team, Requirement[]>();
  for (const t of (intelJson as unknown as { teams: { team: string; mandates: Mandate[] }[] }).teams) if (isTeam(t.team)) reqs.set(t.team, t.mandates.map((m) => parseMandate(m, t.team)));
  const suit = new Map<string, Map<number, Suitability>>();
  for (const rs of reqs.values()) for (const q of rs) {
    const m = new Map<number, Suitability>();
    for (const p of reg.players) { const s = suitability(p, q); if (s) m.set(p.listSrNo, s); }
    suit.set(q.mandateId, m);
  }
  const sets = [...new Map(reg.players.map((p) => [p.setNo, { setNo: p.setNo, code: p.setCode }])).values()].sort((a, b) => a.setNo - b.setNo);
  ctxCache = { version, players: reg.players, bySr: new Map(reg.players.map((p) => [p.listSrNo, p])), reqs, suit, sets };
  return ctxCache;
}

// ---- canonical state (event-sourced) --------------------------------------------------------------
export interface TeamState { purse: number; slots: number; overseasSlots: number; bought: { srNo: number; priceLakh: number; mandateId: string | null; source: "official" | "scenario" }[]; filled: Record<string, number> }
export interface State {
  version: string;
  officialHash: string;
  phase: "regular" | "accelerated" | "complete";
  status: Map<number, PlayerStatus>;
  nominated: Set<number>;
  teams: Record<Team, TeamState>;
  events: (AuctionEvent & { seq: number; source: "official" | "scenario" })[];
  baseline: ResolvedBaseline;
  onBlock: OfficialOnBlock | null;
  lastConfirmedUpdate: string | null;
  auctionStarted: boolean;
  auctionCompleted: boolean;
  /** Confirmed real-world results our stored purse/squad could not hold: applied as far as possible and listed here for reconciliation. */
  discrepancies: { srNo: number; team: Team; priceLakh: number; issues: string[] }[];
}

/** Verified results only (canonical official event stream: live-results, desk updates, official events). Never simulated bids. */
export function officialEvents(): AuctionEvent[] {
  return loadOfficialAuctionState().events;
}

export function buildState(scenario: AuctionEvent[] = [], contingencies?: BaselineContingencies): State {
  const c = ctx();
  const base = resolveBaseline(contingencies);
  const official = loadOfficialAuctionState();
  const unavailableSet = new Set(base.unavailablePlayers.map((n) => n.toLowerCase()));
  const st: State = {
    version: `${c.version}|${base.version}`,
    officialHash: official.officialHash,
    phase: "regular",
    status: new Map(c.players.map((p) => [p.listSrNo, unavailableSet.has(p.displayName.toLowerCase()) ? ("withdrawn" as PlayerStatus) : ("not_presented" as PlayerStatus)])),
    nominated: new Set(),
    teams: Object.fromEntries(TEAMS.map((t) => { const b = base.teams[t]; return [t, { purse: b.purseLakh, slots: b.slots, overseasSlots: b.overseasSlots, bought: [] as TeamState["bought"], filled: {} as TeamState["filled"] }]; })) as Record<Team, TeamState>,
    events: [],
    baseline: base,
    onBlock: official.onBlock,
    lastConfirmedUpdate: official.lastConfirmedUpdate,
    auctionStarted: official.auctionStarted,
    auctionCompleted: official.auctionCompleted,
    discrepancies: [],
  };
  const seenEventIds = new Set<string>();
  const apply = (e: AuctionEvent, source: "official" | "scenario") => {
    if (e.eventId) {
      if (seenEventIds.has(e.eventId)) return;
      seenEventIds.add(e.eventId);
    }
    const at = `event ${st.events.length + 1}`;
    if ("srNo" in e && !c.bySr.has(e.srNo)) throw new ScenarioError(`${at}: no player #${e.srNo} on the official list`);
    if (e.type === "sold") {
      const p = c.bySr.get(e.srNo)!, t = st.teams[e.team];
      if (!t) throw new ScenarioError(`${at}: unknown team ${e.team}`);
      const s = st.status.get(e.srNo);
      const issues: string[] = [];
      if (s === "sold" || s === "withdrawn") issues.push(`${p.displayName} is already ${s}`);
      if (e.priceLakh < p.reservePriceLakh) issues.push(`₹${e.priceLakh}L is below ${p.displayName}'s reserve ₹${p.reservePriceLakh}L`);
      if (e.priceLakh > t.purse) issues.push(`${e.team} has only ₹${t.purse}L left`);
      if (t.slots < 1) issues.push(`${e.team} has no squad slot left`);
      if (p.overseas && t.overseasSlots < 1) issues.push(`${e.team} has no overseas slot left`);
      if (issues.length) {
        // A scenario must be sound. A confirmed real-world result is a fact: keep it, clamp our model to it, and flag the gap.
        if (source !== "official") throw new ScenarioError(`${at}: ${issues[0]}`);
        st.discrepancies.push({ srNo: e.srNo, team: e.team, priceLakh: e.priceLakh, issues });
        if (s === "sold" || s === "withdrawn") return;
      }
      t.purse = Math.max(0, t.purse - e.priceLakh); t.slots = Math.max(0, t.slots - 1); if (p.overseas) t.overseasSlots = Math.max(0, t.overseasSlots - 1);
      // The purchase fills the open mandate he suits best (one player, one requirement).
      const open = (c.reqs.get(e.team) ?? []).filter((q) => t.filled[q.mandateId] == null);
      let best: { id: string; score: number } | null = null;
      for (const q of open) { const s2 = c.suit.get(q.mandateId)!.get(e.srNo); if (s2 && s2.score >= 35 && (!best || s2.score * PRIO_W[q.priority] > best.score)) best = { id: q.mandateId, score: s2.score * PRIO_W[q.priority] }; }
      if (best) { t.filled[best.id] = e.srNo; for (const alt of alternativeRoutesOf(best.id)) t.filled[alt] ??= e.srNo; }
      t.bought.push({ srNo: e.srNo, priceLakh: e.priceLakh, mandateId: best?.id ?? null, source });
      st.status.set(e.srNo, "sold");
    } else if (e.type === "unsold" || e.type === "withdrawn" || e.type === "deferred") {
      if (e.type !== "withdrawn" && st.status.get(e.srNo) === "withdrawn") throw new ScenarioError("Withdrawn lots cannot be marked unsold or deferred");
      if (st.status.get(e.srNo) === "sold") throw new ScenarioError(`${at}: #${e.srNo} is already sold`);
      st.status.set(e.srNo, e.type);
    } else if (e.type === "nominated") {
      for (const n of e.srNos) { if (!c.bySr.has(n)) throw new ScenarioError(`${at}: no player #${n}`); st.nominated.add(n); }
    } else st.phase = e.phase;
    st.events.push({ ...e, seq: st.events.length + 1, source });
  };
  for (const e of official.events) apply(e, "official");
  for (const u of unlistedResults()) {
    const t = st.teams[u.team as Team];
    if (!t) continue;
    t.purse = Math.max(0, t.purse - u.priceLakh!); t.slots = Math.max(0, t.slots - 1); if (u.overseas) t.overseasSlots = Math.max(0, t.overseasSlots - 1);
  }
  for (const e of scenario) apply(e, "scenario");
  return st;
}

/** Can still be bought: never presented (regular rounds), or unsold / deferred once accelerated rounds start. */
export function available(st: State, srNo: number): boolean {
  const s = st.status.get(srNo);
  if (s === "not_presented") return true;
  if (s === "unsold" || s === "deferred") return st.phase === "accelerated" && (st.nominated.size === 0 || st.nominated.has(srNo));
  return false;
}

// ---- franchise plan -------------------------------------------------------------------------------
export const floorToLadder = (v: number) => { if (!Number.isFinite(v) || v < MIN_BID) return 0; let p = MIN_BID; while (p + increment(p) <= v) p += increment(p); return p; };
export interface Candidate { group: Group; groupLabel: string; pathway: string; srNo: number; name: string; set: string; setNo: number; country: string; overseas: boolean; age: number | null; reserveLakh: number; score: number; evidence: Suitability["evidence"]; reasons: string[]; v10: Suitability["v10"] | null; market: Market; maxBidLakh: number | null;
  /** What he is worth to this franchise: price if sold × the same fit premium the Nexus agents apply (1 + MANDATE_PULL × fit × priority weight). */
  acquisitionValueLakh: number; rivals: { team: Team; priority: string; mandateId: string }[]; orderClass: string; metrics?: Metric[]; slots?: string | null }
export interface Tactics { play: "go-early" | "be-patient" | "spread" | "hard-to-fill" | "steady"; headline: string; detail: string; fill: Fill | null }
export interface MandatePlan { /** false = this plan leaves the role to the auction (no affordable target) */ planned?: boolean; why?: string[]; tactics?: Tactics; req: Requirement; status: "open" | "filled"; filledBy: { srNo: number; name: string; priceLakh: number } | null; credible: number; plans: Candidate[]; others?: Candidate[]; budget: { minimum: number; recommended: number; comfortable: [number, number]; maximum: number; contingency: number } | null }

/** Other franchises whose open mandates want this player (suitability ≥ 50). */
function rivalsFor(st: State, srNo: number, except: Team) {
  const c = ctx(), out: Candidate["rivals"] = [];
  for (const t of TEAMS) {
    if (t === except || st.teams[t].slots < 1) continue;
    if (c.bySr.get(srNo)!.overseas && st.teams[t].overseasSlots < 1) continue;
    let best: Candidate["rivals"][number] | null = null;
    for (const q of c.reqs.get(t) ?? []) {
      if (st.teams[t].filled[q.mandateId] != null) continue;
      const s = c.suit.get(q.mandateId)!.get(srNo);
      if (!s || s.score < 50) continue;
      const rank = rankedFor(st, q).findIndex(([sr]) => sr === srNo); // a rival is a team that would actually shortlist him
      if (rank >= 0 && rank <= 4 && (!best || PRIO_W[q.priority] > PRIO_W[best.priority as keyof typeof PRIO_W])) best = { team: t, priority: q.priority, mandateId: q.mandateId };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => a.priority.localeCompare(b.priority));
}

/** Order effect from the Nexus runs (early vs late nomination within the set) plus how many teams hold him as a fallback. */
export function orderClass(m: Market, fallbackFor: number): string {
  if (fallbackFor >= 2 && (m.sensitivity ?? 0) >= 0.08) return "Demand-dependent fallback";
  if (m.early != null && m.late != null && m.late < m.early * 0.85) return "Late-round opportunity";
  if ((m.sensitivity ?? 0) >= 0.2) return "High order sensitivity";
  if ((m.sensitivity ?? 0) >= 0.08) return "Moderate order sensitivity";
  return m.source === "reserve" ? "Thin market: price set near reserve" : "Relatively stable demand";
}

// States are immutable once built, so rankings and plans are memoised per state object.
const rankMemo = new WeakMap<State, Map<string, [number, Suitability][]>>();
const planMemo = new WeakMap<State, Map<string, ReturnType<typeof computePlan>>>();
export function rankedFor(st: State, q: Requirement) {
  let m = rankMemo.get(st); if (!m) { m = new Map(); rankMemo.set(st, m); }
  let r = m.get(q.mandateId);
  if (!r) { r = computeRanked(st, q); m.set(q.mandateId, r); }
  return r;
}
/**
 * The mandate's candidate order. Approved-board members come first and keep the founder's order (his own board by rank, then the
 * other all-rounder orientation's board by rank); only players on no approved board are ordered by fit. Fit, price and
 * competition never reorder the approved boards. Hard eligibility was already applied when the suitability map was built.
 */
function computeRanked(st: State, q: Requirement): [number, Suitability][] { return orderCandidates(st, q, ctx().suit.get(q.mandateId)!); }
/** Same board-first order for any suitability map (a real mandate's, or a department's synthesised requirement). */
export function orderCandidates(st: State, q: Requirement, suit: Map<number, Suitability>): [number, Suitability][] {
  const c = ctx();
  const split = boardSplitForRequirement(q);
  const tier = (s: Suitability) => (!s.v10 ? 2 : split.primary.includes(s.v10.board as never) ? 0 : 1);
  const rank = (sr: number, s: Suitability) => { const g = groupOf(sr, q, s).group; return g === "direct" ? 0 : g === "conditional" ? 1 : 2; };
  return [...suit.entries()]
    .filter(([sr, s]) => (s.v10 || s.score >= 35) && available(st, sr))
    .sort((a, b) => {
      const ta = tier(a[1]), tb = tier(b[1]);
      if (ta !== tb) return ta - tb;
      if (ta < 2) return a[1].v10!.rank - b[1].v10!.rank || split.primary.indexOf(a[1].v10!.board as never) - split.primary.indexOf(b[1].v10!.board as never) || (a[0] - b[0]);
      return rank(a[0], a[1]) - rank(b[0], b[1]) || rankKey(b[1]) - rankKey(a[1]) || marketOf(c.bySr.get(a[0])!).p50 - marketOf(c.bySr.get(b[0])!).p50;
    });
}
/**
 * League-wide Plan A clash check. Each team's ladder is ranked on its own, so a cheap good fit can be Plan A for
 * several teams at once although only one can buy him. A player keeps Plan A for at most MAX_PLAN_A claimants (a
 * two-team bidding war is normal); weaker claims move to their next credible option (fit 50+, within PLAN_A_MARGIN
 * of him, expected price no more than 1.5x his + ₹50 L so the switch stays affordable) and keep him as Plan B. Claim strength: priority, then fit, then purse per open slot.
 * If a weaker claim has no such option, he stays its Plan A and the clash remains visible as rivals.
 */
export const MAX_PLAN_A = 2, PLAN_A_MARGIN = 12;
/** Each open mandate's own first choice before the clash fix: genuine preference, kept apart from the projected assignment. */
const firstMemo = new Map<string, Map<string, number>>();
export function originalPlanA(st: State): Map<string, number> {
  const key = stateKey(st), hit = firstMemo.get(key); if (hit) return hit;
  if (firstMemo.size > 30) firstMemo.clear();
  const out = new Map<string, number>();
  for (const t of TEAMS) for (const q of ctx().reqs.get(t) ?? []) if (st.teams[t].filled[q.mandateId] == null) {
    const first = rankedFor(st, q).find(([sr, s]) => { const g = groupOf(sr, q, s).group; return g === "direct" || g === "conditional"; });
    if (first) out.set(q.mandateId, first[0]);
  }
  firstMemo.set(key, out);
  return out;
}
const clashMemo = new WeakMap<State, Map<string, number>>();
export function resolvedPlanA(st: State): Map<string, number> {
  const hit = clashMemo.get(st); if (hit) return hit;
  type Claim = { team: Team; q: Requirement; ladder: [number, Suitability][]; i: number };
  const claims: Claim[] = [];
  for (const t of TEAMS) for (const q of ctx().reqs.get(t) ?? []) if (st.teams[t].filled[q.mandateId] == null) {
    const ladder = rankedFor(st, q).filter(([sr, s]) => { const g = groupOf(sr, q, s).group; return g === "direct" || g === "conditional"; });
    if (ladder.length) claims.push({ team: t, q, ladder, i: 0 });
  }
  const strength = (c: Claim) => [PRIO_W[c.q.priority], c.ladder[c.i][1].score, st.teams[c.team].purse / Math.max(1, st.teams[c.team].slots)];
  const stronger = (a: Claim, b: Claim) => { const x = strength(a), y = strength(b); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; };
  for (let pass = 0; pass < 50; pass++) {
    const by = new Map<number, Claim[]>();
    for (const c of claims) { const sr = c.ladder[c.i][0]; (by.get(sr) ?? by.set(sr, []).get(sr)!).push(c); }
    let moved = false;
    for (const list of by.values()) {
      if (list.length <= MAX_PLAN_A) continue;
      for (const c of list.sort(stronger).slice(MAX_PLAN_A)) {
        const cur = c.ladder[c.i][1].score, curP = marketOf(ctx().bySr.get(c.ladder[c.i][0])!).p50;
        const next = c.ladder.findIndex(([sr, s], k) => k > c.i && s.score >= 50 && s.score >= cur - PLAN_A_MARGIN && marketOf(ctx().bySr.get(sr)!).p50 <= curP * 1.5 + 50);
        if (next > 0) { c.i = next; moved = true; }
      }
    }
    // One player cannot fill two of the same team's positions. He stays on the role whose remaining credible options
    // (not already another claim's first choice) are scarcest; the other role moves to its next credible option.
    const taken = new Set(claims.map((c) => c.ladder[c.i][0]));
    const left = (c: Claim) => c.ladder.filter(([sr, s], k) => k > c.i && s.score >= 50 && !taken.has(sr)).length;
    for (const t of TEAMS) {
      const mine = claims.filter((c) => c.team === t), bySr = new Map<number, Claim[]>();
      for (const c of mine) (bySr.get(c.ladder[c.i][0]) ?? bySr.set(c.ladder[c.i][0], []).get(c.ladder[c.i][0])!).push(c);
      for (const list of bySr.values()) if (list.length > 1) {
        list.sort((a, b) => left(a) - left(b) || PRIO_W[b.q.priority] - PRIO_W[a.q.priority]);
        for (const c of list.slice(1)) { const next = c.ladder.findIndex(([sr], k) => k > c.i && !taken.has(sr)); if (next > 0) { c.i = next; taken.add(c.ladder[next][0]); moved = true; } }
      }
    }
    if (!moved) break;
  }
  const out = new Map(claims.map((c) => [c.q.mandateId, c.ladder[c.i][0]]));
  clashMemo.set(st, out);
  return out;
}
const groupMemo = new Map<string, { group: Group; pathway: string }>();
export function groupOf(sr: number, q: Requirement, s: Suitability) {
  const c = ctx(), k = `${c.version}|${q.mandateId}|${sr}`;
  let g = groupMemo.get(k);
  if (!g) { if (groupMemo.size > 50_000) groupMemo.clear(); g = candidateGroup(c.bySr.get(sr)!, q, s); groupMemo.set(k, g); }
  return g;
}

/**
 * Plan A–D are parallel recruitment strategies, not a price ladder. A = league clash-resolved first choices.
 * B = an equally competitive set of different targets (none of this team's Plan A players). C = adaptive: assumes every
 * league Plan A target is gone. D = contingency: skips every league Plan A and B target and takes the cheapest viable fit.
 * All four come from the auction State, so each purchase, price or missed target re-plans them.
 */
export type PlanKey = "A" | "B" | "C" | "D";
export const PLAN_KEYS: readonly PlanKey[] = ["A", "B", "C", "D"];
/** Each plan's default budget split (priority share of the spendable purse). */
export const PLAN_POLICY: Record<PlanKey, { key: PolicyKey; share?: number }> = { A: { key: "90:10" }, B: { key: "80:20" }, C: { key: "70:30" }, D: { key: "custom", share: 0.6 } };

/** Credible options for an open mandate, its league clash-resolved Plan A first. */
function aFirstLadder(st: State, q: Requirement): [number, Suitability][] {
  const raw = rankedFor(st, q).filter(([sr, s]) => { const g = groupOf(sr, q, s).group; return g === "direct" || g === "conditional"; });
  const a = resolvedPlanA(st).get(q.mandateId);
  const ai = a == null ? -1 : raw.findIndex(([sr]) => sr === a);
  return ai > 0 ? [raw[ai], ...raw.slice(0, ai), ...raw.slice(ai + 1)] : raw;
}

/**
 * Shared marquee fund. Aggressive: one pot for the 3 priciest P0/P1 departments, sized at the dearest Plan A's p90;
 * hybrid: the 2 priciest, sized at p50, with the other departments keeping their own budgets. The pot is spent once:
 * a marquee department bought above its floor takes the difference out of it, and what is left carries to the rest.
 * Departments and pot come from the pre-auction plan, so a purchase cannot re-create a fresh pot.
 */
export const MARQUEE = { aggressive: { depts: 3, at: "p90" }, hybrid: { depts: 2, at: "p50" } } as const;
const marqueeMemo = new Map<string, { fund: number; depts: string[]; floors: Map<string, number> } | null>();
function marqueeBase(team: Team, strategy: "aggressive" | "hybrid") {
  const k = `${ctx().version}|${team}|${strategy}`;
  if (!marqueeMemo.has(k)) {
    const bp = teamPlan(team, buildState(), "balanced"), cfg = MARQUEE[strategy];
    const prem = bp.mandates.filter((m) => m.status === "open" && m.plans[0] && m.budget && (m.req.priority === "P0" || m.req.priority === "P1"))
      .sort((a, b) => b.plans[0].market.p50 - a.plans[0].market.p50).slice(0, cfg.depts);
    marqueeMemo.set(k, prem.length < 2 ? null : { fund: Math.max(...prem.map((m) => m.plans[0].market[cfg.at])), depts: prem.map((m) => m.req.mandateId), floors: new Map(prem.map((m) => [m.req.mandateId, m.budget!.minimum])) });
  }
  return marqueeMemo.get(k)!;
}

/**
 * A player credible (50+) for two or more of a team's open roles fills only one of them. Each placement, and leaving him
 * out, is judged on the expected strength of the whole side (pathways.ts): retained + bought + the buys each pathway is
 * likely to land, weighted by their completion chances. Option counts stay as flexibility only. Bounded: at most three
 * roles per player, two partner rungs per role.
 */
export interface FlexPath { srNo: number; name: string; recommended: string; skipViable: boolean; reason: string;
  options: { mandateId: string; role: string; score: number; partners: { mandateId: string; srNo: number | null; name: string | null; score: number | null }[]; scarcestLeft: number }[];
  evaluation: Omit<PathwayResult, "best"> }
/** Model weight for "would this team land him if it pursues him": affordability x chance he is called x rival first
 *  choice. A heuristic weight, not a calibrated probability. */
const AFFORD_W: Record<string, number> = { comfortable: 0.9, feasible: 0.6, stretch: 0.3, inaccessible: 0.05, blocked: 0 };
export function landChance(st: State, team: Team, sr: number, rivalA: Set<number>, c: Ctx = ctx()): number {
  const b = bidderAt(st, team, sr, c);
  const w = b.afford == null ? 0.3 : AFFORD_W[b.afford];
  return Math.round(w * presentedChance(st, sr) * (rivalA.has(sr) ? 0.5 : 1) * 100) / 100;
}
/** Retained + bought players of a team as optimiser candidates; null where the optimiser's data is not on this server. */
const squadMemo = new Map<string, SquadCandidate[]>();
function squadFor(st: State, team: Team, c: Ctx): SquadCandidate[] | null {
  const key = `${team}|${st.teams[team].bought.map((b) => b.srNo).join(",")}`;
  if (squadMemo.has(key)) return squadMemo.get(key)!;
  let out: SquadCandidate[];
  try {
    out = [...retained2027(team).squad];
    for (const b of st.teams[team].bought) { const x = candOf(b.srNo, c); if (x && !out.some((y) => y.id === x.id)) out.push(x); }
  } catch { return null; } // shortcut: no warehouse here (or still unpacking) = fit-point comparison, retried next call
  if (squadMemo.size > 200) squadMemo.clear();
  squadMemo.set(key, out);
  return out;
}
const candOf = (sr: number, c: Ctx): SquadCandidate | null => { const id = c.bySr.get(sr)?.identity?.canonicalId; return id ? getSnapshotPlayer(id)?.candidate ?? null : null; };
const pathMemo = new Map<string, PathwayResult>();
export function flexiblePathways(mandates: MandatePlan[], leagueA: Set<number>, team: Team, st: State): FlexPath[] {
  const c = ctx();
  const open = mandates.filter((m) => m.status === "open" && m.plans.length);
  const on = new Map<number, MandatePlan[]>();
  for (const m of open) for (const x of m.plans) if (x.score >= 50) (on.get(x.srNo) ?? on.set(x.srNo, []).get(x.srNo)!).push(m);
  const credLeft = (m: MandatePlan, sr: number) => m.plans.filter((x) => x.srNo !== sr && x.score >= 50 && !leagueA.has(x.srNo)).length + (m.credible > m.plans.length ? m.credible - m.plans.length : 0);
  const rivalA = new Set([...resolvedPlanA(st)].filter(([id]) => !id.startsWith(team + "-")).map(([, sr]) => sr));
  const squad = squadFor(st, team, c);
  const out: FlexPath[] = [];
  for (const [sr, all] of on) if (all.length > 1) {
    const ms = [...all].sort((a, b) => b.plans.find((x) => x.srNo === sr)!.score - a.plans.find((x) => x.srNo === sr)!.score).slice(0, 3);
    const name = ms[0].plans.find((x) => x.srNo === sr)!.name;
    const options = ms.map((m) => {
      const others = ms.filter((o) => o !== m);
      const partners = others.map((o) => { const b = o.plans.find((x) => x.srNo !== sr && x.score >= 50); return { mandateId: o.req.mandateId, srNo: b?.srNo ?? null, name: b?.name ?? null, score: b?.score ?? null }; });
      return { mandateId: m.req.mandateId, role: m.req.role, score: m.plans.find((x) => x.srNo === sr)!.score, partners, scarcestLeft: Math.min(...others.map((o) => credLeft(o, sr))) };
    });
    const roles = ms.map((m) => ({ mandateId: m.req.mandateId, role: m.req.role,
      ladder: m.plans.filter((x) => x.score >= 50 && available(st, x.srNo)).map((x) => ({ srNo: x.srNo, name: x.name, score: x.score, priceLakh: marketAt(st, c.bySr.get(x.srNo)!).p50, chance: landChance(st, team, x.srNo, rivalA, c) })) }));
    const key = `${team}|${squad ? squad.length : "x"}|${stateKey(st)}|${sr}|${JSON.stringify(roles.map((r) => r.ladder.map((x) => [x.srNo, x.chance, x.priceLakh])))}`;
    let ev = pathMemo.get(key);
    if (!ev) { ev = evaluatePathways({ srNo: sr, name }, roles, squad ?? [], squad ? (x) => candOf(x, c) : () => null); if (pathMemo.size > 500) pathMemo.clear(); pathMemo.set(key, ev); }
    const { best, ...evaluation } = ev;
    const placed = best.placedAt ?? ev.pathways.find((p) => p.placedAt)?.placedAt ?? options[0].mandateId;
    out.push({ srNo: sr, name, recommended: placed, skipViable: best.placedAt == null, options, evaluation, reason: ev.reason });
  }
  return out;
}

/**
 * One plan's targets, chosen together within that plan's priority budget (its policy share of the purse after the
 * protected squad reserve), the overseas slots and one player per role. Candidates are each role's credible ladder;
 * a player whose expected price is above his bid ceiling is a bargain-only option, never a planned buy.
 * Plan intents: A = best expected squad. B = a competitive alternative: Plan A targets count 15% less unless they are
 * the role's only credible option. C = adaptive: Plan A targets that a rival also wants first, or that the team would
 * probably not land, are assumed lost. D = contingency: every Plan A and B target and every rival first choice is
 * assumed lost; the strongest that remains is taken, not the cheapest.
 */
type PlanRow = { q: Requirement; aLadder: [number, Suitability][] };
const PLAN_B_DISCOUNT = 0.85, LADDER_DEPTH = 10, LIKELY_LAND = 0.4;
const REACH_W: Record<string, number> = { comfortable: 1, feasible: 0.95, stretch: 0.75, none: 0.9 };
export function selectTargets(team: Team, st: State, strategy: Strategy, policy: PolicyChoice, plan: PlanKey, rows: PlanRow[]) {
  const c = ctx(), ts = st.teams[team];
  const key: PolicyKey = policy?.key ?? PLAN_POLICY[plan].key;
  const share = key === "custom" ? (policy?.share ?? PLAN_POLICY[plan].share ?? 0.6) : POLICY_SHARES[key];
  const open = rows.filter((r) => r.aLadder.length);
  const spendable = Math.max(0, ts.purse - Math.max(0, ts.slots - rows.length) * MIN_BID);
  const budgetLakh = Math.min(spendable, evaluatePolicy({ purseLakh: ts.purse, squad: 25 - ts.slots, minBidLakh: MIN_BID, mandates: open.map((r) => ({ id: r.q.mandateId, priority: r.q.priority as "P0", floorLakh: 0, wantLakh: 0 })) }, share, key).priorityLakh);
  // Rivals' first choices (their original preference, not the clash-resolved one): genuine competing demand.
  const mine = new Set((c.reqs.get(team) ?? []).map((q) => q.mandateId));
  const rivalFirst = new Set([...originalPlanA(st)].filter(([id]) => !mine.has(id)).map(([, sr]) => sr));
  const claims = new Map<number, number>();
  // Other teams' first-choice claims (before the clash check). A role the clash check did not award him to does not add another.
  for (const [id, sr] of originalPlanA(st)) if (!mine.has(id)) claims.set(sr, (claims.get(sr) ?? 0) + 1);
  const crowded = (sr: number) => (claims.get(sr) ?? 0) >= MAX_PLAN_A;
  const picksOf = (k: PlanKey) => new Set(teamPlan(team, st, strategy, null, k).mandates.filter((m) => m.status === "open" && m.plans[0]).map((m) => m.plans[0].srNo));
  const aPicks = plan === "A" ? new Set<number>() : picksOf("A"), bPicks = plan === "D" ? picksOf("B") : new Set<number>();
  const excluded: Record<string, string> = {}, soft: Record<string, string> = {};
  const roles: ComboRole[] = open.map((r) => {
    const cands: ComboCand[] = [], dropped: ComboCand[] = [];
    const credibleLadder = r.aLadder.filter(([, s]) => s.score >= 50);
    for (const [sr, s] of (credibleLadder.length ? credibleLadder : r.aLadder.slice(0, 3)).slice(0, LADDER_DEPTH)) {
      if (!available(st, sr)) continue;
      if (crowded(sr) && sr !== r.aLadder[0][0] && credibleLadder.some(([x, o]) => x !== sr && !crowded(x) && o.score >= s.score - PLAN_A_MARGIN)) { excluded[c.bySr.get(sr)!.displayName] = "already first choice of " + MAX_PLAN_A + " other teams; a close alternative exists"; continue; }
      const p = c.bySr.get(sr)!, m = marketAt(st, p), cap = bidCeiling(st, team, sr, c);
      const land = landChance(st, team, sr, rivalFirst, c), presented = presentedChance(st, sr), afford = bidderAt(st, team, sr, c).afford;
      if (afford === "blocked" || afford === "inaccessible" || presented <= 0) continue;
      if (cap != null && m.p50 > cap) { excluded[p.displayName] = "expected price above his bid ceiling: bargain only"; continue; }
      const lost = plan === "C" ? aPicks.has(sr) && (rivalFirst.has(sr) || land < LIKELY_LAND) : plan === "D" ? aPicks.has(sr) || bPicks.has(sr) || rivalFirst.has(sr) : false;
      // Preference first: the team's own first choice gets a small edge; reach = sqrt(called) x affordability.
      const reach = Math.sqrt(presented) * REACH_W[afford ?? "none"] * (sr === r.aLadder[0][0] ? 1.03 : 1);
      if (lost) { dropped.push({ srNo: sr, score: s.score, p50: m.p50, overseas: p.overseas, reach, penalty: PLAN_B_DISCOUNT }); excluded[p.displayName] = plan === "C" ? "Plan C assumes this contested Plan A target is lost" : "Plan D assumes Plan A/B targets and rivals' first choices are gone"; continue; }
      if (presented < 0.6) soft[p.displayName] = "called in only " + Math.round(presented * 100) + "% of simulated auctions";
      cands.push({ srNo: sr, score: s.score, p50: m.p50, overseas: p.overseas, reach });
    }
    // Nobody credible left after the plan's assumed losses: those players stay possible, discounted (there is no one else).
    if (!cands.some((x) => x.score >= 50) && dropped.length) cands.push(...dropped);
    // Plan B: Plan A targets stay possible but count less, unless the role has no other credible option.
    if (plan === "B") { const credible = cands.filter((x) => x.score >= 50).length; for (const x of cands) if (aPicks.has(x.srNo) && credible > 1) { x.penalty = PLAN_B_DISCOUNT; soft[c.bySr.get(x.srNo)!.displayName] = "Plan B counts Plan A targets 15% less, to build a different squad"; } }
    return { id: r.q.mandateId, priority: r.q.priority, cands };
  });
  const res = optimiseCombo({ roles, budgetLakh, overseasSlots: ts.overseasSlots });
  return { ...res, budgetLakh, excluded, soft };
}

/** remaining purse = squad-completion reserve + department allocations + marquee fund + uncommitted flexibility. */
export function reconcilePurse(purse: number, squadFill: number, mandates: MandatePlan[], marqueeFund: number, sel: { picks: Map<string, number | null>; excluded: Record<string, string>; soft?: Record<string, string> }) {
  const departments = mandates.reduce((a, m) => a + (m.budget?.recommended ?? 0), 0);
  const expected = mandates.reduce((a, m) => a + (m.status === "open" && m.plans[0] && sel.picks.get(m.req.mandateId) === m.plans[0].srNo ? m.plans[0].market.p50 : 0), 0);
  const flexibility = purse - squadFill - departments - marqueeFund;
  const left = mandates.filter((m) => m.status === "open" && m.plans.length && sel.picks.get(m.req.mandateId) == null).map((m) => m.req.mandateId);
  const cr = (l: number) => "₹" + (l / 100).toFixed(2) + " Cr";
  const notes: string[] = [];
  if (left.length) notes.push(left.join(", ") + " left to the auction: no credible option fits this plan's budget alongside the other targets.");
  if (flexibility > purse * 0.2) {
    // Per planned role: is a higher-rated option being passed over, and why?
    const passed: string[] = [];
    for (const m of mandates) {
      if (m.status !== "open" || m.planned === false || !m.plans[0]) continue;
      const better = m.plans.slice(1).find((x) => x.score > m.plans[0].score + 2);
      if (better) passed.push(better.name + " (fit " + better.score + ") over " + m.plans[0].name + " for " + m.req.mandateId + ": " + (sel.excluded[better.name] ?? sel.soft?.[better.name] ?? "the plan budget is better spent on the other roles"));
    }
    notes.push(cr(flexibility) + " kept uncommitted. " + (passed.length ? "Higher-rated options passed over: " + passed.slice(0, 3).join("; ") + "." : "Every role already has its highest-rated option that is affordable and likely to be called, so more money would not buy a stronger squad.") + " It funds bargains, replacements after a miss, and depth.");
  }
  return { purseLakh: purse, squadFillLakh: squadFill, departmentsLakh: departments, marqueeLakh: marqueeFund, flexibilityLakh: flexibility, expectedSpendLakh: expected, balances: flexibility >= 0, notes };
}
export function teamPlan(team: Team, st: State, strategy: Strategy = "balanced", policy: PolicyChoice = null, plan: PlanKey | null = null) {
  let m = planMemo.get(st); if (!m) { m = new Map(); planMemo.set(st, m); }
  if (plan == null && policy == null) plan = "A"; // the default team plan is Plan A, so every module reads the same targets
  policy = policy ?? (plan ? PLAN_POLICY[plan] : null);
  const k = `${team}|${strategy}|${policy?.key ?? "rec"}|${policy?.share ?? ""}|${plan ?? ""}`;
  let r = m.get(k);
  if (!r) { r = computePlan(team, st, strategy, policy, plan); m.set(k, r); }
  return r;
}
function computePlan(team: Team, st: State, strategy: Strategy, policy: PolicyChoice, planKey: PlanKey | null) {
  const c = ctx(), ts = st.teams[team];
  const reqs = c.reqs.get(team) ?? [];
  const open = reqs.filter((q) => ts.filled[q.mandateId] == null);
  const leagueA = new Set(resolvedPlanA(st).values());
  // Fallback demand: how many open mandates across the league list each player as Plan B or C.
  const fallback = new Map<number, number>();
  for (const t of TEAMS) for (const q of c.reqs.get(t) ?? []) if (st.teams[t].filled[q.mandateId] == null) for (const [sr] of rankedFor(st, q).slice(1, 3)) fallback.set(sr, (fallback.get(sr) ?? 0) + 1);

  const rows = reqs.map((q) => {
    const ranked = ts.filled[q.mandateId] != null ? [] : rankedFor(st, q);
    const toCandidate = ([sr, s]: [number, Suitability]): Candidate => {
      const p = c.bySr.get(sr)!, m = marketAt(st, p), g = groupOf(sr, q, s);
      return { group: g.group, groupLabel: GROUP_LABEL[g.group], pathway: g.pathway, srNo: sr, name: p.displayName, set: p.setCode, setNo: p.setNo, country: p.country, overseas: p.overseas, age: p.age, reserveLakh: p.reservePriceLakh, score: s.score, evidence: s.evidence, reasons: s.reasons, v10: s.v10 ?? null, market: m, maxBidLakh: null,
        acquisitionValueLakh: Math.round(m.p50 * (1 + MANDATE_PULL * (Math.max(0, s.score) / 100) * PRIO_W[q.priority])), rivals: rivalsFor(st, sr, team), orderClass: orderClass(m, fallback.get(sr) ?? 0), metrics: keyMetrics(p, q), slots: q.discipline !== "bowl" && q.bat ? (() => { const s = battingSlots(p); return s ? slotText(s) : null; })() : null };
    };
    // Plan A after the league-wide clash check; the player it displaced stays on the ladder as Plan B.
    const aLadder = ts.filled[q.mandateId] != null ? [] : aFirstLadder(st, q);
    const ladder = aLadder;
    const plans = ladder.slice(0, 5).map(toCandidate);
    // Up to three of each other group, so development picks and structural alternatives stay discoverable.
    const others = GROUP_ORDER.filter((g) => g !== "direct" && g !== "conditional").flatMap((g) => ranked.filter(([sr, s]) => groupOf(sr, q, s).group === g).slice(0, 3).map(toCandidate));
    return { q, plans, others, aLadder, toCandidate, credible: ladder.filter(([sr, s]) => s.score >= 50 && groupOf(sr, q, s).group === "direct").length };
  });

  // This plan's targets, chosen together (combo.ts); each chosen target leads its ladder, the rest stay as fallbacks.
  const selection = selectTargets(team, st, strategy, policy, planKey ?? "A", rows.filter((r) => ts.filled[r.q.mandateId] == null));
  for (const r of rows) {
    const sr = selection.picks.get(r.q.mandateId);
    if (sr != null) r.plans = [...r.aLadder.filter(([x]) => x === sr), ...r.aLadder.filter(([x]) => x !== sr)].slice(0, 5).map(r.toCandidate);
  }

  // Budget: weight each open mandate's Plan A price by priority and strategy, then fit inside spendable purse.
  const fillerSlots = Math.max(0, ts.slots - open.length);
  const spendable = Math.max(0, ts.purse - fillerSlots * MIN_BID);
  const baseOf = (r: (typeof rows)[number]) => {
    const [a, b, cc] = r.plans; if (!a) return 0;
    const q = r.q, w = PRIO_W[q.priority];
    const cheapCredible = r.plans.filter((x) => x.score >= 50).sort((x, y) => x.market.p50 - y.market.p50)[0] ?? a;
    const youngest = r.plans.filter((x) => (x.age ?? 99) <= 25)[0] ?? a;
    switch (strategy) {
      case "premium-first": return q.priority === "P0" ? a.market.p90 : (cc ?? b ?? a).market.p50 * w;
      case "value-first": return cheapCredible.market.p50 * w;
      case "specialist": return a.market.p50 * w * (q.phase || q.spin ? 1.3 : 0.7);
      case "youth": return youngest.market.p50 * w;
      case "overseas": return a.market.p50 * w * (q.overseas ? 1.3 : 0.8);
      case "indian-core": return a.market.p50 * w * (q.overseas ? 0.8 : 1.3);
      default: return a.market.p50 * w;
    }
  };
  const openRows = rows.filter((r) => ts.filled[r.q.mandateId] == null);
  const bases = new Map(openRows.map((r) => [r.q.mandateId, baseOf(r)]));
  const minimum = new Map(openRows.map((r) => [r.q.mandateId, r.plans.length ? Math.min(...r.plans.map((x) => x.market.p10)) : 0]));
  const minTotal = [...minimum.values()].reduce((a, b) => a + b, 0);
  // Recommended = strategy weight, never below Plan A's reserve, P0/P1 at least Plan A's expected price;
  // when those wants exceed the purse, only the part above each floor is scaled down.
  const floorOf = (r: (typeof rows)[number]) => Math.max(minimum.get(r.q.mandateId) ?? 0, r.plans[0]?.reserveLakh ?? 0);
  // A planned target's department starts at his expected price; the squeeze only shares out what is left above that.
  const fundFloor = (r: (typeof rows)[number]) => selection.picks.get(r.q.mandateId) != null ? Math.max(floorOf(r), r.plans[0].market.p50) : floorOf(r);
  const want = new Map(openRows.filter((r) => r.plans.length).map((r) => [r.q.mandateId, selection.picks.get(r.q.mandateId) == null ? floorOf(r) : Math.max(fundFloor(r), bases.get(r.q.mandateId) ?? 0, r.q.priority === "P2" || strategy === "value-first" ? 0 : r.plans[0].market.p50)]));
  const floorTotal = openRows.filter((r) => r.plans.length).reduce((a, r) => a + fundFloor(r), 0);
  const wantTotal = [...want.values()].reduce((a, b) => a + b, 0);
  // Priority–Flexibility policy (policy.ts): feasibility from the protected squad reserve and the essential mandates'
  // floors; the chosen policy's priority budget caps what the mandates may take. Strategy only shapes the split inside it.
  const policies: PolicyResult = recommendPolicy({
    purseLakh: ts.purse, squad: 25 - ts.slots, minBidLakh: MIN_BID,
    mandates: openRows.filter((r) => r.plans.length).map((r) => ({ id: r.q.mandateId, priority: r.q.priority as "P0" | "P1" | "P2" | "P3", floorLakh: floorOf(r), wantLakh: r.plans[0].market.p50 })),
  }, policy?.key === "custom" ? policy.share : undefined);
  const chosen: PolicyEval = (policy && policies.policies.find((x) => x.key === policy.key)) || policies.recommended;
  const primaryCap = Math.min(spendable, Math.max(chosen.priorityLakh, floorTotal));
  const squeeze = wantTotal > primaryCap ? Math.max(0, primaryCap - floorTotal) / Math.max(1, wantTotal - floorTotal) : 1;
  // Priority order: a role never gets a bigger budget than the largest one in the tier above it, unless its own floor
  // (cheapest credible price, or Plan A's reserve) is higher. Money a role does not take stays as flexibility.
  const recOf = new Map<string, number>();
  let tierCap = Infinity;
  for (const p of ["P0", "P1", "P2"] as const) {
    let top = 0;
    for (const r of openRows) if (r.plans.length && r.q.priority === p) {
      const min = fundFloor(r), v = Math.floor(Math.max(min, Math.min(min + (want.get(r.q.mandateId)! - min) * squeeze, tierCap)));
      recOf.set(r.q.mandateId, v); top = Math.max(top, v);
    }
    if (top > 0) tierCap = top;
  }

  // Shared marquee fund: the marquee departments take only their floor; the pot sits above them once.
  let marquee: { fundLakh: number; spentLakh: number; departments: string[]; open: string[]; note: string } | null = null;
  const mq = strategy === "aggressive" || strategy === "hybrid" ? marqueeBase(team, strategy) : null;
  if (mq) {
    const seen = new Set<number>();
    const spent = mq.depts.reduce((a, id) => { const sr = ts.filled[id]; if (sr != null && seen.has(sr)) return a; if (sr != null) seen.add(sr); const b = sr == null ? null : ts.bought.find((x) => x.srNo === sr); return a + (b ? Math.max(0, b.priceLakh - (mq.floors.get(id) ?? 0)) : 0); }, 0);
    const openIds = mq.depts.filter((id) => openRows.some((r) => r.q.mandateId === id && r.plans.length));
    for (const r of openRows) if (r.plans.length) {
      const id = r.q.mandateId;
      if (openIds.includes(id) || strategy === "aggressive") recOf.set(id, Math.floor(floorOf(r)));
    }
    const committed = [...recOf.values()].reduce((a, b) => a + b, 0);
    const fund = openIds.length ? Math.max(0, Math.min(mq.fund - spent, primaryCap - committed)) : 0;
    marquee = { fundLakh: Math.round(fund), spentLakh: Math.round(spent), departments: mq.depts, open: openIds,
      note: openIds.length ? `One shared ₹${(fund / 100).toFixed(2)} Cr marquee fund for ${openIds.join(", ")}: whichever is bought first takes what it needs above its floor; the rest stays for the others.` : `Marquee fund used (₹${(spent / 100).toFixed(2)} Cr above floor); remaining roles are on their own budgets.` };
  }
  const marqueeIds = new Set(marquee?.open ?? []);
  const mandates: MandatePlan[] = rows.map((r) => {
    const filled = ts.filled[r.q.mandateId];
    if (filled != null) {
      const b = ts.bought.find((x) => x.srNo === filled)!;
      return { req: r.q, status: "filled", filledBy: { srNo: filled, name: c.bySr.get(filled)!.displayName, priceLakh: b.priceLakh }, credible: 0, plans: [], budget: null };
    }
    if (!r.plans.length) return { req: r.q, status: "open", filledBy: null, credible: 0, plans: [], others: r.others, budget: null };
    const id = r.q.mandateId, [a] = r.plans;
    const min = floorOf(r);
    const others = minTotal - minimum.get(id)!;
    const recommended = recOf.get(id)!;
    const maximum = marqueeIds.has(id) ? recommended + (marquee?.fundLakh ?? 0)
      : Math.max(recommended, Math.min(Math.max(a.market.p90, recommended), Math.round(recommended * STRETCH[r.q.priority]), primaryCap - others));
    const fallbacks = r.plans.slice(1).filter((x) => x.score >= 50).map((x) => x.market.p50);
    for (const x of r.plans) {
      // Ceiling for this player: the mandate maximum scaled by how well he fits versus Plan A, never above what he is
      // worth to this franchise (acquisition value, or his price if sold when that is higher), on the bid ladder.
      const ceil = floorToLadder(Math.min(maximum * Math.max(0.6, Math.min(1, x.score / a.score)), Math.max(x.acquisitionValueLakh, x.market.p50)));
      const sharedCap = bidCeiling(st, team, x.srNo, c);
      // A fallback below the 50 fit line has no shared ceiling: stop at his reserve rather than show none.
      const stop = floorToLadder(Math.min(ceil, sharedCap ?? (x.score < 50 ? x.reserveLakh : 0)));
      x.maxBidLakh = stop >= x.reserveLakh ? stop : null;
      x.reasons = [...x.reasons, `${team} strategic assumption: ${HANDBOOKS[team].objective}. ${HANDBOOKS[team].venue}.`,
        `Set ${x.setNo}: ${setReason(team,x.setNo)}. Order within this set is unknown.`,
        `Buying at ${x.market.p50}L leaves ${Math.max(0,ts.purse-x.market.p50)}L. Stop at ${x.maxBidLakh ?? 0}L after protecting other open requirements.`,
        `If acquired, reassess complementary recruitment; if missed, revisit remaining alternatives and recall opportunities. ${HANDBOOKS[team].compromise}.`];
    }
    return { planned: selection.picks.get(id) != null, tactics: tacticsFor(r.plans, r.credible, nexus().teams.get(team)?.sim?.mandateFill?.[id] ?? null), req: r.q, status: "open", filledBy: null, credible: r.credible, plans: r.plans, others: r.others, budget: { minimum: Math.round(min), recommended, comfortable: [recommended, Math.round((recommended + maximum) / 2)], maximum: Math.round(maximum), contingency: Math.round(fallbacks.length ? Math.min(...fallbacks) : min) } };
  });
  for (const m of mandates) if (m.status === "open") m.why = whyFor(m.plans, ts.purse, minTotal - (m.budget?.minimum ?? 0), mandates.filter((x) => x !== m && x.status === "open").length);
  const flexible = flexiblePathways(mandates, leagueA, team, st);
  const allocated = mandates.reduce((a, m) => a + (m.budget?.recommended ?? 0), 0) + (marquee?.fundLakh ?? 0); // the pot counts once
  const reconcile = reconcilePurse(ts.purse, fillerSlots * MIN_BID, mandates, marquee?.fundLakh ?? 0, selection);
  return {
    team, strategy, plan: planKey ?? "A", phase: st.phase,
    handbook: {version:HANDBOOK_VERSION,...HANDBOOKS[team]},
    setAssessments: c.sets.map(set => ({...set,reason:setReason(team,set.setNo)})),
    complementaryPace: team === "CSK" && ts.slots >= 2 ? paceCombinations(c.players.filter(p => p.setNo === 4 && available(st,p.listSrNo)).map(p => ({id:p.listSrNo,name:p.displayName,overseas:p.overseas,price:marketAt(st,p).p50,main:p.role?.jobs.main ?? [],also:p.role?.jobs.also ?? []})), Math.max(0,ts.purse - fillerSlots*MIN_BID - mandates.filter(m => m.req.bowl !== "pace").reduce((a,m)=>a+(m.budget?.minimum ?? 0),0)),ts.overseasSlots) : [],
    budgetPolicy: { ...policies, selected: chosen },
    selection: { budgetLakh: selection.budgetLakh, value: selection.value, nodes: selection.nodes, excluded: selection.excluded },
    reconcile,
    marquee,
    flexible,
    setBudgets: setBudgets(mandates, c.sets, primaryCap),
    purse: {
      totalLakh: ts.purse, reservedForSquadFillLakh: fillerSlots * MIN_BID, spendableLakh: spendable, freeAfterMinimumsLakh: Math.max(0, spendable - minTotal),
      capShare: chosen.share, primaryCapLakh: primaryCap, allocatedLakh: allocated, alternativesReserveLakh: Math.max(0, spendable - allocated),
      spentLakh: ts.bought.reduce((a, b) => a + b.priceLakh, 0),
    },
    slots: { squad: ts.slots, overseas: ts.overseasSlots, openMandates: open.length },
    bought: ts.bought.map((b) => ({ ...b, name: c.bySr.get(b.srNo)!.displayName })),
    mandates,
    warRoomBudget: computeDynamicBudget(team, st),
    franchiseStrategy: {
      strategyDepth: getFranchiseStrategy(team, st.baseline.contingencies).strategyDepth,
      strategyCaveat: getFranchiseStrategy(team, st.baseline.contingencies).strategyCaveat ?? null,
      philosophy: getFranchiseStrategy(team, st.baseline.contingencies).philosophy,
      signatureTactic: getFranchiseStrategy(team, st.baseline.contingencies).signatureTactic,
      roadmap: getFranchiseStrategy(team, st.baseline.contingencies).roadmap,
      nominationsCount: getFranchiseStrategy(team, st.baseline.contingencies).nominationCards.length,
    },
  };
}

/**
 * Set-by-set budget inside one shared purse. Each open mandate's recommended budget is committed once, in the set of
 * its Plan A; its Plan B/C sets are conditional ("only if Plan A is missed") and add nothing, so no rupee is counted twice.
 */
export interface SetBudget { setNo: number; code: string; primary: { mandateId: string; role: string; priority: string; target: string; budgetLakh: number }[]; conditional: { mandateId: string; role: string; target: string; plan: "B" | "C"; budgetLakh: number }[]; committedLakh: number; priorityLeftLakh: number }
export function setBudgets(mandates: MandatePlan[], sets: { setNo: number; code: string }[], priorityLakh: number): SetBudget[] {
  const open = mandates.filter((m) => m.status === "open" && m.budget && m.plans[0]);
  let committed = 0;
  const out: SetBudget[] = [];
  for (const { setNo, code } of sets) {
    const primary = open.filter((m) => m.plans[0].setNo === setNo).map((m) => ({ mandateId: m.req.mandateId, role: m.req.role, priority: m.req.priority, target: m.plans[0].name, budgetLakh: m.budget!.recommended }));
    const conditional = open.flatMap((m) => m.plans.slice(1, 3).map((x, i) => ({ x, i })).filter(({ x }) => x.setNo === setNo && x.score >= 50).map(({ x, i }) => ({ mandateId: m.req.mandateId, role: m.req.role, target: x.name, plan: (i === 0 ? "B" : "C") as "B" | "C", budgetLakh: m.budget!.recommended })));
    if (!primary.length && !conditional.length) continue;
    committed += primary.reduce((a, x) => a + x.budgetLakh, 0);
    out.push({ setNo, code, primary, conditional, committedLakh: committed, priorityLeftLakh: priorityLakh - committed });
  }
  return out;
}

/**
 * Why Plan A ahead of B and C, in plain statements built only from the record figure the role is judged on, the
 * fit score, the shared market median, set order, rival priorities and the purse. No statement without its numbers.
 */
export function whyFor(plans: Candidate[], purse: number, othersMinimum: number, othersOpen: number): string[] {
  const cr = (l: number) => `₹${(l / 100).toFixed(l % 100 ? 2 : 0)} Cr`;
  const top = plans.filter((x) => x.score >= 50).slice(0, 3);
  if (!top.length) return ["No player in the auction pool fits this role on his record, so it cannot be filled at this auction. Plan for it another way, or relax the role."];
  if (top.length < 2) return top.length ? [`${top[0].name} is the only player in the pool who fits this role (fit ${top[0].score}); there is no like-for-like alternative.`] : [];
  const [a, ...rest] = top;
  const out: string[] = [];
  const fmt = (x: Candidate, m: Metric) => `${x.name} ${m.value}${m.balls < 120 ? ` (only ${m.balls} balls)` : ` (${m.balls} balls)`}`;
  for (const label of new Set(top.flatMap((x) => (x.metrics ?? []).map((m) => m.label)))) {
    const have = top.map((x) => [x, x.metrics?.find((m) => m.label === label)] as const).filter((r): r is readonly [Candidate, Metric] => !!r[1]);
    if (!have.length) continue;
    const lg = have.find(([, m]) => m.league != null)?.[1].league;
    out.push(`${label}: ${have.map(([x, m]) => fmt(x, m)).join(", ")}${lg != null ? `; league ${lg}` : ""}.`);
  }
  const sl = top.filter((x) => x.slots);
  if (sl.length) out.push(`Batting slots: ${sl.map((x) => `${x.name} ${x.slots}`).join("; ")}.`);
  out.push(`${a.name} leads on fit for this role: ${top.map((x) => `${x.name} ${x.score}`).join(", ")}.`);
  for (const x of rest) {
    const save = a.market.p50 - x.market.p50, gap = a.score - x.score;
    if (save >= 150 && gap <= 12) out.push(`${x.name} costs about ${cr(save)} less at the median for ${gap} fit point${gap === 1 ? "" : "s"} less: the value pick if that money is needed elsewhere.`);
    else if (save >= 150) out.push(`${x.name} is about ${cr(save)} cheaper, but ${gap} fit points behind: a backup, not an equal.`);
    else if (save <= -150) out.push(`${x.name} would cost about ${cr(-save)} more than ${a.name} at the median and fits less: no reason to prefer him.`);
    if (x.evidence === "profile") out.push(`${x.name} has too little record in this role to judge; buying him is a gamble on the profile.`);
    if (x.setNo > a.setNo) out.push(`${x.name} comes up later (${x.set}, after ${a.name} in ${a.set}), so you see ${a.name}'s price first and can still fall back.`);
    else if (x.setNo < a.setNo) out.push(`${x.name} comes up first (${x.set}); buying him means skipping ${a.name} in ${a.set}.`);
  }
  if (a.evidence === "profile") out.push(`Even ${a.name} is judged on profile, not record: use domestic/scouting evidence alongside official registration.`);
  // Safest choice: a much better-documented fit within 8 points of Plan A, when Plan A rests on a thin sample.
  const balls = (x: Candidate) => Math.max(0, ...(x.metrics ?? []).filter((m) => m.source === "record").map((m) => m.balls));
  if (balls(a) < 120) {
    const safe = plans.filter((x) => x !== a && x.score >= a.score - 8 && balls(x) >= 300).sort((x, y) => y.score - x.score)[0];
    if (safe) {
      const m = (safe.metrics ?? []).find((z) => z.source === "record" && z.balls >= 300)!;
      out.push(`Safest choice: ${safe.name} is ${a.score - safe.score} fit point${a.score - safe.score === 1 ? "" : "s"} behind on ${balls(safe)} balls (${m.label} ${m.value}${m.league != null ? ` vs league ${m.league}` : ""}), against ${a.name}'s ${balls(a) || "no"} balls; at a median of ${cr(safe.market.p50)}.`);
    }
  }
  const r = (x: Candidate) => (x.rivals.length ? `${x.rivals.length} other team${x.rivals.length === 1 ? "" : "s"} (${x.rivals.map((y) => y.team).join(", ")})` : "no other team");
  out.push(`Competition: ${top.map((x) => `${x.name} is wanted by ${r(x)}`).join("; ")}.`);
  const left = purse - a.market.p50;
  out.push(`Buying ${a.name} at his median (${cr(a.market.p50)}) leaves ${cr(Math.max(0, left))} of ${cr(purse)}${othersOpen ? `; the other ${othersOpen} open priorit${othersOpen === 1 ? "y needs" : "ies need"} at least ${cr(othersMinimum)}` : ""}${othersOpen && left < othersMinimum ? ", so he does not fit the purse at that price" : ""}.`);
  return out;
}

/**
 * How to play one priority in the room, read off the Auction Nexus simulation (which already weighs waiting for a
 * later candidate against rivals chasing the same profile) and the candidate list. Deterministic rules, each stated.
 */
export function tacticsFor(plans: Candidate[], credible: number, fill: Fill | null): Tactics {
  const cr = (l: number) => `₹${(l / 100).toFixed(l % 100 ? 2 : 0)} Cr`;
  const top = plans.filter((x) => x.score >= 50);
  const first = top.length ? Math.min(...top.map((x) => x.setNo)) : null;
  const inFirst = top.filter((x) => x.setNo === first);
  const best = fill?.by[0] ?? null;
  const a = top[0];
  if (!fill || fill.filled < 0.6)
    return { play: "hard-to-fill", fill, headline: `Hard to fill: open after ${Math.round((1 - (fill?.filled ?? 0)) * 100)}% of simulated auctions`, detail: a ? `${credible <= 4 ? `Only ${credible} credible fit${credible === 1 ? "" : "s"}` : `${credible} fits, but rivals with the same need take most of them`}. Bid firmly for ${a.name} (${a.set}) rather than waiting, or widen the profile.` : "No credible fit on the list: widen the profile or plan a trade." };
  const later = fill.by.filter((x) => first != null && x.setNo > first).reduce((t, x) => t + x.share, 0), early = fill.by.filter((x) => x.setNo === first).reduce((t, x) => t + x.share, 0);
  if (best && first != null && best.setNo > first && later > early)
    return { play: "be-patient", fill, headline: `Be patient: likeliest buy is ${best.name} in ${best.set}`, detail: `The first fits called (${inFirst.slice(0, 3).map((x) => x.name).join(", ")}) are often taken by rivals or cost more; in the simulation this priority is filled more often in later sets, most commonly by ${best.name} at about ${cr(best.priceP50)}. Keep budget for that set.` };
  if (a && a.rivals.length >= 3 && credible <= 3)
    return { play: "go-early", fill, headline: `Go early and firm on ${a.name}`, detail: `${a.rivals.length} rival franchises want this profile and only ${credible} credible fits exist. Waiting risks losing all of them; bid up to the max on Plan A.` };
  if (inFirst.length >= 3)
    return { play: "spread", fill, headline: `Plenty of supply in ${inFirst[0].set}: don't chase the first name`, detail: `${inFirst.length} fits are called in ${inFirst[0].set} (${inFirst.slice(0, 4).map((x) => x.name).join(", ")}). Let rivals pay up for the first and bid on the one they leave.` };
  return { play: "steady", fill, headline: best ? `Likeliest buy: ${best.name} (${best.set})` : "Steady market", detail: best ? `Filled in ${Math.round(fill.filled * 100)}% of simulated auctions; ${best.name} at about ${cr(best.priceP50)} is the most common outcome.` : "" };
}

// ---- demand matrix & sets -------------------------------------------------------------------------
export type Cell = "priority" | "strong" | "conditional" | "backup" | "unlikely" | "ineligible";
export function demandCell(st: State, team: Team, srNo: number, plan?: ReturnType<typeof teamPlan>): { cell: Cell; mandateId: string | null; score: number | null } {
  const c = ctx(), ts = st.teams[team], p = c.bySr.get(srNo)!;
  if (!available(st, srNo) || ts.slots < 1 || (p.overseas && ts.overseasSlots < 1) || ts.purse < p.reservePriceLakh) return { cell: "ineligible", mandateId: null, score: null };
  let best: { q: Requirement; s: number; rank: number } | null = null;
  for (const q of c.reqs.get(team) ?? []) {
    if (ts.filled[q.mandateId] != null) continue;
    const s = c.suit.get(q.mandateId)!.get(srNo); if (!s || s.score < 35) continue;
    const rank = rankedFor(st, q).findIndex(([sr]) => sr === srNo);
    if (!best || s.score * PRIO_W[q.priority] > best.s * PRIO_W[best.q.priority]) best = { q, s: s.score, rank };
  }
  if (!best) return { cell: "ineligible", mandateId: null, score: null };
  const max = plan?.mandates.find((m) => m.req.mandateId === best!.q.mandateId)?.budget?.maximum;
  const affordable = max == null || marketOf(p).p10 <= max;
  const cell: Cell =
    best.q.priority === "P0" && best.rank <= 1 && best.s >= 55 && affordable ? "priority"
    : (best.q.priority === "P0" && best.s >= 50) || (best.q.priority === "P1" && best.rank <= 1 && best.s >= 55) ? (affordable ? "strong" : "conditional")
    : best.s >= 50 ? "conditional"
    : best.rank >= 0 && best.rank <= 4 ? "backup" : "unlikely";
  return { cell, mandateId: best.q.mandateId, score: best.s };
}

const ARCH = (p: RegistryPlayer) => {
  const st = (p.bowlingStyle ?? "").replace(/RIGHT ARM |LEFT ARM /, (m) => (m.startsWith("LEFT") ? "Left-arm " : "")).toLowerCase();
  const jobs = p.role?.jobs.main ?? [];
  const lead = p.specialism === "WICKETKEEPER" ? "Keeper-batter" : p.specialism === "BATTER" ? "Batter" : p.specialism === "ALL-ROUNDER" ? "All-rounder" : "Bowler";
  return [lead, p.specialism !== "BATTER" && p.specialism !== "WICKETKEEPER" && st ? st : null, jobs.length ? jobs.join(" / ") : null].filter(Boolean).join(" · ");
};

export function setView(code: string, st: State) {
  const c = ctx();
  const players = c.players.filter((p) => p.setCode === code);
  if (!players.length) return null;
  const plans = Object.fromEntries(TEAMS.map((t) => [t, teamPlan(t, st)])) as Record<Team, ReturnType<typeof teamPlan>>;
  const setNo = players[0].setNo;
  const rows = players.map((p) => {
    const cells = Object.fromEntries(TEAMS.map((t) => [t, demandCell(st, t, p.listSrNo, plans[t])])) as Record<Team, ReturnType<typeof demandCell>>;
    const keen = TEAMS.filter((t) => cells[t].cell === "priority" || cells[t].cell === "strong");
    const m = marketOf(p);
    return { srNo: p.listSrNo, name: p.displayName, country: p.country, overseas: p.overseas, age: p.age, reserveLakh: p.reservePriceLakh, status: st.status.get(p.listSrNo)!, archetype: ARCH(p), market: m, cells, keen };
  });
  const battles = rows.filter((r) => r.keen.length >= 3).sort((a, b) => b.keen.length - a.keen.length);
  const bargains = rows.filter((r) => r.keen.length <= 1 && TEAMS.some((t) => (r.cells[t].score ?? 0) >= 60) && r.market.p50 <= r.reserveLakh * 1.5);
  return { code, setNo, players: rows, battles: battles.map((r) => r.srNo), bargains: bargains.map((r) => r.srNo), interestedTeams: TEAMS.filter((t) => rows.some((r) => ["priority", "strong", "conditional"].includes(r.cells[t].cell))) };
}

export function setsOverview(st: State) {
  return ctx().sets.map(({ setNo, code }) => {
    const v = setView(code, st)!;
    return { setNo, code, players: v.players.length, available: v.players.filter((r) => available(st, r.srNo)).length, battles: v.battles.length, bargains: v.bargains.length, interestedTeams: v.interestedTeams };
  });
}

// ---- franchise set roadmap ------------------------------------------------------------------------
export type Advice = "Must Pursue" | "Priority Buy" | "Buy at Value" | "Conditional Buy" | "Wait for Alternatives" | "Preserve Purse" | "Pass";
export interface RoadItem {
  mandateId: string; role: string; priority: string; advice: Advice; waitingRisk: "High" | "Medium" | "Low"; recommendedLakh: number;
  laterAlternatives: { srNo: number; name: string; set: string }[];
  targets: { srNo: number; name: string; score: number; market: { p10: number; p50: number; p90: number }; maxBidLakh: number | null; rivals: Team[] }[];
}
export const BUY_RANK: Record<Advice, number> = { "Must Pursue": 6, "Priority Buy": 5, "Buy at Value": 4, "Conditional Buy": 3, "Wait for Alternatives": 2, "Preserve Purse": 1, Pass: 0 };
/**
 * Buy Now: should this team try to buy him at this opportunity, or keep its money for someone later? Separate from his
 * preference rank (never changes it). Later comparable options (fit within 5 of his, 50+, still available) count only by
 * their chance of being presented, so a player in an accelerated set is neither ignored nor taken as certain.
 */
export function buyNow(team: Team, st: State, q: Requirement, sr: number, s: Suitability, mp: MandatePlan | undefined) {
  const c = ctx(), p = c.bySr.get(sr)!, m = marketAt(st, p);
  const ranked = rankedFor(st, q), idx = ranked.findIndex(([x]) => x === sr);
  const later = ranked.filter(([x, t]) => x !== sr && c.bySr.get(x)!.setNo > p.setNo && t.score >= 50 && t.score >= s.score - 5 && available(st, x));
  const expectedLater = later.reduce((a, [x]) => a + presentedChance(st, x), 0);
  const waitingRisk: "High" | "Medium" | "Low" = expectedLater < 0.5 ? "High" : expectedLater < 1.5 ? "Medium" : "Low";
  const laterBetter = later.some(([x, t]) => presentedChance(st, x) >= 0.5 && (t.score >= s.score || marketAt(st, c.bySr.get(x)!).p50 < m.p50 * 0.7));
  const b = mp?.budget, key = q.priority === "P0" || q.priority === "P1";
  const advice: Advice = !b || s.score < 50 ? "Pass"
    : q.priority === "P0" && idx === 0 && waitingRisk === "High" ? "Must Pursue"
    : m.p50 > b.maximum ? "Preserve Purse"
    : key && s.score >= 55 && idx >= 0 && idx <= 1 ? "Priority Buy"
    : m.p50 <= b.recommended * 0.7 ? "Buy at Value"
    : waitingRisk === "Low" && laterBetter ? "Wait for Alternatives"
    : "Conditional Buy";
  return { advice, waitingRisk, expectedLater: +expectedLater.toFixed(2), later };
}

// Same ceiling rule teamPlan applies to its Plan A/B/C, for players outside the top five.
const ceilingFor = (mp: MandatePlan, score: number, reserve: number) => {
  if (!mp.budget || !mp.plans[0]) return null;
  const ceil = floorToLadder(mp.budget.maximum * Math.max(0.6, Math.min(1, score / mp.plans[0].score)));
  return ceil >= reserve ? ceil : null;
};
export function roadmap(team: Team, st: State, plan = teamPlan(team, st)) {
  const c = ctx();
  const out: { setNo: number; code: string; importance: "None" | "High" | "Medium" | "Low"; items: RoadItem[] }[] = [];
  for (const { setNo, code } of c.sets) {
    const items: RoadItem[] = [];
    for (const mp of plan.mandates) {
      if (mp.status !== "open" || !mp.budget) continue;
      const ranked = rankedFor(st, mp.req);
      // Every credible fit in this set, the plan's own target first: a same-set alternative is never cut by a global top-10.
      const target = mp.planned !== false ? mp.plans[0]?.srNo : undefined;
      const here = ranked.filter(([sr, s]) => s.score >= 50 && c.bySr.get(sr)!.setNo === setNo).sort(([a], [b]) => (b === target ? 1 : 0) - (a === target ? 1 : 0));
      if (!here.length) continue;
      const [bestSr, bestS] = here[0];
      const later = ranked.filter(([sr, s]) => c.bySr.get(sr)!.setNo > setNo && s.score >= 50);
      const { advice, waitingRisk: waiting } = buyNow(team, st, mp.req, bestSr, bestS, mp);
      items.push({ mandateId: mp.req.mandateId, role: mp.req.role, priority: mp.req.priority, advice, waitingRisk: waiting, laterAlternatives: later.slice(0, 3).map(([sr]) => ({ srNo: sr, name: c.bySr.get(sr)!.displayName, set: c.bySr.get(sr)!.setCode })), targets: here.slice(0, 3).map(([sr, s]) => { const pp = c.bySr.get(sr)!, mm = marketOf(pp); return { srNo: sr, name: pp.displayName, score: s.score, market: { p10: mm.p10, p50: mm.p50, p90: mm.p90 }, maxBidLakh: mp.plans.find((x) => x.srNo === sr)?.maxBidLakh ?? ceilingFor(mp, s.score, pp.reservePriceLakh), rivals: rivalsFor(st, sr, team).map((r) => r.team) }; }), recommendedLakh: mp.budget.recommended });
    }
    if (!items.length) { out.push({ setNo, code, importance: "None", items: [] }); continue; }
    const rank = BUY_RANK;
    const top = Math.max(...items.map((i) => rank[i.advice]));
    out.push({ setNo, code, importance: top >= 5 ? ("High" as const) : top >= 3 ? ("Medium" as const) : ("Low" as const), items: items.sort((a, b) => rank[b.advice] - rank[a.advice]) });
  }
  return out;
}

// ---- accelerated round ----------------------------------------------------------------------------
export function acceleratedShortlist(team: Team, st: State, plan = teamPlan(team, st)) {
  const c = ctx(), ts = st.teams[team];
  // Pool: unsold, deferred or never presented. Which of them are actually nominated is uncertain.
  const pool = c.players.filter((p) => ["unsold", "deferred", "not_presented"].includes(st.status.get(p.listSrNo)!));
  const out = [];
  for (const mp of plan.mandates) {
    if (mp.status !== "open") continue;
    const ranked = [...c.suit.get(mp.req.mandateId)!.entries()].filter(([sr, s]) => s.score >= 40 && pool.some((p) => p.listSrNo === sr)).sort((a, b) => b[1].score - a[1].score).slice(0, 3);
    for (const [sr, s] of ranked) {
      const p = c.bySr.get(sr)!, m = marketOf(p);
      if (p.overseas && ts.overseasSlots < 1) continue;
      const genuine = (mp.req.priority === "P0" || mp.req.priority === "P1") && s.score >= 55;
      out.push({ srNo: sr, name: p.displayName, set: p.setCode, status: st.status.get(sr)!, mandateId: mp.req.mandateId, role: mp.req.role, priority: mp.req.priority, kind: genuine ? "Genuine priority" : "Backup", score: s.score, reasons: s.reasons.slice(0, 2), bidLimitLakh: mp.budget ? floorToLadder(Math.min(mp.budget.maximum, Math.max(p.reservePriceLakh, m.p50))) : p.reservePriceLakh, rivals: rivalsFor(st, sr, team).map((r) => r.team), ifMissed: ranked.length <= 1 ? "No other credible option left for this role" : `${ranked.length - 1} other option${ranked.length > 2 ? "s" : ""} left` });
    }
  }
  return out.sort((a, b) => a.priority.localeCompare(b.priority) || b.score - a.score);
}

/** Read-only comparison for the existing team response. Candidate supply is not a finalized shortlist. */
export function recallComparison(team: Team, st: State, plan: ReturnType<typeof teamPlan>) {
  const c = ctx();
  const ts = st.teams[team];
  if (ts.slots < 1 || st.phase === "complete") return [];
  const baselineTeams = { ...st.teams };
  for (const code of TEAMS) baselineTeams[code] = { ...st.teams[code], bought: [], filled: {} };
  const preferenceBaseline: State = {
    ...st, phase: "regular", nominated: new Set(), events: [],
    status: new Map(c.players.map(p => [p.listSrNo, "not_presented" as const])),
    teams: baselineTeams,
  };
  const original = originalPlanA(preferenceBaseline);
  return plan.mandates.filter(m => m.status === "open").map(m => {
    const fresh: number[] = [];
    const recalls = [];
    const protectedRoles = plan.mandates.filter(other => other !== m && other.status === "open" && other.req.priority !== "P2");
    const protectedPurse = protectedRoles.reduce((sum, other) => sum + (other.budget?.minimum ?? MIN_BID), 0);
    const filler = Math.max(0, ts.slots - 1 - protectedRoles.length) * MIN_BID;
    const cap = Math.min(m.budget?.maximum ?? Infinity, ts.purse - protectedPurse - filler);
    for (const [srNo, fit] of c.suit.get(m.req.mandateId) ?? []) {
      const p = c.bySr.get(srNo)!;
      const status = st.status.get(srNo);
      if (status !== "not_presented" && status !== "unsold") continue;
      if (p.retentionConflict || (p.overseas && ts.overseasSlots === 0)) continue;
      const market = marketAt(st, p);
      const affordable = Math.max(p.reservePriceLakh, market.p10) <= cap;
      const group = groupOf(srNo, m.req, fit).group;
      if (status === "not_presented" && srNo > SCENARIO_SIM.regularThrough && affordable && group === "direct" && fit.score >= 50) fresh.push(srNo);
      if (status !== "unsold") continue;
      const proximity = recallProximity({
        originalFirstChoice: original.get(m.req.mandateId) === srNo,
        credibleExact: fit.evidence !== "profile" && fit.score >= 50 && group === "direct",
        credibleAdjacent: fit.evidence !== "profile" && fit.score >= 50 && group === "conditional",
        // A single player's fit table cannot prove a rebuilt XI.
        viableReconstructedXi: false,
        emergencyCover: fit.evidence !== "profile" && fit.score >= 40 && (group === "direct" || group === "conditional"),
        affordable, availableForSelection: true,
      });
      if (!proximity) continue;
      recalls.push({ srNo, proximity, baseLakh: p.reservePriceLakh, expectedLakh: market.p50,
        evidence: fit.evidence, medicalAvailability: null, requestProbability: null,
        nominationProbability: null, conditionalSaleProbability: null,
        freshRoundEligible: false, mixedRoundEligible: true });
    }
    recalls.sort((a, b) => a.proximity.localeCompare(b.proximity) || a.expectedLakh - b.expectedLakh || a.srNo - b.srNo);
    return { mandateId: m.req.mandateId, priority: m.req.priority, fresh, recalls, researchStatus: "provisional" as const };
  });
}

// ---- ripple & insights ----------------------------------------------------------------------------
/** Re-plans every franchise after scenario events and reports what moved (direction comes from the state, not a rule). */
export function ripple(before: State, after: State) {
  const c = ctx();
  const keen = (st: State, sr: number) => TEAMS.filter((t) => ["priority", "strong"].includes(demandCell(st, t, sr).cell)).length;
  const watch = new Set<number>();
  for (const t of TEAMS) for (const q of c.reqs.get(t) ?? []) if (before.teams[t].filled[q.mandateId] == null) for (const [sr] of rankedFor(before, q).slice(0, 3)) watch.add(sr);
  const demand = [...watch].map((sr) => ({ srNo: sr, name: c.bySr.get(sr)!.displayName, set: c.bySr.get(sr)!.setCode, before: keen(before, sr), after: available(after, sr) ? keen(after, sr) : 0, gone: !available(after, sr) }))
    .filter((d) => d.before !== d.after).sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before));
  const teams = TEAMS.map((t) => {
    const b = before.teams[t], a = after.teams[t];
    const newlyFilled = Object.keys(a.filled).filter((k) => b.filled[k] == null).map((k) => ({ mandateId: k, role: (c.reqs.get(t) ?? []).find((q) => q.mandateId === k)!.role, by: c.bySr.get(a.filled[k])!.displayName }));
    const planA = (st: State) => Object.fromEntries((c.reqs.get(t) ?? []).filter((q) => st.teams[t].filled[q.mandateId] == null).map((q) => [q.mandateId, rankedFor(st, q)[0]?.[0] ?? null]));
    const pb = planA(before), pa = planA(after);
    const switched = Object.keys(pa).filter((k) => pb[k] !== pa[k]).map((k) => ({ mandateId: k, from: pb[k] != null ? c.bySr.get(pb[k]!)!.displayName : null, to: pa[k] != null ? c.bySr.get(pa[k]!)!.displayName : null }));
    return { team: t, purseBefore: b.purse, purseAfter: a.purse, newlyFilled, switchedPlanA: switched };
  }).filter((x) => x.purseBefore !== x.purseAfter || x.newlyFilled.length || x.switchedPlanA.length);
  return { demand: demand.slice(0, 15), teams };
}

/** Short editorial observations computed from the current state. No claims about real franchise intentions. */
export function insights(st: State, team?: Team) {
  const c = ctx(), out: string[] = [];
  // A franchise's own P0 roles lead, so the page never opens on a league-wide need that ranks lower for this team.
  const plan = team ? teamPlan(team, st) : null;
  for (const m of plan?.mandates ?? []) {
    if (m.status !== "open" || m.req.priority !== "P0") continue;
    const a = m.plans[0];
    if (!a) { out.push(`${team}'s P0 priority: ${m.req.role}. No credible option is left in the pool; widen the profile or plan a trade.`); continue; }
    const uncapped = m.plans.filter((x) => c.bySr.get(x.srNo)?.cappedStatus === "Uncapped").length;
    const pool = uncapped === m.plans.length && m.plans.length > 1 ? ` All ${m.plans.length} shortlisted options are uncapped, so the role is cheap rather than minor.` : "";
    out.push(`${team}'s P0 priority: ${m.req.role}. Plan A ${a.name} at about ₹${(a.market.p50 / 100).toFixed(2)} Cr, ${m.credible} credible option${m.credible === 1 ? "" : "s"}.${pool}`);
  }
  const keyOf = (q: Requirement) => `${q.overseas ? "Overseas" : "Indian"} ${q.discipline === "bowl" ? (q.bowl === "spin" ? "spinner" : q.phase === "death" ? "death bowler" : q.phase === "pp" ? "powerplay bowler" : "fast bowler") : q.discipline === "ar" ? `${q.bowl ?? ""} all-rounder`.trim() : q.bat === "opener" ? "opener" : q.bat === "finisher" ? "finisher" : "batter"}`;
  const groups = new Map<string, { teams: Set<Team>; reqs: Requirement[] }>();
  for (const t of TEAMS) for (const q of c.reqs.get(t) ?? []) {
    if (st.teams[t].filled[q.mandateId] != null || q.priority === "P2") continue;
    const k = keyOf(q); const g = groups.get(k) ?? { teams: new Set(), reqs: [] }; g.teams.add(t); g.reqs.push(q); groups.set(k, g);
  }
  for (const [k, g] of groups) {
    if (g.teams.size < 3 || (team && !g.teams.has(team))) continue;
    const strong = new Set<number>(); for (const q of g.reqs) for (const [sr, s] of rankedFor(st, q)) if (s.score >= 60) strong.add(sr);
    if (strong.size < g.teams.size) out.push(`${g.teams.size} franchises (${[...g.teams].join(", ")}) still need ${/^[aeiou]/i.test(k) ? "an" : "a"} ${k.replace("Overseas", "overseas")}, but only ${strong.size} strong option${strong.size === 1 ? "" : "s"} remain${strong.size === 1 ? "s" : ""}.`);
  }
  if (team && plan) {
    for (const s of roadmap(team, st, plan)) {
      const must = s.items.find((i) => i.advice === "Must Pursue");
      if (must) { out.push(`${team} should prioritise set ${s.code}: ${must.targets[0].name} is Plan A for "${must.role}" and later sets offer no strong alternative.`); break; }
    }
    if (plan.purse.freeAfterMinimumsLakh < plan.purse.spendableLakh * 0.15) out.push(`${team}'s purse is tight: after the cheapest credible option for every open role, only ₹${(plan.purse.freeAfterMinimumsLakh / 100).toFixed(2)} Cr is free.`);
  }
  return out;
}

/** Compact public summary of a state. */
export function stateSummary(st: State) {
  const counts: Record<string, number> = {};
  for (const s of st.status.values()) counts[s] = (counts[s] ?? 0) + 1;
  return {
    version: st.version, phase: st.phase, players: counts, officialEvents: st.events.filter((e) => e.source === "official").length, scenarioEvents: st.events.filter((e) => e.source === "scenario").length,
    baseline: st.baseline,
    teams: TEAMS.map((t) => ({ team: t, purseLakh: st.teams[t].purse, slots: st.teams[t].slots, overseasSlots: st.teams[t].overseasSlots, openMandates: (ctx().reqs.get(t) ?? []).filter((q) => st.teams[t].filled[q.mandateId] == null).length })),
  };
}

/** Which franchises' auction plans name each player as Plan A/B/C, so every page states demand the same way. */
export type Target = { team: Team; plan: "A" | "B" | "C"; role: string; priority: string };
/** Open priority roles per franchise, counted in the Nexus role groups (batter, wicketkeeper, all-rounder, pace, spin). */
export type Gaps = Record<Team, Record<string, number>>;
let targetsMemo: { key: string; map: Map<number, Target[]>; gaps: Gaps; plans: Record<Team, ReturnType<typeof teamPlan>> } | null = null;
function demandMemo() {
  const st = buildState(), key = `${ctx().version}|${st.events.length}`;
  if (targetsMemo?.key === key) return targetsMemo;
  const map = new Map<number, Target[]>(), gaps = {} as Gaps, plans = {} as Record<Team, ReturnType<typeof teamPlan>>;
  for (const t of TEAMS) {
    const g: Record<string, number> = (gaps[t] = {});
    for (const m of (plans[t] = teamPlan(t, st)).mandates) if (m.status === "open") {
      const q = m.req, grp = nexusGroup(q);
      g[grp] = (g[grp] ?? 0) + 1;
      m.plans.slice(0, 3).forEach((x, i) => { const l = map.get(x.srNo) ?? []; l.push({ team: t, plan: (["A", "B", "C"] as const)[i], role: q.role, priority: q.priority }); map.set(x.srNo, l); });
    }
  }
  for (const l of map.values()) l.sort((a, b) => a.plan.localeCompare(b.plan) || a.priority.localeCompare(b.priority));
  return (targetsMemo = { key, map, gaps, plans });
}
/** Every franchise's balanced plan on the official state, memoized with the demand lookups above. */
export const teamPlans = () => { const d = demandMemo(); return { key: d.key, byTeam: d.plans }; };
export const targetsBySr = (): Map<number, Target[]> => demandMemo().map;
export const openGaps = (): Gaps => demandMemo().gaps;

