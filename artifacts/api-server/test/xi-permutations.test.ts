import { test } from "node:test";
import assert from "node:assert/strict";
import { listFranchises, officialSquad, SQUAD_SEASON } from "../src/services/decision/playing-xi";
import { xiPermutations } from "../src/services/auction-plan/xi-permutations";

const r = xiPermutations();

test("every franchise gets feasible XIs that respect IPL constraints", () => {
  assert.equal(r.teams.length, 10);
  for (const t of r.teams) {
    assert.ok(t.feasible, t.team);
    for (const s of t.scenarios.filter((x) => x.feasible)) {
      assert.equal(s.xi.length, 11, `${t.team} ${s.id}`);
      assert.ok(s.xi.filter((p) => p.overseas).length <= (s.id === "os3" ? 3 : 4), `${t.team} ${s.id} overseas`);
      assert.ok(s.xi.some((p) => p.keeper), `${t.team} ${s.id} keeper`);
    }
  }
});

test("an unavailable player is out of that XI and someone replaces him", () => {
  for (const t of r.teams) for (const s of t.scenarios.filter((x) => x.kind === "unavailable" && x.feasible)) {
    const who = s.label.replace("Without ", "");
    assert.ok(!s.xi.some((p) => p.name === who), `${t.team}: ${who} still in`);
    assert.ok(s.changes.in.length >= 1, `${t.team}: no replacement for ${who}`);
  }
});

test("retained players with squad-page ids are matched by name and overseas comes from the official room", () => {
  const ids = (short: string) => officialSquad(listFranchises(SQUAD_SEASON).find((f) => f.shortName === short)!.teamId)!;
  assert.ok(!ids("KKR").unrated.includes("Varun Chakaravarthy"));
  assert.ok(!ids("GT").unrated.includes("Sai Sudharsan"));
  const kkr = r.teams.find((t) => t.team === "KKR")!.scenarios[0].xi;
  assert.ok(kkr.find((p) => p.name === "SP Narine")?.overseas, "Narine overseas");
});
