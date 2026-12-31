// /api/league/*: leaderboards and player rows are sums of one warehouse table, so the endpoints must agree with each other.
import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import leagueRouter from "../src/routes/league";

async function withApp<T>(fn: (get: (u: string) => Promise<Response>) => Promise<T>): Promise<T> {
  const app = express(); app.use("/league", leagueRouter);
  const server = app.listen(0, "127.0.0.1"); await new Promise<void>((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try { return await fn((u) => fetch(base + u)); } finally { server.close(); }
}

test("competitions: the bundled slice is IPL only and has matches", async () => {
  await withApp(async (get) => {
    const { competitions } = await (await get("/league/competitions")).json();
    assert.equal(competitions[0].code, "ipl");
    assert.equal(competitions.length, 1); // the bundled slice is IPL only
    assert.ok(competitions.every((c: { matches: number }) => c.matches > 0));
  });
});

test("leaders: sorted, and a player's row agrees with the player endpoint (phases add up to all overs)", async () => {
  await withApp(async (get) => {
    const { leaders } = await (await get("/league/ipl/leaders?role=bat&limit=5")).json();
    assert.equal(leaders.length, 5);
    for (let i = 1; i < leaders.length; i++) assert.ok(leaders[i - 1].runs >= leaders[i].runs, "runs descending");
    const top = leaders[0];
    assert.equal(top.avg, +(top.runs / top.dismissals).toFixed(1));
    const p = await (await get(`/league/ipl/player/${top.key}`)).json();
    const sum = (phase: string) => p.batting.filter((r: { phase: string }) => r.phase === phase).reduce((a: number, r: { runs: number }) => a + r.runs, 0);
    assert.equal(sum("all"), top.runs, "leaderboard runs = sum of the player's season rows");
    assert.equal(sum("powerplay") + sum("middle") + sum("death"), top.runs, "the three phases add up to all overs");
  });
});

test("leaders: a season narrows the list; rate sorts apply a ball floor; bowling economy sorts ascending", async () => {
  await withApp(async (get) => {
    const all = await (await get("/league/ipl/leaders?role=bat&limit=1")).json();
    const { seasons } = await (await get("/league/ipl/seasons")).json();
    const one = await (await get(`/league/ipl/leaders?role=bat&limit=1&season=${encodeURIComponent(seasons[0].season_label)}`)).json();
    assert.ok(one.leaders[0].runs < all.leaders[0].runs, "one season is a strict subset of all seasons");
    const sr = await (await get("/league/ipl/leaders?role=bat&sort=sr&limit=5")).json();
    assert.ok(sr.minBalls > 0 && sr.leaders.every((l: { balls: number }) => l.balls >= sr.minBalls));
    const econ = await (await get("/league/ipl/leaders?role=bowl&sort=econ&limit=5")).json();
    for (let i = 1; i < econ.leaders.length; i++) assert.ok(econ.leaders[i - 1].econ <= econ.leaders[i].econ, "economy ascending");
  });
});

test("bad input: unknown league 404, unknown sort 400, bad player key 400", async () => {
  await withApp(async (get) => {
    assert.equal((await get("/league/nope/seasons")).status, 404);
    assert.equal((await get("/league/ipl/leaders?sort=zzz")).status, 400);
    assert.equal((await get("/league/ipl/leaders?role=bowl&sort=runs")).status, 400, "a batting sort is not valid for bowlers");
    assert.equal((await get("/league/ipl/player/abc")).status, 400);
    assert.equal((await get("/league/ipl/player/99999999")).status, 404);
  });
});

test("facts and recent: anchored at the league's newest match, and the window only ever grows", async () => {
  await withApp(async (get) => {
    const f30 = await (await get("/league/ipl/facts?days=30")).json();
    const f7 = await (await get("/league/ipl/facts?days=7")).json();
    const recent = await (await get("/league/ipl/recent?limit=3")).json();
    assert.equal(f30.through, recent.through, "both strips are counted back from the same newest match");
    assert.equal(recent.matches[0].date, recent.through);
    assert.ok(f30.topScore.runs >= f7.topScore.runs, "a wider window can only raise the top score");
    assert.ok(f30.bestFigures.wickets >= 1 && f30.bestFigures.wickets <= 10);
    assert.ok(f30.mostSixes.sixes >= 1 && f30.mostSixes.sixes <= f30.mostSixes.balls);
    for (const m of recent.matches) {
      assert.equal(m.innings.length >= 2, true, "a completed match has both innings");
      assert.ok(m.innings.every((x: { overs: string }) => parseFloat(x.overs) <= 20.5), "T20 overs");
    }
    assert.equal((await get("/league/ipl/facts?days=0")).status, 400);
    assert.equal((await get("/league/nope/recent")).status, 404);
  });
});

test("team filter: franchise figures add back up to the league figure, and recent shows only that club", async () => {
  await withApp(async (get) => {
    const league = (await (await get("/league/ipl/leaders?role=bat&season=2026&limit=1")).json()).leaders[0];
    let runs = 0, wkts = 0;
    for (const t of ["CSK", "MI", "RCB", "KKR", "SRH", "RR", "DC", "PBKS", "GT", "LSG"]) {
      const { leaders } = await (await get(`/league/ipl/leaders?role=bat&season=2026&team=${t}&limit=100`)).json();
      runs += leaders.find((l: { key: number }) => l.key === league.key)?.runs ?? 0;
    }
    assert.equal(runs, league.runs, "a player's runs across franchises equal his league total");
    const lb = (await (await get("/league/ipl/leaders?role=bowl&season=2026&limit=1")).json()).leaders[0];
    for (const t of ["CSK", "MI", "RCB", "KKR", "SRH", "RR", "DC", "PBKS", "GT", "LSG"]) {
      const { leaders } = await (await get(`/league/ipl/leaders?role=bowl&season=2026&team=${t}&limit=100`)).json();
      wkts += leaders.find((l: { key: number }) => l.key === lb.key)?.wickets ?? 0;
    }
    assert.equal(wkts, lb.wickets, "wickets add up the same way");
    const recent = await (await get("/league/ipl/recent?team=CSK&limit=4")).json();
    assert.ok(recent.matches.length > 0 && recent.matches.every((m: { team1: string; team2: string }) => /Chennai Super Kings/.test(m.team1 + m.team2)));
    assert.equal((await get("/league/ipl/leaders?team=XXX")).status, 400);
    const f = await (await get("/league/ipl/facts?season=2026&team=CSK")).json();
    assert.ok(f.topScore, "CSK has a top score in 2026");
  });
});
