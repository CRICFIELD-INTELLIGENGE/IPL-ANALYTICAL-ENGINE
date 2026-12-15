// Season Impact: actual vs fielding-adjusted NRR and league position (a scenario, not an official table).
// Three outputs are kept separate and never summed:
//   1. leakageRuns      — direct leakage: extra runs from misfields, overthrows, throws, keeper byes (rule-based per incident)
//   2. removedRuns      — recorded-ball adjustment: runs taken off the scorecard (leakage balls + runs off dropped-chance balls,
//                          each ball once, never more than the runs recorded on that ball). Only this drives adjusted NRR.
//   3. wicketImpactRuns — counterfactual wicket impact of drops: a model estimate, shown only, never in NRR.

type Stmt = { all(...params: any[]): unknown[] };
export type SqlDb = { prepare(sql: string): Stmt };

export interface OfficialRow {
  position: number; team: string; teamCode: string; played: number; wins: number; losses: number;
  noResult: number; points: number; nrr: number;
}
export interface InningsInput { matchId: string; inningsNumber: number; battingTeam: string; bowlingTeam: string; runs: number; legalBalls: number; wickets: number }
export interface MatchInput { matchId: string; winner: string | null; date?: string }
/** One fielding-error delivery. fieldingTeam conceded the runs; the batting side scored them. */
export interface ErrorBallInput { deliveryId: number; matchId: string; fieldingTeam: string; isDrop: boolean; leakageRuns: number; ballRuns: number; batterRuns: number }
export interface DropInput { matchId: string; fieldingTeam: string; runsAfter: number; ballsAfter: number }

export interface SeasonInputs {
  season: string;
  official: OfficialRow[];
  matches: MatchInput[]; // league stage only
  innings: InningsInput[];
  errorBalls: ErrorBallInput[];
  drops: DropInput[];
  catchesTaken: number; // league-stage completed catches (for the observed conversion rate)
  runsPerBall: number;  // league-stage batter runs per ball faced (replacement-batter baseline)
  quotaBalls?: number;
  onlyTeam?: string;
  excludedFalsePositives?: number; // keyword incidents dropped by likelyFalseIncident (reported only)
  /** Share of league deliveries with commentary, the only source of error records (reported only). */
  commentary?: { avgCoveragePct: number; matchesBelow90: number };    // single-franchise scenario: only this team's errors are removed (both teams' NRR still move)
}

export interface TeamImpact {
  team: string; teamCode: string; played: number; wins: number; losses: number; noResult: number; points: number;
  actualNrr: number; adjustedNrr: number; nrrChange: number;
  actualPosition: number; adjustedPosition: number;
  leakageRuns: number;          // output 1: own direct leakage
  removedAgainst: number;       // output 2: runs removed from what this team conceded (its own errors)
  removedFor: number;           // output 2: runs removed from what this team scored (opponents' errors)
  drops: number;
  wicketImpactRuns: number;     // output 3: model estimate, not in NRR
  computedNrr: number;          // NRR recomputed from ball data (check against actualNrr)
}

/** Single-team scenario only: the games behind that team's NRR change. */
export interface MatchImpact {
  matchId: string; date: string; opponent: string;
  runs: number;          // runs removed from what the team conceded in this game
  nrrGain: number;       // runs / the team's season overs bowled (final-season denominator)
  resultReversed: boolean; // adjusted totals would no longer match the recorded result (result is kept)
}

export interface SeasonImpact {
  season: string;
  matches?: MatchImpact[];
  scenario: string;
  teams: TeamImpact[];
  checks: {
    leagueMatches: number; noResults: number; matchesWithoutInnings: number;
    maxComputedNrrGap: number; positionsReproduced: boolean;
    recordedResultsContradicted: number; // results kept, but adjusted totals would reverse this many
    errorBalls: number;
    excludedFalsePositives: number;
    commentary: { avgCoveragePct: number; matchesBelow90: number } | null;
  };
  model: { observedCatchConversion: number; replacementRunsPerBall: number };
}

const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

/** Pure: NRR deltas from removed runs, added to the official NRR so the baseline stays exactly official. */
export function computeSeasonImpact(input: SeasonInputs): SeasonImpact {
  const quota = input.quotaBalls ?? 120;
  const winners = new Map(input.matches.map((m) => [m.matchId, m.winner]));
  const decided = new Set(input.matches.filter((m) => m.winner).map((m) => m.matchId));

  // Output 2, one entry per delivery: runs removed from the batting side (= from the fielding side's conceded).
  const removedByBall = new Map<number, ErrorBallInput & { removed: number }>();
  for (const b of input.errorBalls) {
    if (!decided.has(b.matchId) || removedByBall.has(b.deliveryId)) continue;
    if (input.onlyTeam && b.fieldingTeam !== input.onlyTeam) continue;
    const removed = b.isDrop ? Math.min(b.batterRuns, b.ballRuns) : Math.min(b.leakageRuns, b.ballRuns);
    removedByBall.set(b.deliveryId, { ...b, removed: Math.max(0, removed) });
  }
  const removedInMatch = new Map<string, number>(); // `${matchId}|${fieldingTeam}` -> runs
  for (const b of removedByBall.values()) {
    const k = `${b.matchId}|${b.fieldingTeam}`;
    removedInMatch.set(k, (removedInMatch.get(k) ?? 0) + b.removed);
  }

  type Acc = { rf: number; bf: number; ra: number; ba: number; rfAdj: number; raAdj: number; leak: number; remA: number; remF: number; drops: number; wi: number };
  const acc = new Map<string, Acc>();
  const get = (t: string) => acc.get(t) ?? acc.set(t, { rf: 0, bf: 0, ra: 0, ba: 0, rfAdj: 0, raAdj: 0, leak: 0, remA: 0, remF: 0, drops: 0, wi: 0 }).get(t)!;

  const inningsByMatch = new Map<string, InningsInput[]>();
  for (const inn of input.innings) {
    if (inn.inningsNumber > 2 || !decided.has(inn.matchId)) continue; // super overs and no-results are outside NRR
    (inningsByMatch.get(inn.matchId) ?? inningsByMatch.set(inn.matchId, []).get(inn.matchId)!).push(inn);
  }
  let contradicted = 0;
  const reversed = new Set<string>();
  for (const [matchId, inns] of inningsByMatch) {
    const totals = new Map<string, number>();
    for (const inn of inns) {
      // shortcut: all-out innings count the full 20 overs; reduced-overs (rain/DLS) quotas are not in the warehouse,
      // so those matches drift from the official NRR (reported as maxComputedNrrGap; the shown NRR stays official + delta).
      const balls = inn.wickets >= 10 ? quota : inn.legalBalls;
      const removed = removedInMatch.get(`${matchId}|${inn.bowlingTeam}`) ?? 0;
      const bat = get(inn.battingTeam), bowl = get(inn.bowlingTeam);
      bat.rf += inn.runs; bat.bf += balls; bat.rfAdj += inn.runs - removed; bat.remF += removed;
      bowl.ra += inn.runs; bowl.ba += balls; bowl.raAdj += inn.runs - removed; bowl.remA += removed;
      totals.set(inn.battingTeam, inn.runs - removed);
    }
    const w = winners.get(matchId);
    if (w && totals.size === 2) {
      const [[a, ra], [b, rb]] = [...totals];
      const adjWinner = ra === rb ? null : ra > rb ? a : b;
      if (adjWinner !== w) { contradicted++; reversed.add(matchId); }
    }
  }
  for (const b of removedByBall.values()) if (!b.isDrop) get(b.fieldingTeam).leak += b.removed;

  // Output 3 (model estimate): P(catch) × (runs the reprieved batter added − replacement runs in the same balls).
  const dropCount = input.drops.length;
  const conversion = input.catchesTaken + dropCount > 0 ? input.catchesTaken / (input.catchesTaken + dropCount) : 0;
  for (const d of input.drops) {
    if (!decided.has(d.matchId)) continue;
    const t = get(d.fieldingTeam);
    t.drops++;
    t.wi += conversion * (d.runsAfter - d.ballsAfter * input.runsPerBall);
  }

  const nrr = (rf: number, bf: number, ra: number, ba: number) => (bf > 0 ? rf / (bf / 6) : 0) - (ba > 0 ? ra / (ba / 6) : 0);
  const teams: TeamImpact[] = input.official.map((o) => {
    const a = acc.get(o.team) ?? get(o.team);
    const computed = nrr(a.rf, a.bf, a.ra, a.ba);
    const delta = nrr(a.rfAdj, a.bf, a.raAdj, a.ba) - computed;
    return {
      team: o.team, teamCode: o.teamCode, played: o.played, wins: o.wins, losses: o.losses, noResult: o.noResult, points: o.points,
      actualNrr: o.nrr, adjustedNrr: round(o.nrr + delta), nrrChange: round(delta),
      actualPosition: o.position, adjustedPosition: 0,
      leakageRuns: a.leak, removedAgainst: a.remA, removedFor: a.remF, drops: a.drops,
      wicketImpactRuns: round(a.wi, 1), computedNrr: round(computed),
    };
  });
  // Official tie-break order: points, then wins, then NRR (2025: LSG above KKR on wins despite lower NRR).
  const rank = (key: "actualNrr" | "adjustedNrr") => [...teams].sort((x, y) => y.points - x.points || y.wins - x.wins || y[key] - x[key]);
  rank("adjustedNrr").forEach((t, i) => { t.adjustedPosition = i + 1; });
  const positionsReproduced = rank("actualNrr").every((t, i) => t.actualPosition === i + 1);
  teams.sort((x, y) => x.actualPosition - y.actualPosition);

  let matches: MatchImpact[] | undefined;
  if (input.onlyTeam) {
    const me = acc.get(input.onlyTeam);
    const oversBowled = me && me.ba > 0 ? me.ba / 6 : 0;
    const dates = new Map(input.matches.map((m) => [m.matchId, m.date ?? ""]));
    matches = [...inningsByMatch]
      .filter(([, inns]) => inns.some((i) => i.bowlingTeam === input.onlyTeam))
      .map(([matchId, inns]) => {
        const runs = removedInMatch.get(`${matchId}|${input.onlyTeam}`) ?? 0;
        const opponent = inns.find((i) => i.bowlingTeam === input.onlyTeam)!.battingTeam;
        return { matchId, date: dates.get(matchId) ?? "", opponent, runs, nrrGain: oversBowled ? round(runs / oversBowled) : 0, resultReversed: runs > 0 && reversed.has(matchId) };
      })
      .filter((m) => m.runs > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  return {
    season: input.season,
    matches,
    scenario: `${input.onlyTeam ? `Only ${input.onlyTeam}'s` : "Every franchise's"} recorded fielding errors removed. Points and results are the real ones; only NRR changes. Not an official table.`,
    teams,
    checks: {
      leagueMatches: input.matches.length,
      noResults: input.matches.length - decided.size,
      matchesWithoutInnings: [...decided].filter((m) => !inningsByMatch.has(m)).length,
      maxComputedNrrGap: round(Math.max(0, ...teams.map((t) => Math.abs(t.computedNrr - t.actualNrr)))),
      positionsReproduced,
      recordedResultsContradicted: contradicted,
      errorBalls: removedByBall.size,
      excludedFalsePositives: input.excludedFalsePositives ?? 0,
      commentary: input.commentary ?? null,
    },
    model: { observedCatchConversion: round(conversion), replacementRunsPerBall: round(input.runsPerBall) },
  };
}

// Warehouse team names that the official points table lists under the franchise's current name.
const POINTS_TABLE_NAME: Record<string, string> = {
  "Royal Challengers Bangalore": "Royal Challengers Bengaluru",
  "Delhi Daredevils": "Delhi Capitals",
  "Kings XI Punjab": "Punjab Kings",
  "Pune Warriors": "Pune Warriors India",
  "Rising Pune Supergiants": "Rising Pune Supergiant",
};
const tableName = (name: string) => POINTS_TABLE_NAME[name] ?? name;

// Commentary phrases the warehouse keyword classifier misreads as fielding errors (audit of 40 random 2026 incidents:
// ~7 false positives). Same patterns are in scripts/build-fielding-warehouse.ts for the next rebuild.
const FALSE_DROP = /\bdropped (?:a (?:bit|touch|fraction|little) |slightly |much |even |it |that )?(?:short(?:er)?|full(?:er)?|wide(?:r)?)\b/i;
const FALSE_MISFIELD = /\bunder (?:the |his |her )?bat\b|\bthrough (?:his|the batter's) legs\b.*\b(?:digs|accessed|bat)\b/i;
const FALSE_OVERTHROW = /\boverthrows?\?\s*no\b/i;
export function likelyFalseIncident(sub: string, text: string | null): boolean {
  if (!text) return false;
  if (sub === "dropped_catch" || sub === "drop_resulting_in_six") return FALSE_DROP.test(text) && !/\b(?:catch|chance|put down|shelled|grassed)\b/i.test(text);
  if (sub === "misfield" || sub === "fumble") return FALSE_MISFIELD.test(text);
  if (sub === "overthrow") return FALSE_OVERTHROW.test(text);
  return false;
}

// The warehouse stores three IPL seasons under Cricsheet's split-year ids.
const SPLIT_SEASON: Record<string, string> = { "2008": "2007/08", "2010": "2009/10", "2020": "2020/21" };
export const warehouseSeasonIds = (year: string): string[] => [SPLIT_SEASON[year] ?? year];

/** Reads league-stage inputs for one season. playoffIds come from the stage file (the warehouse has no stage column). */
export function loadSeasonInputs(db: SqlDb, year: string, official: OfficialRow[], playoffIds: Set<string>): SeasonInputs {
  const ids = warehouseSeasonIds(year);
  const inSeason = `m.season_id IN (${ids.map(() => "?").join(",")})`;
  const league = (rows: any[]) => rows.filter((r) => !playoffIds.has(String(r.matchId)));
  const name = (n: string | null) => (n ? tableName(n) : "");

  const matches = league(db.prepare(`SELECT m.match_id AS matchId, m.date, w.name AS winner FROM matches m LEFT JOIN teams w ON w.team_id = m.winner_id WHERE ${inSeason}`).all(...ids) as any[])
    .map((r) => ({ matchId: String(r.matchId), winner: r.winner ? name(r.winner) : null, date: String(r.date ?? "").replace(/\//g, "-") }));
  const innings = league(db.prepare(`
    SELECT i.match_id AS matchId, i.innings_number AS inningsNumber, bt.name AS bat, wt.name AS bowl, i.runs, i.wickets,
      (SELECT COUNT(*) FROM deliveries d WHERE d.innings_id = i.innings_id AND d.is_wide = 0 AND d.is_noball = 0) AS legalBalls
    FROM innings i JOIN matches m ON m.match_id = i.match_id
    JOIN teams bt ON bt.team_id = i.batting_team_id JOIN teams wt ON wt.team_id = i.bowling_team_id
    WHERE ${inSeason}`).all(...ids) as any[])
    .map((r) => ({ matchId: String(r.matchId), inningsNumber: r.inningsNumber, battingTeam: name(r.bat), bowlingTeam: name(r.bowl), runs: r.runs, legalBalls: r.legalBalls, wickets: r.wickets }));
  const errorRows = league(db.prepare(`
    SELECT fe.delivery_id AS deliveryId, fe.match_id AS matchId, t.name AS team, fe.sub_classification AS sub,
      COALESCE(fe.direct_run_cost, 0) AS cost, d.total_runs AS ballRuns, d.batter_runs AS batterRuns, fe.commentary_excerpt AS text
    FROM fielding_events fe JOIN matches m ON m.match_id = fe.match_id
    JOIN deliveries d ON d.delivery_id = fe.delivery_id JOIN teams t ON t.team_id = fe.fielding_team_id
    WHERE ${inSeason} AND fe.is_error = 1`).all(...ids) as any[]);
  const kept = errorRows.filter((r) => !likelyFalseIncident(r.sub, r.text));
  const errorBalls = kept.map((r) => ({ deliveryId: r.deliveryId, matchId: String(r.matchId), fieldingTeam: name(r.team), isDrop: r.sub === "dropped_catch" || r.sub === "drop_resulting_in_six", leakageRuns: r.cost, ballRuns: r.ballRuns, batterRuns: r.batterRuns }));
  // Runs and balls the reprieved batter faced after the drop, same innings (delivery ids are ordered within an innings).
  const drops = league(db.prepare(`
    SELECT fe.match_id AS matchId, t.name AS team, fe.sub_classification AS sub, fe.commentary_excerpt AS text,
      COALESCE(SUM(d.batter_runs), 0) AS runsAfter, COALESCE(SUM(CASE WHEN d.is_wide = 0 THEN 1 ELSE 0 END), 0) AS ballsAfter
    FROM fielding_events fe JOIN matches m ON m.match_id = fe.match_id JOIN teams t ON t.team_id = fe.fielding_team_id
    LEFT JOIN deliveries d ON d.innings_id = fe.innings_id AND d.delivery_id > fe.delivery_id AND d.batter_id = fe.batter_id
    WHERE ${inSeason} AND fe.sub_classification IN ('dropped_catch', 'drop_resulting_in_six')
    GROUP BY fe.event_id`).all(...ids) as any[])
    .filter((r) => !likelyFalseIncident(r.sub, r.text))
    .map((r) => ({ matchId: String(r.matchId), fieldingTeam: name(r.team), runsAfter: r.runsAfter, ballsAfter: r.ballsAfter }));
  const catchRows = league(db.prepare(`SELECT fe.match_id AS matchId FROM fielding_events fe JOIN matches m ON m.match_id = fe.match_id
    WHERE ${inSeason} AND fe.sub_classification IN ('successful_catch', 'relay_catch')`).all(...ids) as any[]);
  const rpb = league(db.prepare(`SELECT d.match_id AS matchId, SUM(d.batter_runs) AS runs, SUM(CASE WHEN d.is_wide = 0 THEN 1 ELSE 0 END) AS balls
    FROM deliveries d JOIN matches m ON m.match_id = d.match_id WHERE ${inSeason} GROUP BY d.match_id`).all(...ids) as any[]);
  const rpbRuns = rpb.reduce((s, r) => s + r.runs, 0), rpbBalls = rpb.reduce((s, r) => s + r.balls, 0);

  const cov = league(db.prepare(`SELECT fc.match_id AS matchId, fc.coverage_pct AS pct FROM fielding_coverage fc JOIN matches m ON m.match_id = fc.match_id WHERE ${inSeason}`).all(...ids) as any[])
    .filter((r) => matches.some((x) => x.matchId === String(r.matchId)));
  const pcts = matches.map((x) => Number(cov.find((r) => String(r.matchId) === x.matchId)?.pct ?? 0)); // no row = no commentary
  const commentary = { avgCoveragePct: pcts.length ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10 : 0, matchesBelow90: pcts.filter((p) => p < 90).length };

  return { season: year, official, matches, innings, errorBalls, drops, commentary, catchesTaken: catchRows.length, runsPerBall: rpbBalls ? rpbRuns / rpbBalls : 0,
    excludedFalsePositives: errorRows.length - kept.length };
}
