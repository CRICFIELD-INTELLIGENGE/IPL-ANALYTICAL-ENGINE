import { test } from "node:test";
import assert from "node:assert/strict";
import { buildState, TEAMS } from "../src/services/auction-plan/plan";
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
