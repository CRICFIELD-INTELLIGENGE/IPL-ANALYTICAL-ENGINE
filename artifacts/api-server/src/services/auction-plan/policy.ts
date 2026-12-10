// Priority–Flexibility budget policies (90:10, 80:20, 70:30, custom). Pure, so Squad HQ (market prices) and the Nexus
// agents (value priors) apply the same rule and the same feasibility check.
//
// One purse, three layers, never double counted:
//   protected  = reserve price × the slots still needed to reach the minimum squad after the mandates are bought;
//   priority   = share × (purse − protected), for the franchise's mandates;
//   flexibility = the rest of (purse − protected), for alternatives, value buys and late depth.
// A policy is infeasible when its priority budget cannot pay the essential (P0) mandates at their cheapest credible
// price. The recommendation comes from that check and the price of the wanted Plan A targets, not from purse size.

export const POLICY_SHARES = { "90:10": 0.9, "80:20": 0.8, "70:30": 0.7 } as const;
export type PolicyKey = keyof typeof POLICY_SHARES | "custom";
export const MIN_SQUAD = 18;

export interface PolicyMandate { id: string; priority: "P0" | "P1" | "P2" | "P3"; /** cheapest credible price (lakh) */ floorLakh: number; /** Plan A expected price if sold (lakh) */ wantLakh: number }
export interface PolicyInput { purseLakh: number; squad: number; minBidLakh: number; mandates: PolicyMandate[] }
export interface PolicyEval {
  key: PolicyKey; share: number; priorityLakh: number; flexibilityLakh: number; feasible: boolean;
  /** Plan A prices of P0 + P1 that fit inside the priority budget. */ coversWanted: boolean; shortfallLakh: number; note: string;
}
export interface PolicyResult {
  protectedLakh: number; protectedSlots: number; spendableLakh: number; essentialLakh: number; wantedLakh: number;
  policies: PolicyEval[]; recommended: PolicyEval; reason: string;
}

const cr = (l: number) => `₹${(l / 100).toFixed(2)} Cr`;

/** Protected minimum-squad reserve: reserve price for every slot below the minimum squad that the mandates do not fill. */
export function protectedReserve(squad: number, openMandates: number, minBidLakh: number) {
  const slots = Math.max(0, MIN_SQUAD - squad - openMandates);
  return { slots, lakh: slots * minBidLakh };
}

export function evaluate(input: PolicyInput, share: number, key: PolicyKey): PolicyEval {
  const prot = protectedReserve(input.squad, input.mandates.length, input.minBidLakh).lakh;
  const spendable = Math.max(0, input.purseLakh - prot);
  const priority = Math.round(spendable * share), flex = spendable - priority;
  const essential = input.mandates.filter((m) => m.priority === "P0").reduce((a, m) => a + m.floorLakh, 0);
  // Every open mandate must still be fundable at its floor from priority + flexibility together.
  const allFloors = input.mandates.reduce((a, m) => a + m.floorLakh, 0);
  const wanted = input.mandates.filter((m) => (m.priority === "P0" || m.priority === "P1")).reduce((a, m) => a + Math.max(m.floorLakh, m.wantLakh), 0);
  const feasible = priority >= essential && spendable >= allFloors;
  const coversWanted = priority >= wanted;
  const note = !feasible
    ? priority < essential ? `Priority budget ${cr(priority)} cannot pay the essential mandates' cheapest credible prices (${cr(essential)}).` : `Purse after the protected reserve (${cr(spendable)}) cannot pay every mandate's cheapest credible price (${cr(allFloors)}).`
    : coversWanted ? `Covers the Plan A prices of every P0/P1 mandate (${cr(wanted)}) and keeps ${cr(flex)} flexible.`
    : `Pays the essential mandates; Plan A prices of P0/P1 (${cr(wanted)}) exceed the priority budget by ${cr(wanted - priority)}.`;
  return { key, share, priorityLakh: priority, flexibilityLakh: flex, feasible, coversWanted, shortfallLakh: Math.max(0, wanted - priority), note };
}

/**
 * Evaluates 90:10 / 80:20 / 70:30 (and a custom share if given) and recommends: the most flexible policy that is
 * feasible and covers the wanted Plan A prices; else the feasible policy with the smallest shortfall; else a custom
 * share sized to the essential mandates; else none fits (the purse cannot pay the essentials).
 */
export function recommendPolicy(input: PolicyInput, custom?: number): PolicyResult {
  const prot = protectedReserve(input.squad, input.mandates.length, input.minBidLakh);
  const spendable = Math.max(0, input.purseLakh - prot.lakh);
  const essential = input.mandates.filter((m) => m.priority === "P0").reduce((a, m) => a + m.floorLakh, 0);
  const wanted = input.mandates.filter((m) => (m.priority === "P0" || m.priority === "P1")).reduce((a, m) => a + Math.max(m.floorLakh, m.wantLakh), 0);
  const policies = (Object.entries(POLICY_SHARES) as [PolicyKey, number][]).map(([k, s]) => evaluate(input, s, k));
  if (custom != null && custom > 0 && custom <= 1) policies.push(evaluate(input, custom, "custom"));
  const feasible = policies.filter((p) => p.feasible);
  let recommended: PolicyEval, reason: string;
  const covering = feasible.filter((p) => p.coversWanted).sort((a, b) => a.share - b.share);
  if (covering.length) { recommended = covering[0]; reason = `Most flexible policy that still pays every P0/P1 Plan A price.`; }
  else if (feasible.length) { recommended = [...feasible].sort((a, b) => a.shortfallLakh - b.shortfallLakh || a.share - b.share)[0]; reason = `No standard policy pays every P0/P1 Plan A price; this one leaves the smallest shortfall while paying the essentials.`; }
  else if (spendable > 0 && essential <= spendable) {
    const share = Math.min(1, Math.ceil((essential / spendable) * 100) / 100);
    recommended = evaluate(input, share, "custom"); policies.push(recommended);
    reason = `Essential mandates need ${Math.round(share * 100)}% of the spendable purse, more than any standard policy allows.`;
  } else {
    recommended = { ...evaluate(input, 1, "custom"), feasible: false };
    reason = `The purse cannot pay the essential mandates at their cheapest credible prices: no policy is feasible.`;
  }
  return { protectedLakh: prot.lakh, protectedSlots: prot.slots, spendableLakh: spendable, essentialLakh: essential, wantedLakh: wanted, policies, recommended, reason };
}
