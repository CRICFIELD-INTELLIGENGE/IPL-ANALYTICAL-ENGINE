// The XI each franchise can field now: retained players plus auction signings, picked by the XI optimizer with batting-position cover.
// Players without an IPL record are rated on their other T20 cricket, discounted for the lower level.
import { listFranchises, officialSquad, optimizePlayingXi, warehouseId, SQUAD_SEASON, type XiCandidate } from "../decision/playing-xi";
import { estimateImpact, PRIOR_RUNS_PER_MATCH, SHRINK_MATCHES } from "../decision/impact-model";
import { usualSlots } from "./xi-permutations";
import { buildState, ctx, type State, type Team } from "./plan";
import type { RegistryPlayer } from "../auction-2027/registry";
import intel from "../../../data/retention/franchise-intelligence-2027.json";

// shortcut: one flat level discount for all non-IPL T20 cricket, weight by competition if picks look wrong.
const LEVEL_SCALE = 0.5, LEVEL_PENALTY = 1.5;
const BIG_BUY_LAKH = 1000; // a franchise paying this much means to start the player

interface Line { matches: number; batting?: { runs?: number; balls?: number; outs?: number } | null; bowling?: { balls?: number; runs?: number; wickets?: number } | null }

/** The widest recent sample we hold: ball-by-ball windows first, else the verified season totals. */
function t20Lines(p: RegistryPlayer): Line[] {
  const w = (p.form?.windows ?? {}) as unknown as Record<string, Line>;
  const widest = Object.values(w).sort((a, b) => b.matches - a.matches)[0];
  if (widest?.matches) return [widest];
  return Object.entries((p.external ?? {}) as unknown as Record<string, Line>).filter(([k]) => /^season\d/.test(k)).map(([, v]) => v).filter((v) => v?.matches);
}

/** Runs above an average T20 player per match, on the same scale and shrinkage as the IPL estimate. */
function otherT20(p: RegistryPlayer) {
  let bat = 0, bowl = 0, m = 0, bowled = 0;
  for (const l of t20Lines(p)) {
    m += l.matches;
    const b = l.batting, w = l.bowling;
    if (b?.balls) bat += (b.runs ?? 0) - b.balls * 1.3 - Math.max(0, (b.outs ?? 0) - b.balls / 20) * 6;
    if (w?.balls) { bowled += w.balls; bowl += w.balls * 1.38 - (w.runs ?? 0) + ((w.wickets ?? 0) - w.balls / 19) * 6; }
  }
  const per = (x: number) => { const v = (x + SHRINK_MATCHES * PRIOR_RUNS_PER_MATCH) / (m + SHRINK_MATCHES); return (v > 0 ? Math.min(v * LEVEL_SCALE, 4) : v) - LEVEL_PENALTY; };
  const overs = m ? Math.min(4, bowled / 6 / m) : 0;
  return { matches: m, batting: per(bat), bowling: overs >= 0.5 ? per(bowl) : 0, overs: overs >= 0.5 ? overs : 0 };
}

const bowlType = (style: string | null) => (/spin|orthodox|unorthodox|chinaman|leg/i.test(style ?? "") && !/fast|medium/i.test(style ?? "") ? "spin" : /fast|medium/i.test(style ?? "") ? "pace" : "unknown");

/** Batting positions a player can fill. */
function positions(id: number, p: RegistryPlayer | undefined): number[] {
  const usual = usualSlots().get(id)?.pos;
  const listed = (p?.tactical as unknown as { primaryBatPositions?: string[] } | undefined)?.primaryBatPositions?.flatMap((s) => {
    const [a, b = a] = s.split(/[–-]/).map(Number);
    return a ? Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i) : [];
  }) ?? [];
  const guess = p?.specialism === "BATTER" || p?.specialism === "WICKETKEEPER" ? [3, 4, 5] : p?.specialism === "ALL-ROUNDER" ? [6, 7] : [];
  const out = usual ? [usual, ...listed] : listed.length ? listed : guess;
  // An opener can also drop to No. 3, and a No. 3 can open.
  return [...new Set(out.flatMap((n) => (n === 2 || n === 3 ? [n, n === 2 ? 3 : 2] : [n])))];
}

export function expectedXi(team: Team, st: State = buildState()) {
  const franchise = listFranchises(SQUAD_SEASON).find((f) => f.shortName === team);
  const squad = franchise && officialSquad(franchise.teamId);
  if (!franchise || !squad) return null;
  const ids = [...squad.ids], unrated = [...squad.unrated], signed = new Set<number>(), other = new Set<number>();
  const overrides = [...squad.overseas].map(([playerId, overseas]) => ({ playerId, overseas }));
  const extra: XiCandidate[] = [];
  const reg = new Map<number, RegistryPlayer>();
  for (const p of ctx().players) { const id = warehouseId(p.identity.cricsheetId, p.displayName); if (id !== undefined && ids.includes(id)) reg.set(id, p); }
  for (const b of st.teams[team].bought) {
    const p = ctx().bySr.get(b.srNo)!;
    const id = warehouseId(p.identity.cricsheetId, p.displayName);
    if (id !== undefined && estimateImpact(id, "2026").sampleMatches > 0) {
      ids.push(id); signed.add(id); reg.set(id, p);
      overrides.push({ playerId: id, overseas: p.overseas, ...(p.specialism === "WICKETKEEPER" ? { keeper: true } : {}) });
      continue;
    }
    const t = otherT20(p);
    if (!t.matches) { unrated.push(p.displayName); continue; }
    const xid = -p.listSrNo; // auction serials, kept clear of player ids
    signed.add(xid); other.add(xid); reg.set(xid, p);
    const keeper = p.specialism === "WICKETKEEPER";
    const total = t.batting + t.bowling;
    extra.push({
      playerId: xid, name: p.displayName, fullName: null, country: p.country, overseas: p.overseas, keeper,
      role: keeper ? "wicketkeeper" : p.specialism === "BATTER" ? "batter" : p.specialism === "BOWLER" ? "bowler" : "all-rounder",
      bowlingType: bowlType(p.bowlingStyle), bowlingStyle: p.bowlingStyle, battingHand: p.battingHand?.startsWith("L") ? "L" : p.battingHand ? "R" : null,
      bowlingCapacity: t.overs, ballsFacedPerMatch: 0, matchesThisSeason: 0,
      impact: { batting: t.batting, bowling: t.bowling, total, pitchAdjustment: 0, adjusted: total },
      confidence: "low", locked: false, marginalValue: null,
    });
  }

  const all = [...ids, ...extra.map((c) => c.playerId)];
  const at = (from: number, to: number) => all.filter((id) => positions(id, reg.get(id)).some((n) => n >= from && n <= to));
  const cover = [{ ids: at(1, 2), min: 2 }, { ids: at(1, 5), min: 5 }, { ids: at(5, 7), min: 2 }];
  // The captain and other locked starters stay in; the optimizer fills the rest.
  const lockedIds = (intel.teams.find((t) => t.team === team)?.preferredXI ?? [])
    .filter((s) => s.status === "Locked" && !s.player.includes("/"))
    .flatMap((s) => { const id = warehouseId(null, s.player); return id !== undefined && ids.includes(id) ? [id] : []; });
  const bigBuys = st.teams[team].bought.filter((x) => x.priceLakh >= BIG_BUY_LAKH).flatMap((x) => {
    const id = [...reg].find(([, p]) => p.listSrNo === x.srNo)?.[0];
    return id === undefined ? [] : [id];
  });
  // Ideal T20 shape first, then relaxed one step at a time until the squad can meet it: [locks, position cover, spinners, pacers, bowlers, batters].
  const locked = [...new Set([...lockedIds, ...bigBuys])];
  const shapes: [number[], typeof cover, number, number, number, number][] = [
    [locked, cover, 2, 3, 6, 7], [locked, cover, 1, 2, 5, 6], [lockedIds, cover, 1, 2, 5, 6], [lockedIds, [], 1, 2, 5, 6], [[], [], 1, 2, 5, 6],
  ];
  let r!: ReturnType<typeof optimizePlayingXi>, used = 0;
  for (; used < shapes.length; used++) {
    const [locks, groups, minSpinners, minPacers, minBowlingOptions, minBattingOptions] = shapes[used]!;
    r = optimizePlayingXi({
      teamId: franchise.teamId, season: SQUAD_SEASON, squadPlayerIds: ids, extra: extra.map((c) => ({ ...c, locked: locks.includes(c.playerId) })), groups, pitch: "balanced", maxOverseas: 4,
      minBowlingOvers: 20, minBowlingOptions, minBattingOptions, minSpinners, minPacers, lockedIds: locks, excludedIds: [], overrides,
    });
    if (r.feasible) break;
  }
  const balanced = used === 0;

  // Batting order: openers first, then by usual position.
  const slot = (id: number) => { const n = positions(id, reg.get(id)); return n.length ? Math.min(...(usualSlots().get(id) ? [usualSlots().get(id)!.pos] : n)) : 9; };
  const xi = [...r.xi].sort((a, b) => slot(a.playerId) - slot(b.playerId) || Number(a.playerId < 0) - Number(b.playerId < 0) || b.impact.batting - a.impact.batting);
  return {
    team, feasible: r.feasible, balanced, message: r.message ?? null,
    xi: xi.map((c) => ({ name: c.name, role: c.role, overseas: c.overseas, keeper: c.keeper, signed: signed.has(c.playerId), otherT20: other.has(c.playerId) })),
    impactPlayer: (r.impactPlayer.bowling ?? r.impactPlayer.batting)?.name ?? null,
    unrated,
  };
}
