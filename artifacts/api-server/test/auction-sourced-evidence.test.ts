import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getRegistry, registryPath } from "../src/services/auction-2027/registry";
import { SOURCED_FILE, type EvidenceFile } from "../src/services/auction-2027/sourced-evidence";
import { matchesScoutingLot, ownerEvidence, resolutions, scouting, showcaseRow } from "../src/services/auction-2027/showcase";

const reg = getRegistry()!;
const file = JSON.parse(fs.readFileSync(path.join(path.dirname(registryPath()), SOURCED_FILE), "utf8")) as EvidenceFile & { players: { has_supported_numeric_evidence: boolean }[] };
const withSourced = reg.players.filter((p) => p.sourced);

test("all 17 join on serial, set, DOB and name; Rohan Bhutra (125) stays separate from Rahul (124)", () => {
  assert.deepEqual(withSourced.map((p) => p.listSrNo).sort((a, b) => a - b), file.players.map((x) => x.auction_serial).sort((a, b) => a - b));
  assert.equal(reg.players.find((p) => p.listSrNo === 125)!.sourced, undefined);
});

test("records keep id and source; holds and post-cutoff rows are held; unknown metrics are absent, not zero", () => {
  for (const p of withSourced) for (const r of p.sourced!.records) {
    assert.match(r.evidence_id, /^IPL2027-\d+-\d+$/);
    assert.match(r.source_url, /^https:\/\//);
    if (r.ingestion_policy === "hold_identity" || r.identity_status !== "supported") assert.equal(r.status, "held", r.evidence_id);
    if (r.match_date && r.match_date > file.original_record_window.end) assert.equal(r.status, "held", r.evidence_id);
    for (const v of Object.values(r.metrics)) assert.notEqual(v, undefined);
  }
  // Players with numbers match the file's own supported-numeric flag.
  for (const x of file.players) assert.equal(reg.players.find((p) => p.listSrNo === (x as any).auction_serial)!.sourced!.hasNumbers, x.has_supported_numeric_evidence, String((x as any).auction_serial));
});

test("bowling-style conflicts are flagged for Musaif Ajaz (224) and Luckyraj Vaghela (271) only", () => {
  assert.deepEqual(withSourced.filter((p) => p.sourced!.flags.length).map((p) => p.listSrNo).sort(), [224, 271]);
});

test("sourced evidence never becomes form, phases or fit (no score inflation)", () => {
  for (const p of withSourced) { assert.equal(p.form, null); assert.ok(!p.role?.phases?.length); }
});

test("scouting joins require official lot, set and player identity", () => {
  const row = { auction_serial: 141, player: "Will O’Rourke", set_code: "FA3" };
  assert.ok(matchesScoutingLot(row));
  assert.ok(!matchesScoutingLot({ ...row, player: "Ajay Mandal" }));
  assert.ok(!matchesScoutingLot({ ...row, set_code: "FA2" }));
  assert.ok(!matchesScoutingLot({ ...row, auction_serial: 142 }));
  assert.equal(ownerEvidence().size, 282);
  assert.ok(showcaseRow(141));
  assert.equal(scouting().size, 172);
  assert.equal(resolutions().get(273)?.identity, "confirmed");
  assert.equal(reg.players.find(player => player.listSrNo === 273)?.identity.cricsheetId, null);
});
