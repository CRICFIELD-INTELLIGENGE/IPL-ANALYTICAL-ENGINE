// Opposition threats for the War Room: which opposition players hurt us, which hurt everyone, how other sides
// contained them and where each one is weakest. Completed IPL balls in the chosen seasons only. A weakness is the
// bowling type or phase with the lowest scoring rate (batters) or highest economy (bowlers) on a minimum sample;
// it is an association from history, not a guarantee.
import { F_BOWLER_WICKET, F_FACED, F_LEGAL, getBallColumns } from "./ball-context";
import { playerName } from "./innings-snapshot";
import { archetypeOf, r1, shortOf } from "./tactical-common";

const PHASE = ["Powerplay (1–6)", "Middle (7–15)", "Death (16–20)"] as const;
const phaseOf = (over0: number) => (over0 < 6 ? 0 : over0 < 15 ? 1 : 2);
const MIN = { batVsUs: 24, bowlVsUs: 36, batAll: 60, bowlAll: 120, split: 30, team: 18 };

type Bat = { runs: number; faced: number; outs: number };
type Bowl = { legal: number; conceded: number; wkts: number };
const bat = (): Bat => ({ runs: 0, faced: 0, outs: 0 });
const bowl = (): Bowl => ({ legal: 0, conceded: 0, wkts: 0 });
const sr = (b: Bat) => (b.faced ? r1((100 * b.runs) / b.faced) : null);
const econ = (b: Bowl) => (b.legal ? r1((6 * b.conceded) / b.legal) : null);
const get = <K, V>(m: Map<K, V>, k: K, f: () => V) => m.get(k) ?? m.set(k, f()).get(k)!;

export function warRoomThreats(usIds: Set<number>, themIds: Set<number>, usShort: string, squadIds: number[] | null, seasonFrom: number, seasonTo: number) {
  const c = getBallColumns();
  // Their players: the official 2027 squad when known, else everyone who played for them in the window.
  const pool = new Set<number>(squadIds ?? []);
  const fromSquad = pool.size > 0;
  const batAll = new Map<number, Bat>(), bowlAll = new Map<number, Bowl>();
  const batVsUs = new Map<number, Bat>(), bowlVsUs = new Map<number, Bowl>();
  const batByArch = new Map<number, Map<string, Bat>>(), batByPhase = new Map<number, Bat[]>(), batByTeam = new Map<number, Map<string, Bat>>();
  const bowlByPhase = new Map<number, Bowl[]>();
  const dismissedBy = new Map<number, Map<number, number>>(); // batter -> bowler (not us) -> dismissals
  let lgRuns = 0, lgFaced = 0, lgConceded = 0, lgLegal = 0;
  const lgPhase = [bowl(), bowl(), bowl()];

  if (!fromSquad) for (let i = 0; i < c.n; i++) if (c.season[i] >= seasonFrom && c.season[i] <= seasonTo && themIds.has(c.battingTeam[i])) pool.add(c.batter[i]);
  if (!fromSquad) for (let i = 0; i < c.n; i++) if (c.season[i] >= seasonFrom && c.season[i] <= seasonTo && themIds.has(c.bowlingTeam[i])) pool.add(c.bowler[i]);

  for (let i = 0; i < c.n; i++) {
    const s = c.season[i];
    if (s < seasonFrom || s > seasonTo || c.inningsNumber[i] > 2) continue;
    const f = c.flags[i], faced = (f & F_FACED) !== 0, legal = (f & F_LEGAL) !== 0;
    const b = c.batter[i], w = c.bowler[i], ph = phaseOf(c.over[i]);
    const out = (f & F_BOWLER_WICKET) !== 0 && c.outPlayer[i] === b;
    if (faced) { lgRuns += c.batterRuns[i]; lgFaced++; }
    if (legal) { lgLegal++; lgPhase[ph].legal++; }
    lgConceded += c.conceded[i]; lgPhase[ph].conceded += c.conceded[i];
    const vsUsBowling = usIds.has(c.bowlingTeam[i]), vsUsBatting = usIds.has(c.battingTeam[i]);
    if (pool.has(b) && !usIds.has(c.battingTeam[i])) {
      const add = (x: Bat) => { if (faced) { x.runs += c.batterRuns[i]; x.faced++; } if (out) x.outs++; };
      add(get(batAll, b, bat));
      add(get(get(batByArch, b, () => new Map()), archetypeOf(w) ?? "Unknown type", bat));
      add(get(batByPhase, b, () => [bat(), bat(), bat()])[ph]);
      if (vsUsBowling) add(get(batVsUs, b, bat));
      else {
        add(get(get(batByTeam, b, () => new Map()), shortOf(c.bowlingTeam[i]), bat));
        if (out) { const m = get(dismissedBy, b, () => new Map()); m.set(w, (m.get(w) ?? 0) + 1); }
      }
    }
    if (pool.has(w) && !usIds.has(c.bowlingTeam[i])) {
      const add = (x: Bowl) => { if (legal) x.legal++; x.conceded += c.conceded[i]; if ((f & F_BOWLER_WICKET) !== 0) x.wkts++; };
      add(get(bowlAll, w, bowl));
      add(get(bowlByPhase, w, () => [bowl(), bowl(), bowl()])[ph]);
      if (vsUsBatting) add(get(bowlVsUs, w, bowl));
    }
  }
  const lgSr = lgFaced ? (100 * lgRuns) / lgFaced : 0, lgEcon = lgLegal ? (6 * lgConceded) / lgLegal : 0;

  const batterWeakness = (id: number) => {
    const arch = [...(batByArch.get(id) ?? new Map<string, Bat>())].filter(([a, x]) => x.faced >= MIN.split && a !== "Unknown type")
      .map(([a, x]) => ({ type: a, balls: x.faced, strikeRate: sr(x)!, outs: x.outs, ballsPerOut: x.outs ? r1(x.faced / x.outs) : null }))
      .sort((a, b) => a.strikeRate - b.strikeRate);
    const phases = (batByPhase.get(id) ?? []).map((x, k) => ({ phase: PHASE[k], balls: x.faced, strikeRate: sr(x), outs: x.outs })).filter((x) => x.balls >= MIN.split);
    const weakPhase = phases.slice().sort((a, b) => (a.strikeRate ?? 999) - (b.strikeRate ?? 999))[0] ?? null;
    const teams = [...(batByTeam.get(id) ?? new Map<string, Bat>())].filter(([, x]) => x.faced >= MIN.team)
      .map(([t, x]) => ({ team: t, balls: x.faced, strikeRate: sr(x)!, outs: x.outs })).sort((a, b) => a.strikeRate - b.strikeRate);
    const takers = [...(dismissedBy.get(id) ?? new Map<number, number>())].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([w, n]) => ({ name: playerName(w), type: archetypeOf(w), dismissals: n }));
    const a = arch[0] ?? null;
    return {
      byType: arch.slice(0, 4), weakestType: a, weakestPhase: weakPhase, bestContainers: teams.slice(0, 2), dismissedMostBy: takers,
      plan: a ? `Best bet is ${a.type}, his lowest scoring rate: SR ${a.strikeRate} against it (${a.balls} balls${a.outs ? `, out every ${a.ballsPerOut} balls` : ""})${weakPhase ? `; slowest in the ${weakPhase.phase.split(" ")[0].toLowerCase()} (SR ${weakPhase.strikeRate})` : ""}.`
        : weakPhase ? `Slowest in the ${weakPhase.phase.split(" ")[0].toLowerCase()} (SR ${weakPhase.strikeRate}, ${weakPhase.balls} balls); no bowling type has ${MIN.split}+ balls to compare.` : "Too few balls to name a weakness.",
    };
  };
  const bowlerWeakness = (id: number) => {
    const phases = (bowlByPhase.get(id) ?? []).map((x, k) => ({ phase: PHASE[k], balls: x.legal, economy: econ(x), wickets: x.wkts })).filter((x) => x.balls >= MIN.split);
    const worst = phases.slice().sort((a, b) => (b.economy ?? 0) - (a.economy ?? 0))[0] ?? null;
    const lg = worst ? econ(lgPhase[PHASE.indexOf(worst.phase as (typeof PHASE)[number])]) : null;
    const name = worst?.phase.split(" ")[0].toLowerCase();
    return { byPhase: phases, weakestPhase: worst, plan: !worst || lg == null ? "Too few balls to name a weakness."
      : worst.economy! > lg ? `Attack him in the ${name}: ${worst.economy} an over there (${worst.balls} balls) against ${lg} for all bowlers in that phase.`
      : `No soft phase: even in the ${name}, his most expensive, he goes at ${worst.economy} against ${lg} for all bowlers. Play him out and score off the others.` };
  };
  const batRow = (id: number, x: Bat) => ({ id, name: playerName(id), runs: x.runs, balls: x.faced, strikeRate: sr(x), outs: x.outs, overall: { strikeRate: sr(batAll.get(id) ?? bat()), balls: batAll.get(id)?.faced ?? 0 }, weakness: batterWeakness(id) });
  const bowlRow = (id: number, x: Bowl) => ({ id, name: playerName(id), type: archetypeOf(id), wickets: x.wkts, balls: x.legal, economy: econ(x), overall: { economy: econ(bowlAll.get(id) ?? bowl()), balls: bowlAll.get(id)?.legal ?? 0 }, weakness: bowlerWeakness(id) });

  return {
    scope: fromSquad ? "Their official 2027 squad" : "Everyone who played for them in these seasons",
    window: `${seasonFrom}–${seasonTo}`,
    league: { strikeRate: r1(lgSr), economy: r1(lgEcon) },
    vsUs: {
      batters: [...batVsUs].filter(([, x]) => x.faced >= MIN.batVsUs).sort((a, b) => b[1].runs - a[1].runs).slice(0, 3).map(([id, x]) => batRow(id, x)),
      bowlers: [...bowlVsUs].filter(([, x]) => x.legal >= MIN.bowlVsUs).sort((a, b) => b[1].wkts - a[1].wkts || (econ(a[1]) ?? 99) - (econ(b[1]) ?? 99)).slice(0, 3).map(([id, x]) => bowlRow(id, x)),
      note: `Against ${usShort}: batters with ${MIN.batVsUs}+ balls, bowlers with ${MIN.bowlVsUs}+ balls. "How others handled him" uses every other side.`,
    },
    overall: {
      // Runs above a league-average batter on the same balls; wickets plus runs saved against league economy.
      batters: [...batAll].filter(([, x]) => x.faced >= MIN.batAll).sort((a, b) => (b[1].runs - (b[1].faced * lgSr) / 100) - (a[1].runs - (a[1].faced * lgSr) / 100)).slice(0, 4).map(([id, x]) => batRow(id, x)),
      bowlers: [...bowlAll].filter(([, x]) => x.legal >= MIN.bowlAll).sort((a, b) => (b[1].wkts * 20 + (lgEcon * b[1].legal) / 6 - b[1].conceded) - (a[1].wkts * 20 + (lgEcon * a[1].legal) / 6 - a[1].conceded)).slice(0, 3).map(([id, x]) => bowlRow(id, x)),
      note: `Against every side in ${seasonFrom}–${seasonTo}. Batters ranked by runs above a league-average strike rate (${MIN.batAll}+ balls); bowlers by wickets and runs saved (${MIN.bowlAll}+ balls).`,
    },
  };
}
