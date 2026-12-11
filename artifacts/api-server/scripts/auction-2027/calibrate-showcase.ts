// Puts the owner's evidence on the fit scale.
// OWNER_FIT: least squares of record fit on showcase role score, over every (team role, player) pair with a solid record
//   (evidence "record", no small-sample note) and a showcase role score.
// SCOUT_FIT: the manual scouting ratings cover only players without a solid record, so they cannot be fitted to records.
//   They are equated to the showcase scale by mean and spread over the player-roles both files rate, then put through
//   OWNER_FIT. (A regression there would squeeze every rating under the credible line; equating keeps their order and spread.)
// Copy the printed a, b into showcase.ts, then rebuild navigator → ledger → playbook.
// Usage: node --import tsx scripts/auction-2027/calibrate-showcase.ts
import { ctx } from "../../src/services/auction-plan/plan";
import { suitability } from "../../src/services/auction-plan/requirement";
import { ownerEvidence, ownerRoleScore, scouting } from "../../src/services/auction-2027/showcase";

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const sd = (a: number[]) => { const u = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - u) ** 2, 0) / (a.length - 1)); };
const corr = (xs: number[], ys: number[]) => { const mx = mean(xs), my = mean(ys); let sxy = 0, sxx = 0, syy = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; syy += (ys[i] - my) ** 2; }); return { b: sxy / sxx, a: my - (sxy / sxx) * mx, r: sxy / Math.sqrt(sxx * syy) }; };

const c = ctx();
const xs: number[] = [], ys: number[] = [];
for (const reqs of c.reqs.values()) for (const q of reqs) for (const p of c.players) {
  const s = suitability(p, q, { owner: false });
  if (!s || s.evidence !== "record" || s.reasons.some((r) => r.startsWith("Small sample"))) continue;
  const own = ownerRoleScore(p.listSrNo, q, { scouting: false });
  if (own) { xs.push(own.score); ys.push(s.score); }
}
const o = corr(xs, ys);
console.log("OWNER_FIT", JSON.stringify({ n: xs.length, a: +o.a.toFixed(2), b: +o.b.toFixed(3), r: +o.r.toFixed(3) }));

const sx: number[] = [], sy: number[] = [], show = ownerEvidence();
for (const [sr, s] of scouting()) {
  if (s.hold) continue;
  for (const [role, v] of Object.entries(s.ratings)) { const y = show.get(sr)?.roles.find((r) => r.role === role)?.score; if (y != null) { sx.push(v); sy.push(y); } }
}
const k = sd(sy) / sd(sx), e = mean(sy) - k * mean(sx);
console.log("SCOUT_FIT", JSON.stringify({ n: sx.length, r: +corr(sx, sy).r.toFixed(3), a: +(o.a + o.b * e).toFixed(2), b: +(o.b * k).toFixed(3) }));
