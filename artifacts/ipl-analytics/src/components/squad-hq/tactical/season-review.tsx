// Season Review: every match of the season, recurring problems, and the A–F tactical case study for one match.
import { useEffect, useState } from "react";
import { SubTabBar } from "./sub-tabs";
import { Link } from "wouter";
import { Rewind, Swords, Target } from "lucide-react";
import { btn, btnHi, panel, sel, Title } from "../hq-shared";
import { useCaseStudy, useSeasonReview, useTacticalSeasons, withReturn, type CaseStudy, type MatchRow } from "@/lib/tactical-api";
import { box, cell, Chip, EdgeBar, Failed, fmt, Loading, readParam, Table, writeParams } from "./evidence";

export function WinProbLine({ points, height = 70 }: { points: { over: number; us: number }[]; height?: number }) {
  if (points.length < 2) return null;
  const w = 300, maxO = Math.max(20, ...points.map((p) => p.over));
  const xy = points.map((p) => `${(p.over / maxO) * w},${height - (p.us / 100) * height}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="h-[70px] w-full" role="img" aria-label="Our chase win probability by over">
      <line x1="0" x2={w} y1={height / 2} y2={height / 2} stroke="rgba(255,255,255,0.15)" strokeDasharray="3 3" />
      <polyline points={xy} fill="none" stroke="var(--team-accent)" strokeWidth="2" />
    </svg>
  );
}

const PROBLEM_LABEL: Record<string, string> = { bat0: "PP bat", bat1: "Mid bat", bat2: "Death bat", bowl0: "PP bowl", bowl1: "Mid bowl", bowl2: "Death bowl" };

export default function SeasonReviewSection({ team, season, onWarRoom }: { team: string; season?: number; onWarRoom: (opp: string) => void }) {
  const review = useSeasonReview(team, season);
  const [matchId, setMatchId] = useState<string | null>(() => readParam("match"));
  const [view, setView] = useState<"timeline" | "case" | "recurring">("timeline");
  useEffect(() => { writeParams({ match: matchId }); }, [matchId]);
  // A different team or season resets the selected match unless it belongs to the new list.
  useEffect(() => {
    const all = [...(review.data?.league ?? []), ...(review.data?.playoffs ?? [])];
    if (review.data && (!matchId || !all.some((m) => m.matchId === matchId))) setMatchId(all[0]?.matchId ?? null);
  }, [review.data, matchId]);

  if (review.isError) return <Failed error={review.error} />;
  if (!review.data) return <Loading what={`${team} season review`} />;
  const r = review.data;

  const chip = (m: MatchRow) => (
    <button key={m.matchId} type="button" onClick={() => { setMatchId(m.matchId); setView("case"); }} aria-pressed={matchId === m.matchId} title={`${m.date} · ${m.venue} · ${m.result}`}
      className={`rounded-md border px-2 py-1.5 text-left text-[11px] font-bold transition-colors ${matchId === m.matchId ? "border-[var(--team-accent)] bg-[var(--team-accent)]/20 text-white" : m.won ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-100 hover:border-emerald-300" : m.won === false ? "border-rose-400/35 bg-rose-500/10 text-rose-100 hover:border-rose-300" : "border-white/15 bg-white/5 text-white/70"}`}>
      <span className="block">vs {m.opponent} · {m.won === null ? "NR" : m.won ? "W" : "L"}</span>
      <span className="block text-[9px] font-medium text-white/50">{m.date.slice(5).replace("/", "-")}{m.problems.length ? ` · ${m.problems.length} issue${m.problems.length > 1 ? "s" : ""}` : ""}</span>
    </button>
  );

  const all = [...r.league, ...r.playoffs];
  const idx = all.findIndex((m) => m.matchId === matchId);
  const pick = "h-7 rounded-lg border border-white/10 bg-transparent px-2 text-[11px] font-semibold text-white/70 [&>option]:bg-[#0b1220]";
  return (
    <div className="space-y-4">
      <SubTabBar label="Season review views" value={view} onChange={(v) => setView(v as typeof view)} tabs={[["timeline", "Match timeline"], ["case", "Case study"], ["recurring", "Recurring problems"]]} />
      <div hidden={view !== "timeline"} className="space-y-4">
      <section className={panel} aria-label="Season match timeline">
        <Title right={
          <div className="flex flex-wrap items-center gap-2">
            
          </div>
        }>
          {r.season} Match-by-Match Timeline · {r.record.won}W {r.record.lost}L{r.record.noResult ? ` ${r.record.noResult}NR` : ""}
        </Title>
        <p className="mt-1 text-[10px] font-medium text-white/35">Click a match to open its case study. An issue is a phase 1.5+ runs an over worse than league par.</p>
        <div className="mt-3 flex flex-wrap gap-1.5">{r.league.map(chip)}</div>
        {r.playoffs.length > 0 && <div className="mt-2 flex flex-wrap items-center gap-1.5"><span className="text-[10px] font-bold uppercase text-white/50">Playoffs</span>{r.playoffs.map(chip)}</div>}
      </section>

      </div>
      <div hidden={view !== "recurring"} className="space-y-4">
      <section className={panel} aria-label="Recurring problems">
        <Title>Recurring vs one-off problems</Title>
        <p className="mt-1 text-[10px] font-medium text-white/35">Recurring means an issue in 4+ matches; fewer is a one-off.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {r.recurring.map((p) => (
            <div key={p.key} className={`${box} p-2.5 text-xs`}>
              <div className="flex items-center justify-between gap-2"><b className="text-white">{p.label}</b>{p.recurring ? <Chip tone="bad">Recurring</Chip> : p.matches ? <Chip>One-off ({p.matches})</Chip> : <Chip tone="good">No issue</Chip>}</div>
              <div className="mt-1 text-[11px] text-white/65">{p.matches} match{p.matches === 1 ? "" : "es"} · lost {p.lostOfThose} · season {fmt(p.seasonRpo)} rpo vs league {fmt(p.league)} ({p.balls} balls)</div>
              {p.matchIds.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{p.matchIds.map((id) => { const m = [...r.league, ...r.playoffs].find((x) => x.matchId === id); return <button key={id} type="button" className="rounded bg-white/5 px-1.5 text-[10px] text-white/70 hover:text-white" onClick={() => { setMatchId(id); setView("case"); }}>vs {m?.opponent}</button>; })}</div>}
            </div>
          ))}
        </div>
      </section>

      </div>
      <div hidden={view !== "case"} className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/5 bg-white/[0.02] px-3 py-2">
          <span className="text-[9px] font-black uppercase tracking-widest text-white/30">Match</span>
          <button type="button" aria-label="Previous match" disabled={idx <= 0} onClick={() => setMatchId(all[idx - 1].matchId)} className={`${pick} w-7 px-0 disabled:opacity-30`}>←</button>
          <select aria-label="Choose match" value={matchId ?? ""} onChange={(e) => setMatchId(e.target.value)} className={pick}>
            {all.map((m) => <option key={m.matchId} value={m.matchId}>{m.date.slice(5).replace("/", "-")} · vs {m.opponent} · {m.won === null ? "NR" : m.won ? "W" : "L"}</option>)}
          </select>
          <button type="button" aria-label="Next match" disabled={idx < 0 || idx >= all.length - 1} onClick={() => setMatchId(all[idx + 1].matchId)} className={`${pick} w-7 px-0 disabled:opacity-30`}>→</button>
          <span className="ml-auto text-[10px] text-white/35">{r.season} season · pick any match, or click one on the timeline</span>
        </div>
        {matchId && <CaseStudyPanel team={team} matchId={matchId} onWarRoom={onWarRoom} />}
      </div>
    </div>
  );
}

function CaseStudyPanel({ team, matchId, onWarRoom }: { team: string; matchId: string; onWarRoom: (opp: string) => void }) {
  const q = useCaseStudy(team, matchId);
  if (q.isError) return <Failed error={q.error} />;
  if (!q.data) return <section className={panel}><Loading what="match case study" /></section>;
  const d = q.data, m = d.match;
  return (
    <section className={panel} aria-label="Match tactical case study">
      <Title>
        Case study · {team} vs {m.opponent} · {m.date}
      </Title>
      <p className="mt-1 text-[12px] text-white/70">{m.venue} · <b className={m.won ? "text-emerald-300" : m.won === false ? "text-rose-300" : "text-white"}>{m.result}</b> · {team} {m.score.us} · {m.opponent} {m.score.them}{m.toss ? ` · ${m.toss.won ? `${team} won the toss` : `${m.opponent} won the toss`} and chose to ${m.toss.decision}` : ""}</p>

      <div className="mt-3 grid gap-3 xl:grid-cols-2">
        <Card letter="A" title="What happened?">
          <Table head={["Phase", `${team} batting`, "vs league", `${team} bowling`, "vs league"]}>
            {m.phases.map((p) => (
              <tr key={p.phase}>
                <td className={`${cell} font-bold text-white`}>{p.phase}</td>
                <td className={`${cell} font-mono`}>{p.bat ? `${p.bat.rpo} rpo · ${p.bat.wkts}w` : "—"}</td>
                <td className={cell}>{p.bat && <EdgeBar edge={p.bat.edge} />}</td>
                <td className={`${cell} font-mono`}>{p.bowl ? `${p.bowl.rpo} rpo · ${p.bowl.wkts}w` : "—"}</td>
                <td className={cell}>{p.bowl && <EdgeBar edge={p.bowl.edge} />}</td>
              </tr>
            ))}
          </Table>
          {m.winProbability ? (
            <div className="mt-2">
              <div className="text-[10px] uppercase text-white/50">{team} win probability during the chase</div>
              <WinProbLine points={m.winProbability} />
              <ul className="mt-1 space-y-0.5 text-[11px] text-white/75">
                {m.turningPoints.map((t) => <li key={t.over}><b className={t.delta > 0 ? "text-emerald-300" : "text-rose-300"}>{t.delta > 0 ? "+" : ""}{t.delta} pts</b> in over {t.over}: {t.detail}</li>)}
              </ul>
            </div>
          ) : <p className="mt-2 text-[11px] text-white/50">No chase on record, so no win-probability curve.</p>}
        </Card>

        <Card letter="B" title="What worked?">
          <List items={d.whatWorked.players.map((p) => `${p.name} (${p.role === "bat" ? "bat" : "bowl"}) ${p.line} · +${p.vsPar} runs vs par`)} empty="Nobody was clearly above par." />
          {d.whatWorked.partnership && <p className="mt-1 text-[11px] text-white/75">Best partnership: <b className="text-white">{d.whatWorked.partnership.batters}</b> {d.whatWorked.partnership.runs} off {d.whatWorked.partnership.balls}</p>}
          {d.whatWorked.bowlingPairs.length > 0 && <p className="mt-1 text-[11px] text-white/75">Tightest bowling pair (consecutive overs): {d.whatWorked.bowlingPairs.slice(0, 2).map((p) => `${p.label} ${p.rpo} rpo, ${p.wkts}w (${p.legal} balls)`).join(" · ")}</p>}
        </Card>

        <Card letter="C" title="What went wrong?">
          <div className="flex flex-wrap gap-1">{d.whatWentWrong.phases.length ? d.whatWentWrong.phases.map((p) => <Chip key={p} tone="bad">{p}</Chip>) : <Chip tone="good">No phase 1.5+ rpo below par</Chip>}</div>
          <List items={d.whatWentWrong.players.map((p) => `${p.name} (${p.role}) ${p.line} · ${p.vsPar} vs par`)} empty="" />
          {d.whatWentWrong.expensiveOvers.length > 0 && <p className="mt-1 text-[11px] text-white/75">Expensive overs: {d.whatWentWrong.expensiveOvers.map((o) => `over ${o.over} ${o.bowler} (${o.runs})`).join(", ")}</p>}
          {d.whatWentWrong.bowlersWithOversLeft.length > 0 && <p className="mt-1 text-[11px] text-amber-200">Allocation: {d.whatWentWrong.bowlersWithOversLeft.map((b) => `${b.name} bowled ${b.overs} over${b.overs === 1 ? "" : "s"} while above par (+${b.vsPar})`).join("; ")}</p>}
          {d.whatWentWrong.spin && <p className="mt-1 text-[11px] text-white/60">Spin: first over {fmt(d.whatWentWrong.spin.firstSpinOver)}, {d.whatWentWrong.spin.spinOvers} spin overs.</p>}
        </Card>

        <Card letter="D" title={`What did other teams do better vs ${m.opponent}?`}>
          <Table head={["Dimension", team, "Others", "Best rival"]}>
            {d.othersVsSameOpponent.rows.map((x) => (
              <tr key={x.dimension}>
                <td className={`${cell} text-white`}>{x.dimension}</td>
                <td className={`${cell} font-mono`}>{fmt(x.ours)}</td>
                <td className={`${cell} font-mono text-white/70`}>{fmt(x.others)} <span className="text-[10px] text-white/40">({x.othersBalls}b)</span></td>
                <td className={`${cell} font-mono`}>{x.best ? `${x.best.team} ${fmt(x.best.rpo)}` : "—"}{x.best && <span className="text-[10px] text-white/40"> ({x.best.balls}b)</span>}</td>
              </tr>
            ))}
          </Table>
          <p className="mt-1 text-[10px] text-white/50">{d.othersVsSameOpponent.note} Runs per over; bowling lower is better.</p>
          <button type="button" className={`${btn} mt-2`} onClick={() => onWarRoom(m.opponent)}><Swords className="h-3 w-3" /> Full War Room vs {m.opponent}</button>
        </Card>

        <Card letter="E" title="What could have been done differently?">
          <p className="text-[11px] text-white/70">{d.alternatives.note}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {d.alternatives.replay && (
              <Link href={withReturn(`/ai-analyst/decision-replay?match=${d.alternatives.replay.matchId}`)} className={btnHi}>
                <Rewind className="h-3 w-3" /> Investigate decision ({d.alternatives.replay.ours ? `${team}'s` : `${d.alternatives.replay.fieldingCaptain}'s`} captaincy)
              </Link>
            )}
            {d.alternatives.strategySim && (
              <Link href={withReturn(`/ai-analyst/strategy-sim?bat=${d.alternatives.strategySim.bat}&bowl=${d.alternatives.strategySim.bowl}&season=${d.alternatives.strategySim.season}`)} className={btn}>
                <Target className="h-3 w-3" /> Strategy Simulator
              </Link>
            )}
          </div>
        </Card>

        <Card letter="F" title="What does this mean for 2027?">
          {d.for2027.length === 0 ? <p className="text-[11px] text-white/60">No phase was a problem in this match.</p> : d.for2027.map((f) => (
            <div key={f.problem} className="mb-2 text-[11px]">
              <div className="flex items-center gap-2"><b className="text-white">{f.problem}</b>{f.coveredInternally ? <Chip tone="good">Retained option exists</Chip> : <Chip tone="bad">No retained option at par</Chip>}</div>
              <div className="text-white/65">League par {f.metric} {f.league}. Retained (IPL career, 60+ balls): {f.retainedOptions.length ? f.retainedOptions.map((o) => `${o.name} ${o.value}${o.better ? "✓" : ""}`).join(", ") : "none with enough balls"}</div>
            </div>
          ))}
          <p className="text-[10px] text-white/35">One match is a symptom. The season view is in the 2027 Playbook.</p>
        </Card>
      </div>
    </section>
  );
}

function Card({ letter, title, children }: { letter: string; title: string; children: React.ReactNode }) {
  return (
    <div className={`${box} p-3`}>
      <div className="mb-2 flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-wide text-white"><span className="flex h-5 w-5 items-center justify-center rounded bg-[var(--team-accent)] text-[11px] text-[var(--team-ink,#fff)]">{letter}</span>{title}</div>
      {children}
    </div>
  );
}
const List = ({ items, empty }: { items: string[]; empty: string }) => items.length ? <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-white/80">{items.map((t) => <li key={t}>{t}</li>)}</ul> : empty ? <p className="text-[11px] text-white/50">{empty}</p> : null;


