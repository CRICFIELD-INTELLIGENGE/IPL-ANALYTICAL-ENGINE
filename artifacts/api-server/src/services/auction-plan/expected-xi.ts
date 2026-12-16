// The XI each franchise can field now: retained players plus today's signings, run through the existing XI optimizer.
import { listFranchises, officialSquad, optimizePlayingXi, warehouseId, SQUAD_SEASON } from "../decision/playing-xi";
import { buildState, ctx, type State, type Team } from "./plan";
import intel from "../../../data/retention/franchise-intelligence-2027.json";

export function expectedXi(team: Team, st: State = buildState()) {
  const franchise = listFranchises(SQUAD_SEASON).find((f) => f.shortName === team);
  const squad = franchise && officialSquad(franchise.teamId);
  if (!franchise || !squad) return null;
  const ids = [...squad.ids], unrated = [...squad.unrated], signed = new Map<number, string>();
  const overrides = [...squad.overseas].map(([playerId, overseas]) => ({ playerId, overseas }));
  for (const b of st.teams[team].bought) {
    const p = ctx().bySr.get(b.srNo)!;
    const id = warehouseId(p.identity.cricsheetId, p.displayName);
    if (id === undefined) { unrated.push(p.displayName); continue; }
    ids.push(id);
    signed.set(id, p.displayName);
    overrides.push({ playerId: id, overseas: p.overseas });
  }
  // The captain and other locked starters stay in; the optimizer fills the rest.
  const lockedIds = (intel.teams.find((t) => t.team === team)?.preferredXI ?? [])
    .filter((s) => s.status === "Locked" && !s.player.includes("/"))
    .flatMap((s) => { const id = warehouseId(null, s.player); return id !== undefined && ids.includes(id) ? [id] : []; });
  const solve = (locks: number[]) => optimizePlayingXi({ teamId: franchise.teamId, season: SQUAD_SEASON, squadPlayerIds: ids, pitch: "balanced", maxOverseas: 4, minBowlingOvers: 20, minBowlingOptions: 5, minBattingOptions: 6, lockedIds: locks, excludedIds: [], overrides });
  let r = solve(lockedIds);
  if (!r.feasible) r = solve([]);
  return {
    team, feasible: r.feasible, message: r.message ?? null, lockedCount: lockedIds.length,
    xi: r.xi.map((c) => ({ name: c.name, role: c.role, overseas: c.overseas, keeper: c.keeper, signed: signed.has(c.playerId) })),
    impactPlayer: (r.impactPlayer.bowling ?? r.impactPlayer.batting)?.name ?? null,
    unrated,
  };
}
