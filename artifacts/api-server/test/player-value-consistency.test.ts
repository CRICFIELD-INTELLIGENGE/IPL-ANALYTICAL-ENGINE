import { isWithdrawn } from "../src/services/auction-2027/late-additions";
// Cross-page consistency: every auction surface shows one price range and one sale chance per player.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getRegistry, compactRow, dossier, registryPath } from "../src/services/auction-2027/registry";
import { marketFor, editorialFor } from "../src/services/auction-nexus/market";
import { marketOf } from "../src/services/auction-plan/plan";
import { scoutCtx } from "../src/services/scout-lab/service";
import intelJson from "../data/retention/franchise-intelligence-2027.json";
import { parseMandate, suitability } from "../src/services/auction-plan/requirement";

const reg = getRegistry()!;
const nexus = JSON.parse(fs.readFileSync(path.join(path.dirname(registryPath()), "nexus.json"), "utf8")) as { players: { id: number; sold: number; price: { p10: number; p50: number | null; p90: number } | null }[] };
const site = JSON.parse(fs.readFileSync(path.join(path.dirname(registryPath()), "..", "..", "..", "ipl-analytics", "public", "data", "auction-nexus.json"), "utf8")) as typeof nexus;

test("Nexus file, its static copy, Strategy, Scout Lab and the registry agree for every listed player", () => {
  const c = scoutCtx()!;
  const byId = new Map(nexus.players.map((p) => [p.id, p])), siteById = new Map(site.players.map((p) => [p.id, p]));
  // Lots the revised list withdrew are not simulated.
  for (const p of reg.players.filter((x) => !isWithdrawn(x.listSrNo))) {
    const m = marketFor(p), n = byId.get(p.listSrNo)!;
    assert.deepEqual(marketOf(p), m, `${p.displayName}: Strategy market`);
    assert.equal(m.sold, n.sold, `${p.displayName}: sale chance`);
    if (n.price?.p50 != null) assert.deepEqual([m.p10, m.p50, m.p90], [n.price.p10, n.price.p50, n.price.p90], `${p.displayName}: Nexus range`);
    assert.deepEqual(siteById.get(p.listSrNo)?.price, n.price, `${p.displayName}: static site copy`);
    const row = compactRow(p);
    assert.equal(row.soldLikelihood, m.sold, `${p.displayName}: registry sale chance`);
    assert.equal(row.expectedLakh, m.source === "forecast" ? m.p50 : null, `${p.displayName}: registry price`);
    assert.equal(c.price.get(p.listSrNo)!.lakh, m.p50, `${p.displayName}: Scout Lab price`);
    assert.deepEqual(dossier(p.listSrNo)!.market, m, `${p.displayName}: dossier`);
  }
});

test("editorial layer: labelled, attached only to players it names, never the price itself", () => {
  const stokes = reg.players.find((p) => p.displayName === "Ben Stokes")!;
  const e = editorialFor(stokes.displayName)!;
  assert.deepEqual([e.expectedLowLakh, e.expectedHighLakh, e.upperLakh], [1000, 1600, 2000]);
  assert.match(e.label, /unverified/);
  assert.equal(marketFor(stokes).salaryCapLakh, 1800);
  const named = new Set((JSON.parse(fs.readFileSync(path.join(path.dirname(registryPath()), "external", "market-buzz-2026-12-09", "estimates.json"), "utf8")) as { players: [string][] }).players.map((x) => x[0]));
  for (const p of reg.players) assert.equal(marketFor(p).editorial !== null, named.has(p.displayName), p.displayName);
});

test("no published price range tops the IPL auction record, and every range brackets its median", async () => {
  const { RECORD_HAMMER_LAKH } = await import("../src/services/auction-nexus/market");
  const n = JSON.parse(fs.readFileSync(path.join(path.dirname(registryPath()), "nexus.json"), "utf8")) as { players: { name: string; price: { p10: number; p50: number; p90: number } | null }[] };
  for (const p of n.players) if (p.price) {
    assert.ok(p.price.p90 <= Math.max(RECORD_HAMMER_LAKH, p.price.p50), `${p.name} p90 ${p.price.p90}`);
    assert.ok(p.price.p10 <= p.price.p50 && p.price.p50 <= p.price.p90, p.name);
  }
});

test("each team's most-bought Nexus players are fits for its Squad HQ priorities", () => {
  const n = JSON.parse(fs.readFileSync(path.join(path.dirname(registryPath()), "nexus.json"), "utf8")) as { players: { id: number; name: string; buyers: { team: string; share: number }[] }[] };
  let top = 0, fits = 0;
  for (const t of (intelJson as unknown as { teams: { team: string; mandates: never[] }[] }).teams) {
    const reqs = t.mandates.map((m) => parseMandate(m, t.team));
    const ids = new Set(reg.players.filter((p) => reqs.some((q) => (suitability(p, q)?.score ?? 0) >= 50)).map((p) => p.listSrNo));
    const buys = n.players.map((p) => ({ p, s: p.buyers.find((b) => b.team === t.team)?.share ?? 0 })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 8);
    top += buys.length; fits += buys.filter((x) => ids.has(x.p.id)).length;
  }
  assert.ok(fits / top >= 0.95, `${fits}/${top} top buys are priority fits`);
});
