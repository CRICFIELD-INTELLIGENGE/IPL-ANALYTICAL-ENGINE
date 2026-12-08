// Tactical Playbook — dynamic batting deployment.
//
// How every side that has picked a batter used him (IPL franchises, T20I team, domestic and overseas leagues), and
// how he fared in each batting slot and entry situation. Reads scout_batting_innings from the global warehouse,
// which production keeps (it drops only raw deliveries), so this works on the live site.
//
// Performance is indexed against the same competition's average at the same batting slot, so a 140 strike rate in
// a 130 league is not equal to 140 in a 150 league. This adjusts for scoring environment, not for opposition quality.
// Wickets at entry come from the slot: no. k (k ≥ 3) walks in when k − 2 wickets have fallen.

import { F_FACED, getBallColumns, getInningsRanges } from "./ball-context";
import { queryAll as iplAll } from "./db";
import { queryAll as globalAll, queryOne as globalOne } from "../scout/db";
import { warehouseVersion, type TacticalMeta } from "./combinations";

export const MIN_DEPLOYMENT_INNINGS = 5;

export type Band = "opener" | "no3" | "no4-5" | "no6-7" | "lower";
export type Verdict = "preferred" | "viable" | "situational" | "insufficient";
const BANDS: Band[] = ["opener", "no3", "no4-5", "no6-7", "lower"];
const bandOf = (pos: number): Band => (pos <= 2 ? "opener" : pos === 3 ? "no3" : pos <= 5 ? "no4-5" : pos <= 7 ? "no6-7" : "lower");

interface Inn { comp: number; code: string; compName: string; teamType: string; team: string; season: number; position: number; entry: number; balls: number; runs: number; out: number }

export interface Line { innings: number; runs: number; balls: number; strikeRate: number | null; runsPerInnings: number; srIndex: number | null; runsIndex: number | null; verdict: Verdict }

const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;

let baseCache: Map<string, { sr: number; rpi: number }> | null = null;
/** Competition × slot averages over all seasons (runs per ball and runs per innings). */
function baselines(): Map<string, { sr: number; rpi: number }> {
  if (baseCache) return baseCache;
  const rows = globalAll<{ comp: number; band: Band; runs: number; balls: number; n: number }>(`
    SELECT competition_id comp,
      CASE WHEN position <= 2 THEN 'opener' WHEN position = 3 THEN 'no3' WHEN position <= 5 THEN 'no4-5'
           WHEN position <= 7 THEN 'no6-7' ELSE 'lower' END band,
      SUM(runs) runs, SUM(balls_faced) balls, COUNT(*) n
    FROM scout_batting_innings GROUP BY 1, 2`);
  baseCache = new Map(rows.map((r) => [`${r.comp}:${r.band}`, { sr: r.balls ? r.runs / r.balls : 0, rpi: r.n ? r.runs / r.n : 0 }]));
  return baseCache;
}

function line(list: Inn[]): Line {
  const base = baselines();
  let runs = 0, balls = 0, expSr = 0, expRpi = 0;
  for (const x of list) {
    const b = base.get(`${x.comp}:${bandOf(x.position)}`);
    runs += x.runs; balls += x.balls;
    if (b) { expSr += x.balls * b.sr; expRpi += b.rpi; }
  }
  const srIndex = expSr ? r2(runs / expSr) : null, runsIndex = expRpi ? r2(runs / expRpi) : null;
  let verdict: Verdict = "insufficient";
  if (list.length >= MIN_DEPLOYMENT_INNINGS && srIndex !== null && runsIndex !== null) {
    const combined = (srIndex + runsIndex) / 2;
    verdict = combined >= 1.15 ? "preferred" : combined >= 0.95 ? "viable" : "situational";
  }
  return {
    innings: list.length, runs, balls,
    strikeRate: balls ? r1((runs * 100) / balls) : null,
    runsPerInnings: list.length ? r1(runs / list.length) : 0,
    srIndex, runsIndex, verdict,
  };
}

const contextOf = (x: Inn) =>
  x.code === "ipl" ? `IPL · ${x.team}` : x.teamType === "international" ? `T20I · ${x.team}` : `${x.compName} · ${x.team}`;

/** First-10-balls vs later strike rate in IPL innings (ball data exists only for the IPL warehouse). */
function iplAcceleration(iplId: number, since: number) {
  const c = getBallColumns();
  let early = [0, 0], late = [0, 0], innings = 0;
  for (const [start, end] of getInningsRanges().values()) {
    if (c.season[start] < since) continue;
    let faced = 0;
    for (let i = start; i < end; i++) {
      if (c.batter[i] !== iplId || !(c.flags[i] & F_FACED)) continue;
      if (faced === 0) innings++;
      const bucket = faced < 10 ? early : late;
      bucket[0] += c.batterRuns[i]; bucket[1]++; faced++;
    }
  }
  return {
    innings,
    first10StrikeRate: early[1] ? r1((early[0] * 100) / early[1]) : null,
    first10Balls: early[1],
    after10StrikeRate: late[1] ? r1((late[0] * 100) / late[1]) : null,
    after10Balls: late[1],
  };
}

export function playerDeployment(player: string | number, since = 2021, until = 9999) {
  // Accept an IPL player id or a Cricsheet id; join the two warehouses on the Cricsheet id.
  const ipl = typeof player === "number" || /^\d+$/.test(String(player))
    ? iplAll<{ id: number; cid: string | null; name: string }>("SELECT player_id id, cricsheet_id cid, name FROM players WHERE player_id = ?", Number(player))[0]
    : iplAll<{ id: number; cid: string | null; name: string }>("SELECT player_id id, cricsheet_id cid, name FROM players WHERE cricsheet_id = ?", String(player))[0];
  const cid = ipl?.cid ?? (typeof player === "string" && !/^\d+$/.test(player) ? player : null);
  if (!cid) throw new Error("unknown_player");
  const g = globalOne<{ key: number; name: string }>("SELECT player_key key, name FROM players WHERE cricsheet_id = ?", cid);
  if (!g) throw new Error("unknown_player");

  const all = globalAll<Omit<Inn, "season"> & { seasonLabel: string }>(`
    SELECT s.competition_id comp, c.code, c.name compName, c.team_type teamType, t.name team, s.season_label seasonLabel,
      s.position, s.entry_legal_ball entry, s.balls_faced balls, s.runs, s.dismissed out
    FROM scout_batting_innings s
    JOIN competitions c ON c.competition_id = s.competition_id
    JOIN innings i ON i.match_id = s.match_id AND i.innings_no = s.innings_no
    JOIN teams t ON t.team_id = i.batting_team_id
    WHERE s.player_key = ?`, g.key);
  const rows: Inn[] = all
    .map(({ seasonLabel, ...x }) => ({ ...x, season: Number(String(seasonLabel).slice(0, 4)) }))
    .filter((x) => x.season >= since && x.season <= until && x.position > 0);

  const group = <K extends string>(keyOf: (x: Inn) => K) => {
    const m = new Map<K, Inn[]>();
    for (const x of rows) (m.get(keyOf(x)) ?? m.set(keyOf(x), []).get(keyOf(x))!).push(x);
    return m;
  };

  const bySlot = group((x) => bandOf(x.position));
  const slots = BANDS.filter((b) => bySlot.has(b)).map((band) => ({ band, ...line(bySlot.get(band)!) }));

  const usage = [...group(contextOf)].map(([context, list]) => {
    const counts = new Map<Band, number>();
    for (const x of list) counts.set(bandOf(x.position), (counts.get(bandOf(x.position)) ?? 0) + 1);
    const seasons = list.map((x) => x.season);
    return {
      context,
      seasons: [Math.min(...seasons), Math.max(...seasons)],
      mostUsedSlot: [...counts].sort((a, b) => b[1] - a[1])[0][0],
      slotMix: Object.fromEntries(counts),
      meanEntryOver: r1(list.reduce((s, x) => s + x.entry, 0) / list.length / 6 + 1),
      ...line(list),
    };
  }).sort((a, b) => b.innings - a.innings);

  // Entry situations, from slot (wickets down) and entry ball.
  const situations = {
    powerplayEntry: line(rows.filter((x) => x.entry < 36 && x.position >= 3)),
    collapseRecovery: line(rows.filter((x) => x.position >= 5 && x.entry < 60)),
    platformFinish: line(rows.filter((x) => x.entry >= 90)),
  };

  const ranked = slots.filter((s) => s.verdict !== "insufficient").sort((a, b) => ((b.srIndex ?? 0) + (b.runsIndex ?? 0)) - ((a.srIndex ?? 0) + (a.runsIndex ?? 0)));
  return {
    player: { iplId: ipl?.id ?? null, cricsheetId: cid, name: ipl?.name ?? g.name },
    since,
    slots,
    bestSlot: ranked[0]?.band ?? null,
    viableSlots: slots.filter((s) => s.verdict === "preferred" || s.verdict === "viable").map((s) => s.band),
    usage,
    situations,
    iplAcceleration: ipl ? iplAcceleration(ipl.id, since) : null,
    sample: { innings: rows.length, competitions: new Set(rows.map((x) => x.comp)).size },
    meta: {
      source: "Global T20 warehouse (Cricsheet: IPL, T20I, SMAT, overseas leagues); IPL ball data for acceleration",
      warehouseVersion: warehouseVersion(),
      definitions: {
        srIndex: "Runs ÷ (balls × the same competition's strike rate at the same slot). 1.00 = that competition's average.",
        runsIndex: "Runs ÷ (innings × the same competition's runs per innings at the same slot).",
        verdict: `Mean of the two indexes: ≥1.15 preferred, ≥0.95 viable, otherwise situational; fewer than ${MIN_DEPLOYMENT_INNINGS} innings = insufficient.`,
        powerplayEntry: "Came in at no. 3 or below before the 7th over.",
        collapseRecovery: "Came in at no. 5 or below (3+ wickets down) before the 11th over.",
        platformFinish: "Came in from the 16th over on.",
        limits: "Adjusts for each competition's scoring level, not opposition strength. Small samples stay labelled insufficient.",
      },
    } satisfies TacticalMeta,
  };
}
