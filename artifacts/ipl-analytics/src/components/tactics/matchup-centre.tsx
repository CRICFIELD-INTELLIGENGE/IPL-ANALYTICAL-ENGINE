import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, RefreshCw, Swords } from "lucide-react";
import { TEAM_REGISTRY } from "@/lib/team-context";
import type { HubTeam } from "@/lib/ipl-2027";
import { fetchTeamMatchup, type BattleSet, type MatchupLine, type MatchupWindow, type PhaseBattle, type PressureCard, type Record3, type TeamMatchup } from "@/lib/sim-api";
import "./matchup-centre.css";

const WINDOWS: [MatchupWindow, string][] = [["1", "Last season"], ["3", "Last 3 seasons"], ["5", "Last 5 seasons"], ["all", "All seasons"]];
const f1 = (x: number | null | undefined) => (x == null ? "—" : x.toFixed(1));
const f0 = (x: number | null | undefined) => (x == null ? "—" : x.toFixed(0));
const wl = (r: Record3) => `${r.won}–${r.lost}${r.noResult ? ` (${r.noResult} NR)` : ""}`;

/** Team vs Team Matchup Centre: completed IPL matches only, no simulation. */
export function MatchupCentre({ team, opponent, venue }: { team: HubTeam; opponent: HubTeam; venue: string }) {
  const [window, setWindow] = useState<MatchupWindow>("3");
  const [lens, setLens] = useState<"season" | "2027">("season");
  const [dir, setDir] = useState<"ab" | "ba">("ab");
  const q = useQuery({
    queryKey: ["team-matchup", team, opponent, venue, window, lens],
    queryFn: () => fetchTeamMatchup(team, opponent, venue || undefined, window, lens),
    enabled: team !== opponent, staleTime: 600000, retry: 1, placeholderData: (prev) => prev,
  });
  const d = q.data;
  const ok = d && d.team.short === team && d.opponent.short === opponent;
  const battle = ok ? d.phaseBattles[dir] : null;

  return <section className="mc tb-panel" id="matchup-centre" aria-labelledby="mc-title">
    <div className="mc-head">
      <div><span className="mc-kicker">TEAM VS TEAM · MATCHUP INTELLIGENCE</span><h2 id="mc-title">Where does {team} have the edge over {opponent}?</h2><p>Completed IPL matches only{ok ? ` · ${d.window.label}` : ""}. Who wins each phase, which players create the edge, and where each side is exposed.</p></div>
      <div className="mc-seg" role="group" aria-label="Analysis period">{WINDOWS.map(([w, l]) => <button key={w} aria-pressed={window === w} className={window === w ? "on" : ""} onClick={() => setWindow(w)}>{l}</button>)}</div>
    </div>

    {q.isError && !ok ? <div className="mc-empty" role="alert">The matchup could not load. <button onClick={() => q.refetch()}>Try again <RefreshCw size={11} /></button></div>
      : !ok ? <div className="mc-empty">Reading every ball {team} and {opponent} have played…</div>
      : <div className={q.isFetching ? "mc-body mc-stale" : "mc-body"}>
        <HeadToHead d={d} />

        <div className="mc-block">
          <div className="mc-block-head"><h3>Phase Battle Matrix</h3><div className="mc-seg small" role="group" aria-label="Battle direction"><button aria-pressed={dir === "ab"} className={dir === "ab" ? "on" : ""} onClick={() => setDir("ab")}>{team} batting vs {opponent} bowling</button><button aria-pressed={dir === "ba"} className={dir === "ba" ? "on" : ""} onClick={() => setDir("ba")}>{opponent} batting vs {team} bowling</button></div></div>
          <p className="mc-sub">Each side's record against every opponent in the window, the projection when they meet, and the balls they have actually played against each other.</p>
          <div className="mc-matrix" role="table" aria-label={`${battle!.batting} batting against ${battle!.bowling} bowling by phase`}>
            <div className="mc-row mc-row-head" role="row"><span role="columnheader">Phase</span><span role="columnheader">{battle!.batting} batting</span><span role="columnheader">{battle!.bowling} bowling</span><span role="columnheader">League</span><span role="columnheader">When they met</span><span role="columnheader">Projection</span><span role="columnheader">Edge</span></div>
            {battle!.phases.map(p => <PhaseRow key={p.key} p={p} bat={battle!.batting} bowl={battle!.bowling} />)}
          </div>
        </div>

        <div className="mc-block">
          <div className="mc-block-head"><h3>Player battles · {battle!.batting} batters vs {battle!.bowling} bowlers</h3><div className="mc-seg small" role="group" aria-label="Squads"><button aria-pressed={lens === "season"} className={lens === "season" ? "on" : ""} onClick={() => setLens("season")}>{d.window.to} XIs</button><button aria-pressed={lens === "2027"} className={lens === "2027" ? "on" : ""} onClick={() => setLens("2027")}>2027 retained squads</button></div></div>
          <p className="mc-sub">{d.playerBattles.note} IPL career head to head, minimum 10 balls; the edge allows for each batter's usual scoring and counts a dismissal as 20 runs.</p>
          <Battles set={d.playerBattles[dir]} />
        </div>

        <div className="mc-block">
          <div className="mc-block-head"><h3>Pressure performance</h3></div>
          <div className="mc-pressure">{[[d.team.short, d.pressure.team], [d.opponent.short, d.pressure.opponent]].map(([t, c]) => <Pressure key={t as string} team={t as string} c={c as PressureCard} />)}</div>
        </div>

        <div className="mc-block">
          <div className="mc-block-head"><h3><AlertTriangle size={13} /> Tactical vulnerabilities</h3></div>
          {d.vulnerabilities.length ? <ul className="mc-vulns">{d.vulnerabilities.map(v => <li key={v.title} className={v.severity === "High" ? "high" : ""}><span className="mc-sev">{v.severity}</span><div><b>{v.title}</b><small>{v.evidence}</small>{v.exploit && <em>{v.exploit}</em>}</div></li>)}</ul>
            : <p className="mc-sub">No weakness in this window clears the sample and size thresholds for either side. Nothing is shown rather than a guess.</p>}
        </div>

        <details className="mc-method"><summary>How this is calculated</summary><ul>{Object.entries(d.method).map(([k, v]) => <li key={k}>{v}</li>)}<li>Head to head and results come from matches with a result in the warehouse; margins come from the innings totals.</li><li>The 2027 view only covers players already retained or traded in. Auction buys are not included, and nothing here is a forecast.</li></ul></details>
      </div>}
  </section>;
}

function HeadToHead({ d }: { d: TeamMatchup }) {
  const h = d.headToHead, a = TEAM_REGISTRY[d.team.short as HubTeam], b = TEAM_REGISTRY[d.opponent.short as HubTeam];
  return <div className="mc-h2h">
    <div className="mc-h2h-score"><img src={a?.logoImg} alt="" /><div><strong>{h.window.won}<i>–</i>{h.window.lost}</strong><small>{d.team.short} v {d.opponent.short} · {d.window.label}{h.window.noResult ? ` · ${h.window.noResult} no result` : ""}</small></div><img src={b?.logoImg} alt="" /></div>
    <div className="mc-h2h-stats">
      <Stat label="All time" value={wl(h.allTime)} />
      {h.atVenue && d.venue && <Stat label={`At ${d.venue.name}`} value={h.atVenue.played ? wl(h.atVenue) : "Never met"} />}
      <Stat label={`${d.team.short} batting first`} value={h.teamBattingFirst.played ? wl(h.teamBattingFirst) : "—"} />
      <Stat label={`${d.team.short} chasing`} value={h.teamChasing.played ? wl(h.teamChasing) : "—"} />
    </div>
    {h.bySeason.length > 1 && <div className="mc-seasons" aria-label="Results by season">{h.bySeason.map(s => <span key={s.season}><b>{s.season}</b>{s.won}–{s.lost}</span>)}</div>}
    <ol className="mc-meetings" aria-label="Last meetings">{h.lastMeetings.map(m => <li key={m.date + m.venue}><span className={m.winner === d.team.short ? "w" : m.winner ? "l" : ""}>{m.winner ? `${m.winner} won` : "No result"}</span><small>{m.margin ? `by ${m.margin} · ` : ""}{m.date.replace(/\//g, "-")} · {m.venue ?? "Venue unknown"}</small></li>)}</ol>
  </div>;
}

function PhaseRow({ p, bat, bowl }: { p: PhaseBattle; bat: string; bowl: string }) {
  const L = (l: MatchupLine, eco = false) => <><b>{f1(l.runRate)}</b><small>{eco ? "econ" : "rpo"} · wkt/{f0(l.ballsPerWicket)}b</small><small>{f0(l.dotPct)}% dots · {f0(l.boundaryPct)}% 4s/6s</small></>;
  const pace = p.byType.find(t => t.type === "pace"), spin = p.byType.find(t => t.type === "spin");
  const edgeLabel = p.edge === "batting" ? `${bat} bat` : p.edge === "bowling" ? `${bowl} ball` : p.edge === "even" ? "Even" : "Too few balls";
  return <div className="mc-row-wrap">
    <div className="mc-row" role="row">
      <span role="cell" className="mc-phase"><b>{p.label}</b><small>Overs {p.overs}</small></span>
      <span role="cell">{L(p.batting)}<small className="mc-split">pace {f1(pace?.bat.runRate)} · spin {f1(spin?.bat.runRate)}</small></span>
      <span role="cell">{L(p.bowling, true)}<small className="mc-split">{f0(p.spinSharePct)}% spin · pace {f1(pace?.bowl.runRate)} · spin {f1(spin?.bowl.runRate)}</small></span>
      <span role="cell" className="mc-dim">{L(p.league)}</span>
      <span role="cell">{p.meetings.balls ? <><b>{f1(p.meetings.runRate)}</b><small>{p.meetings.balls} balls · wkt/{f0(p.meetings.ballsPerWicket)}b</small></> : <small>Not met in window</small>}</span>
      <span role="cell"><b>{f1(p.projected.runRate)}</b><small>wkt/{f0(p.projected.ballsPerWicket)}b</small></span>
      <span role="cell"><em className={`mc-edge ${p.edge}`}>{edgeLabel}</em></span>
    </div>
    <p className="mc-note">{p.note}{p.meetings.balls > 0 && p.meetings.balls < 60 ? " Head-to-head sample is small." : ""}</p>
  </div>;
}

function Battles({ set }: { set: BattleSet }) {
  if (!set.pairsWithHistory && !set.projections.length) return <p className="mc-sub">These squads have no batter–bowler pairs with 10 or more IPL balls, and no style record big enough to project from.</p>;
  const row = (b: BattleSet["batterWins"][number]) => <li key={b.batter + b.bowler}><div><b>{b.batter}</b><span>v {b.bowler}</span></div><small>{b.runs} off {b.balls} · {b.outs} out · SR {f0(b.strikeRate)} (usual {f0(b.batterCareerSR)}) · {f0(b.dotPct)}% dots · edge {b.edgePer100 > 0 ? "+" : ""}{f0(b.edgePer100)} runs/100 balls</small><em className={`mc-conf ${b.confidence.toLowerCase()}`}>{b.confidence} sample</em></li>;
  return <div className="mc-battles">
    <div><h4 className="bat">Batter on top</h4>{set.batterWins.length ? <ul>{set.batterWins.map(row)}</ul> : <p className="mc-sub">No pair where the batter clearly wins.</p>}</div>
    <div><h4 className="bowl">Bowler on top</h4>{set.bowlerWins.length ? <ul>{set.bowlerWins.map(row)}</ul> : <p className="mc-sub">No pair where the bowler clearly wins.</p>}</div>
    {set.projections.length > 0 && <div className="mc-proj"><h4>Never met: style projection <small>not head-to-head evidence</small></h4><ul>{set.projections.map(p => <li key={p.batter + p.bowler}><div><b>{p.batter}</b><span>v {p.bowler} ({p.style})</span></div><small>SR {f0(p.strikeRate)} against {p.style.toLowerCase()} over {p.balls} balls vs {f0(p.batterCareerSR)} overall{p.ballsPerOut ? ` · out every ${f0(p.ballsPerOut)} balls` : ""}</small><em className={p.diffSR < 0 ? "mc-conf bowl" : "mc-conf bat"}>{p.diffSR < 0 ? "Bowler style favoured" : "Batter favoured"}</em></li>)}</ul></div>}
  </div>;
}

function Pressure({ team, c }: { team: string; c: PressureCard }) {
  const pct = (x: number | null) => (x == null ? "—" : `${Math.round(x * 100)}%`);
  const r = c.results;
  return <div className="mc-press"><h4><Swords size={12} /> {team}</h4>
    <div><span>Batting under pressure</span><b>{f1(c.batting.pressure.runRate)} rpo</b><small>{pct(c.batting.ratio)} of calm-ball rate (league {pct(c.batting.leagueRatio)}) · wkt every {f0(c.batting.pressure.ballsPerWicket)} balls · {c.batting.pressure.balls} balls</small></div>
    <div><span>Bowling under pressure</span><b>{f1(c.bowling.pressure.runRate)} econ</b><small>{pct(c.bowling.ratio)} of calm-ball rate (league {pct(c.bowling.leagueRatio)}) · wkt every {f0(c.bowling.pressure.ballsPerWicket)} balls · {c.bowling.pressure.balls} balls</small></div>
    <div className="mc-press-results"><Stat label="Chasing" value={wl(r.chasing)} /><Stat label="Defending" value={wl(r.defending)} /><Stat label="Close games" value={r.close.played ? wl(r.close) : "—"} /></div>
  </div>;
}

function Stat({ label, value }: { label: string; value: string }) { return <div className="mc-stat"><small>{label}</small><b>{value}</b></div>; }
