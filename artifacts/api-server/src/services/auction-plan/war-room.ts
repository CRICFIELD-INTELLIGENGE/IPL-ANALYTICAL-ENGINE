// Live War Room: for one nominated player, a call for every franchise (Attack / Selective bid / Wait / Pivot /
// Opportunistic / Skip) with a maximum bid, competitors and the consequence of winning or losing him.
// Fast path: state is rebuilt from official + entered events on every call (ms), and the rules below read each
// mandate's budget and Plan A–C from a precomputed baseline plan (a full re-plan takes ~30 s, too slow live).
import fs from "node:fs";
import path from "node:path";
import { registryPath } from "../auction-2027/registry";
import { valuationFor } from "../auction-2027/valuation";
import { PRIO_W } from "./requirement";
import { outlookOf, RELIABLE, FORMAT } from "./timing";
import { bidCeiling, marketAt, available, buildState, ctx, marketOf, officialEvents, teamPlan, TEAMS, type AuctionEvent, type State, type Team } from "./plan";
import { evaluateWithdrawal, type WithdrawalIntelligence } from "./withdrawal-engine";

export type Call = "Attack" | "Selective bid" | "Wait" | "Pivot" | "Opportunistic" | "Skip";
interface BaseMandate { budget: { recommended: number; maximum: number } | null; topScore: number | null; plans: { srNo: number; plan: "A" | "B" | "C"; maxBidLakh: number | null }[] }
interface Baseline { key: string; builtAt: string; mandates: Record<string, BaseMandate> }

export class LiveCallError extends Error {}
const MIN_RESERVE = 30, CREDIBLE = 50, DEPTH = 35;
const baselineFile = () => path.join(path.dirname(registryPath()), "war-room-baseline.json");
const baselineKey = () => `${ctx().version}|official:${officialEvents().length}`;

/** Budgets and Plan A–C for every mandate on the official state. Built by scripts/auction-2027/build-war-room.ts. */
export function computeBaseline(): Baseline {
  const st = buildState(), mandates: Baseline["mandates"] = {};
  for (const t of TEAMS) for (const mp of teamPlan(t, st).mandates) {
    mandates[mp.req.mandateId] = {
      budget: mp.budget && { recommended: mp.budget.recommended, maximum: mp.budget.maximum },
      topScore: mp.plans[0]?.score ?? null,
      plans: mp.plans.slice(0, 3).map((c, i) => ({ srNo: c.srNo, plan: (["A", "B", "C"] as const)[i], maxBidLakh: c.maxBidLakh })),
    };
  }
  return { key: baselineKey(), builtAt: new Date().toISOString(), mandates };
}
let memo: Baseline | null = null;
function baseline(): Baseline & { stale: boolean } {
  if (!memo) {
    const fp = baselineFile();
    memo = fs.existsSync(fp) ? (JSON.parse(fs.readFileSync(fp, "utf8")) as Baseline) : computeBaseline();
  }
  // A stale file (new official results since it was built) keeps the pre-auction budgets; purse caps still update live.
  return { ...memo, stale: memo.key !== baselineKey() };
}

const cr = (l: number) => (l >= 100 ? `₹${(l / 100).toFixed(2).replace(/\.?0+$/, "")} Cr` : `₹${Math.round(l)} L`);
const ladder = (l: number) => (l >= 200 ? Math.floor(l / 25) * 25 : l >= 100 ? Math.floor(l / 10) * 10 : Math.floor(l / 5) * 5);

export interface TeamCall {
  team: Team; call: Call; maxBidLakh: number | null; reason: string;
  mandate: { id: string; role: string; priority: string; fit: number; plan: "A" | "B" | "C" | null } | null;
  alternatives: { srNo: number; name: string; set: string; fit: number; p50: number; outlook: string }[];
  ifWin: string; ifLose: string; competitors: Team[];
  state: { purse: number; slots: number; overseasSlots: number; openMandates: number };
  withdrawal?: WithdrawalIntelligence;
}

export function liveCalls(scenario: AuctionEvent[], srNo: number, bidLakh: number | null) {
  const c = ctx(), st: State = buildState(scenario), base = baseline();
  const p = c.bySr.get(srNo);
  if (!p) throw new Error(`No player #${srNo} on the official list`);
  const status = st.status.get(srNo)!;
  if (status === "sold" || status === "withdrawn") throw new LiveCallError(`${p.displayName} is already ${status}.`);
  const m = marketAt(st,p), v = valuationFor(p);
  const bid = Math.max(bidLakh ?? p.reservePriceLakh, p.reservePriceLakh);

  const calls: TeamCall[] = TEAMS.map((team) => {
    const t = st.teams[team];
    const open = (c.reqs.get(team) ?? []).filter((q) => t.filled[q.mandateId] == null && q.overseas === p.overseas);
    const state = { purse: t.purse, slots: t.slots, overseasSlots: t.overseasSlots, openMandates: (c.reqs.get(team) ?? []).filter((q) => t.filled[q.mandateId] == null).length };
    const afford = t.purse - MIN_RESERVE * Math.max(0, t.slots - 1); // keep the minimum reserve for every other slot
    const skip = (reason: string): TeamCall => ({ team, call: "Skip", maxBidLakh: null, reason, mandate: null, alternatives: [], ifWin: "—", ifLose: "No change to the plan.", competitors: [], state });
    if (t.slots < 1) return skip("No squad slot left.");
    if (p.overseas && t.overseasSlots < 1) return skip("No overseas slot left.");
    if (afford < bid) return skip(`Bid ${cr(bid)} is more than the ${cr(Math.max(0, afford))} left after keeping ₹30 L for each other open slot.`);

    let best: { q: (typeof open)[number]; fit: number } | null = null;
    for (const q of open) { const s = c.suit.get(q.mandateId)?.get(srNo); if (s && s.score >= DEPTH && (!best || s.score * PRIO_W[q.priority] > best.fit * PRIO_W[best.q.priority])) best = { q, fit: Math.round(s.score) }; }
    if (!best) {
      // No open role: worth a punt only for a strong player going cheap.
      const strong = (v.cricketingValue.index ?? 0) >= 70, cheap = bid <= Math.max(p.reservePriceLakh * 1.5, m.p50 * 0.6);
      if (strong && cheap && afford >= bid * 3) {
        const max = ladder(Math.min(m.p50, afford / 3));
        return { team, call: "Opportunistic", maxBidLakh: max >= bid ? max : bid, reason: `No open role he fits, but ability index ${v.cricketingValue.index} and he is going near ${cr(bid)} (expected ${cr(m.p50)}).`, mandate: null, alternatives: [], ifWin: `Value squad addition; purse ${cr(t.purse)} → ${cr(t.purse - bid)}, uses a slot an open role needed.`, ifLose: "No change to the plan.", competitors: [], state };
      }
      return skip(open.length ? "Fits none of the open roles well enough (fit under 35)." : "The roles he could fill are already filled.");
    }
    const q = best.q, bm = base.mandates[q.mandateId];
    const plan = bm?.plans.find((x) => x.srNo === srNo) ?? null;
    const ceilBase = plan?.maxBidLakh ?? (bm?.budget && bm.topScore ? ladder(bm.budget.maximum * Math.max(0.6, Math.min(1, best.fit / bm.topScore))) : null);
    // A depth fit (35–49) is worth his market price at most, not the role's full walk-away.
    const sharedCap = best.fit >= CREDIBLE ? bidCeiling(st,team,srNo,c) : m.p50;
    let wIntel: WithdrawalIntelligence | undefined;
    try { wIntel = evaluateWithdrawal(team, st, srNo, bid); } catch { /* fallback if outside open dept */ }
    const engineMax = wIntel?.maxFeasibleBidLakh ?? null;
    const rawMax = ceilBase == null || sharedCap == null ? engineMax : Math.min(ceilBase, ladder(afford), ladder(sharedCap), engineMax ?? Infinity);
    const maxBid = rawMax == null ? null : ladder(rawMax);
    const alts = [...(c.suit.get(q.mandateId) ?? new Map())].filter(([sr, s]) => sr !== srNo && s.score >= CREDIBLE && available(st, sr))
      .map(([sr, s]) => { const o = c.bySr.get(sr)!; return { srNo: sr, name: o.displayName, set: o.setCode, setNo: o.setNo, fit: Math.round(s.score), p50: marketOf(o).p50, outlook: outlookOf(st, sr).outlook as string }; })
      .sort((a, b) => b.fit - a.fit);
    const later = alts.filter((a) => a.setNo > p.setNo || st.phase === "accelerated");
    // Only players certain or likely to be called count as something to wait for (accelerated rounds are nominated).
    const comparable = later.filter((a) => a.fit >= best!.fit - 8 && RELIABLE.includes(a.outlook as never));
    const cheaper = comparable.filter((a) => a.p50 <= m.p50 * 0.8);
    const next = later.find((a) => RELIABLE.includes(a.outlook as never)) ?? later[0];
    const role = { id: q.mandateId, role: q.role, priority: q.priority, fit: best.fit, plan: plan?.plan ?? null };
    const ifWin = `Fills ${q.mandateId} (${q.priority} ${q.role}). Purse ${cr(t.purse)} → ${cr(t.purse - bid)}, ${t.slots - 1} slot${t.slots === 2 ? "" : "s"}${p.overseas ? `, ${t.overseasSlots - 1} overseas` : ""} left.`;
    const ifLose = next ? `Next for ${q.mandateId}: ${next.name} (${next.set}, fit ${next.fit}, expected ${cr(next.p50)}, ${next.outlook.toLowerCase()})${later.length > 1 ? `, then ${later.length - 1} more` : ""}.` : `No credible option left for ${q.mandateId}: the role likely goes unfilled or needs a weaker fit.`;
    const alternatives = later.slice(0, 3).map(({ setNo: _s, ...a }) => a);
    const out = (call: Call, reason: string): TeamCall => ({ team, call, maxBidLakh: maxBid, reason, mandate: role, alternatives, ifWin, ifLose, competitors: [], state, withdrawal: wIntel });

    if (maxBid == null) return out("Skip", "No justified ceiling after protecting the remaining recruitment pathway.");
    if (wIntel && wIntel.recommendedAction.startsWith("Withdraw") && bid > wIntel.recommendedWithdrawalThresholdLakh) {
      return out("Pivot", wIntel.explanation);
    }
    if (maxBid != null && bid > maxBid) return later.length ? out("Pivot", `Bid ${cr(bid)} is past his walk-away ${cr(maxBid)}. Switch to ${next.name} (${next.set}).`) : out("Skip", `Bid ${cr(bid)} is past his walk-away ${cr(maxBid)} and no credible option is left.`);
    if (best.fit < CREDIBLE) return out("Wait", `Fit ${best.fit} for ${q.mandateId} is a depth option only${later.length ? `; ${later.length} credible option${later.length > 1 ? "s" : ""} later` : ""}.`);
    if (q.priority !== "P2" && (plan?.plan === "A" || comparable.length < 2)) return out("Attack", `${q.priority} role${plan ? `, Plan ${plan.plan}` : ""}, fit ${best.fit}; ${comparable.length ? `only ${comparable.length} comparable option later` : "no comparable option later"}.`);
    if (cheaper.length >= 2) return out("Wait", `${cheaper.length} comparable, cheaper options later (${cheaper.slice(0, 2).map((a) => `${a.name} ${a.set}`).join(", ")}).`);
    return out("Selective bid", `Fit ${best.fit} for ${q.priority} ${q.mandateId}; ${comparable.length} comparable option${comparable.length === 1 ? "" : "s"} later. Bid up to the walk-away only.`);
  });

  const bidding = calls.filter((x) => x.call === "Attack" || x.call === "Selective bid" || x.call === "Opportunistic").map((x) => x.team);
  for (const x of calls) if (x.call !== "Skip") x.competitors = bidding.filter((t) => t !== x.team);

  return {
    player: { srNo, name: p.displayName, set: p.setCode, country: p.country, overseas: p.overseas, reserveLakh: p.reservePriceLakh, status, price: { p10: m.p10, p50: m.p50, p90: m.p90, basis: m.basis }, ability: v.cricketingValue.index, form: v.form.index },
    bidLakh: bid,
    calls,
    events: { official: st.events.filter((e) => e.source === "official").length, scenario: st.events.filter((e) => e.source === "scenario").length },
    baseline: { builtAt: base.builtAt, stale: base.stale },
    notes: [
      "Official events come from verified results; your entries are a private scenario and never change official state.",
      "Maximum bids come from each role's budget and Plan A–C, capped by purse after keeping ₹30 L per other open slot.",
      "Expected prices and the simulation behind them are model estimates; sale chances are not validated.",
      `Later options count as something to wait for only if Scheduled or Likely shortlisted. ${FORMAT.note}`,
    ],
  };
}

