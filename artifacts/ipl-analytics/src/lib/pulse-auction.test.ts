import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildPulseModel } from "./pulse-auction";
import type { AuctionRecord } from "./aggregates";

test("2016 archive preserves defunct franchises and reconciles all purchases", () => {
  const records = JSON.parse(fs.readFileSync(new URL("../../public/data/player-auctions.json", import.meta.url), "utf8")) as AuctionRecord[];
  const model = buildPulseModel(2016, records, {}, {});
  for (const name of ["Gujarat Lions", "Rising Pune Supergiant"]) {
    const team = model.teams.find(t => t.code === name);
    assert.ok(team && team.purchases.length > 0, name);
    assert.ok(team.purchases.every(p => p.team === name));
  }
  assert.equal(model.teams.reduce((sum, t) => sum + t.purchases.length, 0), model.sold);
  assert.equal(model.teams.reduce((sum, t) => sum + (t.spent ?? 0), 0), model.spent);
  assert.ok(!model.teams.some(t => t.code === "GT" || t.code === "LSG"));
});

test("USD archive spending is conserved across historical franchise boards", () => {
  const records = JSON.parse(fs.readFileSync(new URL("../../public/data/player-auctions.json", import.meta.url), "utf8")) as AuctionRecord[];
  const model = buildPulseModel(2008, records, {}, {});
  assert.ok(model.teams.some(t => t.code === "Deccan Chargers"));
  assert.equal(model.teams.reduce((sum, t) => sum + (t.spentUsd ?? 0), 0), model.spentUsd);
});

test("2027 Player Pool is the official shortlist in list order, with recorded desk results overlaid", () => {
  const list = JSON.parse(fs.readFileSync(new URL("../data/auction-2027-official-list.json", import.meta.url), "utf8")) as { players: { listSrNo: number; name: string; reservePriceLakh: number }[] };
  const empty = buildPulseModel(2027, [], {}, {});
  assert.equal(empty.rows.length, 300);
  assert.equal(empty.rows.filter((r) => r.status === "withdrawn").length, 4);
  assert.deepEqual(empty.rows.map(r => r.lot), list.players.map(p => p.listSrNo));
  assert.deepEqual(empty.rows.map(r => r.base), list.players.map(p => p.reservePriceLakh));
  assert.ok(empty.rows.every(r => r.status === "shortlisted" || r.status === "withdrawn"), "nobody is shown as registered, sold or unsold without a record");
  const desk = { lots: [{ lot: 1, player: list.players[0].name, status: "sold", team: "RCB", priceLakhs: 450, recordedAt: "2026-12-16T10:00:00Z", sourceUrl: "https://www.iplt20.com/x" }], teams: [], announcements: [], retentions: [], updatedAt: null, updates: 1 };
  const withDesk = buildPulseModel(2027, [], {}, {}, desk as never);
  assert.equal(withDesk.rows.length, 300);
  assert.equal(withDesk.rows[0].status, "sold");
  assert.equal(withDesk.rows[0].price, 450);
});

test("2027 Pulse follows the canonical ledger: withdrawn is never shortlisted, upcoming counts every lot still to come", () => {
  const coverage = { franchises: [], players: [
    { srNo: 3, status: "withdrawn", team: null, priceLakh: null },
    { srNo: 2, status: "sold", team: "CSK", priceLakh: 640 },
    { srNo: 4, status: "unsold", team: null, priceLakh: null },
  ] };
  const m = buildPulseModel(2027, [], {}, {}, undefined, coverage as never);
  const at = (lot: number) => m.rows.find(r => r.lot === lot)!;
  assert.equal(at(3).status, "withdrawn");
  assert.equal(at(2).status, "sold");
  assert.equal(at(2).team, "CSK");
  assert.equal(at(4).status, "unsold");
  assert.equal(m.sold, 1);
  assert.equal(m.upcoming.length, 294, "300 serials minus four withdrawn, one sold, one unsold");
  assert.equal(m.pending, m.upcoming.length);
  assert.ok(!m.upcoming.some(r => r.lot === 3));
});
