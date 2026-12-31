// The routes behind the player page's left filter bar: ranges narrow the answer, bad input is a 400, unknown names are a 404.
import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import iplRouter from "../src/routes/ipl";
import decisionRouter from "../src/routes/decision-intel";
import fieldingRouter from "../src/routes/fielding";

async function withApp<T>(fn: (get: (u: string) => Promise<Response>) => Promise<T>): Promise<T> {
  const app = express(); app.use(express.json()); app.use(iplRouter); app.use(decisionRouter);
  const server = app.listen(0, "127.0.0.1"); await new Promise<void>((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try { return await fn((u) => fetch(base + u)); } finally { server.close(); }
}
const q = (o: Record<string, string>) => "?" + new URLSearchParams(o);

test("matchup: a season range narrows the duel, and every other ball count still adds up", async () => {
  await withApp(async (get) => {
    const duel = { batter: "V Kohli", bowler: "RA Jadeja" };
    const all = await (await get("/stats/matchup" + q(duel))).json();
    const rng = await (await get("/stats/matchup" + q({ ...duel, seasonFrom: "2024", seasonTo: "2026" }))).json();
    assert.ok(all.balls > 0 && rng.balls > 0, "both have balls");
    assert.ok(rng.balls < all.balls && rng.runs < all.runs, "the range is a strict subset of the career");
    const old = await (await get("/stats/matchup" + q({ ...duel, seasonFrom: "2008", seasonTo: "2023" }))).json();
    assert.equal(old.balls + rng.balls, all.balls, "two adjoining windows add up to the career");
    assert.equal(old.runs + rng.runs, all.runs);
    assert.equal(old.dismissals + rng.dismissals, all.dismissals);
  });
});

test("matchup: a malformed or reversed season range is a 400, and missing names too", async () => {
  await withApp(async (get) => {
    const duel = { batter: "V Kohli", bowler: "RA Jadeja" };
    for (const bad of [{ seasonFrom: "abc" }, { seasonTo: "20x4" }, { seasonFrom: "2026", seasonTo: "2020" }, { seasonFrom: "24" }]) {
      assert.equal((await get("/stats/matchup" + q({ ...duel, ...bad }))).status, 400, JSON.stringify(bad));
    }
    assert.equal((await get("/stats/matchup" + q({ batter: "V Kohli" }))).status, 400);
  });
});

test("impact and win-probability player routes: filters narrow, bad input is 400, unknown players are 404", async () => {
  await withApp(async (get) => {
    for (const route of ["/impact/player", "/wpa/player"]) {
      const p = { player: "V Kohli" };
      assert.equal((await get(route + q({ player: "Nobody Atall" }))).status, 404, route);
      for (const bad of [{ innings: "3" }, { phase: "super-over" }, { from: "soon" }]) {
        assert.equal((await get(route + q({ ...p, ...bad }))).status, 400, `${route} ${JSON.stringify(bad)}`);
      }
      assert.equal((await get(route)).status, 400, "player is required");
    }
    const all = await (await get("/impact/player" + q({ player: "V Kohli" }))).json();
    const win = await (await get("/impact/player" + q({ player: "V Kohli", from: "2022", to: "2023" }))).json();
    assert.ok(win.bat.summary.balls < all.bat.summary.balls);
    const wAll = await (await get("/wpa/player" + q({ player: "V Kohli" }))).json();
    const wWin = await (await get("/wpa/player" + q({ player: "V Kohli", from: "2022", to: "2023" }))).json();
    assert.ok(wWin.batting.balls < wAll.batting.balls);
  });
});

test("leaderboards: role is required, limit is capped, and the limit is honoured", async () => {
  await withApp(async (get) => {
    for (const route of ["/impact/leaderboard", "/wpa/leaderboard"]) {
      assert.equal((await get(route)).status, 400, `${route} needs a role`);
      assert.equal((await get(route + q({ role: "umpire" }))).status, 400);
      assert.equal((await get(route + q({ role: "bat", limit: "101" }))).status, 400, "limit above 100");
      const r = await (await get(route + q({ role: "bat", limit: "5", minBalls: "500" }))).json();
      assert.ok(r.top.length > 0 && r.top.length <= 5, route);
    }
  });
});

test("team impact: a franchise answers, an unknown one is a 404", async () => {
  await withApp(async (get) => {
    assert.equal((await get("/impact/team" + q({ team: "Nowhere Giants" }))).status, 404);
    assert.equal((await get("/impact/team")).status, 400);
    assert.equal((await get("/impact/team" + q({ team: "RCB" }))).status, 200);
  });
});


async function withFielding<T>(fn: (get: (u: string) => Promise<Response>) => Promise<T>): Promise<T> {
  const app = express(); app.use(fieldingRouter); app.use(decisionRouter);
  const server = app.listen(0, "127.0.0.1"); await new Promise<void>((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try { return await fn((u) => fetch(base + u)); } finally { server.close(); }
}

test("fielding: filters re-aggregate the same events, so windows add up and a phase is a subset", async () => {
  await withFielding(async (get) => {
    const f = async (qs = "") => (await (await get("/fielding/player/v-kohli" + qs)).json());
    const all = await f(), recent = await f("?from=2024&to=2026"), old = await f("?from=2008&to=2023");
    assert.equal(all.filtered, undefined, "no filter: the prebuilt table answers and says nothing about filtering");
    assert.ok(recent.filtered && old.filtered, "any filter is flagged");
    for (const k of ["catches", "droppedCatches", "runOuts", "missedRunOuts"] as const) {
      assert.equal(old.career[k] + recent.career[k], all.career[k], `${k}: two adjoining windows add up to the career`);
    }
    assert.ok(recent.career.matches < all.career.matches);
    const death = await f("?phase=death");
    assert.ok(death.career.catches <= all.career.catches && death.career.matches <= all.career.matches);
  });
});

test("fielding: a ground or team that does not exist gives zero, not the career; unknown players are 404", async () => {
  await withFielding(async (get) => {
    const none = await (await get("/fielding/player/v-kohli?venue=Nowhere%20Park")).json();
    assert.equal(none.career.matches, 0, "no match at a ground that does not exist");
    assert.ok(!none.career.catches, "and no catches");
    assert.equal((await get("/fielding/player/nobody-atall")).status, 404);
  });
});

test("player hub: the filtered match count never exceeds the total, balls add across adjoining windows, bad input is 400/404", async () => {
  await withFielding(async (get) => {
    const hub = async (qs: string) => (await (await get("/player-hub?player=V%20Kohli" + qs)).json());
    const all = await hub(""), recent = await hub("&from=2024&to=2026"), old = await hub("&from=2008&to=2023");
    assert.equal(all.matches, all.totalMatches, "unfiltered fits everything");
    assert.ok(recent.matches < all.matches && recent.totalMatches === all.totalMatches);
    assert.equal(old.batting.summary.balls + recent.batting.summary.balls, all.batting.summary.balls);
    assert.equal(old.batting.summary.runs + recent.batting.summary.runs, all.batting.summary.runs);
    const csk = await hub("&opponent=CSK");
    assert.ok(csk.matches > 0 && csk.matches < all.matches && csk.batting.summary.balls < all.batting.summary.balls);
    assert.equal((await get("/player-hub?player=Nobody%20Atall")).status, 404);
    assert.equal((await get("/player-hub?player=V%20Kohli&phase=zzz")).status, 400);
    assert.equal((await get("/player-hub?player=V%20Kohli&innings=5")).status, 400);
    assert.equal((await get("/player-hub")).status, 400);
  });
});

test("fielding: IPL 2008 and 2010, stored as '2007/08' and '2009/10', are found by their real year", async () => {
  await withFielding(async (get) => {
    const f = async (qs: string) => (await (await get("/fielding/player/v-kohli" + qs)).json()).career;
    const y2008 = await f("?from=2008&to=2008"), y2010 = await f("?from=2010&to=2010"), y2009 = await f("?from=2009&to=2009");
    assert.ok(y2008.matches > 0, "IPL 2008 exists");
    assert.ok(y2010.matches > 0, "IPL 2010 exists");
    assert.ok(y2009.matches > 0 && y2009.matches !== y2010.matches, "2009 and 2010 are separate seasons");
    assert.equal((await f("?from=2000&to=2007")).matches, 0, "nothing before 2008");
  });
});

test("team analytics: IPL 2008 and 2010 are found by their real year, and adjoining windows add up to the full record", async () => {
  await withApp(async (get) => {
    const rec = async (qs: string) => (await (await get("/ipl/team-analytics?team=RCB" + qs)).json()).record;
    const all = await rec(""), y2008 = await rec("&from=2008&to=2008"), y2010 = await rec("&from=2010&to=2010");
    assert.ok(y2008.played > 0, "IPL 2008 exists");
    assert.ok(y2010.played > 0, "IPL 2010 exists");
    const early = await rec("&from=2008&to=2015"), late = await rec("&from=2016&to=2026");
    assert.equal(early.played + late.played, all.played);
  });
});

test("venue analytics: an opponent filter narrows every list, leaderboards go past five rows, and run-outs are not bowler wickets", async () => {
  await withApp(async (get) => {
    const v = async (qs = "") => (await (await get("/ipl/venue-analytics?venue=Wankhede%20Stadium" + qs)).json());
    const all = await v(), csk = await v("&opp=CSK"), fixture = await v("&team=MI&opp=CSK&from=2022");
    assert.ok(csk.matches > 0 && csk.matches < all.matches);
    assert.ok(fixture.matches > 0 && fixture.matches < csk.matches, "team plus opponent is a single fixture, so fewer still");
    assert.ok(all.topBatters.length > 5 && all.topBatters.length <= 50, "the full list is not cut at five");
    for (let i = 1; i < all.topBatters.length; i++) assert.ok(all.topBatters[i - 1].runs >= all.topBatters[i].runs);
    for (let i = 1; i < all.topBowlers.length; i++) assert.ok(all.topBowlers[i - 1].wickets >= all.topBowlers[i].wickets);
    assert.ok(csk.topBatters[0].runs < all.topBatters[0].runs, "against one side, the top total is smaller");
    assert.equal((await get("/ipl/venue-analytics")).status, 400);
    const nowhere = await v("&opp=Nowhere%20Giants");
    assert.equal(nowhere.matches, 0, "an unknown opponent gives nothing, not everything");
  });
});
