import { test } from "node:test";
import assert from "node:assert/strict";
import { buildState, ctx, TEAMS } from "../src/services/auction-plan/plan";
import { expectedXi } from "../src/services/auction-plan/expected-xi";

test("every team gets a legal expected XI with its captain kept", () => {
  const st = buildState([]);
  for (const t of TEAMS) {
    const x = expectedXi(t, st)!;
    assert.equal(x.xi.length, 11, `${t} ${x.message}`);
    assert.ok(x.xi.filter((p) => p.overseas).length <= 4, t);
  }
  assert.ok(expectedXi("CSK", st)!.xi.some((p) => /Gaikwad/.test(p.name)));
});

test("signings without an IPL record are rated on other T20 cricket and can be picked", () => {
  const sr = ctx().players.find((p) => p.displayName === "Nathan Smith")!.listSrNo;
  const x = expectedXi("CSK", buildState([{ type: "sold", srNo: sr, team: "CSK", priceLakh: 500 }]))!;
  assert.ok(!x.unrated.includes("Nathan Smith"));
});
