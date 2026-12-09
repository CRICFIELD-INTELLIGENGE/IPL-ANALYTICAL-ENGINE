// Scout Lab 3.0: counts come from the official list, FFI never fills gaps, feasibility stays separate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { getRegistry } from "../src/services/auction-2027/registry";
import { ffiFor, feasibility, identityClass, verdict, WEIGHTS, type TeamState } from "../src/services/scout-lab/engine";
import { scoutCtx, verifiedCounts, strategy, heatmap, candidates, playerDossier, report, TEAMS } from "../src/services/scout-lab/service";
import { buildState, teamPlan } from "../src/services/auction-plan/plan";

process.env.PLATFORM_DB_PATH = ":memory:";
const c = scoutCtx()!;
const reg = getRegistry()!;
const noLots = new Map();

test("headline counts are derived from the official list and verified squads", () => {
  assert.deepEqual(verifiedCounts(c), { players: 282, sets: 39, indian: 208, overseas: 74, slots: 66, overseasSlots: 25 });
});

test("FFI is the weighted mean of present components only; no neutral filling", () => {
  let insufficient = 0;
  for (const p of reg.players) for (const [team, f] of Object.entries(c.ffi.get(p.listSrNo)!)) {
    const have = f.components.filter((x) => x.score != null);
    if (!have.some((x) => x.key !== "need")) { assert.equal(f.score, null, `${p.displayName} ${team}`); assert.equal(f.status, "insufficient"); insufficient++; continue; }
    const w = have.reduce((s, x) => s + x.weight, 0);
    assert.equal(f.score, Math.round(have.reduce((s, x) => s + x.weight * x.score!, 0) / w));
    assert.equal(f.status, have.length === 4 ? "full" : "partial");
    // Provisional form (owner's unverified audit) counts at half weight; everything else at full weight.
    const provisional = c.scores.get(p.listSrNo)!.form?.provisional === true;
    for (const x of f.components) assert.equal(x.weight, x.key === "form" && provisional ? WEIGHTS.form / 2 : WEIGHTS[x.key]);
  }
  assert.ok(insufficient > 0, "some players genuinely have no evidence");
});

test("missing form is never scored as poor form", () => {
  for (const p of reg.players) {
    const s = c.scores.get(p.listSrNo)!;
    if (!p.form && !p.external?.season1) assert.equal(s.form, null, p.displayName);
    // Without warehouse form, a score can only come from the audit and must say it is provisional.
    if (!p.form && s.form) assert.equal(s.form.provisional, true, p.displayName);
    for (const t of Object.values(c.ffi.get(p.listSrNo)!)) { const fc = t.components.find((x) => x.key === "form")!; assert.equal(fc.score, s.form?.score ?? null); }
  }
});

test("feasibility never changes the FFI", () => {
  const p = reg.players.find((x) => x.overseas && x.fit)!;
  const t = c.teams.CSK;
  const shut: TeamState = { ...t, slots: 0, overseasSlots: 0, purseLakh: 0 };
  assert.deepEqual(ffiFor(p, shut, c.scores.get(p.listSrNo)!, c.impactRef), ffiFor(p, t, c.scores.get(p.listSrNo)!, c.impactRef));
  const fe = feasibility(p, shut);
  assert.equal(fe.status, "blocked");
  assert.equal(fe.reasons.length, 3);
  assert.equal(feasibility(p, t, { status: "sold", team: "MI" }).status, "blocked");
});

test("identity classes follow the stored evidence and never upgrade an unlinked entry", () => {
  for (const p of reg.players) {
    const k = identityClass(p);
    if (p.identity.status === "unmatched") assert.equal(k, "unmatched");
    else if (p.identity.status !== "matched") assert.equal(k, "ambiguous");
    else assert.ok(k === "verified" || k === "high_confidence");
    if (k === "verified" && !p.identity.method.startsWith("reviewed:")) assert.equal(p.identity.evidence.filter((e) => e.supports === false).length, 0);
  }
});

test("verdicts are deterministic and every statement names its source", () => {
  for (const p of reg.players.slice(0, 60)) {
    const f = c.ffi.get(p.listSrNo)!.RR, fe = feasibility(p, c.teams.RR), k = identityClass(p);
    const a = verdict(p, c.teams.RR, f, fe, k), b = verdict(p, c.teams.RR, f, fe, k);
    assert.deepEqual(a, b);
    for (const s of a.statements) assert.ok(s.source.length > 0 && s.text.length > 0);
    if (f.status === "insufficient") assert.equal(a.label, "Insufficient evidence");
  }
});

test("Scout Lab mandates and Plan A/B/C are the same as Squad HQ's for every franchise", () => {
  const st = buildState();
  for (const team of TEAMS) {
    const hq = teamPlan(team, st).mandates.filter((m) => m.status === "open");
    const s = strategy(team, noLots)!;
    assert.deepEqual(s.team.mandates.map((m) => m.id), hq.map((m) => m.req.mandateId), team);
    assert.deepEqual(s.plans.map((n) => [n.mandateId, ...[n.planA, n.planB, n.planC].map((x) => x[0]?.listSrNo ?? null)]),
      hq.map((m) => [m.req.mandateId, ...[0, 1, 2].map((i) => m.plans[i]?.srNo ?? null)]), team);
    for (const n of s.plans) for (const t of [...n.planA, ...n.planB, ...n.planC]) assert.notEqual(t.feasibility, "blocked", `${team} ${t.name}`);
  }
});

test("all 282 × 10 pairs are precomputed and served", () => {
  const h = heatmap()!;
  assert.equal(h.rows.length, 282);
  for (const r of h.rows) assert.equal(r.cells.length, 10);
  const rep = report()!;
  assert.equal(rep.ffi.full + rep.ffi.partial + rep.ffi.insufficient, 2820);
  assert.equal(rep.formScored + rep.missingForm.length, 282);
});

test("candidate filters and dossier", () => {
  const all = candidates("CSK", { sort: "ffi", pageSize: 300 }, noLots)!;
  assert.equal(all.total, 282);
  const scored = all.rows.filter((r) => r.ffi.score != null).map((r) => r.ffi.score!);
  assert.deepEqual(scored, [...scored].sort((a, b) => b - a));
  assert.ok(candidates("CSK", { capped: "Uncapped", overseas: false }, noLots)!.rows.every((r) => r.cappedStatus === "Uncapped" && !r.overseas));
  const d = playerDossier(1, "CSK", noLots)!;
  assert.equal(Object.keys(d.feasibility).length, 10);
  assert.ok(d.value.model || d.value.noModelReason);
  assert.equal(playerDossier(999, "CSK", noLots), null);
});
