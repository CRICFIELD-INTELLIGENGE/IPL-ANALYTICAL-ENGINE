import { useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Info } from "lucide-react";
import { panel, sel, Title } from "./hq-shared";

// Mirrors SeasonImpact in artifacts/api-server/src/lib/fielding-season-impact.ts.
interface TeamImpact {
  team: string; teamCode: string; played: number; wins: number; points: number;
  actualNrr: number; adjustedNrr: number; nrrChange: number; actualPosition: number; adjustedPosition: number;
  leakageRuns: number; removedAgainst: number; removedFor: number; drops: number; wicketImpactRuns: number; computedNrr: number;
}
interface MatchImpact { matchId: string; date: string; opponent: string; runs: number; nrrGain: number; resultReversed: boolean }
interface SeasonImpact {
  season: string; scenario: string; matches?: MatchImpact[]; teams: TeamImpact[]; seasons?: string[];
  checks: { leagueMatches: number; noResults: number; maxComputedNrrGap: number; positionsReproduced: boolean; recordedResultsContradicted: number; errorBalls: number; excludedFalsePositives: number; commentary?: { avgCoveragePct: number; matchesBelow90: number } | null };
  model: { observedCatchConversion: number; replacementRunsPerBall: number };
}
interface StaticFile { generatedAt: string; seasons: Record<string, SeasonImpact>; singleTeam: Record<string, Record<string, SeasonImpact>> }

// Points tables list franchises under their current names; older seasons use older codes (KXIP, DD, and DC for Deccan).
const FRANCHISE: Record<string, string> = {
  CSK: "Chennai Super Kings", DC: "Delhi Capitals", GT: "Gujarat Titans", KKR: "Kolkata Knight Riders", LSG: "Lucknow Super Giants",
  MI: "Mumbai Indians", PBKS: "Punjab Kings", RCB: "Royal Challengers Bengaluru", RR: "Rajasthan Royals", SRH: "Sunrisers Hyderabad",
};
const ACCOUNTING_SEASONS = ["2024", "2025", "2026"];
const ALL_SEASONS = Array.from({ length: 19 }, (_, i) => String(2026 - i));
const signed = (n: number, d = 3) => `${n > 0 ? "+" : ""}${n.toFixed(d)}`;
const ord = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;

class NotInSeason extends Error { constructor(team: string, season: string) { super(`${team} did not play in the ${season} season.`); } }
// League seasons each current franchise played (GT/LSG from 2022, SRH from 2013; CSK and RR sat out 2016–17).
const playedSeason = (team: string, y: string) => {
  const n = Number(y);
  if (team === "GT" || team === "LSG") return n >= 2022;
  if (team === "SRH") return n >= 2013;
  if (team === "CSK" || team === "RR") return n !== 2016 && n !== 2017;
  return true;
};

async function loadImpact(season: string, team: string | null): Promise<SeasonImpact & { source: "live" | "snapshot"; generatedAt?: string }> {
  try {
    const res = await fetch(`/api/fielding/season-impact?season=${season}${team ? `&team=${encodeURIComponent(team)}` : ""}`);
    if (res.ok) return { ...(await res.json()), source: "live" };
    // A definite answer from the API (the franchise did not play that season) is not an outage: never mask it with the snapshot.
    if (res.status === 404 && team && (await res.json().catch(() => null))?.error === "team_not_in_season") throw new NotInSeason(team, season);
  } catch (e) { if (e instanceof NotInSeason) throw e; /* network failure: fall through to the labelled snapshot */ }
  const res = await fetch("/data/fielding-season-impact.json");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const file = (await res.json()) as StaticFile;
  const hit = team ? file.singleTeam[season]?.[team] : file.seasons[season];
  if (!hit) throw new Error(team ? "single-team scenario for this season needs the live API" : "season not in snapshot");
  return { ...hit, source: "snapshot", generatedAt: file.generatedAt };
}

export function FieldingSeasonImpact({ team }: { team: string }) {
  const [season, setSeason] = useState("2026");
  // Default: only this franchise's errors removed (the other sides move only in games against it).
  const [onlyTeam, setOnlyTeam] = useState(true);
  const { data, isLoading, error } = useQuery({
    queryKey: ["fielding-season-impact", season, onlyTeam ? team : "all"],
    queryFn: () => loadImpact(season, onlyTeam ? team : null),
    staleTime: 300_000,
  });
  const me = data?.teams.find((t) => t.team === (FRANCHISE[team] ?? team));
  const accounting = useQueries({
    queries: ACCOUNTING_SEASONS.map((y) => ({ queryKey: ["fielding-season-impact", y, team], queryFn: () => loadImpact(y, team), staleTime: 300_000 })),
  });

  return (
    <div className="space-y-4">
      <section className={panel}>
        <Title
          right={
            <div className="flex flex-wrap items-center gap-2">
              <select className={sel} value={season} onChange={(e) => setSeason(e.target.value)} aria-label="Season">
                {(data?.seasons ?? ALL_SEASONS).filter((s) => playedSeason(team, s)).sort().reverse().map((s) => <option key={s} value={s}>IPL {s}</option>)}
              </select>
              <select className={sel} value={onlyTeam ? "team" : "all"} onChange={(e) => setOnlyTeam(e.target.value === "team")} aria-label="Scenario">
                <option value="all">All franchises' errors removed</option>
                <option value="team">Only {team}'s errors removed</option>
              </select>
            </div>
          }
        >
          Season Impact — fielding-adjusted NRR
        </Title>
        <p className="mt-2 flex items-start gap-1.5 rounded-md border border-amber-400/30 bg-amber-500/10 p-2 text-[11px] text-amber-100">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            <strong>Scenario, not an official table.</strong> {data?.scenario ?? "Recorded fielding errors are removed from the scorecard."} League stage only; playoffs excluded.
          </span>
        </p>
      </section>

      {isLoading && <section className={panel}><p className="text-xs text-white/60">Loading season impact…</p></section>}
      {error && <section className={panel}><p className="text-xs text-rose-300">Season impact unavailable: {(error as Error).message}</p></section>}

      {data && (
        <>
          {me && (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-lg border border-white/10 bg-[#081325]/80 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">1 · Direct fielding leakage</p>
                <p className="mt-1 text-xl font-black tabular-nums text-rose-300">{me.leakageRuns} runs</p>
                <p className="mt-0.5 text-[10px] text-white/50">Extra runs from {team}'s misfields, overthrows, throws and keeper byes. Rule per incident: overthrow = runs beyond the first (max 4); misfield = 2 on a four, 1 on a two or three.</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#081325]/80 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">2 · Recorded-ball adjustment</p>
                <p className="mt-1 text-xl font-black tabular-nums text-white">−{me.removedAgainst} conceded · −{me.removedFor} scored</p>
                <p className="mt-0.5 text-[10px] text-white/50">Runs taken off the scorecard: leakage balls plus runs off dropped-chance balls, each ball once and never more than it recorded. Only this moves NRR.</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#081325]/80 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">3 · Counterfactual wicket impact <span className="text-amber-300">(model estimate)</span></p>
                <p className="mt-1 text-xl font-black tabular-nums text-amber-300">{signed(me.wicketImpactRuns, 1)} runs · {me.drops} drops</p>
                <p className="mt-0.5 text-[10px] text-white/50">
                  P(catch) {(data.model.observedCatchConversion * 100).toFixed(1)}% (season's observed conversion) × the reprieved batter's later runs minus a replacement at {data.model.replacementRunsPerBall.toFixed(2)} runs/ball. Not in NRR.
                </p>
              </div>
            </div>
          )}
          <p className="text-[10px] text-white/50">The three figures measure different things and are never added together.</p>

          <section className={panel}>
            <Title right={<span className="text-[10px] text-white/50">Only {team}'s errors removed · each ball counted once</span>}>
              {team} run accounting, 2024–2026
            </Title>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                    <th className="py-2">Season</th>
                    <th className="py-2 text-right">Direct runs</th>
                    <th className="py-2 text-right">Catch-ball runs</th>
                    <th className="py-2 text-right">Total debit</th>
                    <th className="py-2 text-right">Actual NRR</th>
                    <th className="py-2 text-right">Adjusted NRR</th>
                    <th className="py-2 text-right">Place</th>
                  </tr>
                </thead>
                <tbody>
                  {accounting.map((q, i) => {
                    const t = q.data?.teams.find((x) => x.team === (FRANCHISE[team] ?? team));
                    return (
                      <tr key={ACCOUNTING_SEASONS[i]} className="border-b border-white/5">
                        <td className="py-2 font-bold text-white">{ACCOUNTING_SEASONS[i]}</td>
                        {t ? (
                          <>
                            <td className="py-2 text-right tabular-nums text-white/80">{t.leakageRuns}</td>
                            <td className="py-2 text-right tabular-nums text-white/80">{t.removedAgainst - t.leakageRuns}</td>
                            <td className="py-2 text-right tabular-nums font-bold text-amber-300">{t.removedAgainst}</td>
                            <td className="py-2 text-right tabular-nums text-white/80">{signed(t.actualNrr)}</td>
                            <td className="py-2 text-right tabular-nums text-white">{signed(t.adjustedNrr)}</td>
                            <td className="py-2 text-right tabular-nums text-white">{ord(t.actualPosition)} → {ord(t.adjustedPosition)}</td>
                          </>
                        ) : (
                          <td colSpan={6} className="py-2 text-right text-white/50">{q.isLoading ? "Loading…" : q.error ? "Unavailable" : `${team} did not play`}</td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[10px] text-white/50">Direct runs: rule-valued leakage from misfields, overthrows, throws and keeper byes. Catch-ball runs: the runs scored off the ball where a catch went down. No ball counts in both.</p>
          </section>

          {data.matches && data.matches.length > 0 && (
            <section className={panel}>
              <Title right={<span className="text-[10px] text-white/50">● 5+ runs · ⚑ removing them would reverse the result (kept as played)</span>}>
                Games behind {team}'s NRR change, IPL {data.season}
              </Title>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                      <th className="py-2">Date</th>
                      <th className="py-2">Opponent</th>
                      <th className="py-2 text-right">Runs</th>
                      <th className="py-2 text-right">Season NRR gain</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.matches.map((m) => (
                      <tr key={m.matchId} className="border-b border-white/5">
                        <td className="py-1.5 tabular-nums text-white/70">{m.date}</td>
                        <td className="py-1.5 text-white">
                          v {data.teams.find((t) => t.team === m.opponent)?.teamCode ?? m.opponent}
                          {m.runs >= 5 && <span className="text-amber-300"> ●</span>}
                          {m.resultReversed && <span className="text-rose-300" title="Adjusted totals would reverse the result; the real result is kept"> ⚑</span>}
                        </td>
                        <td className="py-1.5 text-right tabular-nums text-amber-300">{m.runs}</td>
                        <td className="py-1.5 text-right tabular-nums text-emerald-300">{signed(m.nrrGain)}</td>
                      </tr>
                    ))}
                    <tr className="font-bold">
                      <td className="py-2 text-white" colSpan={2}>Total</td>
                      <td className="py-2 text-right tabular-nums text-amber-300">{data.matches.reduce((n, m) => n + m.runs, 0)}</td>
                      <td className="py-2 text-right tabular-nums text-emerald-300">{me ? signed(me.nrrChange) : ""}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[10px] text-white/50">Per-game gains use the season's overs bowled as the denominator, so they add up to the season change (rounding aside).</p>
            </section>
          )}

          <section className={panel}>
            <Title right={<span className="text-[10px] text-white/50">{data.source === "live" ? "Live warehouse" : `Snapshot ${data.generatedAt}`} · official points, results and actual NRR</span>}>
              IPL {data.season} — actual vs adjusted
            </Title>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                    <th className="py-2">Pos</th>
                    <th className="py-2">Team</th>
                    <th className="py-2 text-right">Pts</th>
                    <th className="py-2 text-right">W</th>
                    <th className="py-2 text-right">Actual NRR</th>
                    <th className="py-2 text-right">Adjusted NRR</th>
                    <th className="py-2 text-right">Change</th>
                    <th className="py-2 text-right">Adj. pos</th>
                    <th className="py-2 text-right" title="Runs removed from what the team conceded (its own errors)">Conceded −</th>
                    <th className="py-2 text-right" title="Runs removed from what the team scored (opponents' errors)">Scored −</th>
                  </tr>
                </thead>
                <tbody>
                  {data.teams.map((t) => {
                    const moved = t.adjustedPosition - t.actualPosition;
                    return (
                      <tr key={t.team} className={`border-b border-white/5 ${t === me ? "bg-[var(--team-accent)]/15 font-bold" : ""}`}>
                        <td className="py-2 tabular-nums text-white/75">{t.actualPosition}</td>
                        <td className="py-2 text-white">{t.teamCode}</td>
                        <td className="py-2 text-right tabular-nums text-white">{t.points}</td>
                        <td className="py-2 text-right tabular-nums text-white/70">{t.wins}</td>
                        <td className="py-2 text-right tabular-nums text-white/80">{signed(t.actualNrr)}</td>
                        <td className="py-2 text-right tabular-nums text-white">{signed(t.adjustedNrr)}</td>
                        <td className={`py-2 text-right tabular-nums ${t.nrrChange > 0 ? "text-emerald-300" : t.nrrChange < 0 ? "text-rose-300" : "text-white/50"}`}>{signed(t.nrrChange)}</td>
                        <td className="py-2 text-right tabular-nums text-white">
                          {ord(t.adjustedPosition)}
                          {moved !== 0 && <span className={moved < 0 ? "text-emerald-300" : "text-rose-300"}> {moved < 0 ? "▲" : "▼"}{Math.abs(moved)}</span>}
                        </td>
                        <td className="py-2 text-right tabular-nums text-white/70">{t.removedAgainst}</td>
                        <td className="py-2 text-right tabular-nums text-white/70">{t.removedFor}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {me && (
              <p className="mt-3 text-xs text-white/80">
                {team}: {ord(me.actualPosition)} on {signed(me.actualNrr)} → {ord(me.adjustedPosition)} on {signed(me.adjustedNrr)} in this scenario.
              </p>
            )}
          </section>

          <section className={panel}>
            <div className="flex items-start gap-2 text-[11px] text-white/70">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--team-accent)]" />
              <div className="space-y-1">
                <p>
                  <strong className="text-white">How it works.</strong> Actual NRR is the official figure. Adjusted NRR adds the change from recomputing every league match with the removed runs: a run taken off one side's total comes off the other side's conceded, so both teams move. Balls faced, points and results stay as played; teams are ranked on points, then wins, then NRR.
                </p>
                <p>
                  <strong className="text-white">Checks for {data.season}.</strong> {data.checks.leagueMatches} league matches ({data.checks.noResults} no result).
                  NRR recomputed from ball data is within {data.checks.maxComputedNrrGap.toFixed(3)} of the official figure (rain-reduced matches count full overs here).
                  {data.checks.positionsReproduced ? " Official positions reproduced." : " Official positions NOT reproduced: treat positions with care."}
                  {data.checks.commentary && ` Commentary covers ${data.checks.commentary.avgCoveragePct}% of deliveries on average (${data.checks.commentary.matchesBelow90} match${data.checks.commentary.matchesBelow90 === 1 ? "" : "es"} below 90%); an error the commentary did not mention is not counted, so a low count is not proof of clean fielding.`}
                  {" "}{data.checks.errorBalls} error balls used; {data.checks.excludedFalsePositives} keyword matches dropped as misreads. Removing runs would reverse {data.checks.recordedResultsContradicted} recorded results; results are kept as played.
                </p>
                <p>
                  <strong className="text-white">Limits.</strong> Incidents come from keyword matching on ball-by-ball commentary, not video review: a sample of 40 found about 1 in 6 misread (now filtered by pattern). A wider drop vocabulary ("palmed over", "can't hold on", "gets a life") was added after it missed a published register's drop-to-six balls; errors the commentary doesn't mention are still missed. Leakage values per incident are rules, not measurements.
                </p>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
