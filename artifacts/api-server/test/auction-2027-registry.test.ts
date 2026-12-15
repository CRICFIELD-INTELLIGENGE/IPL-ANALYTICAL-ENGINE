import { isWithdrawn } from "../src/services/auction-2027/late-additions";
// Acceptance tests for the official IPL 2027 auction registry and its consumers.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { getRegistry, queryRegistry, registryPath, type RegistryPlayer } from "../src/services/auction-2027/registry";
import { buildOfficialRoom, officialRelease, officialRoom } from "../src/services/retention/official";
import { readLedger } from "../src/services/retention/ledger";
import { TEAMS } from "../src/services/intelligence/schema";
import { normName } from "../src/services/intelligence/identity";
import * as D from "../src/services/arcade/live-auction";

process.env.PLATFORM_DB_PATH = ":memory:";
const reg = getRegistry()!;
const here = import.meta.dirname;
const official = JSON.parse(fs.readFileSync(path.join(path.dirname(registryPath()), "official-list.json"), "utf8"));

test("the registry holds the 300 serials of the revised official list in list order", () => {
  assert.ok(reg, "registry.json must be built");
  assert.equal(reg.players.length, 300);
  assert.deepEqual(reg.players.map((p) => p.listSrNo), Array.from({ length: 300 }, (_, i) => i + 1));
  const keys = new Set(reg.players.map((p) => `${normName(p.displayName)}|${p.dob}`));
  assert.equal(keys.size, 300, "no duplicate list entries");
  assert.equal(reg.source.pdfSha256, official.source.pdfSha256);
  assert.match(reg.source.pdfUrl, /^https:\/\/www\.iplt20\.com\/.*TATA_IPL_2027_Auction_List_15th_December\.pdf$/);
});

test("order, sets, names, capped status and reserve prices match an independent pdftotext extraction of the PDF", () => {
  const raw = fs.readFileSync(path.join(here, "fixtures", "auction-2027-list-raw.txt"), "utf8").split(/\r?\n/).filter((l) => /^\d+ \d+ [A-Z]+\d /.test(l));
  assert.equal(raw.length, 282);
  assert.ok(fs.readFileSync(path.join(here, "fixtures", "auction-2027-list-raw.txt"), "utf8").includes(reg.source.pdfSha256), "fixture comes from the same PDF");
  raw.forEach((line, i) => {
    const p = reg.players[i], t = line.split(" ");
    // The revised list of 15 Dec moved four lots to later sets; everything else is unchanged.
    if ([1, 2, 5, 15].includes(p.listSrNo)) assert.equal(t[0], String(p.listSrNo), line);
    else assert.deepEqual(t.slice(0, 3), [String(p.listSrNo), String(p.setNo), p.setCode], line);
    assert.equal(t.slice(3, 3 + p.displayName.split(" ").length).join(" "), p.displayName, line);
    const tail = [p.cappedStatus, String(p.reservePriceLakh), ...p.surname.split(" ")];
    assert.deepEqual(t.slice(-tail.length), tail, line);
  });
});

test("retained and traded-in players are never in the official pool", () => {
  const ledger = readLedger().entries;
  for (const team of TEAMS) {
    for (const p of buildOfficialRoom(team, officialRelease, ledger, null).players) {
      if (p.decision !== "retained" && p.decision !== "traded_in") continue;
      assert.ok(!reg.players.some((r) => (p.canonicalId && r.identity.canonicalId === p.canonicalId) || normName(r.displayName) === normName(p.name)), `${team} ${p.name} is ${p.decision} but on the auction list`);
    }
  }
  assert.ok(reg.players.every((p) => p.retentionConflict === null));
});

test("no duplicate or uncorroborated identity is accepted", () => {
  const ids = reg.players.map((p) => p.identity.cricsheetId).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length, "two list entries share a warehouse player");
  for (const p of reg.players) {
    const i = p.identity;
    if (i.status === "matched") {
      assert.ok(i.cricsheetId && i.canonicalId === `cs:${i.cricsheetId}`, p.displayName);
      if (!i.method.startsWith("reviewed")) {
        assert.ok(i.evidence.some((e) => e.supports === true), `${p.displayName} linked without corroboration`);
        assert.ok(!i.evidence.some((e) => e.supports === false), `${p.displayName} linked despite contradicting evidence`);
        const initialsOnly = i.method.startsWith("initials_surname+") ;
        if (initialsOnly) assert.ok(i.evidence.filter((e) => e.supports === true).length >= 2, `${p.displayName} initials link needs two corroborations`);
      }
    } else {
      assert.equal(i.cricsheetId, null, p.displayName);
      assert.equal(p.form, null, `${p.displayName} must show no form without a confirmed identity`);
    }
  }
});

test("recent form never includes a match after the cutoff, and windows are consistent", () => {
  for (const p of reg.players) {
    if (!p.form) continue;
    for (const m of p.form.log) assert.ok(m.date <= reg.cutoff, `${p.displayName} ${m.date} > ${reg.cutoff}`);
    const w = p.form.windows;
    for (const x of Object.values(w)) assert.ok(!x.to || x.to <= reg.cutoff);
    assert.ok(w.last5.matches <= 5 && w.last10.matches <= 10 && w.last5.matches <= w.last10.matches);
    assert.ok(w.days30.matches <= w.days90.matches && w.days90.matches <= w.season1.matches && w.season1.matches <= w.season3.matches);
    assert.equal(w.last10.matches, Math.min(10, p.form.totalMatches));
    // The log is the last 10 appearances, so its totals equal the last-10 window.
    assert.equal(p.form.log.reduce((s, m) => s + (m.batting?.runs ?? 0), 0), w.last10.batting.runs, p.displayName);
    assert.equal(p.form.log.reduce((s, m) => s + (m.bowling?.wickets ?? 0), 0), w.last10.bowling.wickets, p.displayName);
  }
});

const dbPath = process.env.CRICFIELD_SCOUT_DB_PATH ?? path.resolve(here, "..", "..", "..", "lib", "cricket-data", "global", "warehouse", "global.db");
test("every form number traces to warehouse records", { skip: !fs.existsSync(dbPath) && "global.db not present" }, () => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const key = db.prepare("SELECT player_key FROM players WHERE cricsheet_id = ?");
  const match = db.prepare("SELECT start_date FROM matches WHERE match_id = ?");
  // scout_batting_innings is built by a separate pipeline (scripts/src/scout), so it is an independent check on runs and balls.
  const bat = db.prepare("SELECT COALESCE(SUM(runs),0) runs, COALESCE(SUM(balls_faced),0) balls FROM scout_batting_innings s JOIN innings i ON i.match_id = s.match_id AND i.innings_no = s.innings_no AND i.super_over = 0 WHERE s.match_id = ? AND s.player_key = ?");
  const balls = db.prepare("SELECT COALESCE(SUM(legal_balls),0) b FROM scout_bowling_innings s JOIN innings i ON i.match_id = s.match_id AND i.innings_no = s.innings_no AND i.super_over = 0 WHERE s.match_id = ? AND s.player_key = ?");
  const appeared = db.prepare("SELECT 1 FROM match_players WHERE match_id = ? AND player_key = ?");
  // The scout tables cover six competitions; elsewhere recount straight from deliveries.
  const scoutComps = new Set((db.prepare("SELECT DISTINCT c.code FROM scout_batting_innings s JOIN competitions c USING (competition_id)").all() as { code: string }[]).map((r) => r.code));
  const rawBat = db.prepare("SELECT COALESCE(SUM(d.runs_batter),0) runs, COALESCE(SUM(d.wides = 0),0) balls FROM deliveries d JOIN innings i ON i.match_id = d.match_id AND i.innings_no = d.innings_no AND i.super_over = 0 WHERE d.match_id = ? AND d.batter = ?");
  const rawBalls = db.prepare("SELECT COALESCE(SUM(d.wides = 0 AND d.noballs = 0),0) b FROM deliveries d JOIN innings i ON i.match_id = d.match_id AND i.innings_no = d.innings_no AND i.super_over = 0 WHERE d.match_id = ? AND d.bowler = ?");
  let checked = 0;
  for (const p of reg.players.filter((x) => x.form)) {
    const k = (key.get(p.identity.cricsheetId!) as { player_key: number }).player_key;
    for (const m of p.form!.log) {
      assert.ok(appeared.get(m.matchId, k), `${p.displayName} did not play match ${m.matchId}`);
      assert.equal((match.get(m.matchId) as { start_date: string }).start_date, m.date);
      const scout = scoutComps.has(m.competition);
      const b = (scout ? bat : rawBat).get(m.matchId, k) as { runs: number; balls: number };
      if (m.batting) assert.deepEqual([m.batting.runs, m.batting.balls], [b.runs, b.balls], `${p.displayName} batting in match ${m.matchId}`);
      if (m.bowling) assert.equal(m.bowling.balls, ((scout ? balls : rawBalls).get(m.matchId, k) as { b: number }).b, `${p.displayName} bowling balls in match ${m.matchId}`);
      checked++;
    }
  }
  db.close();
  assert.ok(checked > 500, `checked ${checked} match lines`);
});

test("missing data is reported honestly, never as zero performance", () => {
  for (const p of reg.players) {
    if (p.identity.status === "unmatched" && !p.external?.form) assert.equal(p.coverage.status, "unavailable");
    // An unlinked player stays in identity review unless the owner's verified audit supplies his form.
    if ((p.identity.status === "review" || p.identity.status === "ambiguous") && !p.external?.form) assert.equal(p.coverage.status, "identity_review");
    if (p.external?.form && !p.external.unresolved) assert.equal(p.coverage.status, "current");
    if (!p.form) assert.equal(p.pressure.status, "unavailable");
    if (p.country === "India" && p.form) assert.ok(p.coverage.gaps.some((g) => /Mushtaq Ali/.test(g)), "SMAT gap is disclosed");
    if (p.coverage.status === "current") assert.ok((p.coverage.daysSinceLastMatch ?? 999) <= 365);
    if (p.pressure.status === "computed") for (const role of ["batting", "bowling"] as const) {
      const r = p.pressure[role];
      if (r.status === "qualified") assert.ok(r.pressureBalls >= reg.pressure.gate.minBalls && r.pressureMatches >= reg.pressure.gate.minMatches);
    }
  }
  const s = reg.summary as { identity: Record<string, number>; coverage: Record<string, number> };
  assert.equal(Object.values(s.identity).reduce((a, b) => a + b, 0), 300);
  assert.equal(Object.values(s.coverage).reduce((a, b) => a + b, 0), 300);
});

test("Auction hub, Retention Room, AI Analyst and Auction Room read the same official list", async () => {
  const first = queryRegistry({ pageSize: 100 })!;
  assert.equal(first.total, 296, "300 serials less four withdrawn");
  assert.deepEqual(first.rows.map((r) => r.listSrNo), reg.players.filter((p) => !isWithdrawn(p.listSrNo)).slice(0, 100).map((p) => p.listSrNo));
  const room = officialRoom(2027, "RCB")!;
  assert.equal(room.auction.registeredPool.length, 296);
  const active = reg.players.filter((p) => !isWithdrawn(p.listSrNo));
  assert.deepEqual(room.auction.registeredPool.map((p) => p.basePriceLakh), active.map((p) => p.reservePriceLakh));
  const inOrder = [...active].sort((a, b) => a.setNo - b.setNo || a.listSrNo - b.listSrNo);
  const lots = D.official2027Pool("analyst");
  assert.equal(lots.length, 296);
  lots.forEach((l, i) => {
    const p: RegistryPlayer = inOrder[i];
    assert.equal(l.name, p.displayName);
    assert.equal(l.baseCr, p.reservePriceLakh / 100);
    assert.equal(l.id, p.identity.canonicalId ?? `ipl27:${p.listSrNo}`);
    assert.equal(l.overseas, p.country !== "India");
  });
  const { executeAnalystTool } = await import("../src/routes/ai-analyst");
  const pool = (await executeAnalystTool({ name: "auction_pool", args: { team: "RCB" } })).data as { meta: { version: string }; matching: number; team: { slots: number } };
  assert.equal(pool.meta.version, reg.version);
  assert.equal(pool.matching, 296);
  assert.equal(pool.team.slots, room.summary.slots);
  const one = (await executeAnalystTool({ name: "auction_pool", args: { player: reg.players[0].displayName } })).data as { player: { listSrNo: number; reservePriceLakh: number } };
  assert.deepEqual([one.player.listSrNo, one.player.reservePriceLakh], [1, reg.players[0].reservePriceLakh], "lot 1 keeps its serial in set 40");
});

test("IPL 2027 Auction Room auctions only the official list, in list order, with simulated bidding and no RTM", () => {
  const h = D.create("Host", true, { seasonMode: "ipl-2027", visibility: "analyst" });
  assert.equal(h.rtmEnabled, false);
  const v = D.action(h.code, h.token, { type: "start" });
  const ids = v.state!.lots.map((l) => l.id);
  const expected = D.official2027Pool("analyst").map((p) => p.id);
  assert.deepEqual(ids, expected, "lots are the official pool in list order");
  assert.deepEqual(v.state!.lots.map((l) => l.baseCr), [...reg.players].filter((p) => !isWithdrawn(p.listSrNo)).sort((a, b) => a.setNo - b.setNo || a.listSrNo - b.listSrNo).map((p) => p.reservePriceLakh / 100));
  // Other modes still use the model pool, unchanged.
  const m = D.create("Host", true, { seasonMode: "mega", visibility: "analyst" });
  const mv = D.action(m.code, m.token, { type: "start" });
  assert.ok(mv.state!.lots.length !== 296 || mv.state!.lots.some((l) => l.id.startsWith("ipl27:")) === false);
  assert.equal(m.rtmEnabled, true);
});

test("the registry version is a hash of its content", () => {
  const { version, builtAt, ...body } = JSON.parse(fs.readFileSync(registryPath(), "utf8"));
  void builtAt;
  assert.equal(version, `auction27.${crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 10)}`);
});

test("role DNA and team fit are consistent and never invented for unlinked players", () => {
  const JOBS = ["Top order", "Middle order", "Finisher", "New ball", "Middle overs", "Death"];
  for (const p of reg.players) {
    if (p.identity.status !== "matched") { assert.equal(p.role ?? null, null, `${p.displayName}: no role without a link`); assert.equal(p.fit ?? null, null, `${p.displayName}: no fit without a link`); continue; }
    if (p.role) {
      const b = p.role.battingPositions;
      assert.ok(b.top + b.middle + b.finisher <= b.innings, `${p.displayName}: positions exceed innings`);
      for (const j of [...p.role.jobs.main, ...p.role.jobs.also]) assert.ok(JOBS.includes(j), j);
      assert.equal(p.role.phases.length, 3);
    }
    if (p.fit) {
      assert.deepEqual([...p.fit.teams.map((t) => t.team)].sort(), [...TEAMS].sort(), `${p.displayName}: one fit row per team`);
      for (let i = 1; i < p.fit.teams.length; i++) assert.ok(p.fit.teams[i - 1].runsPerMatch >= p.fit.teams[i].runsPerMatch, "fit sorted best first");
      for (const t of p.fit.teams) if (t.overseasBlocked) assert.equal(t.runsPerMatch, 0);
    }
  }
  const page = queryRegistry({ sort: "fit", fitTeam: "DC", job: "Death", pageSize: 100 })!;
  assert.ok(page.rows.every((r) => r.jobs?.main.includes("Death")), "job filter uses main jobs");
});

test("verified audit form fills only players without Cricsheet form, and its totals add up", async () => {
  const { getRegistry, formOf } = await import("../src/services/auction-2027/registry");
  const reg = getRegistry();
  const audit = reg.players.filter((p) => p.external?.form);
  assert.ok(audit.length >= 100, `audit players with form: ${audit.length}`);
  for (const p of audit) {
    assert.equal(p.form, null, p.displayName);
    const f = formOf(p)!;
    assert.ok(f.log.length <= 10 && f.log.every((m, i) => i === 0 || f.log[i - 1].date >= m.date), `${p.displayName} log newest first`);
    const y = f.windows.season1;
    assert.equal(y.matches, f.totalMatches);
    assert.ok(f.windows.last10.matches <= 10 && f.windows.last10.matches <= y.matches);
    if (y.batting.balls) assert.equal(y.batting.strikeRate, Math.round((10000 * y.batting.runs) / y.batting.balls) / 100);
  }
});
