import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROUTE_PLAYERS, STRATEGY_ROUTES } from "./strategy-routes";

const official = JSON.parse(readFileSync(new URL("../../../api-server/data/auction-2027/official-list.json", import.meta.url), "utf8"));
const list: { listSrNo: number; displayName: string }[] = Object.values(official).find(Array.isArray) as never;

test("every route player is the right person at that official lot", () => {
  for (const p of ROUTE_PLAYERS) assert.equal(list.find((x) => x.listSrNo === p.lot)?.displayName, p.name, `lot ${p.lot}`);
});

test("all ten franchises are covered and every route has a branch and steps", () => {
  for (const t of ["CSK", "SRH", "KKR", "MI", "RCB", "DC", "LSG", "RR", "PBKS", "GT"]) assert.ok(t in STRATEGY_ROUTES, t);
  for (const [t, routes] of Object.entries(STRATEGY_ROUTES)) {
    if (t !== "SRH") assert.ok(routes.length >= 4, `${t} has ${routes.length} routes`);
    assert.ok(routes.some((r) => r.missed?.length) || t === "SRH", `${t} needs a missed-target branch`);
    for (const r of routes) assert.ok((r.buy || r.missed?.length) && r.steps.length === 4, `${t}/${r.id}`);
  }
});
