// Dynamic Auction Planning — the one shared auction-intelligence service (Squad HQ, Scout Lab, War Room, Squad Builder).
// Builds on: the official registry (players, sets, reserves, cricket evidence), the Auction Nexus Monte Carlo
// (market price ranges, likely buyers, order effect) and the curated franchise mandates. It adds the mandate layer:
// who fits which requirement, budgets, set roadmaps, the demand matrix, ripple effects and accelerated shortlists.
// Official state and scenario events are kept apart: a scenario never changes the official squads.
import fs from "node:fs";
import path from "node:path";
import { getRegistry, registryPath, type RegistryPlayer } from "../auction-2027/registry";
import { increment, MANDATE_PULL } from "../auction-nexus/engine";
import { recommendPolicy, type PolicyKey, type PolicyResult, type PolicyEval } from "./policy";
import intelJson from "../../../data/retention/franchise-intelligence-2027.json";
import { parseMandate, suitability, keyMetrics, battingSlots, slotText, candidateGroup, GROUP_ORDER, GROUP_LABEL, type Group, type Mandate, type Metric, type Requirement, type Suitability, nexusGroup } from "./requirement";

export const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"] as const;
export type Team = (typeof TEAMS)[number];
export const isTeam = (t: string): t is Team => (TEAMS as readonly string[]).includes(t);
export const STRATEGIES = ["balanced", "aggressive", "hybrid", "premium-first", "value-first", "specialist", "youth", "overseas", "indian-core"] as const;
export type Strategy = (typeof STRATEGIES)[number];

export type PlayerStatus = "not_presented" | "sold" | "unsold" | "withdrawn" | "deferred";
export type AuctionEvent =
  | { type: "sold"; srNo: number; team: Team; priceLakh: number }
  | { type: "unsold"; srNo: number }
  | { type: "withdrawn"; srNo: number }
  | { type: "deferred"; srNo: number }
  | { type: "nominated"; srNos: number[] }
  | { type: "phase"; phase: "regular" | "accelerated" | "complete" };
export class ScenarioError extends Error {}

const MIN_BID = 30; // lowest reserve on the official list (lakh)
export { PRIO_W } from "./requirement";
import { PRIO_W, rankKey } from "./requirement";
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
export const marketOf = (p: RegistryPlayer): Market => marketFor(p);

// ---- scenario demand and presentation ------------------------------------------------------------
/** Teams that can and want to bid on him now: a slot (and overseas slot), the purse for his reserve with the rest of the
 *  squad at the minimum, and an open role he fits at 50+. Counts teams, never purse size. */
export function effectiveDemand(st: State, sr: number): number {
  const c = ctx(), p = c.bySr.get(sr)!;
  let n = 0;
  for (const t of TEAMS) {
    const ts = st.teams[t];
    if (ts.slots < 1 || (p.overseas && ts.overseasSlots < 1) || p.reservePriceLakh > ts.purse - MIN_BID * (ts.slots - 1)) continue;
    if ((c.reqs.get(t) ?? []).some((q) => ts.filled[q.mandateId] == null && (c.suit.get(q.mandateId)?.get(sr)?.score ?? 0) >= 50)) n++;
  }
  return n;
}
let baseDemand: { key: string; m: Map<number, number> } | null = null;
/**
 * The canonical price (marketFor) for the official state; in a hypothetical scenario, the same range moved by how
 * effective demand changed against the official state: (demand + 1) / (official demand + 1), bounded to 0.5-1.5, applied
 * to the part above his reserve. One pass, no feedback into the simulation, so plans and prices cannot loop.
 * shortcut: a scaling of the simulated range, not a re-simulation; rebuild the Nexus with observed results for real events.
 */
export function marketAt(st: State, p: RegistryPlayer): Market & { scenario?: { demand: number; officialDemand: number; factor: number } } {
  const m = marketOf(p);
  if (!st.events.some((e) => e.source === "scenario")) return m;
  const b = buildState(), key = `${ctx().version}|${b.events.length}`;
  if (baseDemand?.key !== key) baseDemand = { key, m: new Map() };
  const sr = p.listSrNo;
  if (!baseDemand.m.has(sr)) baseDemand.m.set(sr, effectiveDemand(b, sr));
  const d0 = baseDemand.m.get(sr)!, d = effectiveDemand(st, sr);
  if (d === d0) return m;
  const f = Math.max(0.5, Math.min(1.5, (d + 1) / (d0 + 1))), r = p.reservePriceLakh;
  const adj = (x: number) => Math.max(r, Math.round(r + (x - r) * f));
  return { ...m, p10: adj(m.p10), p50: adj(m.p50), p90: adj(m.p90), scenario: { demand: d, officialDemand: d0, factor: +f.toFixed(2) } };
}

export interface Presentation { srNo: number; accelerated: boolean; presented: number; notPresented: number; sold: number; presentedUnsold: number; soldIfPresented: number | null }
let presMemo: Map<number, Presentation> | null | undefined;
/** Simulated presentation odds (scripts/auction-2027/build-presentation.ts); null when that file is not built. */
export function presentationOf(sr: number): Presentation | null {
  if (presMemo === undefined) {
    const f = path.join(path.dirname(registryPath()), "presentation.json");
    presMemo = fs.existsSync(f) ? new Map((JSON.parse(fs.readFileSync(f, "utf8")).players as Presentation[]).map((x) => [x.srNo, x])) : null;
  }
  return presMemo?.get(sr) ?? null;
}
/** Chance he comes up at all from here: nominated or still in the regular rounds = 1; gone = 0; else the simulated odds. */
export function presentedChance(st: State, sr: number): number {
  const s = st.status.get(sr);
  if (s === "sold" || s === "withdrawn") return 0;
  if (st.nominated.has(sr)) return 1;
  const pr = presentationOf(sr);
  if (!pr || !pr.accelerated) return st.phase === "regular" && s === "not_presented" ? 1 : pr?.presented ?? 1; // shortcut: no file = treat as callable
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
export interface State { version: string; phase: "regular" | "accelerated" | "complete"; status: Map<number, PlayerStatus>; nominated: Set<number>; teams: Record<Team, TeamState>; events: (AuctionEvent & { seq: number; source: "official" | "scenario" })[] }

/** Verified results only (data/auction-2027/live-results.json, same file the Nexus uses). Never simulated bids. */
export function officialEvents(): AuctionEvent[] {
  const fp = path.join(path.dirname(registryPath()), "live-results.json");
  if (!fs.existsSync(fp)) return [];
  const raw = JSON.parse(fs.readFileSync(fp, "utf8")) as { results: { srNo: number; team: string | null; priceLakh: number | null }[] };
  return raw.results.map((r) => (r.team && isTeam(r.team) && r.priceLakh != null ? { type: "sold", srNo: r.srNo, team: r.team, priceLakh: r.priceLakh } : { type: "unsold", srNo: r.srNo }));
}

export function buildState(scenario: AuctionEvent[] = []): State {
  const c = ctx();
  const st: State = {
    version: c.version, phase: "regular", status: new Map(c.players.map((p) => [p.listSrNo, "not_presented" as PlayerStatus])), nominated: new Set(),
    teams: Object.fromEntries(TEAMS.map((t) => { const n = nexus().teams.get(t)!; return [t, { purse: n.purseLakh, slots: n.slots, overseasSlots: n.overseasSlots, bought: [] as TeamState["bought"], filled: {} as TeamState["filled"] }]; })) as Record<Team, TeamState>,
    events: [],
  };
  const apply = (e: AuctionEvent, source: "official" | "scenario") => {
    const at = `event ${st.events.length + 1}`;
    if ("srNo" in e && !c.bySr.has(e.srNo)) throw new ScenarioError(`${at}: no player #${e.srNo} on the official list`);
    if (e.type === "sold") {
      const p = c.bySr.get(e.srNo)!, t = st.teams[e.team];
      if (!t) throw new ScenarioError(`${at}: unknown team ${e.team}`);
      const s = st.status.get(e.srNo);
      if (s === "sold" || s === "withdrawn") throw new ScenarioError(`${at}: ${p.displayName} is already ${s}`);
      if (e.priceLakh < p.reservePriceLakh) throw new ScenarioError(`${at}: ₹${e.priceLakh}L is below ${p.displayName}'s reserve ₹${p.reservePriceLakh}L`);
      if (e.priceLakh > t.purse) throw new ScenarioError(`${at}: ${e.team} has only ₹${t.purse}L left`);
      if (t.slots < 1) throw new ScenarioError(`${at}: ${e.team} has no squad slot left`);
      if (p.overseas && t.overseasSlots < 1) throw new ScenarioError(`${at}: ${e.team} has no overseas slot left`);
      t.purse -= e.priceLakh; t.slots -= 1; if (p.overseas) t.overseasSlots -= 1;
      // The purchase fills the open mandate he suits best (one player, one requirement).
      const open = (c.reqs.get(e.team) ?? []).filter((q) => t.filled[q.mandateId] == null);
      let best: { id: string; score: number } | null = null;
      for (const q of open) { const s2 = c.suit.get(q.mandateId)!.get(e.srNo); if (s2 && s2.score >= 35 && (!best || s2.score * PRIO_W[q.priority] > best.score)) best = { id: q.mandateId, score: s2.score * PRIO_W[q.priority] }; }
      if (best) t.filled[best.id] = e.srNo;
      t.bought.push({ srNo: e.srNo, priceLakh: e.priceLakh, mandateId: best?.id ?? null, source });
      st.status.set(e.srNo, "sold");
    } else if (e.type === "unsold" || e.type === "withdrawn" || e.type === "deferred") {
      if (st.status.get(e.srNo) === "sold") throw new ScenarioError(`${at}: #${e.srNo} is already sold`);
      st.status.set(e.srNo, e.type);
    } else if (e.type === "nominated") {
      for (const n of e.srNos) { if (!c.bySr.has(n)) throw new ScenarioError(`${at}: no player #${n}`); st.nominated.add(n); }
    } else st.phase = e.phase;
    st.events.push({ ...e, seq: st.events.length + 1, source });
  };
  for (const e of officialEvents()) apply(e, "official");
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
export const floorToLadder = (v: number) => { let p = MIN_BID; while (p + increment(p) <= v) p += increment(p); return p; };
export interface Candidate { group: Group; groupLabel: string; pathway: string; srNo: number; name: string; set: string; setNo: number; country: string; overseas: boolean; age: number | null; reserveLakh: number; score: number; evidence: Suitability["evidence"]; reasons: string[]; market: Market; maxBidLakh: number | null;
  /** What he is worth to this franchise: price if sold × the same fit premium the Nexus agents apply (1 + MANDATE_PULL × fit × priority weight). */
  acquisitionValueLakh: number; rivals: { team: Team; priority: string; mandateId: string }[]; orderClass: string; metrics?: Metric[]; slots?: string | null }
export interface Tactics { play: "go-early" | "be-patient" | "spread" | "hard-to-fill" | "steady"; headline: string; detail: string; fill: Fill | null }
export interface MandatePlan { why?: string[]; tactics?: Tactics; req: Requirement; status: "open" | "filled"; filledBy: { srNo: number; name: string; priceLakh: number } | null; credible: number; plans: Candidate[]; others?: Candidate[]; budget: { minimum: number; recommended: number; comfortable: [number, number]; maximum: number; contingency: number } | null }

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
function computeRanked(st: State, q: Requirement): [number, Suitability][] {
  const c = ctx();
  const rank = (sr: number, s: Suitability) => { const g = groupOf(sr, q, s).group; return g === "direct" ? 0 : g === "conditional" ? 1 : 2; };
  return [...c.suit.get(q.mandateId)!.entries()]
    .filter(([sr, s]) => s.score >= 35 && available(st, sr))
    .sort((a, b) => rank(a[0], a[1]) - rank(b[0], b[1]) || rankKey(b[1]) - rankKey(a[1]) || marketOf(c.bySr.get(a[0])!).p50 - marketOf(c.bySr.get(b[0])!).p50);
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
export function originalPlanA(st: State): Map<string, number> {
  const out = new Map<string, number>();
  for (const t of TEAMS) for (const q of ctx().reqs.get(t) ?? []) if (st.teams[t].filled[q.mandateId] == null) {
    const first = rankedFor(st, q).find(([sr, s]) => { const g = groupOf(sr, q, s).group; return g === "direct" || g === "conditional"; });
    if (first) out.set(q.mandateId, first[0]);
  }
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
const leagueBMemo = new WeakMap<State, Set<number>>();
/** Every open mandate's second option across the league (its Plan B player). */
function leagueB(st: State): Set<number> {
  let s = leagueBMemo.get(st);
  if (!s) {
    s = new Set();
    for (const t of TEAMS) for (const q of ctx().reqs.get(t) ?? []) if (st.teams[t].filled[q.mandateId] == null) { const l = aFirstLadder(st, q); if (l[1]) s.add(l[1][0]); }
    leagueBMemo.set(st, s);
  }
  return s;
}
/** Index in an A-first ladder of the player this plan targets. */
export function planPick(plan: PlanKey, ladder: [number, Suitability][], teamA: Set<number>, leagueA: Set<number>, leagueBSet: Set<number>, priceOf: (sr: number) => number): number {
  if (!ladder.length || plan === "A") return 0;
  const top = ladder[0][1].score;
  const first = (...tests: ((sr: number, score: number) => boolean)[]) => { for (const f of tests) { const i = ladder.findIndex(([sr, s]) => f(sr, s.score)); if (i >= 0) return i; } return -1; };
  if (plan === "B") return Math.max(0, first((sr, f) => !teamA.has(sr) && f >= 50 && f >= top - PLAN_A_MARGIN, (sr) => !teamA.has(sr)));
  if (plan === "C") return Math.max(0, first((sr, f) => !leagueA.has(sr) && f >= 50, (sr) => !leagueA.has(sr)));
  const out = (sr: number) => !leagueA.has(sr) && !leagueBSet.has(sr);
  let cheap = -1;
  ladder.forEach(([sr, s], i) => { if (out(sr) && s.score >= 50 && (cheap < 0 || priceOf(sr) < priceOf(ladder[cheap][0]))) cheap = i; });
  if (cheap >= 0) return cheap;
  const i = first((sr) => out(sr));
  return i >= 0 ? i : ladder.length - 1;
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
 * A player credible (50+) for two or more of a team's open roles fills only one of them. For each placement: the best
 * other player for each remaining role, and how many credible options each role keeps once other teams' first choices
 * are taken out. He is recommended where the options left are scarcest; skipping him is viable when every role keeps
 * two options within 5 fit points of him. Bounded: only each role's top five.
 */
export interface FlexPath { srNo: number; name: string; recommended: string; skipViable: boolean; reason: string;
  options: { mandateId: string; role: string; score: number; partners: { mandateId: string; srNo: number | null; name: string | null; score: number | null }[]; scarcestLeft: number }[] }
export function flexiblePathways(mandates: MandatePlan[], leagueA: Set<number>): FlexPath[] {
  const open = mandates.filter((m) => m.status === "open" && m.plans.length);
  const on = new Map<number, MandatePlan[]>();
  for (const m of open) for (const x of m.plans) if (x.score >= 50) (on.get(x.srNo) ?? on.set(x.srNo, []).get(x.srNo)!).push(m);
  const credLeft = (m: MandatePlan, sr: number) => m.plans.filter((x) => x.srNo !== sr && x.score >= 50 && !leagueA.has(x.srNo)).length + (m.credible > m.plans.length ? m.credible - m.plans.length : 0);
  const out: FlexPath[] = [];
  for (const [sr, ms] of on) if (ms.length > 1) {
    const name = ms[0].plans.find((x) => x.srNo === sr)!.name;
    const options = ms.map((m) => {
      const others = ms.filter((o) => o !== m);
      const partners = others.map((o) => { const b = o.plans.find((x) => x.srNo !== sr && x.score >= 50); return { mandateId: o.req.mandateId, srNo: b?.srNo ?? null, name: b?.name ?? null, score: b?.score ?? null }; });
      return { mandateId: m.req.mandateId, role: m.req.role, score: m.plans.find((x) => x.srNo === sr)!.score, partners, scarcestLeft: Math.min(...others.map((o) => credLeft(o, sr))) };
    });
    // Put him where the role he leaves keeps the most options, i.e. fill the scarce role with him.
    const left = new Map(ms.map((m) => [m.req.mandateId, credLeft(m, sr)]));
    const best = [...options].sort((a, b) => left.get(a.mandateId)! - left.get(b.mandateId)! || b.score - a.score)[0];
    const skipViable = ms.every((m) => m.plans.filter((x) => x.srNo !== sr && !leagueA.has(x.srNo) && x.score >= m.plans.find((y) => y.srNo === sr)!.score - 5).length >= 2);
    out.push({ srNo: sr, name, recommended: best.mandateId, skipViable, options,
      reason: `${best.role} has ${left.get(best.mandateId)} other credible option(s) left once rivals' first choices go; ${options.filter((o) => o !== best).map((o) => `${o.role} keeps ${left.get(o.mandateId)}`).join(", ")}.${skipViable ? " Every role keeps two near-equal options, so passing on him is viable." : ""}` });
  }
  return out;
}

export function teamPlan(team: Team, st: State, strategy: Strategy = "balanced", policy: PolicyChoice = null, plan: PlanKey | null = null) {
  let m = planMemo.get(st); if (!m) { m = new Map(); planMemo.set(st, m); }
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
  const teamA = new Set(open.map((q) => resolvedPlanA(st).get(q.mandateId)).filter((x): x is number => x != null));
  // Fallback demand: how many open mandates across the league list each player as Plan B or C.
  const fallback = new Map<number, number>();
  for (const t of TEAMS) for (const q of c.reqs.get(t) ?? []) if (st.teams[t].filled[q.mandateId] == null) for (const [sr] of rankedFor(st, q).slice(1, 3)) fallback.set(sr, (fallback.get(sr) ?? 0) + 1);

  const rows = reqs.map((q) => {
    const ranked = ts.filled[q.mandateId] != null ? [] : rankedFor(st, q);
    const toCandidate = ([sr, s]: [number, Suitability]): Candidate => {
      const p = c.bySr.get(sr)!, m = marketAt(st, p), g = groupOf(sr, q, s);
      return { group: g.group, groupLabel: GROUP_LABEL[g.group], pathway: g.pathway, srNo: sr, name: p.displayName, set: p.setCode, setNo: p.setNo, country: p.country, overseas: p.overseas, age: p.age, reserveLakh: p.reservePriceLakh, score: s.score, evidence: s.evidence, reasons: s.reasons, market: m, maxBidLakh: null,
        acquisitionValueLakh: Math.round(m.p50 * (1 + MANDATE_PULL * (Math.max(0, s.score) / 100) * PRIO_W[q.priority])), rivals: rivalsFor(st, sr, team), orderClass: orderClass(m, fallback.get(sr) ?? 0), metrics: keyMetrics(p, q), slots: q.discipline !== "bowl" && q.bat ? (() => { const s = battingSlots(p); return s ? slotText(s) : null; })() : null };
    };
    // Plan A after the league-wide clash check; the player it displaced stays on the ladder as Plan B.
    const aLadder = ts.filled[q.mandateId] != null ? [] : aFirstLadder(st, q);
    // The chosen plan's target leads; the rest keep their order as fallbacks.
    const pi = planKey ? planPick(planKey, aLadder, teamA, leagueA, leagueB(st), (sr) => marketOf(c.bySr.get(sr)!).p50) : 0;
    const ladder = pi > 0 ? [aLadder[pi], ...aLadder.slice(0, pi), ...aLadder.slice(pi + 1)] : aLadder;
    const plans = ladder.slice(0, 5).map(toCandidate);
    // Up to three of each other group, so development picks and structural alternatives stay discoverable.
    const others = GROUP_ORDER.filter((g) => g !== "direct" && g !== "conditional").flatMap((g) => ranked.filter(([sr, s]) => groupOf(sr, q, s).group === g).slice(0, 3).map(toCandidate));
    return { q, plans, others, credible: ladder.filter(([sr, s]) => s.score >= 50 && groupOf(sr, q, s).group === "direct").length };
  });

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
  const want = new Map(openRows.filter((r) => r.plans.length).map((r) => [r.q.mandateId, Math.max(floorOf(r), bases.get(r.q.mandateId) ?? 0, r.q.priority === "P2" || strategy === "value-first" ? 0 : r.plans[0].market.p50)]));
  const floorTotal = openRows.filter((r) => r.plans.length).reduce((a, r) => a + floorOf(r), 0);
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
      const min = floorOf(r), v = Math.floor(Math.max(min, Math.min(min + (want.get(r.q.mandateId)! - min) * squeeze, tierCap)));
      recOf.set(r.q.mandateId, v); top = Math.max(top, v);
    }
    if (top > 0) tierCap = top;
  }

  // Shared marquee fund: the marquee departments take only their floor; the pot sits above them once.
  let marquee: { fundLakh: number; spentLakh: number; departments: string[]; open: string[]; note: string } | null = null;
  const mq = strategy === "aggressive" || strategy === "hybrid" ? marqueeBase(team, strategy) : null;
  if (mq) {
    const spent = mq.depts.reduce((a, id) => { const sr = ts.filled[id]; const b = sr == null ? null : ts.bought.find((x) => x.srNo === sr); return a + (b ? Math.max(0, b.priceLakh - (mq.floors.get(id) ?? 0)) : 0); }, 0);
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
      x.maxBidLakh = ceil >= x.reserveLakh ? ceil : null;
    }
    return { tactics: tacticsFor(r.plans, r.credible, nexus().teams.get(team)?.sim?.mandateFill?.[id] ?? null), req: r.q, status: "open", filledBy: null, credible: r.credible, plans: r.plans, others: r.others, budget: { minimum: Math.round(min), recommended, comfortable: [recommended, Math.round((recommended + maximum) / 2)], maximum: Math.round(maximum), contingency: Math.round(fallbacks.length ? Math.min(...fallbacks) : min) } };
  });
  for (const m of mandates) if (m.status === "open") m.why = whyFor(m.plans, ts.purse, minTotal - (m.budget?.minimum ?? 0), mandates.filter((x) => x !== m && x.status === "open").length);
  const flexible = flexiblePathways(mandates, leagueA);
  const allocated = mandates.reduce((a, m) => a + (m.budget?.recommended ?? 0), 0) + (marquee?.fundLakh ?? 0); // the pot counts once
  return {
    team, strategy, plan: planKey ?? "A", phase: st.phase,
    budgetPolicy: { ...policies, selected: chosen },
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
  if (!top.length) return ["No player in the 282-player pool fits this role on his record, so it cannot be filled at this auction. Plan for it another way, or relax the role."];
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
  if (a.evidence === "profile") out.push(`Even ${a.name} is judged on profile, not record: treat the order as provisional.`);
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
      // Only players this franchise would genuinely shortlist (top 10 credible fits) shape its plan for a set.
      const here = ranked.slice(0, 10).filter(([sr, s]) => s.score >= 50 && c.bySr.get(sr)!.setNo === setNo);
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
