// Properties the impact, win-probability and venue-par models must always keep, checked on the real ball store.
import { test } from "node:test";
import assert from "node:assert/strict";
import { impactLeaderboard, playerImpact, allImpactRows } from "../src/services/decision/ball-impact-model";
import { wpaLeaderboard, playerWpa } from "../src/services/decision/win-probability-added";
import { venuePar } from "../src/services/decision/venue-par";
import { getVenueRefs } from "../src/services/decision/stats-engine";

const near = (a: number, b: number, tol = 0.25) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("impact leaderboard is sorted best to worst and respects the limit and ball minimum", () => {
  const r = impactLeaderboard("bat", {}, 500, 10);
  assert.ok(r.top.length > 0 && r.top.length <= 10);
  for (let i = 1; i < r.top.length; i++) assert.ok(r.top[i - 1].impact >= r.top[i].impact);
  assert.ok(r.top.every((x) => x.balls >= 500));
  assert.equal(r.qualified, allImpactRows("bat", {}, 500).length);
});

test("a player's impact is exactly runs vs expected plus dismissals vs expected", () => {
  for (const role of ["bat", "bowl"] as const) {
    const row = impactLeaderboard(role, {}, 300, 3).top[0];
    const hub: any = playerImpact(row.player, {});
    const s = hub[role].summary;
    // batting: a dismissal costs the batter; bowling: it earns the bowler. Either way the two parts must add up to impact.
    near(s.impact, role === "bat" ? s.rae + (s.xDar - s.realDar) : -s.rae + (s.realDar - s.xDar), 0.5);
  }
});

test("filtering never adds balls: a season range, an innings and a phase each give a subset", () => {
  const name = impactLeaderboard("bat", {}, 500, 1).top[0].player;
  const all: any = playerImpact(name, {}), narrowed = (f: object): any => playerImpact(name, f);
  const total = all.bat.summary.balls;
  for (const f of [{ from: 2022 }, { from: 2022, to: 2023 }, { innings: 1 as const }, { phase: "death" as const }]) {
    const n = narrowed(f).bat?.summary.balls ?? 0;
    assert.ok(n <= total, JSON.stringify(f));
  }
  const two = narrowed({ from: 2022, to: 2023 }).bat.summary.balls;
  assert.ok(two < total, "a two-season window is smaller than the career");
  assert.ok(narrowed({ from: 2022, to: 2023 }).bat.bySeason.every((s: any) => +s.season >= 2022 && +s.season <= 2023));
});

test("an unknown player gives null, not a crash or an empty fake", () => {
  assert.equal(playerImpact("Nobody Atall", {}), null);
  assert.equal(playerWpa("Nobody Atall", {}), null);
});

test("win probability added: leaderboard sorted, season window is a subset, match count never exceeds the impact model's", () => {
  const w = wpaLeaderboard("bat", {}, 500, 10);
  for (let i = 1; i < w.top.length; i++) assert.ok(w.top[i - 1].wpa >= w.top[i].wpa);
  const name = wpaLeaderboard("bat", { from: 2022, to: 2023 }, 200, 1).top[0].player; // someone who actually batted in the window
  const all: any = playerWpa(name, {}), win: any = playerWpa(name, { from: 2022, to: 2023 });
  assert.ok(win.batting.balls < all.batting.balls);
  assert.ok(win.batting.bySeason.every((s: any) => +s.season >= 2022 && +s.season <= 2023));
  const imp: any = playerImpact(name, {});
  assert.ok(all.batting.matches <= imp.bat.summary.matches, "WPA skips no-result and shortened matches, so it can only have fewer");
  near(all.total, (all.batting?.wpa ?? 0) + (all.bowling?.wpa ?? 0), 0.02);
});

test("venue par is plausible for every ground that has a rank, and unknown grounds give null", () => {
  assert.equal(venuePar("no-such-ground"), null);
  let ranked = 0;
  for (const v of getVenueRefs()) {
    const p = venuePar(v.key);
    if (!p || p.rank == null) continue;
    ranked++;
    assert.ok(p.rank >= 1 && p.rank <= p.of, v.key);
    assert.ok(p.latest!.par > 100 && p.latest!.par < 260, `${v.key} par ${p.latest!.par}`);
    assert.ok(p.latest!.matches > 0);
  }
  assert.ok(ranked >= 5, "several grounds are ranked");
});
