// Puts the owner's showcase role scores on the fit scale: least squares of record fit on showcase score, over every
// (team role, player) pair with a solid record (evidence "record", no small-sample note) and an owner role score.
// Copy the printed a, b into OWNER_FIT in src/services/auction-2027/showcase.ts, then rebuild navigator → ledger → playbook.
// Usage: node --import tsx scripts/auction-2027/calibrate-showcase.ts
import { ctx } from "../../src/services/auction-plan/plan";
import { suitability } from "../../src/services/auction-plan/requirement";
import { ownerRoleScore } from "../../src/services/auction-2027/showcase";

const c = ctx();
const xs: number[] = [], ys: number[] = [];
for (const reqs of c.reqs.values()) for (const q of reqs) for (const p of c.players) {
  const s = suitability(p, q, { owner: false });
  if (!s || s.evidence !== "record" || s.reasons.some((r) => r.startsWith("Small sample"))) continue;
  const own = ownerRoleScore(p.listSrNo, q);
  if (own) { xs.push(own.score); ys.push(s.score); }
}
const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
const sxy = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0), sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0), syy = ys.reduce((a, y) => a + (y - my) ** 2, 0);
const b = sxy / sxx, a = my - b * mx;
console.log(JSON.stringify({ n, a: +a.toFixed(2), b: +b.toFixed(3), r: +(sxy / Math.sqrt(sxx * syy)).toFixed(3), meanShowcase: +mx.toFixed(1), meanFit: +my.toFixed(1) }));
