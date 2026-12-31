import { test } from "node:test";
import assert from "node:assert/strict";
import { fitsSlot } from "../src/services/auction-plan/slot-fit";
import { buildState, ctx, TEAMS } from "../src/services/auction-plan/plan";
import { buildWarRoomState } from "../src/services/auction-plan/war-room-engine";

const pacer = { overseas: false, specialism: "BOWLER", bowlingStyle: "RIGHT ARM Fast", battingHand: "RHB" };
test("a player only fills a row of their own category", () => {
  assert.equal(fitsSlot("Overseas opener (Marsh replacement)", pacer), false);
  assert.equal(fitsSlot("Indian aggressive opener", pacer), false);
  assert.equal(fitsSlot("Attacking Indian spinner", pacer), false);
  assert.equal(fitsSlot("Indian death / dual-phase pacer", pacer), true);
  assert.equal(fitsSlot("Indian left-handed batting backup", { overseas: false, specialism: "BATTER", battingHand: "LHB" }), true);
  assert.equal(fitsSlot("Overseas spinner", { overseas: true, specialism: "BOWLER", bowlingStyle: "RIGHT ARM Off Spin" }), true);
  assert.equal(fitsSlot("Attacking wrist / mystery spin", { overseas: false, specialism: "ALL-ROUNDER", arOrientation: "bowling-first", bowlingStyle: "LEFT ARM Slow Orthodox" }), false);
  assert.equal(fitsSlot("Indian backup opening batter", { overseas: false, specialism: "ALL-ROUNDER", arOrientation: "batting-first" }), false);
});

test("every purchase is listed somewhere, and nobody unaffordable is offered", () => {
  const sr = (n: string) => ctx().players.find((p) => p.displayName === n)!.listSrNo;
  const csk: any = buildWarRoomState("CSK", buildState(["Prashant Veer", "Daksh Kamra"].map((n) => ({ type: "sold" as const, srNo: sr(n), team: "CSK" as const, priceLakh: 30 }))));
  const shown = [...csk.budget.departments.flatMap((d: any) => d.filledBy), ...csk.budget.otherSignings].map((x: any) => x.name);
  assert.ok(shown.includes("Daksh Kamra") && shown.includes("Prashant Veer"));
  const purse = buildState([]).teams.MI.purse;
  const mi: any = buildWarRoomState("MI", buildState([{ type: "sold", srNo: sr("Daksh Kamra"), team: "MI", priceLakh: purse - 15 }]));
  for (const d of mi.assuranceReport.departments) assert.equal(d.topFive.length, 0, d.departmentLabel);
});

test("live purchases never sit in a mismatched row, for any team", () => {
  const sold = ctx().players.filter((_, i) => i % 7 === 0).map((p, i) => ({ type: "sold" as const, srNo: p.listSrNo, team: TEAMS[i % TEAMS.length]!, priceLakh: p.reservePriceLakh }));
  const ok: typeof sold = [];
  for (const e of sold) { try { buildState([...ok, e]); ok.push(e); } catch { /* over a purse or slot limit */ } }
  const st = buildState(ok);
  for (const t of TEAMS) {
    const w: any = buildWarRoomState(t, st);
    for (const d of w.assuranceReport.departments) for (const f of d.filledBy) assert.ok(fitsSlot(d.departmentLabel, { ...ctx().bySr.get(f.srNo)!, arOrientation: ctx().bySr.get(f.srNo)!.tactical?.arOrientation }), `${t} ${d.departmentLabel} ${f.name}`);
  }
});
