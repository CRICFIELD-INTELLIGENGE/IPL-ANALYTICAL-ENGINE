import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CATEGORY, franchiseDnaSnapshot } from "../src/services/auction-2027/franchise-dna";
import { getRegistry } from "../src/services/auction-2027/registry";
import { teamPlans } from "../src/services/auction-plan/plan";

const snap = franchiseDnaSnapshot();
const reg = getRegistry()!;
const sr = (n: string) => reg.players.find((p) => p.displayName === n)!.listSrNo;
const cons = (n: string) => snap!.players.find((p) => p.listSrNo === sr(n))!.connections;

test("every candidate has an entry and every franchise a DNA row", () => {
  assert.ok(snap, "franchise-dna.json must be built");
  assert.equal(snap!.players.length, reg.players.length);
  assert.deepEqual(snap!.teams.map((t) => t.team).sort(), ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"]);
});

test("Deepak Chahar 2025: CSK was the last rival bidder, MI bought him for 9.25 Cr", () => {
  const c = cons("Deepak Chahar");
  assert.ok(c.some((x) => x.team === "CSK" && x.kind === "underbidder" && x.basis === "commentary" && /MI won at ₹9\.25 Cr/.test(x.detail)));
  assert.ok(c.some((x) => x.team === "MI" && x.kind === "auction-buyer" && /2025/.test(x.detail)));
  assert.ok(c.some((x) => x.team === "CSK" && x.kind === "former-ipl"));
});

test("the auction winner is never listed as a rival bidder for that lot", () => {
  const bids = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "..", "data", "auction-2027", "auction-bids.json"), "utf8")) as { auctions: { lots: { winner: string; bidders: string[]; underbidder: string | null }[] }[] };
  for (const l of bids.auctions.flatMap((a) => a.lots)) {
    if (l.bidders.length) assert.ok(l.bidders.includes(l.winner), "parsed bidders must include the buyer");
    assert.notEqual(l.underbidder, l.winner);
  }
});

test("reported trials keep their source and are never shown as records", () => {
  const t = cons("Karan Lal").filter((x) => x.kind === "trial");
  assert.ok(t.some((x) => x.team === "MI"));
  for (const x of snap!.players.flatMap((p) => p.connections).filter((x) => x.kind === "trial")) { assert.equal(x.basis, "reported"); assert.match(x.url!, /^https:\/\//); }
});

test("recruitment categories cover every open mandate exactly once", () => {
  for (const [team, plan] of Object.entries(teamPlans().byTeam)) {
    const open = plan.mandates.filter((m) => m.status === "open").map((m) => m.req.mandateId).sort();
    const t = snap!.teams.find((x) => x.team === team)!;
    assert.deepEqual(t.categories.flatMap((c) => c.mandates).sort(), open, team);
    for (const m of plan.mandates) assert.ok(m.req.gapType in CATEGORY, `${m.req.mandateId}: unmapped gap type ${m.req.gapType}`);
  }
});

test("core cover is labelled from its evidence", () => {
  for (const p of snap!.teams.flatMap((t) => t.core)) {
    assert.equal(p.cover, p.backups.length ? "backup in squad" : p.mandates.length ? "auction mandate" : "exposed", p.player);
    assert.ok(!p.backups.includes(p.player));
  }
});
