// Auction Strategy Playbook: many feasible ways to fill a franchise's open roles, not one fixed allocation.
// Each open role can be filled at five spending tiers by a real credible candidate (fit 50+, still available).
// Beam search keeps the strongest complete combinations under purse, slot and reserve constraints, once per
// "where the premium money goes" archetype so the strategies differ. Scores are model estimates, not validated.
import fs from "node:fs";
import path from "node:path";
import { registryPath } from "../auction-2027/registry";
import { valuationFor } from "../auction-2027/valuation";
import { PRIO_W, type Requirement } from "./requirement";
import { entryWindows, outlookOf, RELIABLE, FORMAT } from "./timing";
import { available, buildState, ctx, marketOf, TEAMS, type AuctionEvent, type State, type Team } from "./plan";

export const TIERS = [
  { id: "T1", label: "Marquee", min: 1000 }, { id: "T2", label: "Premium", min: 600 }, { id: "T3", label: "Established value", min: 300 },
  { id: "T4", label: "Affordable specialist", min: 100 }, { id: "T5", label: "Developmental", min: 0 },
] as const;
type TierId = (typeof TIERS)[number]["id"];
export const tierOf = (lakh: number): TierId => TIERS.find((t) => lakh >= t.min)!.id;
type Family = "Batting" | "Pace" | "Spin" | "All-rounder";
const familyOf = (q: Requirement): Family => q.discipline === "ar" ? "All-rounder" : q.discipline === "bowl" ? (q.bowl === "spin" ? "Spin" : "Pace") : "Batting";

const CREDIBLE = 50, PER_TIER = 3, BEAM = 300, FILLER = 30, PREMIUM = 300;
export const WEIGHTS = { quality: 0.4, completion: 0.2, budget: 0.15, availability: 0.1, timing: 0.1, future: 0.05 };

interface Option { srNo: number; name: string; set: string; setNo: number; fit: number; ability: number | null; quality: number; p50: number; p90: number; tier: TierId; active: boolean; young: boolean; reliable: boolean }
interface Role { id: string; role: string; priority: "P0" | "P1" | "P2"; family: Family; overseas: boolean; options: Option[] }
interface Pick { roleId: string; opt: Option | null }
export interface Strategy {
  archetype: string; picks: { roleId: string; srNo: number | null; name: string | null; set: string | null; tier: TierId | null; p50: number; fit: number | null; quality: number | null }[];
  spendLakh: number; leftLakh: number;
  scores: { quality: number; completion: number; budget: number; availability: number; timing: number; future: number; overall: number };
}

function rolesFor(team: Team, st: State): Role[] {
  const c = ctx(), t = st.teams[team];
  return (c.reqs.get(team) ?? []).filter((q) => t.filled[q.mandateId] == null).map((q) => {
    const all: Option[] = [...(c.suit.get(q.mandateId) ?? new Map())].filter(([sr, s]) => s.score >= CREDIBLE && available(st, sr)).map(([sr, s]) => {
      const p = c.bySr.get(sr)!, m = marketOf(p), v = valuationFor(p), ab = v.cricketingValue.index;
      // Quality blends role fit with ability: fit alone makes the cheapest credible player look best.
      return { srNo: sr, name: p.displayName, set: p.setCode, setNo: p.setNo, fit: Math.round(s.score), ability: ab, quality: Math.round(ab == null ? s.score : (s.score + ab) / 2), p50: m.p50, p90: m.p90, tier: tierOf(m.p50), active: v.availability.status === "active", young: (p.age ?? 99) <= 23, reliable: RELIABLE.includes(outlookOf(st, sr).outlook) };
    });
    const options = TIERS.flatMap((tr) => all.filter((o) => o.tier === tr.id).sort((a, b) => b.quality - a.quality).slice(0, PER_TIER));
    return { id: q.mandateId, role: q.role, priority: q.priority, family: familyOf(q), overseas: q.overseas, options };
  });
}

// bias steers the beam towards the archetype (a bonus per qualifying pick); ok is the final membership test.
type Arche = { name: string; ok: (picks: Pick[], roles: Map<string, Role>) => boolean; bias: (r: Role, o: Option) => number };
const lead = (f: Family) => (r: Role, o: Option) => (r.family === f && o.p50 >= PREMIUM ? 60 : 0);
const premiumIn = (f: Family) => (ps: Pick[], rs: Map<string, Role>) => ps.some((p) => p.opt && p.opt.p50 >= PREMIUM && rs.get(p.roleId)!.family === f);
const ARCHETYPES: Arche[] = [
  { name: "Batting-led", ok: premiumIn("Batting"), bias: lead("Batting") },
  { name: "Pace-led", ok: premiumIn("Pace"), bias: lead("Pace") },
  { name: "Spin-led", ok: premiumIn("Spin"), bias: lead("Spin") },
  { name: "All-rounder-led", ok: premiumIn("All-rounder"), bias: lead("All-rounder") },
  { name: "Double premium", ok: (ps) => ps.filter((p) => p.opt && p.opt.p50 >= 500).length >= 2, bias: (_r, o) => (o.p50 >= 500 ? 60 : 0) },
  { name: "Value spread", ok: (ps) => ps.every((p) => !p.opt || p.opt.p50 < PREMIUM), bias: (_r, o) => (o.p50 >= PREMIUM ? -1000 : 0) },
];

function score(picks: Pick[], roles: Map<string, Role>, purse: number, spend: number) {
  const w = (p: Pick) => PRIO_W[roles.get(p.roleId)!.priority];
  const tw = picks.reduce((a, p) => a + w(p), 0) || 1;
  const filled = picks.filter((p) => p.opt);
  const quality = picks.reduce((a, p) => a + w(p) * (p.opt?.quality ?? 0), 0) / tw;
  const core = picks.filter((p) => roles.get(p.roleId)!.priority !== "P2");
  const completion = 100 * (core.length ? core.filter((p) => p.opt).length / core.length : 1);
  // Headroom for later opportunities is worth something up to a quarter of the purse; money left unspent beyond that is wasted.
  const budget = 100 * Math.min(1, Math.max(0, purse - spend) / (0.25 * purse));
  const availability = 100 * (filled.length ? filled.filter((p) => p.opt!.active).length / filled.length : 1);
  const future = 100 * (filled.length ? filled.filter((p) => p.opt!.young).length / filled.length : 0);
  // Timing: share of P0/P1 picks who are Scheduled or Likely shortlisted, i.e. actually expected to be called.
  const coreFilled = core.filter((p) => p.opt);
  const timing = 100 * (coreFilled.length ? coreFilled.filter((p) => p.opt!.reliable).length / coreFilled.length : 1);
  const overall = WEIGHTS.quality * quality + WEIGHTS.completion * completion + WEIGHTS.budget * budget + WEIGHTS.availability * availability + WEIGHTS.timing * timing + WEIGHTS.future * future;
  const r = (x: number) => Math.round(x);
  return { quality: r(quality), completion: r(completion), budget: r(budget), availability: r(availability), timing: r(timing), future: r(future), overall: r(overall) };
}

export function teamPlaybook(team: Team, st: State) {
  const t = st.teams[team], roles = rolesFor(team, st), byId = new Map(roles.map((r) => [r.id, r]));
  const order = [...roles].sort((a, b) => PRIO_W[b.priority] - PRIO_W[a.priority] || a.options.length - b.options.length);
  const fillers = Math.max(0, t.slots - roles.length) * FILLER;
  const contingency = Math.max(100, Math.round(t.purse * 0.05));
  const cap = t.purse - contingency - fillers;
  const minCost = order.map((r) => (r.priority === "P2" || roles.length > t.slots ? 0 : Math.min(...r.options.map((o) => o.p50), Infinity)));
  const tail = minCost.map((_, i) => minCost.slice(i + 1).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0));

  const strategies: Strategy[] = [];
  let explored = 0;
  for (const arche of ARCHETYPES) {
    let beam: { picks: Pick[]; spend: number; used: Set<number>; os: number; partial: number }[] = [{ picks: [], spend: 0, used: new Set(), os: 0, partial: 0 }];
    order.forEach((role, i) => {
      const next: typeof beam = [];
      for (const b of beam) {
        const choices: (Option | null)[] = [...role.options.filter((o) => !b.used.has(o.srNo))];
        // A P2 role, one with no option left, or any role when there are more roles than slots may go unfilled.
        if (role.priority === "P2" || !choices.length || roles.length > t.slots) choices.push(null);
        for (const o of choices) {
          const spend = b.spend + (o?.p50 ?? 0), os = b.os + (o && role.overseas ? 1 : 0);
          const n = b.picks.filter((p) => p.opt).length + (o ? 1 : 0);
          if (spend + tail[i] > cap || os > t.overseasSlots || n > t.slots) continue;
          explored++;
          next.push({ picks: [...b.picks, { roleId: role.id, opt: o }], spend, used: o ? new Set([...b.used, o.srNo]) : b.used, os, partial: b.partial + PRIO_W[role.priority] * (o?.quality ?? 0) - (o?.p50 ?? 0) / 50 + (o ? arche.bias(role, o) : 0) });
        }
      }
      beam = next.sort((a, b) => b.partial - a.partial).slice(0, BEAM);
    });
    for (const b of beam.filter((x) => arche.ok(x.picks, byId)).slice(0, 40)) {
      strategies.push({
        archetype: arche.name, spendLakh: b.spend, leftLakh: t.purse - b.spend,
        picks: b.picks.map((p) => ({ roleId: p.roleId, srNo: p.opt?.srNo ?? null, name: p.opt?.name ?? null, set: p.opt?.set ?? null, tier: p.opt?.tier ?? null, p50: p.opt?.p50 ?? 0, fit: p.opt?.fit ?? null, quality: p.opt?.quality ?? null })),
        scores: score(b.picks, byId, t.purse, b.spend),
      });
    }
  }
  // Same picks reached from two archetypes count once, under the first archetype that found them.
  const seen = new Set<string>(), unique = strategies.sort((a, b) => b.scores.overall - a.scores.overall).filter((s) => { const k = s.picks.map((p) => p.srNo ?? "-").join(","); return !seen.has(k) && !!seen.add(k); });
  const best = ARCHETYPES.map((a) => unique.find((s) => s.archetype === a.name)).filter((s): s is Strategy => !!s);

  // Set-entry matrix: for each archetype's best strategy, where its money goes set by set.
  const sets = ctx().sets;
  const entry = sets.map(({ setNo, code }) => ({ set: code, setNo, by: Object.fromEntries(best.map((s) => {
    const here = s.picks.filter((p) => p.set === code);
    const top = here.sort((a, b) => b.p50 - a.p50)[0];
    return [s.archetype, top ? { tier: top.tier, label: TIERS.find((x) => x.id === top.tier)!.label, name: top.name, roleId: top.roleId, lakh: here.reduce((a, p) => a + p.p50, 0) } : null];
  })) })).filter((r) => Object.values(r.by).some(Boolean));

  return {
    team, purseLakh: t.purse, slots: t.slots, overseasSlots: t.overseasSlots, contingencyLakh: contingency, fillerReserveLakh: fillers, spendCapLakh: cap,
    roles: roles.map(({ options, ...r }) => ({ ...r, byTier: Object.fromEntries(TIERS.map((tr) => [tr.id, options.filter((o) => o.tier === tr.id).map(({ srNo, name, set, fit, quality, p50 }) => ({ srNo, name, set, fit, quality, p50 }))])) })),
    feasible: unique.length, explored, best, leaderboard: unique.slice(0, 25), entry, windows: entryWindows(team, st),
  };
}

/** Effective buying power: purse minus what each team's other open roles are budgeted to need. */
export function rivalPower(st: State) {
  const c = ctx(), base = baselineBudgets();
  return TEAMS.map((team) => {
    const t = st.teams[team], open = (c.reqs.get(team) ?? []).filter((q) => t.filled[q.mandateId] == null);
    const protectedLakh = open.reduce((a, q) => a + (base[q.mandateId] ?? 0), 0);
    const demand: Partial<Record<Family, string>> = {};
    for (const q of open) { const f = familyOf(q), cur = demand[f]; if (!cur || q.priority < cur) demand[f] = q.priority; }
    return { team, purseLakh: t.purse, slots: t.slots, overseasSlots: t.overseasSlots, protectedLakh, flexibleLakh: t.purse - protectedLakh, demand };
  });
}
function baselineBudgets(): Record<string, number> {
  const fp = path.join(path.dirname(registryPath()), "war-room-baseline.json");
  if (!fs.existsSync(fp)) return {};
  const b = JSON.parse(fs.readFileSync(fp, "utf8")) as { mandates: Record<string, { budget: { recommended: number } | null }> };
  return Object.fromEntries(Object.entries(b.mandates).map(([k, v]) => [k, v.budget?.recommended ?? 0]));
}

export function playbook(scenario: AuctionEvent[] = [], teams: readonly Team[] = TEAMS) {
  const st = buildState(scenario);
  return {
    builtAt: new Date().toISOString(),
    events: { official: st.events.filter((e) => e.source === "official").length, scenario: st.events.filter((e) => e.source === "scenario").length },
    tiers: TIERS, weights: WEIGHTS, format: FORMAT,
    rivals: rivalPower(st),
    teams: Object.fromEntries(teams.map((t) => [t, teamPlaybook(t, st)])),
    notes: [
      "Each option is a real candidate (fit 50+, still available) at his expected price; strategies are combinations of those, not predicted sales.",
      "Quality blends role fit with the player's 3-season ability index. All scores are model estimates and have not been validated against past auctions.",
      "Beam search keeps the strongest combinations per archetype; it is not an exhaustive search of every combination.",
      "Protected money is the recommended budget of a team's other open roles; flexible funds are not a hard ceiling.",
    ],
  };
}
