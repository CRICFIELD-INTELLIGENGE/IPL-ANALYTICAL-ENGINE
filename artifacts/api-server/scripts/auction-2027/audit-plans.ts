// Plan A-D audit for all ten teams: what each plan targets, expected spend, budgets, unspent purse, late-set reliance.
// Usage: node --import tsx scripts/auction-2027/audit-plans.ts [label]   -> docs/auction-2027/plan-audit-<label>.json
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildState, presentationOf, PLAN_KEYS, TEAMS, teamPlan } from "../../src/services/auction-plan/plan";

const label = process.argv[2] ?? "now";
const st = buildState();
const cr = (l: number) => `₹${(l / 100).toFixed(2)} Cr`;
const out: unknown[] = [];
for (const t of TEAMS) for (const k of PLAN_KEYS) {
  const p = teamPlan(t, st, "balanced", null, k);
  const open = p.mandates.filter((m) => m.status === "open" && m.plans[0] && m.planned !== false);
  const leftOpen = p.mandates.filter((m) => m.status === "open" && m.planned === false).map((m) => m.req.mandateId);
  const picks = open.map((m) => { const x = m.plans[0]; const pr = presentationOf(x.srNo);
    return { role: m.req.mandateId, priority: m.req.priority, srNo: x.srNo, name: x.name, set: x.set, setNo: x.setNo, fit: x.score, p50: x.market.p50, maxBid: x.maxBidLakh, budget: m.budget?.recommended ?? null, stopAt: m.budget?.maximum ?? null, accelerated: !!pr?.accelerated, presented: pr?.accelerated ? pr.presented : 1 }; });
  const expected = picks.reduce((a, x) => a + x.p50, 0);
  const row = { team: t, plan: k, policy: p.budgetPolicy.selected.key, purse: p.purse.totalLakh, spendable: p.purse.spendableLakh, squadFill: p.purse.reservedForSquadFillLakh,
    allocated: p.purse.allocatedLakh, leftOpen, reconcile: p.reconcile, flexibility: p.purse.alternativesReserveLakh, expected, unspent: p.purse.totalLakh - expected,
    unaffordable: picks.filter((x) => x.maxBid == null || x.maxBid < x.p50).map((x) => x.name),
    lateSet: picks.filter((x) => x.accelerated).length, allCalledChance: +picks.reduce((a, x) => a * x.presented, 1).toFixed(3), picks };
  out.push(row);
  console.log(`${t} ${k} (${row.policy}) purse ${cr(row.purse)} | expected ${cr(expected)} | allocated ${cr(row.allocated)} | unspent ${cr(row.unspent)} | late-set ${row.lateSet}/${picks.length} | open ${leftOpen.join(",") || "-"} | over ceiling: ${row.unaffordable.join(", ") || "none"}`);
  console.log("   " + picks.map((x) => `${x.role} ${x.name} (${x.set}, fit ${x.fit}, p50 ${x.p50}, max ${x.maxBid ?? "-"}${x.accelerated ? `, called ${Math.round(x.presented * 100)}%` : ""})`).join(" | "));
}
const f = resolve(process.cwd(), `../../docs/auction-2027/plan-audit-${label}.json`);
writeFileSync(f, JSON.stringify(out, null, 1));
console.log("wrote", f);
