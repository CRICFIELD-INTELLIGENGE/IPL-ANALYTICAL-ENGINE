// Nomination-order scenarios: rerun the Nexus Monte Carlo with a different set sequence or with chosen
// players called first/last in their set, and compare with the official order. Same seed for both, so
// differences come from the order rather than from different random draws.
import fs from "node:fs";
import path from "node:path";
import { registryPath } from "../auction-2027/registry";
import { buildInputs, readObserved, simulate } from "../auction-nexus/build";
import { DEFAULT_CONFIG, type Config } from "../auction-nexus/engine";
import { ScenarioError, buildState, ctx, teamPlan, validation, type Team } from "./plan";
import { calibrate, purseCap } from "../auction-nexus/market";

export interface OrderInput { team: Team; setOrder?: string[]; early?: number[]; late?: number[]; runs?: number }
type Sim = ReturnType<typeof simulate>;

export const DEFAULT_RUNS = 250;
const BASELINES = { official: {}, noise: { seed: 2028 } } as const; // the two runs every request compares against
type Lite = { players: Pick<Sim["players"][number], "id" | "price">[]; teams: Record<string, { spend: Sim["teams"][string]["spend"] }> };
const lite = (s: Sim): Lite => ({ players: s.players.map((p) => ({ id: p.id, price: p.price })), teams: Object.fromEntries(Object.entries(s.teams).map(([t, v]) => [t, { spend: v.spend }])) });
const baselinePath = () => path.join(path.dirname(registryPath()), "order-baseline.json");

let inputs: { key: string; v: ReturnType<typeof buildInputs>; observed: ReturnType<typeof readObserved> } | null = null;
const sims = new Map<string, Lite>();
let preloaded: string | null = null;
function run(cfg: Partial<Config>, runs: number): Lite {
  const key = ctx().version;
  if (!inputs || inputs.key !== key) { inputs = { key, v: buildInputs(), observed: readObserved() }; sims.clear(); preloaded = null; }
  // Baselines precomputed at build time (scripts/auction-nexus/build.ts), so a request runs one simulation, not three.
  if (preloaded !== key && fs.existsSync(baselinePath())) {
    preloaded = key;
    const f = JSON.parse(fs.readFileSync(baselinePath(), "utf8")) as { key: string; runs: number; official: Lite; noise: Lite };
    if (f.key === key) { sims.set(JSON.stringify([f.runs, BASELINES.official]), f.official); sims.set(JSON.stringify([f.runs, BASELINES.noise]), f.noise); }
  }
  const k = JSON.stringify([runs, cfg]);
  let s = sims.get(k);
  if (!s) {
    s = lite(simulate(inputs.v.lots, inputs.v.teams, { ...DEFAULT_CONFIG, runs, seed: 2027, ...cfg }, inputs.observed));
    if (sims.size > 40) sims.delete(sims.keys().next().value!);
    sims.set(k, s);
  }
  return s;
}

const widen = (p50: number, lo: number | null, hi: number | null, reserve: number) => {
  const cap = purseCap((inputs?.v.teams ?? []).map((t) => ({ purseLakh: t.purse, slots: DEFAULT_CONFIG.maxSquad - t.squad })));
  const c = calibrate(p50, lo, hi, reserve, validation().widen, cap);
  return { low: c.p10, high: c.p90 };
};

export function orderScenario(input: OrderInput) {
  const c = ctx();
  const runs = Math.min(600, Math.max(DEFAULT_RUNS, input.runs ?? DEFAULT_RUNS));
  const codeToNo = new Map(c.sets.map((s) => [s.code, s.setNo]));
  const setOrder = input.setOrder?.map((code) => { const n = codeToNo.get(code.toUpperCase()); if (n == null) throw new ScenarioError(`Unknown set ${code}`); return n; });
  for (const sr of [...(input.early ?? []), ...(input.late ?? [])]) if (!c.bySr.has(sr)) throw new ScenarioError(`Unknown player ${sr}`);
  if ((input.early ?? []).some((sr) => input.late?.includes(sr))) throw new ScenarioError("A player cannot be both early and late");
  if (!setOrder?.length && !input.early?.length && !input.late?.length) throw new ScenarioError("Change the order first");

  const base = run(BASELINES.official, runs);
  const scen = run({ setOrder, early: input.early, late: input.late }, runs);
  const noiseRun = run(BASELINES.noise, runs); // same order, other seed: how much prices move by chance alone
  const at = (s: Lite, sr: number) => s.players.find((p) => p.id === sr);
  /** "up"/"down" only when the order moves the typical price by more than twice its run-to-run noise. */
  const shiftOf = (sr: number): "up" | "down" | null => {
    const b = at(base, sr)?.price, a = at(scen, sr)?.price, n = at(noiseRun, sr)?.price;
    if (!b || !a || !n) return null;
    const noise = Math.max(Math.abs(b.p50 - n.p50), 0.5 * Math.abs(b.p90 - n.p90), 5);
    const d = a.p50 - b.p50;
    return Math.abs(d) > 2 * noise ? (d > 0 ? "up" : "down") : null;
  };
  // Only what passed the 2026 replay is returned: calibrated price ranges and team spend ranges.
  // Sale chances and likely buyers failed it, so they stay internal.
  const view = (s: Lite, sr: number) => {
    const p = at(s, sr), reserve = c.bySr.get(sr)?.reservePriceLakh ?? 30;
    return p?.price ? widen(p.price.p50, p.price.p10, p.price.p90, reserve) : null;
  };

  // The franchise's own targets: Plan A and B for every open role.
  const plan = teamPlan(input.team, buildState());
  const targets = plan.mandates.filter((m) => m.status === "open").flatMap((m) => m.plans.slice(0, 2).map((p, i) => ({ srNo: p.srNo, name: p.name, set: p.set, role: m.req.role, plan: i === 0 ? "Plan A" : "Plan B" })));
  const seen = new Set<number>();
  const mine = targets.filter((t) => (seen.has(t.srNo) ? false : (seen.add(t.srNo), true))).map((t) => {
    return { ...t, official: view(base, t.srNo), scenario: view(scen, t.srNo), shift: shiftOf(t.srNo), moved: input.early?.includes(t.srNo) ? "early" : input.late?.includes(t.srNo) ? "late" : null };
  });
  // Biggest movers across the market: change in sale chance, then in typical price.
  const movers = c.players.map((p) => {
    const b = at(base, p.listSrNo), a = at(scen, p.listSrNo);
    return { srNo: p.listSrNo, name: p.displayName, set: p.setCode, official: view(base, p.listSrNo)!, scenario: view(scen, p.listSrNo)!, direction: shiftOf(p.listSrNo), size: b?.price && a?.price ? Math.abs(a.price.p50 - b.price.p50) : 0 };
  }).filter((m) => m.direction).sort((x, y) => y.size - x.size).slice(0, 10).map(({ size, ...m }) => m);
  const spend = (s: Lite) => s.teams[input.team].spend;
  return {
    simulated: true as const, runs,
    change: { setOrder: input.setOrder ?? null, early: input.early ?? [], late: input.late ?? [] },
    team: { team: input.team, spendOfficial: spend(base), spendScenario: spend(scen) },
    targets: mine, movers,
  };
}

/** Build step: store the official-order and noise baselines next to nexus.json. */
export function writeOrderBaseline() {
  const official = run(BASELINES.official, DEFAULT_RUNS), noise = run(BASELINES.noise, DEFAULT_RUNS);
  fs.writeFileSync(baselinePath(), JSON.stringify({ key: ctx().version, runs: DEFAULT_RUNS, official, noise }));
}
