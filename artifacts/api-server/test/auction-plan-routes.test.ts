import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import router from "../src/routes/auction-plan";
import { ctx } from "../src/services/auction-plan/plan";

test("auction-plan routes: state, team, sets, scenario and validation", async () => {
  const app = express(); app.use(express.json()); app.use(router);
  const server = app.listen(0, "127.0.0.1"); await new Promise<void>((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const get = (u: string) => fetch(base + u);
  const post = (body: unknown) => fetch(base + "/auction-plan/scenario", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  try {
    const state = await (await get("/auction-plan/state")).json();
    assert.equal(state.teams.length, 10);
    const csk = await (await get("/auction-plan/team/csk?strategy=value-first")).json();
    assert.equal(csk.plan.team, "CSK"); assert.equal(csk.plan.strategy, "value-first"); assert.ok(csk.roadmap.length > 0);
    assert.equal((await get("/auction-plan/team/XYZ")).status, 404);
    const sets = (await (await get("/auction-plan/sets")).json()).sets;
    const one = await (await get(`/auction-plan/sets/${sets[0].code}`)).json();
    assert.ok(one.players.length > 0 && one.players.every((p: { cells: object }) => Object.keys(p.cells).length === 10));
    assert.equal((await get("/auction-plan/sets/NOPE")).status, 404);

    const p = ctx().players.find((x) => !x.overseas && x.reservePriceLakh === 30)!;
    const ok = await post({ team: "CSK", events: [{ type: "sold", srNo: p.listSrNo, team: "MI", priceLakh: 40 }] });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.simulated, true); assert.ok(body.plan && body.ripple);
    // the what-if never leaks into the official state
    assert.equal((await (await get("/auction-plan/state")).json()).players.sold ?? 0, state.players.sold ?? 0);
    assert.equal((await post({ events: [{ type: "sold", srNo: p.listSrNo, team: "MI", priceLakh: 5 }] })).status, 400); // below reserve
    assert.equal((await post({ events: [{ type: "bogus" }] })).status, 400);
    assert.equal((await post({ events: "x" })).status, 400);
    const order = (body: unknown) => fetch(base + "/auction-plan/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal((await order({ team: "CSK", setOrder: ["UAL1"] })).status, 200);
    assert.equal((await order({ team: "CSK", setOrder: ["ZZ9"] })).status, 400);
    assert.equal((await order({ team: "XX" })).status, 400);
    assert.ok((await (await get("/auction-plan/team/CSK")).json()).gates);
  } finally { await new Promise<void>((r) => server.close(() => r())); }
});
