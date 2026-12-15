// The Ground Atlas and venue pages read public/data/venues.json and fold its per-name rows into one ground by match
// count. Those averages must match the warehouse, and super-over innings must never count as second innings.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { getSqliteClient } from "@workspace/db";
import { normalizeVenueName } from "../src/services/stats-aggregator";

type Row = { venue: string; matches: number; avg1stInn: number; avg2ndInn: number; firstInnings: number; secondInnings: number };
const rows = JSON.parse(readFileSync(new URL("../../ipl-analytics/public/data/venues.json", import.meta.url), "utf8")) as Row[];

test("published venue innings averages match the warehouse for every ground", () => {
  const db: any = getSqliteClient();
  const ids = new Map<string, number[]>();
  for (const v of db.prepare("SELECT venue_id AS id, name FROM venues").all()) {
    const k = normalizeVenueName(v.name); ids.set(k, [...(ids.get(k) ?? []), v.id]);
  }
  const grounds = new Map<string, Row[]>();
  for (const r of rows) { const k = normalizeVenueName(r.venue); grounds.set(k, [...(grounds.get(k) ?? []), r]); }
  assert.equal(rows.reduce((s, r) => s + r.matches, 0), db.prepare("SELECT COUNT(*) AS n FROM matches").get().n, "every match counted once");
  for (const [ground, group] of grounds) {
    // Same pooling as venueRowWeight in the web app: each average weighted by the innings behind it.
    const w = (k: "avg1stInn" | "avg2ndInn", r: Row) => (k === "avg1stInn" ? r.firstInnings : r.secondInnings);
    const shown = (k: "avg1stInn" | "avg2ndInn") => group.reduce((s, r) => s + r[k] * w(k, r), 0) / group.reduce((s, r) => s + w(k, r), 0);
    const exact = (n: number) => db.prepare(`SELECT AVG(i.runs) AS a FROM innings i JOIN matches mm ON mm.match_id = i.match_id
      WHERE i.innings_number = ? AND mm.venue_id IN (${ids.get(ground)!.join(",")})`).get(n).a as number;
    assert.ok(Math.abs(shown("avg1stInn") - exact(1)) < 0.6, `${ground} first innings`);
    assert.ok(Math.abs(shown("avg2ndInn") - exact(2)) < 0.6, `${ground} second innings ${shown("avg2ndInn").toFixed(1)} vs ${exact(2).toFixed(1)}`);
  }
});
