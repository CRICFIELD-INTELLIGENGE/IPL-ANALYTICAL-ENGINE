// Ground par scores: the expected first-innings total at each ground in each season.
//
// Raw ground averages swing on a handful of matches, so they are shrunk towards the season average, and the season
// average towards the all-time average (nested shrinkage, global -> season -> ground):
//     mean_level = w * raw_mean + (1 - w) * mean_parent,   w = n / (n + k),   k = var_within / var_between
// Method after Himanish Ganjoo, "T20 Metrics: A Primer" (hganjoo.github.io/t20basics). Ours is fitted on IPL
// first innings only, so figures differ from his multi-league ones.

import { queryAll } from "./db";
import { getVenueRefs } from "./stats-engine";

export interface ParSeason { season: number; matches: number; raw: number; par: number; leaguePar: number }
export interface VenuePar { venue: string; seasons: ParSeason[]; latest: ParSeason | null; matches: number; rank: number | null; of: number }

interface Row { season: number; venue: string; total: number }
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const variance = (a: number[]) => { const m = mean(a); return a.length > 1 ? a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1) : 0; };
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Shrink each bucket's mean towards its parent's. k comes from the data, not from a hand-set constant. */
function shrink(buckets: Map<string, number[]>, parentMean: number, parentScores: number[]): Map<string, number> {
  const means = [...buckets.values()].map(mean);
  const within = Math.max(variance(parentScores), 1);
  const between = Math.max(variance(means), 1); // floor: with one bucket or equal means the prior would otherwise dominate completely
  const k = within / between;
  const out = new Map<string, number>();
  buckets.forEach((xs, key) => { const w = xs.length / (xs.length + k); out.set(key, w * mean(xs) + (1 - w) * parentMean); });
  return out;
}

let cache: Map<string, VenuePar> | null = null;

function build(): Map<string, VenuePar> {
  const refs = getVenueRefs();
  const venueOfId = new Map<number, string>();
  refs.forEach((v) => v.venueIds.forEach((id) => venueOfId.set(id, v.key)));
  const rows: Row[] = [];
  for (const r of queryAll<{ s: string; v: number; t: number }>(`
    SELECT m.season_id s, m.venue_id v, SUM(d.total_runs) t
    FROM deliveries d JOIN innings i ON i.innings_id = d.innings_id JOIN matches m ON m.match_id = d.match_id
    WHERE i.innings_number = 1 GROUP BY d.innings_id`)) {
    const season = Number(String(r.s).slice(0, 4)), venue = venueOfId.get(r.v);
    if (Number.isFinite(season) && venue) rows.push({ season, venue, total: r.t });
  }
  const out = new Map<string, VenuePar>();
  if (!rows.length) return out;

  const all = rows.map((r) => r.total), globalMean = mean(all);
  const bySeason = new Map<string, number[]>();
  rows.forEach((r) => (bySeason.get(String(r.season)) ?? bySeason.set(String(r.season), []).get(String(r.season))!).push(r.total));
  const seasonPar = shrink(bySeason, globalMean, all);

  // Ground level, inside each season, shrunk towards that season's shrunk mean.
  const groundPar = new Map<string, number>(), groundRaw = new Map<string, number[]>();
  bySeason.forEach((scores, s) => {
    const inSeason = new Map<string, number[]>();
    rows.filter((r) => String(r.season) === s).forEach((r) => (inSeason.get(r.venue) ?? inSeason.set(r.venue, []).get(r.venue)!).push(r.total));
    const par = shrink(inSeason, seasonPar.get(s)!, scores);
    par.forEach((p, v) => groundPar.set(`${v}|${s}`, p));
    inSeason.forEach((xs, v) => groundRaw.set(`${v}|${s}`, xs));
  });

  const venues = new Set(rows.map((r) => r.venue));
  const latestSeason = Math.max(...rows.map((r) => r.season));
  venues.forEach((venue) => {
    const seasons: ParSeason[] = [...bySeason.keys()].map(Number).sort((a, b) => a - b)
      .filter((s) => groundRaw.has(`${venue}|${s}`))
      .map((s) => { const xs = groundRaw.get(`${venue}|${s}`)!; return { season: s, matches: xs.length, raw: r1(mean(xs)), par: r1(groundPar.get(`${venue}|${s}`)!), leaguePar: r1(seasonPar.get(String(s))!) }; });
    out.set(venue, { venue, seasons, latest: seasons.at(-1) ?? null, matches: seasons.reduce((n, s) => n + s.matches, 0), rank: null, of: 0 });
  });
  // Rank grounds by their most recent par, among grounds played in the last three seasons.
  const live = [...out.values()].filter((v) => v.latest && v.latest.season >= latestSeason - 2).sort((a, b) => b.latest!.par - a.latest!.par);
  live.forEach((v, i) => { v.rank = i + 1; v.of = live.length; });
  return out;
}

export function venuePar(venueKey: string): VenuePar | null {
  cache ??= build();
  return cache.get(venueKey) ?? null;
}

/** Par at a ground in one season, falling back to the season average when the ground has no match that season. */
export function venueSeasonPar(venueId: number, season: number): number | null {
  cache ??= build();
  const key = getVenueRefs().find((v) => v.venueIds.includes(venueId))?.key;
  const row = key ? cache.get(key)?.seasons.find((s) => s.season === season) : undefined;
  return row ? row.par : null;
}
