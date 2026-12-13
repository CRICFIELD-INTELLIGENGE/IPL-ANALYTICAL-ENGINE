import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { HANDBOOKS, paceCombinations, recruitmentCap, setReason } from "../src/services/auction-plan/handbook";
import { DEFAULT_CONFIG, TEAMS, rng, runOnce, type Lot } from "../src/services/auction-nexus/engine";

test("all 390 franchise-set windows have contextual, explicitly assumed guidance", () => {
  assert.equal(Object.keys(HANDBOOKS).length,10);
  for (const t of TEAMS) {
    assert.equal(HANDBOOKS[t].source,"strategic-assumption");
    assert.ok(HANDBOOKS[t].structures.length >= 2);
    for (let set=1;set<=39;set++) assert.ok(setReason(t,set).trim().length > 0);
  }
});

test("all eight actual CSK Set 4 players are evaluated for complementary phases", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(),"artifacts/api-server/data/auction-2027/registry.json"),"utf8"));
  const options=raw.players.filter((p:any)=>p.setNo===4).map((p:any)=>({id:p.listSrNo,name:p.displayName,overseas:p.overseas,price:p.reservePriceLakh,main:p.role?.jobs.main ?? [],also:p.role?.jobs.also ?? []}));
  assert.equal(options.length,8);
  const pairs=paceCombinations(options,10000,1);
  for (const p of options) assert.ok(pairs.some(x=>x.players.includes(p.id)),p.name);
  for (const names of [["Deepak Chahar","Matheesha Pathirana"],["Avesh Khan","Trent Boult"],["Tushar Deshpande","Anrich Nortje"]]) {
    assert.ok(pairs.some(p=>names.every(n=>p.names.includes(n))),names.join(" + "));
  }
  assert.equal(paceCombinations(options,1,1).length,0);
  assert.equal(paceCombinations(options,10000,0).length,0);
});

test("GT and LSG protect money on overseas depth; PBKS stops a second marquee chase", () => {
  assert.equal(recruitmentCap("GT",true,["all-rounder"],200,800),200);
  assert.equal(recruitmentCap("LSG",true,["pace"],200,800),200);
  assert.equal(recruitmentCap("PBKS",true,["pace"],200,800,[{groups:["all-rounder"],overseas:true,price:600}]),200);
  assert.equal(recruitmentCap("CSK",true,["pace"],200,800),800);
});

test("uncalled late players require a current shortlist and random auctions remain feasible", () => {
  const lots: Lot[]=Array.from({length:39},(_,i)=>({id:i+1,name:`Player ${i}`,set:`S${i+1}`,setNo:i+1,overseas:false,reserve:30,groups:[i%2 ? "pace":"batter"],prior:{median:60,sigma:0.2},fit:{}}));
  const start=TEAMS.map(team=>({team,purse:500,squad:18,overseas:4,need:{pace:1,batter:1}}));
  for (let seed=1;seed<=30;seed++) {
    const result=runOnce(lots,start,{...DEFAULT_CONFIG,regularThrough:12,nominationsPerTeam:3},rng(seed));
    assert.deepEqual(result.violations,[]);
    assert.ok(result.sales.filter(s=>s.id>=13).every(s=>["accelerated","unpresented"].includes(s.round)));
  }
});
