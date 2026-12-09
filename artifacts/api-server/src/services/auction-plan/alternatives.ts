// Alternative recruitment: every tactical archetype a franchise could buy, beyond its curated P0/P1/P2 mandates.
// Same engine as the primary plan (suitability on the player's own phase record, Nexus market prices, the squad
// optimizer's best-XI increment, Scout Lab form percentiles). The curated mandates are never changed: this layer
// only ranks other options, classifies them and compares them with the primary plan.
import type { RegistryPlayer } from "../auction-2027/registry";
import { playerScores } from "../scout-lab/engine";
import { suitability, type Requirement, type Suitability } from "./requirement";
import { available, ctx, floorToLadder, marketOf, teamPlan, TEAMS, type State, type Strategy, type Team } from "./plan";

type Spec = Partial<Pick<Requirement, "discipline" | "bowl" | "spin" | "leftArm" | "phase" | "bat" | "young">>;
interface Archetype { id: string; category: "Batting" | "Wicketkeeping" | "All-rounders" | "Fast bowling" | "Spin bowling" | "Future"; label: string; adds: string; spec: Spec; extra?: (p: RegistryPlayer) => boolean; future?: boolean }
const ARCHETYPES: Archetype[] = [
  { id: "opener", category: "Batting", label: "Aggressive opener", adds: "Powerplay intent at the top", spec: { discipline: "bat", bat: "opener" } },
  { id: "left-opener", category: "Batting", label: "Left-handed opener", adds: "A left-right opening combination", spec: { discipline: "bat", bat: "opener" }, extra: (p) => p.battingHand === "LHB" },
  { id: "no3", category: "Batting", label: "No. 3 / top-order batter", adds: "Top-order cover and a different No. 3 option", spec: { discipline: "bat", bat: "top" } },
  { id: "middle", category: "Batting", label: "Middle-order batter", adds: "Middle-overs batting through 7–15", spec: { discipline: "bat", bat: "middle" } },
  { id: "finisher", category: "Batting", label: "Specialist finisher", adds: "Death-overs hitting at 6–7", spec: { discipline: "bat", bat: "finisher" } },
  { id: "wk-opener", category: "Wicketkeeping", label: "Wicketkeeper opener", adds: "Keeping and opening in one slot", spec: { discipline: "wk", bat: "opener" } },
  { id: "wk-middle", category: "Wicketkeeping", label: "Middle-order wicketkeeper", adds: "Keeping cover with middle-order batting", spec: { discipline: "wk", bat: "middle" } },
  { id: "ar-pace", category: "All-rounders", label: "Pace-bowling all-rounder", adds: "Batting depth plus seam overs", spec: { discipline: "ar", bowl: "pace", bat: "finisher" } },
  { id: "ar-off", category: "All-rounders", label: "Off-spin all-rounder", adds: "Spin overs without losing a batter", spec: { discipline: "ar", bowl: "spin", spin: "off" } },
  { id: "ar-leg", category: "All-rounders", label: "Leg-spin all-rounder", adds: "Wrist spin with batting", spec: { discipline: "ar", bowl: "spin", spin: "leg" } },
  { id: "ar-left", category: "All-rounders", label: "Left-arm spin all-rounder", adds: "Left-arm spin with batting", spec: { discipline: "ar", bowl: "spin", leftArm: true } },
  { id: "pace-pp", category: "Fast bowling", label: "Powerplay pacer", adds: "New-ball wickets", spec: { discipline: "bowl", bowl: "pace", phase: "pp" } },
  { id: "pace-mid", category: "Fast bowling", label: "Middle-overs enforcer", adds: "Pace through overs 7–15", spec: { discipline: "bowl", bowl: "pace", phase: "mid" } },
  { id: "pace-death", category: "Fast bowling", label: "Death specialist", adds: "Control in overs 16–20", spec: { discipline: "bowl", bowl: "pace", phase: "death" } },
  { id: "pace-left", category: "Fast bowling", label: "Left-arm pacer", adds: "A different angle with the new ball", spec: { discipline: "bowl", bowl: "pace", leftArm: true } },
  { id: "spin-leg", category: "Spin bowling", label: "Leg-spinner", adds: "Wicket-taking wrist spin", spec: { discipline: "bowl", bowl: "spin", spin: "leg" } },
  { id: "spin-off", category: "Spin bowling", label: "Off-spinner", adds: "Control against left-handers", spec: { discipline: "bowl", bowl: "spin", spin: "off" } },
  { id: "spin-left", category: "Spin bowling", label: "Left-arm spinner", adds: "Left-arm spin through the middle", spec: { discipline: "bowl", bowl: "spin", leftArm: true } },
  { id: "spin-wrist", category: "Spin bowling", label: "Wrist / mystery spinner", adds: "Variation that batters read late", spec: { discipline: "bowl", bowl: "spin", spin: "wrist" } },
  { id: "young-top", category: "Future", label: "Young top-order batter (24 or under)", adds: "Long-term top-order succession", spec: { discipline: "bat", bat: "top", young: true }, future: true },
  { id: "young-pace", category: "Future", label: "Young fast bowler (23 or under)", adds: "A pace attack for the next cycle", spec: { discipline: "bowl", bowl: "pace" }, extra: (p) => (p.age ?? 99) <= 23, future: true },
];

export const CLASSES = ["Tactical Upgrade", "Opportunistic Buy", "Contingency", "Structural Alternative", "Future Investment", "Squad Depth", "Redundant", "Avoid"] as const;
export type Classification = (typeof CLASSES)[number];
export const PICKS = ["Best overall", "Premium", "Best value", "Budget", "Uncapped", "High upside", "Safe", "Wildcard"] as const;
type PickKind = (typeof PICKS)[number];

function requirement(a: Archetype, team: Team, overseas: boolean): Requirement {
  const s = a.spec;
  return {
    mandateId: `ALT-${team}-${a.id}-${overseas ? "OS" : "IND"}`, team, priority: "P2", role: `${overseas ? "Overseas" : "Indian"} ${a.label.toLowerCase()}`, deployment: a.adds, gapType: "Alternative",
    overseas, discipline: s.discipline ?? "bat", bowl: s.bowl ?? null, spin: s.spin ?? null, leftArm: s.leftArm ?? false, phase: s.phase ?? null, phaseFlexible: false,
    bat: s.bat ?? null, wkCapable: s.discipline === "wk", young: s.young ?? false, startingXi: false,
  };
}

let formCache: { version: string; form: Map<number, number | null> } | null = null;
function formOf(srNo: number) {
  const c = ctx();
  if (formCache?.version !== c.version) { const s = playerScores(c.players); formCache = { version: c.version, form: new Map([...s].map(([k, v]) => [k, v.form?.score ?? null])) }; }
  return formCache.form.get(srNo) ?? null;
}

export interface AltPick {
  kind: PickKind; srNo: number; name: string; set: string; setNo: number; country: string; overseas: boolean; age: number | null; capped: string;
  score: number; evidence: Suitability["evidence"]; form: number | null; market: { p10: number; p50: number; p90: number; source: string }; maxBidLakh: number | null;
  why: string[]; xi: string; complements: string; impactPlayer: boolean; slot: string; budgetEffect: string; sacrifice: string;
}
export interface AltRole { id: string; category: Archetype["category"]; label: string; adds: string; overseas: boolean; classification: Classification; reason: string; candidates: number; picks: AltPick[] }

const memo = new WeakMap<State, Map<string, ReturnType<typeof compute>>>();
export function alternatives(team: Team, st: State, strategy: Strategy = "balanced") {
  let m = memo.get(st); if (!m) { m = new Map(); memo.set(st, m); }
  const k = `${team}|${strategy}`;
  let r = m.get(k); if (!r) { r = compute(team, st, strategy); m.set(k, r); }
  return r;
}

function compute(team: Team, st: State, strategy: Strategy) {
  const c = ctx(), ts = st.teams[team], plan = teamPlan(team, st, strategy);
  const open = plan.mandates.filter((x) => x.status === "open");
  const reserve = plan.purse.alternativesReserveLakh;
  const fit = (p: RegistryPlayer) => p.fit?.teams.find((t) => t.team === team) ?? null;
  // A player who also suits an open primary mandate (same suitability table Squad HQ plans with).
  const primaryFor = (sr: number) => open.map((mp) => ({ mp, s: c.suit.get(mp.req.mandateId)?.get(sr) })).filter((x) => x.s && x.s.score >= 50).sort((a, b) => b.s!.score - a.s!.score)[0] ?? null;
  const roles: AltRole[] = [];

  for (const a of ARCHETYPES) for (const overseas of [false, true]) {
    if (overseas && (ts.overseasSlots < 1 || a.future)) continue;
    const q = requirement(a, team, overseas);
    const ranked = c.players
      .filter((p) => available(st, p.listSrNo) && (!a.extra || a.extra(p)) && marketOf(p).p10 <= plan.purse.spendableLakh)
      .map((p) => ({ p, s: suitability(p, q) }))
      .filter((x): x is { p: RegistryPlayer; s: Suitability } => !!x.s && x.s.score >= 40)
      .sort((x, y) => y.s.score - x.s.score || (fit(y.p)?.runsPerMatch ?? 0) - (fit(x.p)?.runsPerMatch ?? 0));
    const overlaps = open.find((mp) => mp.req.overseas === overseas && (mp.req as Requirement).discipline === q.discipline && ((mp.req as Requirement).bowl ?? null) === q.bowl && ((mp.req as Requirement).phase === q.phase || (mp.req as Requirement).bat === q.bat));
    const pick = (kind: PickKind, x: { p: RegistryPlayer; s: Suitability } | undefined): AltPick | null => {
      if (!x) return null;
      const { p, s } = x, mk = marketOf(p), f = fit(p), prim = primaryFor(p.listSrNo);
      const cap = floorToLadder(Math.min(mk.p90, Math.max(p.reservePriceLakh, Math.round(mk.p50 * 1.2)), Math.max(reserve, p.reservePriceLakh)));
      const needsPrimary = mk.p50 > reserve;
      return {
        kind, srNo: p.listSrNo, name: p.displayName, set: p.setCode, setNo: p.setNo, country: p.country, overseas: p.overseas, age: p.age, capped: p.cappedStatus,
        score: s.score, evidence: s.evidence, form: formOf(p.listSrNo), market: { p10: mk.p10, p50: mk.p50, p90: mk.p90, source: mk.source }, maxBidLakh: cap >= p.reservePriceLakh ? cap : null,
        why: s.reasons.slice(0, 2),
        xi: !f ? "No IPL rating: best-XI effect not measured" : f.entersBestSide ? `Enters ${team}'s best XI (${f.runsPerMatch >= 0 ? "+" : ""}${f.runsPerMatch.toFixed(2)} runs/match)` : `Squad depth: does not enter the best XI (${f.runsPerMatch >= 0 ? "+" : ""}${f.runsPerMatch.toFixed(2)} runs/match)`,
        complements: f?.replaces.length ? `Competes with ${f.replaces.join(", ")} for an XI place` : f?.gapsClosed.length ? `Closes: ${f.gapsClosed.join(", ")}` : "Adds a different option alongside the retained group",
        impactPlayer: !!f && !f.entersBestSide && s.score >= 55 && (p.specialism === "BOWLER" || p.specialism === "BATTER"),
        slot: p.overseas ? `Overseas slot (${ts.overseasSlots} left)` : `Indian slot (${ts.slots} squad slots left)`,
        budgetEffect: !needsPrimary ? `Fits the ₹${(reserve / 100).toFixed(2)} Cr kept outside the primary plan; all ${open.length} priorities stay funded`
          : `Costs about ₹${((mk.p50 - reserve) / 100).toFixed(2)} Cr more than the alternatives reserve: buying him takes money from the primary plan`,
        sacrifice: prim ? `Also fits the primary role "${prim.mp.req.role}" (fit ${prim.s!.score} vs Plan A ${prim.mp.plans[0]?.name ?? "—"} ${prim.mp.plans[0]?.score ?? "—"}): could fill it instead`
          : needsPrimary ? "Only worth it if he beats the weakest open priority's Plan A; otherwise keep the primary plan" : "No primary target has to be dropped",
      };
    };
    const taken = new Set<number>();
    const pickOnce = (kind: PickKind, xs: { p: RegistryPlayer; s: Suitability }[]) => { const x = xs.find((y) => !taken.has(y.p.listSrNo)); const r = pick(kind, x); if (r) taken.add(r.srNo); return r; };
    const p50 = (x: { p: RegistryPlayer }) => marketOf(x.p).p50;
    const credible = ranked.filter((x) => x.s.score >= 50);
    const picks = [
      pickOnce("Best overall", ranked),
      pickOnce("Premium", credible.filter((x) => p50(x) >= 200).sort((a, b) => b.s.score - a.s.score)),
      pickOnce("Best value", credible.slice().sort((a, b) => (b.s.score - 35) / p50(b) - (a.s.score - 35) / p50(a))),
      pickOnce("Budget", credible.filter((x) => p50(x) <= 75)),
      pickOnce("Uncapped", credible.filter((x) => x.p.cappedStatus === "Uncapped")),
      pickOnce("High upside", credible.filter((x) => (x.p.age ?? 99) <= 23).sort((a, b) => (formOf(b.p.listSrNo) ?? 0) + b.s.score - (formOf(a.p.listSrNo) ?? 0) - a.s.score)),
      pickOnce("Safe", credible.filter((x) => x.s.evidence === "record" && (x.p.form?.windows.season3.matches ?? 0) >= 25)),
      // Unconventional: strong recent form but no phase record for this job yet (profile-only fit).
      pickOnce("Wildcard", ranked.filter((x) => x.s.evidence === "profile" && (formOf(x.p.listSrNo) ?? 0) >= 70).sort((a, b) => (formOf(b.p.listSrNo) ?? 0) - (formOf(a.p.listSrNo) ?? 0))),
    ].filter((x): x is AltPick => !!x);

    const best = ranked[0];
    const bestFit = best ? fit(best.p) : null;
    const anyInXi = ranked.slice(0, 5).some((x) => fit(x.p)?.entersBestSide);
    const cheapGood = credible.some((x) => x.s.score >= 55 && p50(x) <= x.p.reservePriceLakh * 1.5);
    const [cls, reason]: [Classification, string] =
      !best ? ["Avoid", "No eligible player on the list scores 40+ for this job"]
      : overlaps ? ["Contingency", `Another route to the primary role "${overlaps.req.role}" if its Plan A goes elsewhere`]
      : bestFit?.entersBestSide ? ["Tactical Upgrade", `${best.p.displayName} would enter the best XI${bestFit.replaces.length ? ` ahead of ${bestFit.replaces.join(", ")}` : ""}`]
      : a.future ? ["Future Investment", "Development buy: judged on age and recent form, not on the 2027 XI"]
      : overseas && ts.overseasSlots <= open.filter((x) => x.req.overseas).length ? ["Structural Alternative", `Uses an overseas slot the primary plan already needs (${ts.overseasSlots} left)`]
      : cheapGood ? ["Opportunistic Buy", "A credible option is expected to go near his reserve"]
      : best.s.score >= 50 ? ["Squad Depth", anyInXi ? "Improves the bench" : "Backup quality; the retained group already covers the XI role"]
      : !anyInXi ? ["Redundant", "The retained squad already covers this; no listed option improves it"]
      : ["Avoid", "Only weak fits on the list"];
    roles.push({ id: `${a.id}-${overseas ? "os" : "ind"}`, category: a.category, label: `${overseas ? "Overseas" : "Indian"} ${a.label.toLowerCase()}`, adds: a.adds, overseas, classification: cls, reason, candidates: credible.length, picks });
  }
  roles.sort((x, y) => CLASSES.indexOf(x.classification) - CLASSES.indexOf(y.classification) || (y.picks[0]?.score ?? 0) - (x.picks[0]?.score ?? 0));
  return { team, strategy, reserveLakh: reserve, roles, assessments: assess(team, st, plan, roles) };
}

/** Can two cheaper specialists beat one primary target on fit, for the same or less money? */
function assess(team: Team, st: State, plan: ReturnType<typeof teamPlan>, roles: AltRole[]) {
  const ts = st.teams[team], suit = ctx().suit;
  const pool = new Map<number, AltPick & { role: string }>();
  for (const r of roles) if (!["Redundant", "Avoid"].includes(r.classification)) for (const p of r.picks) if (p.score >= 55 && !pool.has(p.srNo)) pool.set(p.srNo, { ...p, role: r.label });
  const xs = [...pool.values()];
  const out = [];
  for (const mp of plan.mandates.filter((m) => m.status === "open" && m.req.priority !== "P2" && m.plans[0])) {
    const a = mp.plans[0], fitsRole = (sr: number) => suit.get(mp.req.mandateId)?.get(sr)?.score ?? 0;
    let best: { pair: [typeof xs[number], typeof xs[number]]; cost: number; mean: number; cover: number } | null = null;
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) {
      const x = xs[i], y = xs[j];
      if (x.srNo === a.srNo || y.srNo === a.srNo || x.role === y.role) continue;
      // One of the two must still do the primary job; the other adds a second role.
      const cover = Math.max(fitsRole(x.srNo), fitsRole(y.srNo));
      if (cover < 50) continue;
      const cost = x.market.p50 + y.market.p50, os = Number(x.overseas) + Number(y.overseas);
      if (cost > a.market.p50 || ts.slots < 2 || os > ts.overseasSlots) continue;
      const [c1, c2] = fitsRole(x.srNo) >= fitsRole(y.srNo) ? [x, y] : [y, x];
      const mean = (fitsRole(c1.srNo) + c2.score) / 2;
      if (!best || mean > best.mean) best = { pair: [c1, c2], cost, mean, cover: fitsRole(c1.srNo) };
    }
    if (!best || best.cover < a.score - 10) continue;
    const xi = (p: { xi: string }) => (/Enters/.test(p.xi) ? 1 : 0);
    out.push({
      mandateId: mp.req.mandateId, role: mp.req.role, priority: mp.req.priority,
      original: { players: [{ name: a.name, role: mp.req.role, score: a.score, priceLakh: a.market.p50 }], costLakh: a.market.p50, slots: 1, overseas: Number(a.overseas), purseAfterLakh: plan.purse.totalLakh - a.market.p50, xiPlaces: null as number | null },
      alternative: { players: best.pair.map((p) => ({ name: p.name, role: p.role, score: p.score, priceLakh: p.market.p50 })), costLakh: best.cost, slots: 2, overseas: best.pair.filter((p) => p.overseas).length, purseAfterLakh: plan.purse.totalLakh - best.cost, xiPlaces: best.pair.reduce((s, p) => s + xi(p), 0) },
      verdict: `${best.pair[0].name} covers "${mp.req.role}" at fit ${best.cover} (Plan A ${a.name}: ${a.score}) and ${best.pair[1].name} adds cover as ${best.pair[1].role.toLowerCase()} (fit ${best.pair[1].score}), together ₹${((a.market.p50 - best.cost) / 100).toFixed(2)} Cr cheaper at expected prices but using one more squad slot${best.pair.some((p) => p.overseas) && !a.overseas ? " and an overseas slot" : ""}. ${best.cover >= a.score ? "Worth considering." : "Weaker on the primary job: only if Plan A's price runs away."}`,
    });
  }
  return out.slice(0, 4);
}

/** Teams for which a player is an alternative pick: used when a player becomes unexpectedly affordable. */
export function opportunisticFor(st: State, srNo: number) {
  return TEAMS.filter((t) => alternatives(t, st).roles.some((r) => r.classification !== "Avoid" && r.classification !== "Redundant" && r.picks.some((p) => p.srNo === srNo)));
}
