import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMandate, eligible, suitability, playingSpecialism } from "../src/services/auction-plan/requirement";
import { getRegistry } from "../src/services/auction-2027/registry";
import { buildState, ctx, teamPlan, roadmap, setView, setsOverview, acceleratedShortlist, ripple, insights, demandCell, available, ScenarioError, TEAMS, STRATEGIES } from "../src/services/auction-plan/plan";

const m = (role: string, nationality = "IND", deployment = "Starting XI — No. 11", priority = "P0") => parseMandate({ id: "T-01", role, nationality, priority, deployment, gapType: "Starting XI hole" }, "CSK");

test("mandate text becomes a structured requirement", () => {
  const pp = m("Indian powerplay pacer");
  assert.equal(pp.discipline, "bowl"); assert.equal(pp.bowl, "pace"); assert.equal(pp.phase, "pp"); assert.equal(pp.startingXi, true);
  const death = m("Overseas death-over specialist", "OS", "Primary Impact Player");
  assert.equal(death.phase, "death"); assert.equal(death.overseas, true); assert.equal(death.startingXi, false);
  assert.equal(m("Indian first-choice leg-spinner").spin, "leg");
  assert.equal(m("Indian spin all-rounder").discipline, "ar");
  assert.equal(m("Indian spin all-rounder").bowl, "spin");
  assert.equal(m("Indian aggressive opener (WK-capable)").bat, "opener");
  assert.equal(m("Indian aggressive opener (WK-capable)").wkCapable, true);
  assert.equal(m("Indian death or all-phase pacer").phaseFlexible, true);
  assert.equal(m("Indian left-arm fast bowler").leftArm, true);
});

test("every curated mandate parses, and ineligible players are excluded rather than scored low", () => {
  const c = ctx();
  assert.equal([...c.reqs.values()].flat().length, 67);
  for (const q of [...c.reqs.values()].flat()) {
    for (const [sr] of c.suit.get(q.mandateId)!) {
      const p = c.bySr.get(sr)!;
      assert.equal(p.overseas, q.overseas, `${q.mandateId} admitted wrong nationality ${p.displayName}`);
      assert.ok(eligible(p, q));
    }
  }
  const pace = [...c.reqs.values()].flat().find((q) => q.bowl === "pace" && q.discipline === "bowl")!;
  const spinner = c.players.find((p) => /spin/i.test(p.bowlingStyle ?? "") && p.specialism === "BOWLER" && p.overseas === pace.overseas)!;
  assert.equal(suitability(spinner, pace), null);
});

test("a powerplay pacer and a death specialist rank pace bowlers differently", () => {
  const c = ctx();
  const reqs = [...c.reqs.values()].flat();
  const pp = reqs.find((q) => q.phase === "pp" && q.discipline === "bowl" && !q.overseas)!;
  const death = reqs.find((q) => q.phase === "death" && q.discipline === "bowl" && !q.overseas)!;
  const top = (id: string) => [...c.suit.get(id)!.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, 5).map(([sr]) => sr).join(",");
  assert.notEqual(top(pp.mandateId), top(death.mandateId));
});

test("official state: purses and slots match the Nexus inputs; nothing is sold without verified results", () => {
  const st = buildState();
  assert.equal(st.events.filter((e) => e.source === "scenario").length, 0);
  for (const t of TEAMS) assert.ok(st.teams[t].purse > 0);
  assert.equal(st.teams.CSK.purse, 3405);
});

test("team plan: Plan A/B/C, budgets inside the purse, max bids on the ladder and above reserve", () => {
  const st = buildState();
  for (const t of TEAMS) for (const s of STRATEGIES) {
    const p = teamPlan(t, st, s);
    const rec = p.mandates.reduce((a, x) => a + (x.budget?.recommended ?? 0), 0);
    assert.ok(rec <= p.purse.spendableLakh + 1, `${t}/${s} recommends ${rec} > spendable ${p.purse.spendableLakh}`);
    for (const x of p.mandates) {
      if (!x.budget) continue;
      const b = x.budget;
      assert.ok(b.minimum <= b.recommended && b.recommended <= b.comfortable[0] && b.comfortable[0] <= b.comfortable[1] && b.comfortable[1] <= b.maximum, `${x.req.mandateId} bands out of order ${JSON.stringify(b)}`);
      for (const c of x.plans) if (c.maxBidLakh != null) assert.ok(c.maxBidLakh >= c.reserveLakh);
      assert.ok(!x.plans.some((c) => c.rivals.some((r) => r.team === t)), "a team is not its own rival");
    }
  }
});

test("scenario sale: purse, slots and mandate update; official state is untouched; ripple reports it", () => {
  const before = buildState();
  const plan = teamPlan("DC", before);
  const target = plan.mandates.find((x) => x.plans.length && x.req.overseas)!;
  const pick = target.plans[0];
  const price = Math.max(pick.reserveLakh, 200);
  const after = buildState([{ type: "sold", srNo: pick.srNo, team: "DC", priceLakh: price }]);
  assert.equal(after.teams.DC.purse, before.teams.DC.purse - price);
  assert.equal(after.teams.DC.overseasSlots, before.teams.DC.overseasSlots - 1);
  assert.equal(after.teams.DC.filled[target.req.mandateId] ?? Object.values(after.teams.DC.filled)[0], pick.srNo);
  assert.equal(available(after, pick.srNo), false);
  assert.equal(buildState().teams.DC.purse, before.teams.DC.purse, "scenario must not leak into official state");
  const r = ripple(before, after);
  assert.ok(r.teams.some((x) => x.team === "DC" && x.purseAfter === x.purseBefore - price));
  assert.equal(demandCell(after, "CSK", pick.srNo).cell, "ineligible");
});

test("scenario validation rejects impossible events", () => {
  const c = ctx();
  const p = c.players.find((x) => x.overseas)!;
  assert.throws(() => buildState([{ type: "sold", srNo: p.listSrNo, team: "CSK", priceLakh: p.reservePriceLakh - 5 }]), ScenarioError);
  assert.throws(() => buildState([{ type: "sold", srNo: p.listSrNo, team: "CSK", priceLakh: 999999 }]), ScenarioError);
  assert.throws(() => buildState([{ type: "sold", srNo: p.listSrNo, team: "CSK", priceLakh: p.reservePriceLakh }, { type: "sold", srNo: p.listSrNo, team: "MI", priceLakh: p.reservePriceLakh }]), ScenarioError);
  assert.throws(() => buildState([{ type: "sold", srNo: 99999, team: "CSK", priceLakh: 100 }]), ScenarioError);
});

test("unpresented is never unsold; unsold players return only in accelerated rounds", () => {
  const p = ctx().players[0];
  const st = buildState([{ type: "unsold", srNo: p.listSrNo }]);
  const other = ctx().players.find((x) => x.listSrNo !== p.listSrNo && buildState().status.get(x.listSrNo) === "not_presented")!; // skips players withdrawn in the baseline
  assert.equal(st.status.get(other.listSrNo), "not_presented");
  assert.equal(available(st, p.listSrNo), false);
  const acc = buildState([{ type: "unsold", srNo: p.listSrNo }, { type: "phase", phase: "accelerated" }]);
  assert.equal(available(acc, p.listSrNo), true);
  const nominatedOther = buildState([{ type: "unsold", srNo: p.listSrNo }, { type: "phase", phase: "accelerated" }, { type: "nominated", srNos: [ctx().players[2].listSrNo] }]);
  assert.equal(available(nominatedOther, p.listSrNo), false);
});

test("sets, matrix, roadmap, accelerated shortlist and insights are computed for every franchise", () => {
  const st = buildState();
  const sets = setsOverview(st);
  assert.equal(sets.length, ctx().sets.length);
  const v = setView(sets[0].code, st)!;
  for (const r of v.players) assert.equal(Object.keys(r.cells).length, 10);
  for (const t of TEAMS) {
    const rm = roadmap(t, st);
    assert.equal(rm.length, ctx().sets.length);
    assert.ok(rm.some((s) => s.importance !== "None"), `${t} has no relevant set`);
    assert.ok(Array.isArray(acceleratedShortlist(t, st)));
    assert.ok(Array.isArray(insights(st, t)));
  }
});

test("playing specialism follows a clear T20 record, otherwise the official category", () => {
  const reg = getRegistry()!, by = (n: string) => reg.players.find((p) => p.displayName === n)!;
  assert.equal(playingSpecialism(by("Ajay Mandal")), "ALL-ROUNDER");
  assert.equal(playingSpecialism(by("Jason Smith")), "BATTER");
  const changed = reg.players.filter((p) => playingSpecialism(p) !== p.specialism).map((p) => p.displayName).sort();
  assert.deepEqual(changed, ["Ajay Mandal", "Deepak Hooda", "Jason Smith", "M Hemanth Reddy", "Nehal Wadhera", "Sanvir Singh"]);
});

test("the budget policy caps the priority budget, strategies split it, and alternatives never list unavailable players", async () => {
  const { alternatives, CLASSES } = await import("../src/services/auction-plan/alternatives");
  const st = buildState();
  for (const t of TEAMS) {
    const v = teamPlan(t, st, "value-first").purse, b = teamPlan(t, st, "balanced").purse, p = teamPlan(t, st, "premium-first").purse;
    for (const x of [v, b, p]) {
      assert.ok(x.allocatedLakh <= x.primaryCapLakh || x.primaryCapLakh === x.spendableLakh, `${t} allocation within cap`);
      assert.equal(x.alternativesReserveLakh, Math.max(0, x.spendableLakh - x.allocatedLakh));
    }
    assert.ok(v.primaryCapLakh === b.primaryCapLakh && b.primaryCapLakh === p.primaryCapLakh, `${t} one policy cap whatever the strategy`);
    assert.ok(v.allocatedLakh <= p.allocatedLakh, `${t} value-first never allocates more than premium-first`);
    const a = alternatives(t, st);
    for (const r of a.roles) {
      assert.ok(CLASSES.includes(r.classification));
      for (const pk of r.picks) assert.ok(available(st, pk.srNo), `${t} ${pk.name} is available`);
    }
  }
});

test("priority tactics follow the simulated fills", async () => {
  const { tacticsFor } = await import("../src/services/auction-plan/plan");
  const cand = (name: string, setNo: number, rivals = 0) => ({ name, set: `S${setNo}`, setNo, score: 80, rivals: Array(rivals).fill({ team: "DC", priority: "P0", mandateId: "x" }) }) as never;
  const fill = (by: [string, number, number][], filled = 0.95) => ({ filled, by: by.map(([name, setNo, share], i) => ({ id: i, name, set: `S${setNo}`, setNo, share, priceP50: 200 })) });
  assert.equal(tacticsFor([cand("A", 1), cand("B", 3)], 2, fill([["B", 3, 0.5], ["A", 1, 0.2]])).play, "be-patient");
  assert.equal(tacticsFor([cand("A", 1), cand("B", 3)], 2, fill([["A", 1, 0.5]], 0.4)).play, "hard-to-fill");
  assert.equal(tacticsFor([cand("A", 1, 4), cand("B", 2)], 2, fill([["A", 1, 0.6]])).play, "go-early");
  assert.equal(tacticsFor([cand("A", 1), cand("B", 1), cand("C", 1)], 6, fill([["A", 1, 0.3]])).play, "spread");
});

test("an all-rounder role needs a bowling record: batting evidence alone never makes a spin all-rounder fit", () => {
  const reg = getRegistry()!;
  const all = reg.players.filter((p) => !p.overseas);
  const q = { team: "SRH", overseas: false, discipline: "ar", bowl: "spin", spin: "leg", bat: "middle", phase: null } as Parameters<typeof suitability>[1];
  for (const p of all) {
    const s = suitability(p, q);
    if (!s || s.score < 50) continue;
    const balls = (p.role?.phases ?? []).reduce((a, x) => a + (x.bowling?.balls ?? 0), 0);
    const audit = (p.external?.season1 as { bowling?: { balls: number } } | null)?.bowling?.balls ?? 0;
    assert.ok(balls >= 48 || audit >= 120, `${p.displayName} scored ${s.score} for a leg-spin AR role with ${balls} balls bowled`);
  }
  const w = reg.players.find((p) => p.displayName === "Nehal Wadhera");
  if (w) assert.ok((suitability(w, q)?.score ?? 0) < 50);
});

test("specialist bowling roles take front-line bowlers; finisher roles need a finishing record", () => {
  const reg = getRegistry()!;
  const by = (n: string) => reg.players.find((p) => p.displayName === n)!;
  const role = (r: string) => parseMandate({ id: "T", role: r, nationality: "OS", priority: "P0", deployment: "", gapType: "" } as Parameters<typeof parseMandate>[0], "KKR");
  assert.equal(suitability(by("Shamar Springer"), role("Overseas specialist death-over pacer")), null);
  assert.notEqual(suitability(by("Shamar Springer"), role("Overseas multi-phase fast bowler")), null);
  const fin = role("Overseas finishing pace all-rounder");
  assert.ok(suitability(by("Tom Curran"), fin)!.score >= 50, "343 death-overs balls make Curran a finisher");
});

test("why this player: every open priority is explained, only with players on its own board", () => {
  const st = buildState();
  for (const t of TEAMS) for (const m of teamPlan(t, st).mandates) {
    if (m.status !== "open") continue;
    assert.ok(m.why?.length, `${t} ${m.req.role} has no comparison`);
    const names = new Set(m.plans.map((x) => x.name));
    const fits = m.plans.filter((x) => x.score >= 50);
    if (fits.length >= 2) {
      assert.match(m.why!.join(" "), new RegExp(`${fits[0].name} leads on fit`));
      for (const x of fits.slice(0, 3)) assert.ok(m.why!.some((w) => w.includes(x.name)));
    }
    for (const w of m.why!) for (const n of reg().players.map((p) => p.displayName)) if (w.includes(n) && n.length > 6) assert.ok(names.has(n) || [...names].some((k) => k.includes(n)), `${t}: "${n}" is not on the board`);
  }
  function reg() { return getRegistry()!; }
});

test("batters are assessed for their best batting slot only", () => {
  const reg = getRegistry()!;
  const by = (n: string) => reg.players.find((p) => p.displayName === n)!;
  const role = (r: string, os = "IND") => parseMandate({ id: "T", role: r, nationality: os, priority: "P0", deployment: "", gapType: "" } as Parameters<typeof parseMandate>[0], "LSG");
  const az = by("Mohammed Azharuddeen"); // 8 of 8 innings at No. 1-3
  assert.ok(suitability(az, role("Indian starting XI middle-order batter"))!.score < 50);
  assert.ok(suitability(az, role("Indian aggressive opener"))!.score >= 50);
  assert.equal(parseMandate({ id: "T", role: "Overseas middle-order power hitter", nationality: "OS", priority: "P0", deployment: "", gapType: "" } as Parameters<typeof parseMandate>[0], "RR").bat, "middle");
  assert.ok(suitability(by("Shimron Hetmyer"), role("Overseas middle-order power hitter", "OS"))!.score >= 50);
});

test("thin samples are held near the fit line; long records can lead", () => {
  const reg = getRegistry()!;
  const by = (n: string) => reg.players.find((p) => p.displayName === n)!;
  const q = parseMandate({ id: "T", role: "Indian death-over specialist pacer", nationality: "IND", priority: "P0", deployment: "", gapType: "" } as Parameters<typeof parseMandate>[0], "DC");
  const thin = suitability(by("Chetan Sakariya"), q)!, proven = suitability(by("Avesh Khan"), q)!; // 54 vs 405 death balls
  assert.ok(proven.score > thin.score, `${proven.score} vs ${thin.score}`);
  assert.ok(thin.reasons.some((r) => r.startsWith("Small sample")));
});

test("functional roles keep bowling-first players out of direct batting-all-rounder matches, for every franchise", async () => {
  const { functionalRole } = await import("../src/services/auction-plan/requirement");
  const reg = getRegistry()!, by = new Map(reg.players.map((p) => [p.listSrNo, p]));
  const st = buildState();
  const either = m("Indian proven finisher / pace AR");
  assert.equal(either.either, true, "finisher / pace AR is an either-or role");
  assert.equal(m("Indian spin all-rounder").either, false);
  for (const t of TEAMS) for (const md of teamPlan(t, st).mandates) {
    for (const c of md.plans) assert.ok(c.group === "direct" || c.group === "conditional", `${t} ${md.req.role}: ${c.name} is ${c.group} but on the ladder`);
    const battingAr = md.req.discipline === "ar" && (md.req.bat === "finisher" || md.req.bat === "middle");
    if (!battingAr) continue;
    for (const c of md.plans) {
      const f = functionalRole(by.get(c.srNo)!);
      assert.ok(!f || !["Bowling-first all-rounder", "Bowler with secondary batting", "Specialist bowler"].includes(f.type) || playingSpecialism(by.get(c.srNo)!) !== "ALL-ROUNDER",
        `${t} ${md.req.role}: ${c.name} (${f?.type}) must be a structural alternative, not Plan ${md.plans.indexOf(c) + 1}`);
    }
  }
});

test("Priority–Flexibility policies: feasibility, a recommendation for every franchise, one shared purse", async () => {
  const { recommendPolicy, evaluate } = await import("../src/services/auction-plan/policy");
  // Essentials that do not fit 70:30 make it infeasible; the recommendation never picks an infeasible policy.
  const tight = { purseLakh: 1000, squad: 20, minBidLakh: 30, mandates: [{ id: "a", priority: "P0" as const, floorLakh: 850, wantLakh: 900 }] };
  assert.equal(evaluate(tight, 0.7, "70:30").feasible, false);
  assert.equal(evaluate(tight, 0.9, "90:10").feasible, true);
  assert.equal(recommendPolicy(tight).recommended.key, "90:10");
  // Protected reserve: slots below 18 not covered by mandates, at the minimum bid.
  assert.equal(recommendPolicy({ purseLakh: 1000, squad: 14, minBidLakh: 30, mandates: [{ id: "a", priority: "P1", floorLakh: 30, wantLakh: 100 }] }).protectedLakh, 90);
  // Nothing fits: no feasible policy is claimed.
  assert.equal(recommendPolicy({ purseLakh: 100, squad: 24, minBidLakh: 30, mandates: [{ id: "a", priority: "P0", floorLakh: 200, wantLakh: 300 }] }).recommended.feasible, false);
  const st = buildState();
  for (const t of TEAMS) {
    const plan = teamPlan(t, st);
    assert.ok(plan.budgetPolicy.recommended.feasible, `${t} has a feasible recommended policy`);
    assert.equal(plan.purse.capShare, plan.budgetPolicy.selected.share);
    // Set budgets: every open mandate is committed once, in its Plan A set; running total never exceeds the cap twice over.
    const committed = plan.setBudgets.flatMap((s) => s.primary.map((x) => x.mandateId));
    assert.equal(new Set(committed).size, committed.length, `${t} no mandate budget counted twice`);
    const last = plan.setBudgets.at(-1);
    if (last) assert.equal(last.committedLakh, plan.setBudgets.reduce((a, s) => a + s.primary.reduce((b, x) => b + x.budgetLakh, 0), 0));
    const pol = teamPlan(t, st, "balanced", { key: "90:10" });
    assert.equal(pol.budgetPolicy.selected.key, "90:10");
    for (const m of plan.mandates) for (const c of m.plans) if (c.maxBidLakh != null) assert.ok(c.maxBidLakh <= Math.max(c.acquisitionValueLakh, c.market.p50), `${t} ${c.name}: max bid above his value to the team`);
  }
});

test("Plan A clash check: a player is Plan A for more than MAX_PLAN_A teams only when the weaker claims have no close option", async () => {
  // The clash check works on each role's first preference (resolvedPlanA); the plan targets are chosen from it (plan-optimiser.test.ts).
  const { teamPlans, MAX_PLAN_A, PLAN_A_MARGIN, resolvedPlanA, buildState, ctx, marketOf } = await import("../src/services/auction-plan/plan");
  const plans = teamPlans().byTeam, ra = resolvedPlanA(buildState());
  type M = (typeof plans)[keyof typeof plans]["mandates"][number];
  const claims = new Map<number, { team: string; m: M; a: M["plans"][number] }[]>();
  for (const [team, p] of Object.entries(plans)) for (const m of p.mandates) if (m.status === "open") {
    const sr = ra.get(m.req.mandateId), a = m.plans.find((x) => x.srNo === sr);
    if (!a) continue;
    const l = claims.get(a.srNo) ?? []; l.push({ team, m, a }); claims.set(a.srNo, l);
  }
  // The resolver keeps the MAX_PLAN_A strongest claimants and moves the rest to their next affordable credible option, so at most
  // MAX_PLAN_A claimants of a contested player may still have such an option; every other claimant must have none.
  for (const [, list] of claims) if (list.length > MAX_PLAN_A) {
    const withAlt = list.filter(({ m, a }) => {
      const curP = marketOf(ctx().bySr.get(a.srNo)!).p50;
      return m.plans.some((x) => x.srNo !== a.srNo && x.score >= 50 && x.score >= a.score - PLAN_A_MARGIN && marketOf(ctx().bySr.get(x.srNo)!).p50 <= curP * 1.5 + 50 && !list.some((o) => o.a.srNo === x.srNo));
    });
    assert.ok(withAlt.length <= MAX_PLAN_A, `${list[0]!.a.name}: ${withAlt.map((x) => x.m.req.mandateId).join(", ")} all keep him despite a close option`);
  }
  const over = [...claims.values()].filter((l) => l.length > MAX_PLAN_A).length;
  assert.ok(over <= 2, `${over} players are Plan A for more than ${MAX_PLAN_A} teams`);
});
