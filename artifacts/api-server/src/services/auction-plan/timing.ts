// Auction timing: which players are certain to be called, and which depend on accelerated-round nominations.
// Waiting for a later player is only a plan if that player is likely to come up at all.
import { AUCTION_PROCEDURE } from "./auction-procedure";
import { PRIO_W } from "./requirement";
import { available, ctx, marketOf, TEAMS, type State, type Team } from "./plan";

/** Reported format, not yet confirmed by an official BCCI/IPL rules document: regular rounds through player 87
 *  (the end of set 12); after that, accelerated rounds where franchises nominate who comes back. */
export const FORMAT = {
  regularThroughSet: AUCTION_PROCEDURE.regularThroughSet, regularThroughPlayer: AUCTION_PROCEDURE.regularThroughLot, basis: AUCTION_PROCEDURE.basis,
  note: `Reported by auction previews, not yet confirmed by an official rules document: regular rounds run through player ${AUCTION_PROCEDURE.regularThroughLot} (end of set ${AUCTION_PROCEDURE.regularThroughSet}); later players and unsold players return only if franchises nominate them in accelerated rounds.`,
  sources: ["https://ipl2027.com.in/auction/", "https://www.auctionroom.in/guides/how-the-ipl-auction-works"],
};
export type Outlook = "Scheduled" | "Likely shortlisted" | "Possible" | "Unlikely" | "Gone";
export const RELIABLE: Outlook[] = ["Scheduled", "Likely shortlisted"];

/** Furthest set already reached, from the presented players (0 before the auction). */
export function currentSet(st: State): number {
  const c = ctx(); let n = 0;
  for (const [sr, s] of st.status) if (s !== "not_presented") n = Math.max(n, c.bySr.get(sr)!.setNo);
  return n;
}

/** Labels, not probabilities: genuine demand = an open P0/P1 role he fits at 55+ (the accelerated-shortlist rule), with a slot to use. */
export function outlookOf(st: State, srNo: number): { outlook: Outlook; genuine: Team[]; backup: Team[] } {
  const c = ctx(), p = c.bySr.get(srNo)!, s = st.status.get(srNo);
  if (s === "sold" || s === "withdrawn") return { outlook: "Gone", genuine: [], backup: [] };
  if (s === "not_presented" && p.setNo <= FORMAT.regularThroughSet && st.phase === "regular") return { outlook: "Scheduled", genuine: [], backup: [] };
  const genuine: Team[] = [], backup: Team[] = [];
  for (const t of TEAMS) {
    const ts = st.teams[t];
    if (ts.slots < 1 || (p.overseas && ts.overseasSlots < 1)) continue;
    let g = false, b = false;
    for (const q of c.reqs.get(t) ?? []) {
      if (ts.filled[q.mandateId] != null) continue;
      const sc = c.suit.get(q.mandateId)?.get(srNo)?.score ?? 0;
      if (sc >= 55 && PRIO_W[q.priority] >= PRIO_W.P1) g = true; else if (sc >= 40) b = true;
    }
    if (g) genuine.push(t); else if (b) backup.push(t);
  }
  const outlook: Outlook = genuine.length >= 2 ? "Likely shortlisted" : genuine.length === 1 || backup.length >= 2 ? "Possible" : "Unlikely";
  return { outlook, genuine, backup };
}

export type EntryAdvice = "Buy in the next regular set" | "Buy by the latest safe set" | "Can wait (accelerated risk)" | "Accelerated only" | "No credible option left";
/** Per open role: earliest chance, best regular-window and accelerated options, risk of waiting and of spending early. */
export function entryWindows(team: Team, st: State) {
  const c = ctx(), t = st.teams[team], now = currentSet(st);
  return (c.reqs.get(team) ?? []).filter((q) => t.filled[q.mandateId] == null).map((q) => {
    const opts = [...(c.suit.get(q.mandateId) ?? new Map())].filter(([sr, s]) => s.score >= 50 && available(st, sr) || (s.score >= 50 && st.status.get(sr) === "unsold"))
      .map(([sr, s]) => { const p = c.bySr.get(sr)!, o = outlookOf(st, sr); return { srNo: sr, name: p.displayName, set: p.setCode, setNo: p.setNo, fit: Math.round(s.score), p50: marketOf(p).p50, outlook: o.outlook, rivals: o.genuine.filter((x) => x !== team).length }; })
      .filter((o) => o.outlook !== "Gone").sort((a, b) => a.setNo - b.setNo || b.fit - a.fit);
    const regular = opts.filter((o) => o.outlook === "Scheduled");
    const accel = opts.filter((o) => o.outlook !== "Scheduled").sort((a, b) => b.fit - a.fit);
    const reliableAccel = accel.filter((o) => RELIABLE.includes(o.outlook));
    const bestRegular = [...regular].sort((a, b) => b.fit - a.fit)[0] ?? null;
    const bestAccel = accel[0] ?? null;
    const latestSafe = regular.length ? regular[regular.length - 1] : null;
    const core = q.priority !== "P2";
    let advice: EntryAdvice, waitRisk: "High" | "Medium" | "Low";
    if (!opts.length) { advice = "No credible option left"; waitRisk = "High"; }
    else if (!regular.length) { advice = "Accelerated only"; waitRisk = reliableAccel.length ? "Medium" : "High"; }
    else if (regular.length <= 1 || (core && regular.length <= 2 && !reliableAccel.length)) { advice = "Buy in the next regular set"; waitRisk = "High"; }
    else if (bestAccel && bestRegular && RELIABLE.includes(bestAccel.outlook) && bestAccel.fit >= bestRegular.fit + 5 && bestAccel.rivals <= 2) { advice = "Can wait (accelerated risk)"; waitRisk = "Medium"; }
    else { advice = "Buy by the latest safe set"; waitRisk = regular.length <= 3 ? "Medium" : "Low"; }
    // Spending early is the bigger risk when a comparable option comes later in the regular window, clearly cheaper.
    const first = regular[0];
    const premature = first && regular.some((o) => o.setNo > first.setNo && o.fit >= first.fit - 8 && o.p50 <= first.p50 * 0.8) ? "Higher" : "Lower";
    return {
      mandateId: q.mandateId, role: q.role, priority: q.priority, overseas: q.overseas,
      earliest: first ? { name: first.name, set: first.set } : null,
      bestRegular, bestAccelerated: bestAccel, latestSafeSet: latestSafe?.set ?? null,
      regularLeft: regular.length, acceleratedLeft: accel.length, reliableAcceleratedLeft: reliableAccel.length,
      advice, waitRisk, prematureRisk: premature, currentSet: now,
    };
  });
}
