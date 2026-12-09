// Tactical Playbook — Franchise Brain Map (shared: Dugout shows the full history, Squad HQ the 2027 implications).
//
// Built on Squad DNA's team-season dimensions (no new metric definitions): playing style, squad make-up and results
// for every season, the franchise's long-run identity (percentile vs all team-seasons), how it changed between eras,
// and retention continuity from the season rosters. Era shifts are posed as research questions, not stereotypes.
// Coaching eras, captaincy eras, auction spending, nationality, capped status and age are not in the warehouse and are
// listed as data still needed rather than estimated.

import { squadProfile, squadTeams } from "./squad-dna";
import { getRoster, getPlayerMeta } from "./player-profiles";
import { getProfiles, bowlerPhaseLine, batterPhaseLine } from "./match-model";
import { playerName } from "./innings-snapshot";
import { franchiseBuilding } from "./franchise-building";
import { warehouseVersion, type TacticalMeta } from "./combinations";
import { archetypeOf, franchiseOrThrow, isSpinArchetype, leaguePar, r1, squad2027 } from "./tactical-common";

const KEYS = [
  "pp_rr", "death_rr", "bat_bnd", "sixes_pm", "spin_sr", "pp_econ", "death_econ", "spin_share", "left_arm_share",
  "overseas_share", "youth_share", "experience", "players_used", "allrounders", "left_share", "win_pct",
] as const;

export function brainMap(team: string) {
  const f = franchiseOrThrow(team);
  const seasons = squadTeams().find((t) => t.short === f.short)?.seasons.slice().sort((a, b) => a - b) ?? [];
  if (!seasons.length) throw new Error("no_matches");
  const ids = new Set(f.teamIds);

  const rows = seasons.map((s) => {
    const p = squadProfile(f.short, s)!;
    const dims = Object.fromEntries(KEYS.map((k) => { const d = p.dimensions.find((x) => x.key === k)!; return [k, { value: d.value === null ? null : r1(d.value), score: d.score, label: d.label, unit: d.unit, direction: d.direction }]; }));
    // Continuity: share of this season's regulars (3+ matches) who also played for the franchise the season before.
    const now = getRoster(String(s)).filter((r) => ids.has(r.teamId) && r.matches >= 3).map((r) => r.playerId);
    const before = new Set(getRoster(String(s - 1)).filter((r) => ids.has(r.teamId)).map((r) => r.playerId));
    return { season: s, matches: p.matches, dims, continuityPct: now.length && before.size ? Math.round((now.filter((x) => before.has(x)).length / now.length) * 100) : null };
  });

  const avg = (list: typeof rows, k: (typeof KEYS)[number], field: "value" | "score") => {
    const v = list.map((r) => r.dims[k][field]).filter((x): x is number => typeof x === "number");
    return v.length ? r1(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
  const recent = rows.slice(-3), early = rows.slice(0, Math.max(3, Math.floor(rows.length / 2)));
  const identity = KEYS.filter((k) => k !== "win_pct").map((k) => ({
    key: k, label: rows[0].dims[k].label, direction: rows[0].dims[k].direction,
    allTimePercentile: avg(rows, k, "score"), recentPercentile: avg(recent, k, "score"),
    allTimeValue: avg(rows, k, "value"), recentValue: avg(recent, k, "value"), earlyValue: avg(early, k, "value"),
  }));
  const traits = identity.filter((d) => d.recentPercentile !== null && (d.recentPercentile >= 70 || d.recentPercentile <= 30))
    .sort((a, b) => Math.abs(b.recentPercentile! - 50) - Math.abs(a.recentPercentile! - 50)).slice(0, 6)
    .map((d) => ({ ...d, reading: `${d.recentPercentile! >= 70 ? "High" : "Low"} ${d.label.toLowerCase()} over the last 3 seasons (${Math.round(d.recentPercentile!)}th percentile of all team-seasons)` }));
  const shifts = identity.filter((d) => d.earlyValue !== null && d.recentValue !== null && d.allTimeValue)
    .map((d) => ({ ...d, change: r1(d.recentValue! - d.earlyValue!) }))
    .filter((d) => Math.abs(d.change) >= Math.abs(d.allTimeValue!) * 0.15)
    .sort((a, b) => Math.abs(b.change / (b.allTimeValue || 1)) - Math.abs(a.change / (a.allTimeValue || 1))).slice(0, 5)
    .map((d) => ({ key: d.key, label: d.label, early: d.earlyValue, recent: d.recentValue, question: `Research question: what drove the change in ${d.label.toLowerCase()} from ${d.earlyValue} (${early[0].season}–${early.at(-1)!.season}) to ${d.recentValue} (${recent[0].season}–${recent.at(-1)!.season})? Coaching and recruitment records are needed to test it.` }));

  // 2027 implications: can the retained squad carry the recent identity?
  const squad = squad2027(f.teamIds);
  const prof = getProfiles();
  const latest = seasons.at(-1)!;
  const meta = getPlayerMeta();
  const retained = squad?.ids ?? [];
  const spinners = retained.filter((id) => isSpinArchetype(archetypeOf(id)) && bowlerPhaseLine(prof, id, 1).balls >= 120);
  const ppPar = leaguePar(latest, 0).batPerBall * 100;
  const ppBats = retained.filter((id) => { const l = batterPhaseLine(prof, id, 0); return l.balls >= 120 && (l.strikeRate ?? 0) >= ppPar; });
  const deathPar = leaguePar(latest, 2).concededPerBall * 6;
  const deathBowlers = retained.filter((id) => { const l = bowlerPhaseLine(prof, id, 2); return l.balls >= 60 && (l.economy ?? 99) <= deathPar; });
  const implications = [
    { trait: "Spin usage", recent: rows.at(-1)!.dims.spin_share, retained: spinners.map(playerName), check: `${spinners.length} retained spinner(s) with 120+ middle-over balls` },
    { trait: "Powerplay aggression", recent: rows.at(-1)!.dims.pp_rr, retained: ppBats.map(playerName), check: `${ppBats.length} retained batter(s) at or above the ${latest} powerplay par strike rate (${r1(ppPar)})` },
    { trait: "Death bowling", recent: rows.at(-1)!.dims.death_econ, retained: deathBowlers.map(playerName), check: `${deathBowlers.length} retained bowler(s) at or under the ${latest} death par economy (${r1(deathPar)})` },
    { trait: "Overseas reliance", recent: rows.at(-1)!.dims.overseas_share, retained: retained.filter((id) => meta.get(id)?.overseas).map(playerName), check: `${retained.filter((id) => meta.get(id)?.overseas).length} overseas players retained` },
  ];

  return {
    team: f.short, name: f.name,
    seasons: rows,
    identity, traits, shifts,
    implications2027: { note: "Official 2027 retained squad; IPL career phase lines from the match model. Auction signings are not included.", rows: implications, unrated: squad?.unrated ?? [] },
    building: franchiseBuilding(team),
    dataNeeded: ["Coaching eras (head coach by season)", "Capped / uncapped status by season"],
    filters: { team: f.short },
    sample: { seasons: rows.length, matches: rows.reduce((a, r) => a + r.matches, 0) },
    matchIds: [],
    meta: {
      source: "CricField IPL warehouse via Squad DNA (38 team-season dimensions)",
      warehouseVersion: warehouseVersion(),
      definitions: {
        percentile: "Squad DNA score: percentile of the season-normalised value across all IPL team-seasons (higher = better, or more of a style trait).",
        continuityPct: "Share of the season's regulars (3+ matches) who also played for the franchise the previous season.",
        shifts: "Changes of 15%+ between the early half of the franchise's seasons and its last three; posed as research questions.",
      },
    } satisfies TacticalMeta,
  };
}
