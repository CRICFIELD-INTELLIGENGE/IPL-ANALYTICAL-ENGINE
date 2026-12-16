// Accelerated-round nomination planning.
// Candidates come from the franchise's own eligibility and fit for each unresolved department (not predefined name lists).
// Pool status follows auction procedure: lots after the regular-window cutoff that were never presented are fresh accelerated
// candidates; regular-window lots not yet presented are not nominable (they will be presented anyway); unsold players are
// recall candidates; deferred players are listed separately. Requests are then allocated jointly across departments.
import { NOT_RECOMMENDED } from "./not-recommended";
import { isRegularWindowLot } from "./auction-procedure";
import type { RegistryPlayer } from "../auction-2027/registry";
import { ctx, marketOf, TEAMS, type State, type Team } from "./plan";

export type NominationPoolStatus = "fresh_accelerated" | "unsold_recall" | "deferred" | "unavailable";

export interface NominationCandidate {
  srNo: number;
  name: string;
  set: string;
  reserveLakh: number;
  expectedLakh: number;
  fit: number;
  poolStatus: NominationPoolStatus;
  baseFeasible: boolean;
  /** Rival franchises with an open mandate this player genuinely fits (score ≥ 55) and the purse/slots to bid. */
  rivalDemand: number;
  note: string;
  // Approved-board context. The order of a pool is the founder's board order; none of these re-rank it.
  /** exact = on the mandate's own approved board; secondary = on the other all-rounder orientation's board; alternative = off both. */
  tier: "exact" | "secondary" | "alternative";
  board: string | null;
  /** The founder's original rank on that board (unchanged). */
  approvedRank: number | null;
  /** Position among players still available now, within this department. */
  availableRank: number;
  lot: number;
  setNo: number;
  expectedLowLakh: number;
  expectedHighLakh: number;
  bidCapLakh: number;
  /** Can be called as a nomination now: in the accelerated pool and affordable. */
  nominationEligible: boolean;
  /** Likelihood a rival nominates him anyway, from how many rivals genuinely need him. */
  rivalNominationLikelihood: "low" | "medium" | "high";
  reason: string;
}

export interface NominationDepartmentInput {
  id: string;
  label: string;
  priority: string; // P0 / P1 / P2
  filled: boolean;
  openSlots: number;
  /** Regular-window candidates still to be presented: the department may be resolved before acceleration. */
  regularSupplyLeft: number;
  maxBidLakh: number;
  match: (p: RegistryPlayer) => { eligible: boolean; fitScore: number; tier?: "exact" | "secondary" | "alternative"; board?: string | null; approvedRank?: number | null };
}

export function poolStatusOf(st: State, p: RegistryPlayer, regularCutoffLot: number): NominationPoolStatus {
  const s = st.status.get(p.listSrNo) ?? "not_presented";
  if (p.tactical?.identitySafeguard.quarantined) return "unavailable";
  if (s === "unsold") return "unsold_recall";
  if (s === "deferred") return "deferred";
  if (s === "not_presented" && !isRegularWindowLot(p.listSrNo, regularCutoffLot)) return "fresh_accelerated";
  return "unavailable"; // sold, withdrawn, or a regular-window lot still to be presented
}

function rivalDemand(st: State, team: Team, p: RegistryPlayer): number {
  const c = ctx();
  return TEAMS.filter((rt) => {
    if (rt === team) return false;
    const r = st.teams[rt];
    if (r.slots < 1 || (p.overseas && r.overseasSlots < 1) || r.purse < p.reservePriceLakh) return false;
    return (c.reqs.get(rt) ?? []).some((q) => r.filled[q.mandateId] == null && (c.suit.get(q.mandateId)?.get(p.listSrNo)?.score ?? 0) >= 55);
  }).length;
}

const TIER_ORDER = { exact: 0, secondary: 1, alternative: 2 } as const;
/**
 * The complete nominable pool for one department, in the approved boards' order (his own board by rank, then the other
 * orientation's board, then fit-ordered alternatives). Hard eligibility is applied before ordering. Affordability is an
 * attribute (baseFeasible / nominationEligible), not a sort key: it can change what to request, never the approved order.
 * No cut-off: callers decide how many rows to show.
 */
export function nominationPool(team: Team, st: State, dept: NominationDepartmentInput, regularCutoffLot: number, limit = Infinity): NominationCandidate[] {
  const ts = st.teams[team];
  const out: NominationCandidate[] = [];
  for (const p of ctx().players) {
    const poolStatus = poolStatusOf(st, p, regularCutoffLot);
    if (poolStatus === "unavailable" || NOT_RECOMMENDED.has(p.listSrNo)) continue;
    if (p.overseas && ts.overseasSlots <= 0) continue;
    const m = dept.match(p);
    const { eligible, fitScore } = m;
    if (!eligible) continue;
    const baseFeasible = p.reservePriceLakh <= Math.min(dept.maxBidLakh, ts.purse);
    const rd = rivalDemand(st, team, p);
    const mk = marketOf(p), cap = Math.min(dept.maxBidLakh, ts.purse);
    out.push({
      srNo: p.listSrNo, name: p.displayName, set: p.setCode, reserveLakh: p.reservePriceLakh, expectedLakh: mk.p50,
      tier: m.tier ?? "alternative", board: m.board ?? null, approvedRank: m.approvedRank ?? null, availableRank: 0,
      lot: p.listSrNo, setNo: p.setNo, expectedLowLakh: mk.p10, expectedHighLakh: mk.p90, bidCapLakh: cap,
      nominationEligible: baseFeasible && poolStatus !== "deferred", rivalNominationLikelihood: rd >= 2 ? "high" : rd === 1 ? "medium" : "low",
      reason: `${m.tier === "exact" ? "Approved board" + (m.approvedRank != null ? ` rank ${m.approvedRank}` : "") : m.tier === "secondary" ? "Approved on the other all-rounder orientation's board" + (m.approvedRank != null ? ` (rank ${m.approvedRank})` : "") : "Credible fit off the approved boards"}; ${baseFeasible ? "affordable" : "above the department cap"}; ${poolStatus.replace("_", " ")}`,
      fit: fitScore, poolStatus, baseFeasible, rivalDemand: rd,
      note: !baseFeasible
        ? `Reserve ₹${(p.reservePriceLakh / 100).toFixed(2)} Cr exceeds the ₹${(Math.min(dept.maxBidLakh, ts.purse) / 100).toFixed(2)} Cr available`
        : `${poolStatus === "fresh_accelerated" ? "Fresh accelerated" : poolStatus === "unsold_recall" ? "Earlier unsold, recall-eligible" : "Deferred"} · fit ${fitScore}${rd ? ` · ${rd} rival${rd > 1 ? "s" : ""} with demand` : ""}`,
    });
  }
  out.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || (a.approvedRank ?? 1e9) - (b.approvedRank ?? 1e9) || b.fit - a.fit || a.expectedLakh - b.expectedLakh);
  out.forEach((c, i) => { c.availableRank = i + 1; });
  return out.slice(0, limit);
}

const PRIORITY_WEIGHT: Record<string, number> = { P0: 3, P1: 2, P2: 1 };

/**
 * Joint allocation of the limited nomination requests across all unresolved departments.
 * Each request goes to the candidate with the highest marginal value:
 *   priority × fit × affordability × presentation uncertainty × own-request need, with diminishing returns per department.
 * Presentation uncertainty is lower when regular-window supply may resolve the department first;
 * own-request need is lower when two or more rivals are likely to nominate the player anyway.
 */
export function allocateNominations(
  depts: { input: NominationDepartmentInput; pool: NominationCandidate[] }[],
  allowance: number,
): Map<string, NominationCandidate[]> {
  const picked = new Map<string, NominationCandidate[]>();
  const used = new Set<number>();
  // Preference comes from the approved order (tier, then position in the department's pool), not from the generic fit score.
  const TIER_W = { exact: 1, secondary: 0.75, alternative: 0.5 } as const;
  const value = (d: NominationDepartmentInput, c: NominationCandidate, k: number) =>
    (PRIORITY_WEIGHT[d.priority] ?? 1) * TIER_W[c.tier] / (1 + 0.15 * (c.availableRank - 1)) * (c.baseFeasible ? 1 : 0) *
    (1 / (1 + 0.25 * d.regularSupplyLeft)) * (c.rivalDemand >= 2 ? 0.6 : 1) * 0.5 ** k;
  for (let n = 0; n < allowance; n++) {
    let best: { id: string; c: NominationCandidate; v: number } | null = null;
    for (const { input, pool } of depts) {
      if (input.filled) continue;
      const k = picked.get(input.id)?.length ?? 0;
      if (k >= input.openSlots + 1) continue; // at most one spare request per open slot's department
      for (const c of pool) {
        if (used.has(c.srNo)) continue;
        const v = value(input, c, k);
        if (v > 0 && (!best || v > best.v)) best = { id: input.id, c, v };
      }
    }
    if (!best) break;
    used.add(best.c.srNo);
    picked.set(best.id, [...(picked.get(best.id) ?? []), best.c]);
  }
  return picked;
}
