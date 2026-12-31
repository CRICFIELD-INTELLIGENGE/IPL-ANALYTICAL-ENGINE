import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Shield, Target, AlertTriangle, TrendingUp } from "lucide-react";
import { useSearch } from "wouter";
import { Link } from "@/components/site-link";
import { playerSlug } from "@/lib/aggregates";
import { TeamLogo } from "@/components/team-logo";

export interface PlayerFieldingResponse {
  filtered?: boolean;
  player: { player_id: number; name: string; role: string | null };
  career: {
    matches: number;
    catches: number;
    droppedCatches: number;
    runOuts: number;
    missedRunOuts: number;
    stumpings: number;
    missedStumpings: number;
    keeperErrors: number;
    groundSaves: number;
    boundarySaves: number;
    misfields: number;
    throwingErrors: number;
    directHits: number;
    pressureSaves: number;
    pressureErrors: number;
    directRunsSaved: number;
    directRunsConceded: number;
    fraaDirect: number;
  } | null;
  recent: {
    last5: { matches: number; catches: number; runOuts: number; stumpings: number; saves: number; errors: number };
    last10: { matches: number; catches: number; runOuts: number; stumpings: number; saves: number; errors: number };
    last20: { matches: number; catches: number; runOuts: number; stumpings: number; saves: number; errors: number };
  };
  positions: Array<{ position: string; events: number; saves: number; errors: number }>;
  seasonEvolution: Array<{
    seasonId: string;
    teamCode: string;
    matches: number;
    catches: number;
    droppedCatches: number;
    runOuts: number;
    stumpings: number;
    boundarySaves: number;
    misfields: number;
    fraaDirect: number | null;
  }>;
  franchiseComparison: Array<{
    teamCode: string;
    teamName: string;
    matches: number;
    catches: number;
    droppedCatches: number;
    runOuts: number;
    stumpings: number;
    boundarySaves: number;
    misfields: number;
    fraaDirect: number;
  }>;
  classifications: string[];
}

export function PlayerFieldingTab({ playerKey }: { playerKey: string }) {
  const sp = new URLSearchParams(useSearch());
  const lo = Number(sp.get("from")) || 0, hi = Number(sp.get("to")) || 9999;
  const ranged = lo > 0 || hi < 9999;
  // every filter on the bar goes to the API, which re-aggregates the fielding events for exactly those matches
  const API_KEYS: [string, string][] = [["from", "from"], ["to", "to"], ["inn", "innings"], ["phase", "phase"], ["opp", "opponent"], ["venue", "venue"]];
  const fq = API_KEYS.filter(([k]) => sp.get(k)).map(([k, a]) => `${a}=${encodeURIComponent(sp.get(k)!)}`).join("&");
  const { data, isLoading, error } = useQuery<PlayerFieldingResponse>({
    queryKey: ["fielding-player", playerKey, fq],
    queryFn: async () => {
      const res = await fetch(`/api/fielding/player/${encodeURIComponent(playerKey)}${fq ? `?${fq}` : ""}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    enabled: Boolean(playerKey),
    staleTime: 120_000,
  });

  if (isLoading) {
    return <div className="rounded-xl border border-white/10 bg-[#0b1528]/80 p-5 text-xs text-white/60">Loading player fielding profile…</div>;
  }
  if (error || !data || !data.career || !data.career.matches) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#0b1528]/80 p-5 text-xs text-white/60">
        No verified IPL fielding incident data available for this player. (Scout Lab does not assign arbitrary fielding scores when observed fielding data is unavailable.)
      </div>
    );
  }

  const server = Boolean(data.filtered); // the API already applied every filter
  const inRange = (id: string) => { if (server) return true; const y = parseInt(id, 10); return !Number.isFinite(y) || (y >= lo && y <= hi); };
  const seasons = data.seasonEvolution.filter((x) => inRange(x.seasonId));
  const sum = (k: "catches" | "runOuts" | "stumpings" | "boundarySaves" | "droppedCatches" | "matches") => seasons.reduce((t, x) => t + x[k], 0);
  // Only counts that exist per season can follow the season filter; the rest stay career-wide.
  const c = ranged && !server
    ? { ...data.career, matches: sum("matches"), catches: sum("catches"), runOuts: sum("runOuts"), stumpings: sum("stumpings"), boundarySaves: sum("boundarySaves"), droppedCatches: sum("droppedCatches"), fraaDirect: seasons.reduce((t, x) => t + (x.fraaDirect ?? 0), 0) }
    : data.career;
  const scope = server ? ["Filtered", lo > 0 || hi < 9999 ? `${lo > 0 ? lo : 2008}${hi < 9999 && hi !== lo ? `–${hi}` : ""}` : "", sp.get("inn") ? `innings ${sp.get("inn")}` : "", sp.get("phase") ?? "", sp.get("opp") ? `vs ${sp.get("opp")}` : "", sp.get("venue") ? "one ground" : ""].filter(Boolean).join(" · ") : ranged ? `IPL ${lo > 0 ? lo : "2008"}${hi < 9999 && hi !== lo ? `–${hi}` : lo > 0 && hi === lo ? "" : "+"}` : "Career";

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-white/10 bg-[#0b1528]/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-400" />
            {scope} Fielding Profile — {data.player.name}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {data.classifications.length > 0 ? (
              data.classifications.map((tag) => (
                <span key={tag} className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
                  {tag}
                </span>
              ))
            ) : (
              <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] text-white/60">
                Standard Observed Profile
              </span>
            )}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {[
            ["Catches", c.catches],
            ["Run-Outs", c.runOuts],
            ["Stumpings", c.stumpings],
            ["Boundary Saves", c.boundarySaves],
            ["Dropped Catches", c.droppedCatches],
            ["FRAA Direct", c.fraaDirect > 0 ? `+${c.fraaDirect.toFixed(1)}` : c.fraaDirect.toFixed(1)],
          ].map(([lbl, val]) => (
            <div key={String(lbl)} className="rounded-lg border border-white/10 bg-black/25 p-2.5">
              <p className="text-[10px] uppercase text-white/55">{lbl}</p>
              <p className="mt-1 text-lg font-black tabular-nums text-white">{val}</p>
            </div>
          ))}
        </div>

        {/* Recent 5 / 10 / 20 & Throwing / Pressure */}
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {(
            [
              ["Last 5 Active Matches", data.recent.last5],
              ["Last 10 Active Matches", data.recent.last10],
              ["Last 20 Active Matches", data.recent.last20],
            ] as const
          ).map(([title, rec]) => (
            <div key={title} className="rounded-lg border border-white/10 bg-black/20 p-3 text-xs">
              <p className="font-bold text-white/85">{title}</p>
              <p className="mt-1 text-white/65 tabular-nums">
                {rec.catches} catches · {rec.runOuts} RO · {rec.saves} saves · {rec.errors} errors
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Positions & Franchise Comparison */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-[#0b1528]/80 p-4">
          <h4 className="text-xs font-black uppercase tracking-wider text-white/85">Fielding Positions & Splits</h4>
          <div className="mt-2 space-y-1.5 text-xs">
            {data.positions.map((pos) => (
              <div key={pos.position} className="flex items-center justify-between rounded bg-black/25 px-2.5 py-1.5">
                <span className="text-white/85">{pos.position}</span>
                <span className="tabular-nums text-white/65">
                  {pos.events} events ({pos.saves} saves / {pos.errors} err)
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded bg-black/25 p-2">
              <span className="text-white/55">Throwing:</span>{" "}
              <span className="font-bold text-white">{c.directHits} direct hits / {c.throwingErrors} err</span>
            </div>
            <div className="rounded bg-black/25 p-2">
              <span className="text-white/55">Pressure:</span>{" "}
              <span className="font-bold text-white">{c.pressureSaves} saves / {c.pressureErrors} err</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0b1528]/80 p-4">
          <h4 className="text-xs font-black uppercase tracking-wider text-white/85">Franchise Comparison</h4>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                  <th className="py-1.5">Team</th>
                  <th className="py-1.5 text-right">Catches</th>
                  <th className="py-1.5 text-right">Drops</th>
                  <th className="py-1.5 text-right">RO</th>
                  <th className="py-1.5 text-right">FRAA</th>
                </tr>
              </thead>
              <tbody>
                {data.franchiseComparison.map((f) => (
                  <tr key={f.teamCode} className="border-b border-white/5">
                    <td className="py-1.5 font-bold text-white"><span className="inline-flex items-center gap-1.5"><TeamLogo team={f.teamCode} size="h-4 w-4 shrink-0" />{f.teamCode}</span></td>
                    <td className="py-1.5 text-right tabular-nums text-emerald-300">{f.catches}</td>
                    <td className="py-1.5 text-right tabular-nums text-rose-300">{f.droppedCatches}</td>
                    <td className="py-1.5 text-right tabular-nums text-white/80">{f.runOuts}</td>
                    <td className="py-1.5 text-right tabular-nums font-bold text-white">{f.fraaDirect.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {ranged && (
        <p className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-[11px] text-white/45">
          The top tiles and the season table follow the season filter{seasons.length === 0 ? " (no fielding rows in this range)" : ""}. Recent form, positions and franchise comparison below are career-wide, and opposition, innings, phase and ground do not apply to fielding.
        </p>
      )}

      {/* Season Evolution */}
      <div className="rounded-xl border border-white/10 bg-[#0b1528]/80 p-4">
        <h4 className="text-xs font-black uppercase tracking-wider text-white/85">Season Evolution</h4>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                <th className="py-1.5">Season</th>
                <th className="py-1.5">Team</th>
                <th className="py-1.5 text-right">Catches</th>
                <th className="py-1.5 text-right">Drops</th>
                <th className="py-1.5 text-right">RO</th>
                <th className="py-1.5 text-right">Stumpings</th>
                <th className="py-1.5 text-right">Bnd Saves</th>
                <th className="py-1.5 text-right">FRAA</th>
              </tr>
            </thead>
            <tbody>
              {seasons.map((s) => (
                <tr key={`${s.seasonId}-${s.teamCode}`} className="border-b border-white/5">
                  <td className="py-1.5 font-bold text-white">{s.seasonId}</td>
                  <td className="py-1.5 text-white/75"><span className="inline-flex items-center gap-1.5"><TeamLogo team={s.teamCode} size="h-4 w-4 shrink-0" />{s.teamCode}</span></td>
                  <td className="py-1.5 text-right tabular-nums text-emerald-300">{s.catches}</td>
                  <td className="py-1.5 text-right tabular-nums text-rose-300">{s.droppedCatches}</td>
                  <td className="py-1.5 text-right tabular-nums text-white/80">{s.runOuts}</td>
                  <td className="py-1.5 text-right tabular-nums text-white/80">{s.stumpings}</td>
                  <td className="py-1.5 text-right tabular-nums text-sky-300">{s.boundarySaves}</td>
                  <td className="py-1.5 text-right tabular-nums font-bold text-white">
                    {s.fraaDirect !== null ? s.fraaDirect.toFixed(1) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function StatsFieldingPanel() {
  const [season, setSeason] = useState("2008_2026");
  const { data, isLoading } = useQuery<{
    windowLabel: string;
    playerLeaders: Array<{
      playerId: number;
      name: string;
      matches: number;
      catches: number;
      droppedCatches: number;
      runOuts: number;
      stumpings: number;
      boundarySaves: number;
      directHits: number;
      fraaDirect: number;
    }>;
    franchiseRankings: Array<{
      teamId: number;
      teamCode: string;
      teamName: string;
      matches: number;
      registeredErrors: number;
      errorsPer100Balls: number;
      catches: number;
      droppedCatches: number;
      boundarySaves: number;
      coveragePct: number;
    }>;
  }>({
    queryKey: ["fielding-leaderboard", season],
    queryFn: async () => {
      const res = await fetch(`/api/fielding/leaderboard?season=${encodeURIComponent(season)}&limit=25`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    staleTime: 120_000,
  });

  if (isLoading || !data) {
    return <div className="rounded-xl border border-white/10 bg-[#0b1528]/80 p-5 text-xs text-white/60">Loading IPL fielding records & rankings…</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0b1528]/80 p-4">
        <div>
          <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-400" />
            IPL Fielding Records & Franchise Rankings ({data.windowLabel})
          </h3>
          <p className="text-[11px] text-white/55">P0 Cricsheet dismissals + P1 commentary-derived fielding warehouse</p>
        </div>
        <div className="flex gap-1.5">
          {[
            ["2026", "2026"],
            ["2024_2026", "2024–2026"],
            ["2008_2026", "All-Time (2008–2026)"],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSeason(k)}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-bold ${
                season === k ? "border-emerald-400 bg-emerald-500/20 text-white" : "border-white/15 text-white/65 hover:text-white"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-[#0b1528]/80 p-4">
          <h4 className="text-xs font-black uppercase tracking-wider text-white/85">Top Fielders by FRAA Direct</h4>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                  <th className="py-1.5">Player</th>
                  <th className="py-1.5 text-right">Catches</th>
                  <th className="py-1.5 text-right">RO</th>
                  <th className="py-1.5 text-right">St</th>
                  <th className="py-1.5 text-right">Bnd Saves</th>
                  <th className="py-1.5 text-right">FRAA</th>
                </tr>
              </thead>
              <tbody>
                {data.playerLeaders.slice(0, 15).map((p) => (
                  <tr key={p.playerId} className="border-b border-white/5">
                    <td className="py-1.5 font-semibold text-white">
                      <Link href={`/players/${playerSlug(p.name)}`} className="hover:text-emerald-300">
                        {p.name}
                      </Link>
                    </td>
                    <td className="py-1.5 text-right tabular-nums text-emerald-300">{p.catches}</td>
                    <td className="py-1.5 text-right tabular-nums text-white/80">{p.runOuts}</td>
                    <td className="py-1.5 text-right tabular-nums text-white/80">{p.stumpings}</td>
                    <td className="py-1.5 text-right tabular-nums text-sky-300">{p.boundarySaves}</td>
                    <td className="py-1.5 text-right tabular-nums font-bold text-white">+{p.fraaDirect.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0b1528]/80 p-4">
          <h4 className="text-xs font-black uppercase tracking-wider text-white/85">Franchise Error Rate Rankings</h4>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                  <th className="py-1.5">Team</th>
                  <th className="py-1.5 text-right">Err / 100b</th>
                  <th className="py-1.5 text-right">Errors</th>
                  <th className="py-1.5 text-right">Catches</th>
                  <th className="py-1.5 text-right">Drops</th>
                  <th className="py-1.5 text-right">Cov %</th>
                </tr>
              </thead>
              <tbody>
                {data.franchiseRankings.map((f) => (
                  <tr key={f.teamId} className="border-b border-white/5">
                    <td className="py-1.5 font-bold text-white"><span className="inline-flex items-center gap-1.5"><TeamLogo team={f.teamCode} size="h-4 w-4 shrink-0" />{f.teamCode}</span></td>
                    <td className="py-1.5 text-right tabular-nums text-white">{f.errorsPer100Balls.toFixed(2)}</td>
                    <td className="py-1.5 text-right tabular-nums text-rose-300">{f.registeredErrors}</td>
                    <td className="py-1.5 text-right tabular-nums text-emerald-300">{f.catches}</td>
                    <td className="py-1.5 text-right tabular-nums text-white/80">{f.droppedCatches}</td>
                    <td className="py-1.5 text-right tabular-nums text-white/60">{f.coveragePct.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PressureFieldingPanel() {
  const { data, isLoading } = useQuery<{
    windowLabel: string;
    dropImpacts: Array<{
      impactId: number;
      seasonId: string;
      ballLabel: string;
      batterName: string;
      fielderName: string;
      fieldingTeam: string;
      battingTeam: string;
      batterScoreWhenDropped: number;
      subsequentRuns: number;
      subsequentBoundaries: number;
      winProbAfterDrop: number;
      winProbIfCaught: number;
      counterfactualWpDiff: number;
      difficultyAdjustedCost: number;
    }>;
  }>({
    queryKey: ["fielding-pressure"],
    queryFn: async () => {
      const res = await fetch("/api/fielding/pressure?season=2024_2026&limit=15");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    staleTime: 120_000,
  });

  if (isLoading || !data) {
    return <div className="rounded-xl border border-white/10 bg-[#0b1528]/80 p-4 text-xs text-white/60">Loading Cost of Dropped Catches counterfactuals…</div>;
  }

  return (
    <section className="rounded-xl border border-rose-500/25 bg-[#0b1528]/85 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-400" />
          Cost of Dropped Catches — Counterfactual Pressure Impact ({data.windowLabel})
        </h3>
        <span className="text-[10px] text-white/55">Win Probability Swing & Difficulty-Adjusted Cost</span>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
              <th className="py-1.5">Matchup</th>
              <th className="py-1.5">Ball</th>
              <th className="py-1.5">Batter (Score)</th>
              <th className="py-1.5">Fielder</th>
              <th className="py-1.5 text-right">Subseq. Runs</th>
              <th className="py-1.5 text-right">WP Drop→Caught</th>
              <th className="py-1.5 text-right">WP Diff</th>
              <th className="py-1.5 text-right">Diff-Adj Cost</th>
            </tr>
          </thead>
          <tbody>
            {data.dropImpacts.map((d) => (
              <tr key={d.impactId} className="border-b border-white/5">
                <td className="py-1.5 font-bold text-white">{d.fieldingTeam} v {d.battingTeam} ({d.seasonId})</td>
                <td className="py-1.5 tabular-nums text-white/70">{d.ballLabel}</td>
                <td className="py-1.5 text-white">{d.batterName} ({d.batterScoreWhenDropped}*)</td>
                <td className="py-1.5 text-white/80">{d.fielderName}</td>
                <td className="py-1.5 text-right tabular-nums text-amber-300">+{d.subsequentRuns}</td>
                <td className="py-1.5 text-right tabular-nums text-white/75">{d.winProbAfterDrop}% → {d.winProbIfCaught}%</td>
                <td className="py-1.5 text-right tabular-nums font-bold text-rose-300">{d.counterfactualWpDiff} pp</td>
                <td className="py-1.5 text-right tabular-nums font-bold text-rose-200">{d.difficultyAdjustedCost} pp</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function FranchiseFieldingEvolutionCard({ team }: { team: string }) {
  const { data } = useQuery<{
    team: { code: string; name: string };
    seasonTrend: Array<{ seasonId: string; registeredErrors: number; errorsPer100Balls: number; catches: number; boundarySaves: number; coveragePct: number }>;
  }>({
    queryKey: ["fielding-dugout", team],
    queryFn: async () => {
      const res = await fetch(`/api/fielding/team/${encodeURIComponent(team)}?season=2008_2026`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    staleTime: 120_000,
  });

  if (!data || !data.seasonTrend.length) return null;
  const recent = data.seasonTrend.slice(-6);

  return (
    <section className="rounded-xl border border-white/10 bg-[#0b1528]/80 p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-sky-400" />
          Historical Evolution of {data.team.code} Fielding Standards
        </h3>
        <Link href={`/squad-hq/${data.team.code}?tab=tactical`} className="text-[11px] font-bold text-sky-300 hover:underline">
          Open Tactical Fielding →
        </Link>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {recent.map((r) => (
          <div key={r.seasonId} className="rounded-lg border border-white/10 bg-black/25 p-2 text-center">
            <p className="text-[10px] font-bold text-white/60">{r.seasonId}</p>
            <p className="mt-0.5 text-sm font-black tabular-nums text-white">{r.errorsPer100Balls.toFixed(2)}</p>
            <p className="text-[9px] text-white/50">err / 100b</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function SquadFieldingProjection({ team }: { team: string }) {
  const { data } = useQuery<{
    summary: { errorsPer100Balls: number; directRunsSaved: number; directExtraRuns: number; boundarySaves: number };
    squadFielders: Array<{ playerId: number; name: string; catches: number; droppedCatches: number; fraaDirect: number; boundarySaves: number }>;
  }>({
    queryKey: ["fielding-squad-proj", team],
    queryFn: async () => {
      const res = await fetch(`/api/fielding/team/${encodeURIComponent(team)}?season=2025_2026`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    staleTime: 120_000,
  });

  if (!data) return null;

  return (
    <div className="rounded-xl border border-white/10 bg-[#081325]/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
          <Target className="h-3.5 w-3.5 text-emerald-400" />
          Projected Fielding Capability — {team} (2025–2026 Baseline)
        </h4>
        <span className="text-[11px] text-white/65 tabular-nums">
          {data.summary.errorsPer100Balls.toFixed(2)} err/100b · +{data.summary.directRunsSaved} saved / -{data.summary.directExtraRuns} conceded
        </span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {data.squadFielders.slice(0, 6).map((p) => (
          <div key={p.playerId} className="rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-[11px]">
            <span className="font-bold text-white">{p.name}</span>{" "}
            <span className={p.fraaDirect >= 0 ? "text-emerald-300" : "text-rose-300"}>
              ({p.fraaDirect >= 0 ? `+${p.fraaDirect.toFixed(1)}` : p.fraaDirect.toFixed(1)} FRAA)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
