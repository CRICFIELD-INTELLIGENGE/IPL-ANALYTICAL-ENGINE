// Role showcase (Player Discovery): every player present, file order kept, unassessed only on the watchlist, counts live.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chipCounts, rank, roleTier, type Filters, type Showcase } from "../../ipl-analytics/src/lib/showcase";

const sc = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../../ipl-analytics/public/data/auction-showcase.json"), "utf8")) as Showcase;
const base: Filters = { view: "balanced", roles: [], cohorts: [], set: "", q: "" };

test("all 282 are reachable: ranked plus watchlist", () => {
  const r = rank(sc, base);
  assert.equal(sc.players.length, 282);
  assert.equal(r.ranked.length + r.watchlist.length + r.notInView, 282);
  assert.ok(r.watchlist.every((p) => p.showcase_score == null));
  assert.ok(r.ranked.every((x) => x.p.showcase_score != null));
  for (let i = 1; i < r.ranked.length; i++) assert.ok(r.ranked[i - 1].p.display_rank! < r.ranked[i].p.display_rank!);
});

test("role filter follows the file's role order, category only narrows it", () => {
  const all = rank(sc, { ...base, roles: ["Leg-spin / wrist spin"] }).ranked;
  const file = sc.rankings.filter((x) => x.role === "Leg-spin / wrist spin" && x.view === "balanced" && x.score != null).sort((a, b) => a.rank - b.rank).map((x) => x.sr);
  assert.deepEqual(all.map((x) => x.p.auction_serial), file);
  const iu = rank(sc, { ...base, roles: ["Leg-spin / wrist spin"], cohorts: ["Indian Uncapped"] }).ranked.map((x) => x.p.auction_serial);
  assert.deepEqual(iu, file.filter((sr) => sc.players.find((p) => p.auction_serial === sr)!.cohort === "Indian Uncapped"));
});

test("multi-role takes each player once, at his best role", () => {
  const r = rank(sc, { ...base, roles: ["Opener", "Wicketkeeper-batter"] }).ranked;
  assert.equal(new Set(r.map((x) => x.p.auction_serial)).size, r.length);
});

test("chip counts react to the other filters", () => {
  const c0 = chipCounts(sc, base), c1 = chipCounts(sc, { ...base, cohorts: ["Overseas Capped"] });
  assert.equal(c0.cohorts.get("Overseas Capped"), 64);
  assert.ok((c1.roles.get("Opener") ?? 0) < (c0.roles.get("Opener") ?? 0));
  assert.equal(c1.cohorts.get("Indian Uncapped"), 196, "a category's own count ignores the category filter");
});

test("role tiers keep projected roles apart", () => {
  assert.equal(roleTier("registry primary role"), "primary");
  assert.equal(roleTier("youth projection"), "projected");
  assert.equal(roleTier("candidate all-rounder"), "secondary");
  assert.equal(roleTier("listed bowling style"), "secondary");
});
