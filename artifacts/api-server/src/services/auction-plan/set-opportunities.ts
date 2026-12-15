// Set-by-set recruitment opportunities and buy-now-versus-wait calls. Reads only what Strategy already shows (war-room
// departments and caps, approved department pools, market range, presentation odds, rival bidders); ranks nothing anew.
import { departmentPool, type PoolEntry } from "./mandate-pool";
import { available, bidderAt, ctx, marketAt, presentedChance, TEAMS, type State, type Team } from "./plan";
import { getFranchiseStrategy } from "./franchise-strategy";
import { computeDynamicBudget } from "./war-room-engine";
import { mandateForPool } from "./assurance-strategy";
import { FOUNDER_ASSUMPTIONS } from "./baseline";

export type OpportunityAction =
  | "Must pursue" | "Priority bid" | "Conditional bid" | "Value-only bid" | "Wait for preferred target" | "Preserve purse" | "Pass";
const WEIGHT: Record<OpportunityAction, number> = {
  "Must pursue": 6, "Priority bid": 5, "Conditional bid": 4, "Value-only bid": 3, "Wait for preferred target": 2, "Preserve purse": 1, Pass: 0,
};
export type SetCall = "buy" | "wait" | "pass";
const callOf = (a: OpportunityAction | undefined): SetCall =>
  a && WEIGHT[a] >= WEIGHT["Value-only bid"] ? "buy" : a === "Wait for preferred target" ? "wait" : "pass";
const cr = (lakh: number) => `₹${(lakh / 100).toFixed(2)} Cr`;

export interface LaterOption { srNo: number; name: string; setNo: number; lot: number; availableRank: number; chance: number }
export interface Opportunity {
  srNo: number; name: string; role: string; overseas: boolean; setNo: number; setCode: string; lot: number;
  departmentId: string; department: string; priority: string; tier: PoolEntry["tier"];
  approvedRank: number | null; availableRank: number; seasonAvailability: string | null;
  expectedLowLakh: number; expectedMidLakh: number; expectedHighLakh: number; bidCapLakh: number; stretchCapLakh: number;
  rivals: Team[]; action: OpportunityAction; reason: string; laterBetter: LaterOption[];
}

/** The call for one candidate. Order matters: hard money limits first, then the board, then waiting. */
export function decide(c: {
  tier: PoolEntry["tier"]; priority: string; availableRank: number; lowLakh: number; midLakh: number; capLakh: number; stretchLakh: number; laterBetter: number;
}): { action: OpportunityAction; why: string } {
  const key = c.priority === "P0" || c.priority === "P1";
  if (c.capLakh <= 0) return { action: "Preserve purse", why: "no money is set aside for this department" };
  if (c.lowLakh > c.stretchLakh) return { action: "Pass", why: `even the low estimate ${cr(c.lowLakh)} is above the stretch cap` };
  if (c.midLakh > c.stretchLakh) return { action: "Preserve purse", why: `the expected price ${cr(c.midLakh)} is above the stretch cap` };
  if (c.tier === "alternative" || c.availableRank > 8)
    return c.midLakh <= c.capLakh * 0.7
      ? { action: "Value-only bid", why: "useful cover only at a clear discount" }
      : { action: "Pass", why: "too far down the board for this price" };
  if (c.laterBetter > 0 && c.availableRank > 2) return { action: "Wait for preferred target", why: `${c.laterBetter} higher-ranked option(s) still to come` };
  if (key && c.availableRank === 1 && c.midLakh <= c.capLakh) return { action: "Must pursue", why: "top available name for an open key role" };
  if (key && c.availableRank <= 3 && !c.laterBetter && c.midLakh <= c.capLakh) return { action: "Priority bid", why: "near the top of the board and nobody better follows" };
  return { action: "Conditional bid", why: c.midLakh > c.capLakh ? "only up to the stretch cap" : "bid if the price stays inside the cap" };
}

type Dept = { id: string; label: string; priority: string; cap: number; stretch: number; pool: PoolEntry[] };
const memo = new WeakMap<State, Map<Team, Dept[]>>();
/** Unresolved departments with the same caps the war room and nominations use. */
function openDepartments(team: Team, st: State): Dept[] {
  let byTeam = memo.get(st);
  if (!byTeam) memo.set(st, (byTeam = new Map()));
  let out = byTeam.get(team);
  if (!out) {
    // The budget snapshot alone: the full war room takes seconds per team, too slow while a lot is live.
    const budget = computeDynamicBudget(team, st, {});
    const strategy = getFranchiseStrategy(team, st.baseline.contingencies);
    const reserve = Math.max(0, st.teams[team].slots - 1) * 30;
    const spendable = Math.max(0, st.teams[team].purse - reserve);
    // Same filled and priority rules as the Strategy department list.
    out = budget.departments.filter((d) => !(d.filledBy.length > 0 && !(d.id === "pace_pair" && d.filledBy.length < 2))).map((d) => {
      const priority = mandateForPool(team, d.id)?.priority ?? (d.essential ? "P0" : "P1");
      const cap = Math.min(d.id === "pace_pair" && d.filledBy.length === 1 ? budget.partnerBudgetLakh : d.remainingLakh, spendable);
      const stretch = Math.min(spendable, Math.max(cap, strategy.budgetPools.find((p) => p.id === d.id)?.stretchLakh ?? cap));
      const excluded = strategy.departmentExclusions[d.id] ?? [];
      const pool = departmentPool(team, st, d.id, d.label, priority).pool
        .filter((e) => !excluded.includes(ctx().bySr.get(e.srNo)!.displayName))
        .map((e, i) => ({ ...e, availableRank: i + 1 }));
      return { id: d.id, label: d.label, priority, cap, stretch, pool };
    });
    byTeam.set(team, out);
  }
  return out;
}

/** One candidate judged in every open department he fits; the strongest call wins. */
function assess(team: Team, st: State, srNo: number): Opportunity | null {
  const c = ctx(), p = c.bySr.get(srNo);
  if (!p || !available(st, srNo) || st.teams[team].slots < 1 || (p.overseas && st.teams[team].overseasSlots < 1)) return null;
  const m = marketAt(st, p);
  let best: Opportunity | null = null;
  for (const d of openDepartments(team, st)) {
    const e = d.pool.find((x) => x.srNo === srNo);
    if (!e) continue;
    const laterBetter = d.pool
      .filter((x) => x.availableRank < e.availableRank && (c.bySr.get(x.srNo)?.setNo ?? 0) > p.setNo)
      .map((x) => {
        const q = c.bySr.get(x.srNo)!;
        return { srNo: x.srNo, name: q.displayName, setNo: q.setNo, lot: q.listSrNo, availableRank: x.availableRank, chance: +presentedChance(st, x.srNo).toFixed(2) };
      })
      .filter((x) => x.chance >= 0.5);
    const call = decide({ tier: e.tier, priority: d.priority, availableRank: e.availableRank, lowLakh: m.p10, midLakh: m.p50, capLakh: d.cap, stretchLakh: d.stretch, laterBetter: laterBetter.length });
    const next: Opportunity = {
      srNo, name: p.displayName, role: p.specialism, overseas: p.overseas, setNo: p.setNo, setCode: p.setCode, lot: p.listSrNo,
      departmentId: d.id, department: d.label, priority: d.priority, tier: e.tier, approvedRank: e.approvedRank, availableRank: e.availableRank,
      seasonAvailability: FOUNDER_ASSUMPTIONS.find((a) => a.kind === "limited_availability" && a.player === p.displayName)?.note ?? null,
      expectedLowLakh: m.p10, expectedMidLakh: m.p50, expectedHighLakh: m.p90, bidCapLakh: d.cap, stretchCapLakh: d.stretch,
      rivals: [], action: call.action, reason: `${d.label}: ${call.why}.`, laterBetter: laterBetter.slice(0, 3),
    };
    if (!best || WEIGHT[next.action] > WEIGHT[best.action] || (WEIGHT[next.action] === WEIGHT[best.action] && next.availableRank < best.availableRank)) best = next;
  }
  return best;
}

/** Every set in presentation order with its buy / wait / pass call; candidates are returned for one set to keep payloads small. */
export function franchiseSetOpportunities(team: Team, st: State, setNo?: number) {
  const c = ctx();
  const rows = c.players.flatMap((p) => assess(team, st, p.listSrNo) ?? []);
  const sets = c.sets.map((s) => {
    const list = rows.filter((r) => r.setNo === s.setNo).sort((a, b) => WEIGHT[b.action] - WEIGHT[a.action] || a.priority.localeCompare(b.priority) || a.availableRank - b.availableRank);
    const top = list[0];
    return { setNo: s.setNo, code: s.code, count: list.length, call: callOf(top?.action), headline: top ? `${top.name}: ${top.action} (${top.department})` : "No open role matches this set", list };
  });
  const selected = sets.find((s) => s.setNo === setNo) ?? sets.find((s) => s.count > 0) ?? sets[0];
  return {
    team,
    sets: sets.map(({ list: _, ...s }) => s),
    setNo: selected?.setNo ?? null,
    // Rival check costs the most, so only the shown set pays for it.
    candidates: (selected?.list ?? []).map((o) => ({ ...o, rivals: TEAMS.filter((t) => t !== team && ["comfortable", "feasible", "stretch"].includes(bidderAt(st, t, o.srNo).afford ?? "")) })),
  };
}

/** All ten franchises on one player: what each should do, or why it has no interest. */
export function playerAssessments(st: State, srNo: number) {
  return TEAMS.map((team) => {
    const o = assess(team, st, srNo);
    return o
      ? { team, action: o.action, department: o.department, availableRank: o.availableRank, maxBidLakh: WEIGHT[o.action] >= WEIGHT["Value-only bid"] ? (o.action === "Value-only bid" ? Math.round(o.bidCapLakh * 0.7) : o.action === "Conditional bid" ? o.stretchCapLakh : o.bidCapLakh) : 0, reason: o.reason, laterBetter: o.laterBetter }
      : { team, action: "Pass" as OpportunityAction, department: null, availableRank: null, maxBidLakh: 0, reason: available(st, srNo) ? "No open role matches this player, or no suitable slot is left." : "Player is no longer available.", laterBetter: [] as LaterOption[] };
  });
}
