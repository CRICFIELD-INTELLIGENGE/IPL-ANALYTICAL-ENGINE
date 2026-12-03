// Mega Auction Room engine — an English (ascending) auction per lot against nine rival franchises.
//
// Rivals are not random bidders. Each has a role plan, a purse it protects for unfilled slots, an overseas cap,
// a risk appetite, and values a player from CRICFIELD's market model (passed in as `valueCr`), scaled by need.
// Its walk-away price is fixed before the lot opens, so the result of a lot depends only on the seed, the
// state of the room and the highest price the player was willing to bid. Simulated prices are NOT real
// auction results; historical scenarios show the recorded price separately.

import { seeded, shuffle } from "./rng";

export type Role = "BAT" | "WK" | "AR" | "BOWL";
export interface Lot { id: string; name: string; role: Role; overseas: boolean; baseCr: number; valueCr: number; rating: number; team: string | null; actualCr?: number | null; actualTeam?: string | null }
export interface Bidder { code: string; name: string; purseCr: number; squad: string[]; roles: Record<Role, number>; overseas: number; appetite: number; human: boolean }
export interface AuctionConfig { mode: "quick" | "full" | "rebuild" | "historical"; slots: number; minSlots: number; maxOverseas: number; plan: Record<Role, number> }
export interface LotResult { lotId: string; winner: string | null; priceCr: number; bids: { code: string; priceCr: number }[]; reason: string }
export interface AuctionState { seed: string; config: AuctionConfig; lots: Lot[]; bidders: Bidder[]; index: number; results: LotResult[]; done: boolean }

export const MODES: Record<AuctionConfig["mode"], { label: string; lots: number; purse: number; config: Omit<AuctionConfig, "mode"> }> = {
  quick: { label: "Quick Auction — 30 lots, fill 6 slots", lots: 30, purse: 40, config: { slots: 6, minSlots: 4, maxOverseas: 2, plan: { BAT: 2, WK: 1, AR: 1, BOWL: 2 } } },
  full: { label: "Full Auction — 80 lots, fill 12 slots", lots: 80, purse: 90, config: { slots: 12, minSlots: 9, maxOverseas: 4, plan: { BAT: 3, WK: 1, AR: 3, BOWL: 5 } } },
  rebuild: { label: "Franchise Rebuild — keep your core, fill 8 slots", lots: 50, purse: 60, config: { slots: 8, minSlots: 6, maxOverseas: 3, plan: { BAT: 2, WK: 1, AR: 2, BOWL: 3 } } },
  historical: { label: "Historical Scenario — the real 2026 lots, simulated bidding", lots: 60, purse: 60, config: { slots: 8, minSlots: 6, maxOverseas: 3, plan: { BAT: 2, WK: 1, AR: 2, BOWL: 3 } } },
};

/** Game bid increments (not the official IPL ladder): ₹0.1 Cr below ₹1 Cr, ₹0.2 Cr to ₹2 Cr, ₹0.25 Cr above. */
export const nextPrice = (p: number) => round2(p + (p < 1 ? 0.1 : p < 2 ? 0.2 : 0.25));
const round2 = (v: number) => Math.round(v * 100) / 100;

export const FRANCHISES: { code: string; name: string }[] = [
  { code: "CSK", name: "Chennai Super Kings" }, { code: "DC", name: "Delhi Capitals" }, { code: "GT", name: "Gujarat Titans" },
  { code: "KKR", name: "Kolkata Knight Riders" }, { code: "LSG", name: "Lucknow Super Giants" }, { code: "MI", name: "Mumbai Indians" },
  { code: "PBKS", name: "Punjab Kings" }, { code: "RR", name: "Rajasthan Royals" }, { code: "RCB", name: "Royal Challengers Bengaluru" }, { code: "SRH", name: "Sunrisers Hyderabad" },
];

export function newAuction(seed: string, mode: AuctionConfig["mode"], humanCode: string, pool: Lot[], start?: Partial<Record<string, { purseCr: number; squad: string[]; roles?: Partial<Record<Role, number>>; overseas?: number }>>): AuctionState {
  const m = MODES[mode];
  const rng = seeded(`${seed}|room`);
  const lots = mode === "historical" ? pool.slice(0, m.lots) : shuffle(rng, pool).slice(0, m.lots);
  const bidders = FRANCHISES.map((f) => {
    const s = start?.[f.code];
    return {
      code: f.code, name: f.name, purseCr: s?.purseCr ?? m.purse, squad: [...(s?.squad ?? [])],
      roles: { BAT: 0, WK: 0, AR: 0, BOWL: 0, ...(s?.roles ?? {}) } as Record<Role, number>, overseas: s?.overseas ?? 0,
      appetite: f.code === humanCode ? 1 : Math.round((0.9 + rng() * 0.25) * 100) / 100, human: f.code === humanCode,
    };
  });
  return { seed, config: { mode, ...m.config }, lots, bidders, index: 0, results: [], done: lots.length === 0 };
}

const open = (b: Bidder, cfg: AuctionConfig) => b.squad.length < cfg.slots;
/** Purse a bidder must keep for its remaining minimum slots at ₹0.3 Cr each. */
const reserve = (b: Bidder, cfg: AuctionConfig) => Math.max(0, cfg.minSlots - b.squad.length - 1) * 0.3;
export function canBid(b: Bidder, lot: Lot, cfg: AuctionConfig, price: number): boolean {
  return open(b, cfg) && (!lot.overseas || b.overseas < cfg.maxOverseas) && price <= b.purseCr - reserve(b, cfg) + 1e-9;
}

/** A rival's walk-away price for this lot, fixed when the lot opens. */
export function rivalLimit(s: AuctionState, b: Bidder, lot: Lot): number {
  const cfg = s.config;
  if (b.human || !canBid(b, lot, cfg, lot.baseCr)) return 0;
  const rng = seeded(`${s.seed}|limit|${s.index}|${b.code}`);
  const need = cfg.plan[lot.role] - b.roles[lot.role];
  const needFactor = need > 0 ? 1.15 + 0.1 * Math.min(need, 2) : need === 0 ? 0.75 : 0.45;
  // Late in the room, teams with many empty slots stretch; teams nearly full get picky.
  const slotsLeft = cfg.slots - b.squad.length, lotsLeft = s.lots.length - s.index;
  const pressure = slotsLeft / Math.max(1, lotsLeft / 9);
  const urgency = pressure > 1 ? Math.min(1.6, 1 + 0.2 * (pressure - 1)) : 1;
  const noise = 0.88 + rng() * 0.24;
  const limit = lot.valueCr * needFactor * urgency * b.appetite * noise;
  // Budget discipline: never more than a fair share of what is left plus 60%.
  const share = (b.purseCr - reserve(b, cfg)) / Math.max(1, slotsLeft) * 1.6;
  return Math.max(0, Math.min(limit, share, b.purseCr - reserve(b, cfg)));
}

/** Rivals in this lot's seeded bidding order, each with its fixed walk-away price. */
export function lotRivals(s: AuctionState): { code: string; limit: number }[] {
  const lot = s.lots[s.index];
  return shuffle(seeded(`${s.seed}|order|${s.index}`), s.bidders.filter((b) => !b.human).map((b) => ({ code: b.code, limit: rivalLimit(s, b, lot) })).filter((x) => x.limit >= lot.baseCr - 1e-9));
}
/** The rival who answers a bid at `price` (the first in seeded order whose limit reaches the next step), or null. */
export function rivalResponse(s: AuctionState, price: number, leader: string | null): string | null {
  const np = nextPrice(price);
  return lotRivals(s).find((r) => r.code !== leader && r.limit >= np - 1e-9)?.code ?? null;
}

/**
 * Resolve the open lot given the highest price the human bid (null = never bid). The human always gets the first
 * chance to answer a rival's bid; rivals answer in seeded order. The live paddle UI follows the same sequence.
 */
export function resolveLot(s: AuctionState, humanMax: number | null): { result: LotResult; next: AuctionState } {
  const lot = s.lots[s.index];
  const cfg = s.config;
  const human = s.bidders.find((b) => b.human)!;
  const humanLimit = humanMax != null && canBid(human, lot, cfg, humanMax) ? humanMax : 0;
  const rivals = lotRivals(s);
  const bids: LotResult["bids"] = [];
  let price = lot.baseCr;
  let leader: string | null = rivals[0]?.code ?? (humanLimit >= lot.baseCr - 1e-9 ? human.code : null);
  if (leader) {
    bids.push({ code: leader, priceCr: price });
    for (let guard = 0; guard < 500; guard++) {
      const np = nextPrice(price);
      const challenger: string | null = leader !== human.code && humanLimit >= np - 1e-9 ? human.code : rivals.find((r) => r.code !== leader && r.limit >= np - 1e-9)?.code ?? null;
      if (!challenger) break;
      price = np;
      leader = challenger;
      bids.push({ code: leader, priceCr: price });
    }
  }
  const winner = leader ? s.bidders.find((b) => b.code === leader)! : null;
  const result: LotResult = winner
    ? { lotId: lot.id, winner: winner.code, priceCr: price, bids: bids.slice(-24), reason: winner.human ? "Your paddle wins it." : explain(s, winner, lot) }
    : { lotId: lot.id, winner: null, priceCr: 0, bids: [], reason: "No franchise met the base price. Unsold." };
  const bidders = s.bidders.map((b) => (b.code !== result.winner ? b : { ...b, purseCr: round2(b.purseCr - price), squad: [...b.squad, lot.id], roles: { ...b.roles, [lot.role]: b.roles[lot.role] + 1 }, overseas: b.overseas + Number(lot.overseas) }));
  const index = s.index + 1;
  return { result, next: { ...s, bidders, index, results: [...s.results, result], done: index >= s.lots.length || bidders.every((b) => !open(b, cfg)) } };
}

function explain(s: AuctionState, b: Bidder, lot: Lot): string {
  const need = s.config.plan[lot.role] - b.roles[lot.role];
  const role = roleName(lot.role);
  return need > 0 ? `${b.code} needed ${/^[aeiou]/.test(role) ? "an" : "a"} ${role} and had the purse to chase.` : `${b.code} judged the value too good to pass.`;
}
export const roleName = (r: Role) => ({ BAT: "batter", WK: "wicketkeeper", AR: "all-rounder", BOWL: "bowler" })[r];

/** Replay a whole auction from the human's per-lot maximum bids (server validation). */
export function replayAuction(start: AuctionState, humanMaxes: (number | null)[]): AuctionState {
  let s = start;
  for (let i = 0; i < humanMaxes.length && !s.done; i++) s = resolveLot(s, humanMaxes[i]).next;
  return s;
}

export function squadValid(s: AuctionState, code: string): { valid: boolean; issues: string[] } {
  const b = s.bidders.find((x) => x.code === code)!;
  const issues: string[] = [];
  if (b.squad.length < s.config.minSlots) issues.push(`Signed ${b.squad.length}; at least ${s.config.minSlots} needed.`);
  if (b.overseas > s.config.maxOverseas) issues.push("Too many overseas players.");
  if (b.roles.WK < 1 && s.config.plan.WK > 0) issues.push("No wicketkeeper signed.");
  if (b.roles.BOWL + b.roles.AR < Math.ceil(s.config.plan.BOWL / 2) + 1) issues.push("Not enough bowling options.");
  return { valid: issues.length === 0, issues };
}

/* ─── Auction Arena Extensions: Modes, Archetypes, Intelligence, Evaluation & Match Sim ─── */

export type SeasonMode = "ipl-2027" | "mega" | "historical" | "quick" | "custom" | "mystery";
export type VisibilityMode = "competitive" | "analyst" | "mystery";
export type DifficultyMode = "casual" | "pro" | "championship";
export type AiArchetype =
  | "moneyball"
  | "superstar"
  | "bowling-first"
  | "youth"
  | "all-rounder"
  | "balanced"
  | "aggressive"
  | "budget-conscious";

export const FRANCHISE_ARCHETYPES: Record<string, { archetype: AiArchetype; label: string; description: string }> = {
  CSK: { archetype: "balanced", label: "Balanced Core", description: "Prioritizes multi-phase experience and squad stability." },
  MI: { archetype: "superstar", label: "Superstar Hunters", description: "Pushes hard for marquee match-winners and death specialists." },
  RCB: { archetype: "aggressive", label: "Aggressive Bidders", description: "Bids aggressively on top-order power and strike bowlers." },
  KKR: { archetype: "all-rounder", label: "All-Rounder Engine", description: "Values dual-skill flexibility and spin/finisher depth." },
  SRH: { archetype: "bowling-first", label: "Pace & Strike", description: "Invests heavily in powerplay/death bowling and explosive batting." },
  RR: { archetype: "moneyball", label: "Moneyball Analytics", description: "Targets high-RAR undervalued assets and avoids overpaying." },
  DC: { archetype: "youth", label: "Youth & Upside", description: "Targets uncapped/emerging Indian talent and versatile middle order." },
  GT: { archetype: "budget-conscious", label: "Purse Discipline", description: "Protects purse for late-set value and balanced depth." },
  LSG: { archetype: "all-rounder", label: "Depth & Matchups", description: "Builds deep batting to #8 with matchup-specific bowlers." },
  PBKS: { archetype: "aggressive", label: "Disruptive Raiders", description: "Drives up prices on marquee lots and targets power hitters." },
};

/** Archetype & difficulty adjusted rival walk-away price (never leaks hidden ratings in competitive play). */
export function archetypeRivalLimit(
  s: AuctionState,
  b: Bidder,
  lot: Lot,
  difficulty: DifficultyMode = "pro",
): number {
  const baseLimit = rivalLimit(s, b, lot);
  if (baseLimit <= 0) return 0;
  const arch = FRANCHISE_ARCHETYPES[b.code]?.archetype ?? "balanced";
  let mult = 1;
  if (arch === "superstar" && lot.valueCr >= 10) mult *= 1.18;
  else if (arch === "moneyball") mult *= lot.valueCr <= 6 ? 1.12 : 0.9;
  else if (arch === "bowling-first" && (lot.role === "BOWL" || lot.role === "AR")) mult *= 1.14;
  else if (arch === "all-rounder" && lot.role === "AR") mult *= 1.16;
  else if (arch === "aggressive") mult *= 1.12;
  else if (arch === "budget-conscious") mult *= 0.91;
  else if (arch === "youth" && lot.baseCr <= 1) mult *= 1.15;

  const diffSpread = difficulty === "casual" ? 0.22 : difficulty === "pro" ? 0.1 : 0.04;
  const rng = seeded(`${s.seed}|arch|${s.index}|${b.code}`);
  const jitter = 1 - diffSpread + rng() * (diffSpread * 2);
  const cap = b.purseCr - Math.max(0, s.config.minSlots - b.squad.length - 1) * 0.3;
  return Math.max(0, Math.min(round2(baseLimit * mult * jitter), cap));
}

export interface PlayerAttributes {
  overall: number;
  confidence: number;
  powerplay: number;
  middle: number;
  death: number;
  pressure: number;
  consistency: number;
  paceMatchup: number;
  spinMatchup: number;
  battingImpact: number;
  bowlingImpact: number;
  sampleLabel: string;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(v)));

/**
 * Deterministic, reproducible 0-100 player attributes derived from CricField's
 * empirical RAR, phase values, and match sample size with Bayesian shrinkage toward role priors.
 */
export function computePlayerAttributes(input: {
  id: string;
  role: Role;
  rating: number;
  rar?: number;
  matches?: number;
  bowlingType?: string;
  phase?: { powerplay: number | null; middle: number | null; death: number | null };
}): PlayerAttributes {
  const matches = input.matches ?? 0;
  // Empirical Bayesian shrinkage: prior weight k = 18 matches
  const k = 18;
  const weight = matches / (matches + k);
  const rolePrior = input.role === "AR" ? 56 : input.role === "WK" ? 55 : 54;
  const shrunkOverall = clamp(weight * input.rating + (1 - weight) * rolePrior, 35, 99);
  const confidence = clamp((matches / 45) * 100, 15, 98);

  const ppRaw = input.phase?.powerplay != null ? 50 + input.phase.powerplay * 8 : shrunkOverall;
  const midRaw = input.phase?.middle != null ? 50 + input.phase.middle * 8 : shrunkOverall;
  const deathRaw = input.phase?.death != null ? 50 + input.phase.death * 8 : shrunkOverall;

  const isBat = input.role === "BAT" || input.role === "WK";
  const isBowl = input.role === "BOWL";
  const rng = seeded(`attr|${input.id}`);
  const micro = () => (rng() - 0.5) * 6;

  return {
    overall: shrunkOverall,
    confidence,
    powerplay: clamp(weight * ppRaw + (1 - weight) * rolePrior + micro(), 30, 99),
    middle: clamp(weight * midRaw + (1 - weight) * rolePrior + micro(), 30, 99),
    death: clamp(weight * deathRaw + (1 - weight) * rolePrior + micro(), 30, 99),
    pressure: clamp(shrunkOverall * 0.85 + 10 + micro(), 30, 99),
    consistency: clamp(shrunkOverall * 0.75 + confidence * 0.2 + micro(), 30, 99),
    paceMatchup: clamp(shrunkOverall + (input.bowlingType === "pace" ? 6 : 0) + micro(), 30, 99),
    spinMatchup: clamp(shrunkOverall + (input.bowlingType === "spin" ? 7 : 0) + micro(), 30, 99),
    battingImpact: clamp(isBowl ? shrunkOverall * 0.45 : shrunkOverall, 20, 99),
    bowlingImpact: clamp(isBat ? shrunkOverall * 0.35 : shrunkOverall, 20, 99),
    sampleLabel: matches >= 40 ? "High-Confidence IPL Sample" : matches >= 15 ? "Moderate IPL Sample" : "Low-Sample Prior Blend",
  };
}

export interface FranchiseEvaluation {
  team: string;
  overallScore: number;
  rank: number;
  components: {
    bestXiQuality: number;
    phaseCoverage: number;
    roleBalance: number;
    squadDepth: number;
    adaptability: number;
    valueEfficiency: number;
  };
  purseLeftCr: number;
  squadCount: number;
  overseasCount: number;
  feasible: boolean;
  bestValueBuy: { id: string; name: string; paidCr: number; valueCr: number } | null;
  overpayAlert: { id: string; name: string; paidCr: number; valueCr: number } | null;
  strengths: string[];
  weaknesses: string[];
}

export function evaluateAuctionSquads(
  bidders: Bidder[],
  lotsById: Map<string, { id: string; name: string; role: Role; overseas: boolean; rating: number; valueCr: number; paidCr: number; phase?: { powerplay: number | null; middle: number | null; death: number | null } }>,
  sideReports?: Record<string, { feasible: boolean; battingValue: number; bowlingValue: number; coverage: { powerplay: number; middle: number; death: number }; gaps: string[] }> | null,
): FranchiseEvaluation[] {
  const raw = bidders.map((b) => {
    const players = b.squad.map((id) => lotsById.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
    const sorted = [...players].sort((a, c) => c.rating - a.rating);
    const top11 = sorted.slice(0, 11);
    const avgTop11 = top11.length ? top11.reduce((s, p) => s + p.rating, 0) / 11 : 30;
    const report = sideReports?.[b.code];
    const feasible = report ? report.feasible : (players.length >= 11 && b.roles.WK >= 1 && b.roles.BOWL + b.roles.AR >= 4);
    const bestXiQuality = clamp((feasible ? avgTop11 : avgTop11 * 0.72), 0, 100);

    const pp = report?.coverage.powerplay ?? Math.min(100, (b.roles.BAT + b.roles.BOWL) * 16);
    const mid = report?.coverage.middle ?? Math.min(100, (b.roles.AR + b.roles.BAT) * 16);
    const death = report?.coverage.death ?? Math.min(100, (b.roles.BOWL + b.roles.AR) * 15);
    const phaseCoverage = clamp((pp + mid + death) / 3, 0, 100);

    const wkScore = b.roles.WK >= 2 ? 100 : b.roles.WK === 1 ? 80 : 20;
    const bowlScore = Math.min(100, ((b.roles.BOWL + b.roles.AR * 0.7) / 6) * 100);
    const batScore = Math.min(100, ((b.roles.BAT + b.roles.WK * 0.8 + b.roles.AR * 0.5) / 6) * 100);
    const roleBalance = clamp((wkScore + bowlScore + batScore) / 3, 0, 100);

    const squadDepth = clamp((Math.min(25, players.length) / 18) * 85 + (players.length >= 18 ? 15 : 0), 0, 100);
    const adaptability = clamp(65 + Math.min(25, b.roles.AR * 6) + (b.overseas <= 8 ? 10 : 0), 0, 100);

    const totalPaid = players.reduce((s, p) => s + p.paidCr, 0);
    const totalValue = players.reduce((s, p) => s + p.valueCr, 0);
    const ratio = totalPaid > 0 ? totalValue / totalPaid : 1;
    const valueEfficiency = clamp(50 + (ratio - 1) * 45, 20, 100);

    const overallScore = clamp(
      bestXiQuality * 0.35 +
        phaseCoverage * 0.2 +
        roleBalance * 0.15 +
        squadDepth * 0.1 +
        adaptability * 0.1 +
        valueEfficiency * 0.1,
      0,
      100,
    );

    const bought = players.filter((p) => p.paidCr > 0);
    const bestValue = [...bought].sort((a, c) => (c.valueCr - c.paidCr) - (a.valueCr - a.paidCr))[0] ?? null;
    const overpay = [...bought].sort((a, c) => (c.paidCr - c.valueCr) - (a.paidCr - a.valueCr))[0] ?? null;

    const strengths: string[] = [];
    const weaknesses: string[] = [];
    if (bestXiQuality >= 72) strengths.push("Championship-grade Playing XI core");
    if (phaseCoverage >= 85) strengths.push("Strong Powerplay, Middle & Death over coverage");
    if (valueEfficiency >= 68) strengths.push("High auction value efficiency");
    if (!feasible) weaknesses.push("Incomplete Playing XI constraints");
    if (b.roles.WK === 0) weaknesses.push("Missing a specialist wicketkeeper");
    if (b.roles.BOWL + b.roles.AR < 5) weaknesses.push("Thin bowling attack (<5 options)");
    if (report?.gaps?.length) weaknesses.push(...report.gaps.slice(0, 2));

    return {
      team: b.code,
      overallScore,
      rank: 1,
      components: { bestXiQuality, phaseCoverage, roleBalance, squadDepth, adaptability, valueEfficiency },
      purseLeftCr: round2(b.purseCr),
      squadCount: players.length,
      overseasCount: b.overseas,
      feasible,
      bestValueBuy: bestValue && bestValue.valueCr > bestValue.paidCr ? { id: bestValue.id, name: bestValue.name, paidCr: bestValue.paidCr, valueCr: bestValue.valueCr } : null,
      overpayAlert: overpay && overpay.paidCr > overpay.valueCr * 1.25 ? { id: overpay.id, name: overpay.name, paidCr: overpay.paidCr, valueCr: overpay.valueCr } : null,
      strengths: strengths.length ? strengths : ["Balanced squad foundation"],
      weaknesses,
    };
  });

  raw.sort((a, b) => b.overallScore - a.overallScore || b.components.bestXiQuality - a.components.bestXiQuality);
  raw.forEach((r, i) => { r.rank = i + 1; });
  return raw;
}

export interface SimulatedMatchResult {
  teamA: string;
  teamB: string;
  tossWinner: string;
  tossDecision: "bat" | "bowl";
  innings1: { team: string; runs: number; wickets: number; overs: string };
  innings2: { team: string; runs: number; wickets: number; overs: string };
  winner: string;
  margin: string;
  simulated: true;
}

export function simulateT20Match(
  seed: string,
  teamA: { code: string; strength: number },
  teamB: { code: string; strength: number },
): SimulatedMatchResult {
  const rng = seeded(`${seed}|match|${teamA.code}|${teamB.code}`);
  const tossWinner = rng() < 0.5 ? teamA.code : teamB.code;
  const tossDecision = rng() < 0.62 ? "bowl" : "bat";
  const batFirst = (tossWinner === teamA.code && tossDecision === "bat") || (tossWinner === teamB.code && tossDecision === "bowl") ? teamA : teamB;
  const batSecond = batFirst.code === teamA.code ? teamB : teamA;

  const simInnings = (battingStrength: number, bowlingStrength: number, target?: number) => {
    const edge = (battingStrength - bowlingStrength) / 100;
    let runs = 0;
    let wickets = 0;
    let balls = 0;
    for (let over = 0; over < 20 && wickets < 10; over++) {
      const phaseMult = over < 6 ? 1.06 : over >= 15 ? 1.18 : 0.92;
      for (let ball = 0; ball < 6 && wickets < 10; ball++) {
        balls++;
        const r = rng();
        const wktProb = Math.max(0.025, Math.min(0.085, 0.048 - edge * 0.02 + (over >= 16 ? 0.015 : 0)));
        if (r < wktProb) {
          wickets++;
        } else {
          const boundProb = Math.max(0.1, Math.min(0.32, (0.17 + edge * 0.06) * phaseMult));
          const sixProb = boundProb * 0.34;
          if (r < wktProb + sixProb) runs += 6;
          else if (r < wktProb + boundProb) runs += 4;
          else if (r < wktProb + boundProb + 0.38) runs += 1;
          else if (r < wktProb + boundProb + 0.44) runs += 2;
        }
        if (target != null && runs > target) break;
      }
      if (target != null && runs > target) break;
    }
    const overs = `${Math.floor(balls / 6)}.${balls % 6}`;
    return { runs, wickets, overs, balls };
  };

  const inn1 = simInnings(batFirst.strength, batSecond.strength);
  const inn2 = simInnings(batSecond.strength, batFirst.strength, inn1.runs);
  const winner = inn2.runs > inn1.runs ? batSecond.code : inn1.runs > inn2.runs ? batFirst.code : (rng() < 0.5 ? batFirst.code : batSecond.code);
  const margin = inn2.runs > inn1.runs
    ? `${10 - inn2.wickets} wickets`
    : inn1.runs > inn2.runs
      ? `${inn1.runs - inn2.runs} runs`
      : "Super Over";

  return {
    teamA: teamA.code,
    teamB: teamB.code,
    tossWinner,
    tossDecision,
    innings1: { team: batFirst.code, runs: inn1.runs, wickets: inn1.wickets, overs: inn1.overs },
    innings2: { team: batSecond.code, runs: inn2.runs, wickets: inn2.wickets, overs: inn2.overs },
    winner,
    margin,
    simulated: true,
  };
}

export interface TournamentStanding {
  team: string;
  played: number;
  won: number;
  lost: number;
  points: number;
  nrr: number;
}

export interface TournamentSimulation {
  standings: TournamentStanding[];
  playoffs: SimulatedMatchResult[];
  champion: string;
  runnerUp: string;
  simulated: true;
  note: string;
}

export function simulateIplTournament(seed: string, teams: { code: string; strength: number }[]): TournamentSimulation {
  const table = new Map<string, TournamentStanding & { runsFor: number; ballsFor: number; runsAgainst: number; ballsAgainst: number }>();
  for (const t of teams) {
    table.set(t.code, { team: t.code, played: 0, won: 0, lost: 0, points: 0, nrr: 0, runsFor: 0, ballsFor: 0, runsAgainst: 0, ballsAgainst: 0 });
  }
  const toBalls = (overs: string, wickets: number) => {
    if (wickets >= 10) return 120;
    const [o, b] = overs.split(".").map(Number);
    return (o || 0) * 6 + (b || 0);
  };
  let idx = 0;
  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      const m = simulateT20Match(`${seed}|league|${idx++}`, teams[i], teams[j]);
      const t1 = table.get(m.innings1.team)!;
      const t2 = table.get(m.innings2.team)!;
      t1.played++; t2.played++;
      if (m.winner === t1.team) { t1.won++; t1.points += 2; t2.lost++; } else { t2.won++; t2.points += 2; t1.lost++; }
      const b1 = toBalls(m.innings1.overs, m.innings1.wickets);
      const b2 = toBalls(m.innings2.overs, m.innings2.wickets);
      t1.runsFor += m.innings1.runs; t1.ballsFor += b1; t1.runsAgainst += m.innings2.runs; t1.ballsAgainst += b2;
      t2.runsFor += m.innings2.runs; t2.ballsFor += b2; t2.runsAgainst += m.innings1.runs; t2.ballsAgainst += b1;
    }
  }
  const standings: TournamentStanding[] = [...table.values()]
    .map((s) => ({
      team: s.team,
      played: s.played,
      won: s.won,
      lost: s.lost,
      points: s.points,
      nrr: round2(((s.runsFor / Math.max(1, s.ballsFor / 6)) - (s.runsAgainst / Math.max(1, s.ballsAgainst / 6))) * 1),
    }))
    .sort((a, b) => b.points - a.points || b.nrr - a.nrr);

  const byCode = new Map(teams.map((t) => [t.code, t]));
  const top4 = standings.slice(0, 4).map((s) => byCode.get(s.team)!);
  const q1 = simulateT20Match(`${seed}|q1`, top4[0], top4[1]);
  const elim = simulateT20Match(`${seed}|elim`, top4[2], top4[3]);
  const q1Loser = q1.winner === top4[0].code ? top4[1] : top4[0];
  const q2 = simulateT20Match(`${seed}|q2`, q1Loser, byCode.get(elim.winner)!);
  const finalMatch = simulateT20Match(`${seed}|final`, byCode.get(q1.winner)!, byCode.get(q2.winner)!);
  const runnerUp = finalMatch.winner === q1.winner ? q2.winner : q1.winner;

  return {
    standings,
    playoffs: [q1, elim, q2, finalMatch],
    champion: finalMatch.winner,
    runnerUp,
    simulated: true,
    note: "Simulated IPL tournament using calibrated T20 over-by-over probabilities and post-auction squad ratings. Not a prediction of real-world IPL outcomes.",
  };
}
