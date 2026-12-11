// Multi-role recruitment pathways judged on the strength of the whole side, not on how many options each role keeps.
// For a player who suits two or more of a team's open roles: one pathway per role he could fill, plus one without him.
// Each role gets a short ladder (him first where he is placed, then the best partners). Every outcome (which rung each
// role actually lands, or none) is scored by the existing best-XII optimiser on retained + bought + landed players and
// weighted by each buy's chance of completing. Option counts are kept as a flexibility measure only.
// Pure: the caller supplies the squad, the candidates and the completion chances, so tests can drive it directly.
import { bestSide, type SquadCandidate } from "../intelligence/squad-optimizer";

export interface Rung { srNo: number; name: string; score: number; priceLakh: number; chance: number }
export interface RoleIn { mandateId: string; role: string; ladder: Rung[] } // ladder = every credible option, best first
export interface Pathway {
  key: string; label: string; placedAt: string | null;
  /** Expected best-XII strength (runs above replacement per match) or, for "fit", expected fit points per role. */
  expected: number; gain: number; completion: number; expectedCostLakh: number;
  /** Credible alternatives left for the roles he does not fill: flexibility, not quality. */
  flexibility: number;
  likely: { mandateId: string; srNo: number | null; name: string | null }[];
  gapsClosed: string[]; gapsLeft: string[];
}
export interface PathwayResult { method: "xi" | "fit"; note: string; base: number; pathways: Pathway[]; best: Pathway; reason: string }

export const LADDER = 2; // rungs per role after him: bounded search
/** Differences smaller than this are ties (runs a match for XII strength, points for fit): completion decides. */
export const TIE = { xi: 0.05, fit: 0.5 };
const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * @param squad retained + already bought, as optimiser candidates
 * @param cand optimiser candidate for an auction player, or null when he has no IPL-level rating
 */
export function evaluatePathways(flex: { srNo: number; name: string }, roles: RoleIn[], squad: SquadCandidate[], cand: (sr: number) => SquadCandidate | null): PathwayResult {
  const self = roles.flatMap((r) => r.ladder).find((x) => x.srNo === flex.srNo)!;
  // Ladders per pathway: distinct players across roles, so nobody fills two roles in one outcome.
  const build = (placeAt: string | null) => {
    const used = new Set<number>([flex.srNo]);
    return roles.map((r) => {
      const rest = r.ladder.filter((x) => !used.has(x.srNo)).slice(0, LADDER);
      rest.forEach((x) => used.add(x.srNo));
      const rungs = r.mandateId === placeAt ? [self, ...rest] : rest;
      return { r, rungs, spare: r.mandateId === placeAt ? 0 : r.ladder.filter((x) => x.srNo !== flex.srNo).length };
    });
  };
  const options = [...roles.map((r) => ({ key: `at:${r.mandateId}`, label: `${flex.name} as ${r.role}`, placedAt: r.mandateId })),
    { key: "without", label: `Without ${flex.name}`, placedAt: null as string | null }];
  const all = new Set(options.flatMap((o) => build(o.placedAt).flatMap((x) => x.rungs.map((y) => y.srNo))));
  const unrated = [...all].filter((sr) => !cand(sr));
  const method: PathwayResult["method"] = unrated.length ? "fit" : "xi";
  const baseSide = method === "xi" ? bestSide(squad) : null;
  const base = baseSide?.strength ?? 0;

  const pathways: Pathway[] = options.map((o) => {
    const lad = build(o.placedAt);
    // Outcome per role: rung i lands (chance_i x misses before it) or none.
    const per = lad.map(({ rungs }) => {
      const outs: { x: Rung | null; p: number }[] = []; let miss = 1;
      for (const x of rungs) { outs.push({ x, p: miss * x.chance }); miss *= 1 - x.chance; }
      outs.push({ x: null, p: miss });
      return outs;
    });
    let expected = 0, cost = 0, bestP = -1, likely: (Rung | null)[] = [], likelyGaps: string[] = baseSide?.gaps ?? [];
    const walk = (i: number, pick: (Rung | null)[], p: number) => {
      if (p < 1e-6) return;
      if (i === per.length) {
        const got = pick.filter((x): x is Rung => !!x);
        let v: number, gaps: string[] = [];
        if (method === "xi") { const side = bestSide([...squad, ...got.map((x) => cand(x.srNo)!)]); v = side.strength; gaps = side.gaps; }
        else v = got.reduce((a, x) => a + x.score, 0) / roles.length;
        expected += p * v; cost += p * got.reduce((a, x) => a + x.priceLakh, 0);
        if (p > bestP) { bestP = p; likely = pick; likelyGaps = gaps; }
        return;
      }
      for (const o2 of per[i]) walk(i + 1, [...pick, o2.x], p * o2.p);
    };
    walk(0, [], 1);
    const completion = per.reduce((a, outs) => a * (1 - outs[outs.length - 1].p), 1);
    return { key: o.key, label: o.label, placedAt: o.placedAt, expected: r2(expected), gain: r2(expected - base), completion: r2(completion), expectedCostLakh: Math.round(cost),
      flexibility: lad.reduce((a, x) => a + x.spare, 0),
      likely: lad.map(({ r }, i) => ({ mandateId: r.mandateId, srNo: likely[i]?.srNo ?? null, name: likely[i]?.name ?? null })),
      gapsClosed: baseSide ? baseSide.gaps.filter((g) => !likelyGaps.includes(g)) : [], gapsLeft: baseSide ? likelyGaps : [] };
  });
  // Strongest expected side first; then likelier to complete; then cheaper. Flexibility never decides.
  const tie = TIE[method];
  pathways.sort((a, b) => (Math.abs(b.expected - a.expected) >= tie ? b.expected - a.expected : 0) || b.completion - a.completion || a.expectedCostLakh - b.expectedCostLakh);
  const best = pathways[0], next = pathways[1];
  const unit = method === "xi" ? "runs a match" : "fit points";
  const reason = `${best.label}: expected ${method === "xi" ? "XII strength" : "fit"} ${best.expected} (${best.gain >= 0 ? "+" : ""}${best.gain} on the current squad), completes ${Math.round(best.completion * 100)}% of the time, about ₹${(best.expectedCostLakh / 100).toFixed(2)} Cr.`
    + (next ? ` Next best: ${next.label}, ${r2(best.expected - next.expected)} ${unit} behind${next.completion > best.completion ? ` but likelier to complete (${Math.round(next.completion * 100)}%)` : ""}.` : "")
    + (best.gapsClosed.length ? ` Closes: ${best.gapsClosed.join("; ")}.` : "");
  const note = method === "xi"
    ? "Whole-side strength from the best-XII optimiser (batting slots, phase bowling, keeper, overseas cap) on retained + bought + likely buys, weighted by completion chances. Retained players keep their usual batting slot group: re-slotting them is not modelled."
    : `${unrated.length} player(s) in these pathways have no IPL-level rating, so the side cannot be scored; compared on fit points instead (approximation).`;
  return { method, note, base: r2(base), pathways, best, reason };
}
