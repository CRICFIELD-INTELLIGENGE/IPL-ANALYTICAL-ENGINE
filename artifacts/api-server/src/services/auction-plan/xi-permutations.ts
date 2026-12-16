// Playing-XI permutations from the retained squad, before any auction purchase. Reuses the Decision OS XI optimizer
// (integer program: 11 players, ≤4 overseas, a keeper, 20 overs, pace/spin minimums) under several scenarios, then
// reads each XI for batting-order and bowling gaps. Observed IPL record only; no projection of new signings.
import { listFranchises, optimizePlayingXi, SQUAD_SEASON, type PitchType, type PlayingXiResult, type XiCandidate } from "../decision/playing-xi";
import { allInnings } from "../decision/tactical-common";
import { ctx } from "./plan";

export const SLOT_GROUPS = [
  { key: "open", label: "Openers", from: 1, to: 2, need: 2 },
  { key: "middle", label: "No. 3–5", from: 3, to: 5, need: 3 },
  { key: "finish", label: "Finishers (No. 6–7)", from: 6, to: 7, need: 1 },
] as const;
type GroupKey = (typeof SLOT_GROUPS)[number]["key"];

let slotCache: Map<number, { pos: number; inns: number }> | null = null;
/** Each batter's most-used IPL batting position over the last three seasons (min 3 innings there). */
export function usualSlots() {
  if (slotCache) return slotCache;
  const inns = allInnings();
  const since = Math.max(...inns.map((r) => r.season)) - 2;
  const count = new Map<number, Map<number, number>>();
  for (const r of inns) if (r.season >= since) for (const b of r.batters) {
    const m = count.get(b.id) ?? new Map<number, number>(); m.set(b.pos, (m.get(b.pos) ?? 0) + 1); count.set(b.id, m);
  }
  slotCache = new Map();
  for (const [id, m] of count) {
    const [pos, n] = [...m].sort((a, b) => b[1] - a[1])[0];
    if (n >= 3) slotCache.set(id, { pos, inns: [...m.values()].reduce((a, x) => a + x, 0) });
  }
  return slotCache;
}
const groupOf = (pos: number): GroupKey | "lower" => (pos <= 2 ? "open" : pos <= 5 ? "middle" : pos <= 7 ? "finish" : "lower");

export interface XiRow { name: string; overseas: boolean; keeper: boolean; role: string; usualSlot: number | null; impact: number; marginal: number | null; confidence: string }
export interface XiScenario {
  id: string; label: string; kind: "best" | "pitch" | "unavailable" | "overseas";
  feasible: boolean; objective: number; drop: number;
  xi: XiRow[]; impactPlayer: string | null; changes: { out: string[]; in: string[] };
  composition: PlayingXiResult["composition"]; gaps: string[];
}

function toRow(c: XiCandidate): XiRow {
  const s = usualSlots().get(c.playerId);
  return { name: c.name, overseas: c.overseas, keeper: c.keeper, role: c.role, usualSlot: s?.pos ?? null, impact: Math.round(c.impact.adjusted * 10) / 10, marginal: c.marginalValue == null ? null : Math.round(c.marginalValue * 10) / 10, confidence: c.confidence };
}

/** Batting order by usual slot (unknown slots go last), then the gaps against a T20 shape. */
function readGaps(r: PlayingXiResult): { xi: XiRow[]; gaps: string[] } {
  const xi = r.xi.map(toRow).sort((a, b) => (a.usualSlot ?? 99) - (b.usualSlot ?? 99) || b.impact - a.impact);
  const gaps: string[] = [];
  for (const g of SLOT_GROUPS) {
    const have = xi.filter((p) => p.usualSlot != null && groupOf(p.usualSlot) === g.key).length;
    if (have < g.need) gaps.push(`${g.label}: ${have} of ${g.need} with a record there`);
  }
  const c = r.composition;
  if (c.bowlingOptions < 6) gaps.push(`Only ${c.bowlingOptions} bowling options (no sixth bowler)`);
  if (c.pacers < 3) gaps.push(`Only ${c.pacers} pacers`);
  if (c.spinners < 2) gaps.push(`Only ${c.spinners} spinner${c.spinners === 1 ? "" : "s"}`);
  if (!c.keepers) gaps.push("No keeper");
  if (c.overseas < 4) gaps.push(`Overseas slot unused (${c.overseas} of 4)`);
  return { xi, gaps };
}

const DEFAULTS = { maxOverseas: 4, minBowlingOvers: 20, minBowlingOptions: 5, minBattingOptions: 6, lockedIds: [] as number[], excludedIds: [] as number[], overrides: [] };

export function teamPermutations(teamId: number, short: string) {
  const run = (pitch: PitchType, extra: Partial<typeof DEFAULTS> = {}) => optimizePlayingXi({ teamId, season: SQUAD_SEASON, pitch, ...DEFAULTS, ...extra });
  const best = run("balanced");
  if (!best.feasible) return { team: short, feasible: false, message: best.message, scenarios: [] as XiScenario[], mandates: [], warnings: best.warnings };
  const baseNames = new Set(best.xi.map((c) => c.name));
  const mk = (id: string, label: string, kind: XiScenario["kind"], r: PlayingXiResult): XiScenario => {
    const names = new Set(r.xi.map((c) => c.name));
    const { xi, gaps } = r.feasible ? readGaps(r) : { xi: [], gaps: [r.message ?? "No feasible XI"] };
    const ip = r.impactPlayer.bowling ?? r.impactPlayer.batting;
    return {
      id, label, kind, feasible: r.feasible, objective: Math.round(r.objective * 10) / 10, drop: Math.round((best.objective - r.objective) * 10) / 10,
      xi, impactPlayer: ip?.name ?? null,
      changes: { out: [...baseNames].filter((n) => !names.has(n)), in: [...names].filter((n) => !baseNames.has(n)) },
      composition: r.composition, gaps,
    };
  };
  const scenarios: XiScenario[] = [mk("best", "Best XI (balanced pitch)", "best", best)];
  for (const p of ["spin", "pace", "batting"] as const) scenarios.push(mk(`pitch-${p}`, `${p[0].toUpperCase()}${p.slice(1)}-friendly pitch`, "pitch", run(p)));
  scenarios.push(mk("os3", "Only 3 overseas in the XI", "overseas", run("balanced", { maxOverseas: 3 })));
  // Core = the five players whose removal costs the XI most; re-solve without each (functional or composite cover).
  const core = [...best.xi].sort((a, b) => (b.marginalValue ?? 0) - (a.marginalValue ?? 0)).slice(0, 5);
  for (const c of core) scenarios.push(mk(`without-${c.playerId}`, `Without ${c.name}`, "unavailable", run("balanced", { excludedIds: [c.playerId] })));
  const mandates = (ctx().reqs.get(short as never) ?? []).map((q) => ({ id: q.mandateId, priority: q.priority, role: q.role, overseas: q.overseas }));
  return { team: short, feasible: true, message: null, scenarios, mandates, warnings: best.warnings };
}

export function xiPermutations() {
  const teams = listFranchises(SQUAD_SEASON);
  return {
    meta: {
      builtAt: new Date().toISOString(), season: SQUAD_SEASON,
      method: "Each scenario re-runs the Playing XI optimizer (max expected runs above average, IPL constraints) on the retained squad. Usual batting slot = most-used IPL position over the last three seasons (3+ innings). Gaps compare the XI with a T20 shape: 2 openers, 3 at No. 3–5, 1 finisher, 6 bowling options, 3 pacers, 2 spinners, a keeper.",
      caveat: "Observed IPL record only. Players without an IPL record cannot be rated and are listed as warnings. Captaincy is not modelled (no evidence base). Impact values are model estimates, not validated.",
    },
    teams: teams.map((t) => teamPermutations(t.teamId, t.shortName)),
  };
}
