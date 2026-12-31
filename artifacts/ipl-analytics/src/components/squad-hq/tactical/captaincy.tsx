// Captaincy Intelligence: observed bowling-resource behaviour over a season vs the league, plus Decision Replay
// links for every match (simulated alternatives live in AI Analyst, not here).
import { Tabbed } from "./sub-tabs";
import { useState } from "react";
import { Link } from "wouter";
import { Rewind } from "lucide-react";
import { panel, sel, Title } from "../hq-shared";
import { useCaptaincy, useTacticalSeasons, withReturn, type Captaincy, type CaptaincyView } from "@/lib/tactical-api";
import { box, cell, Chip, Failed, fmt, Loading, readParam, Table } from "./evidence";

const ROWS: { key: keyof CaptaincyView; label: string; unit: string; note: string }[] = [
  { key: "meanFirstSpinOver", label: "Early spin utilisation", unit: "first spin over", note: "Mean over in which spin first came on" },
  { key: "earlySpinPct", label: "Spin by over 4", unit: "% of innings", note: "" },
  { key: "spinOverPct", label: "Spin share", unit: "% of overs", note: "" },
  { key: "spinAwayFromBatPct", label: "Matchup utilisation", unit: "% of spin overs", note: "Spin turning away from the batter on strike" },
  { key: "deathAceSavedPct", label: "Death-over preservation", unit: "% of innings", note: "Main death bowler still had overs at over 16" },
  { key: "keptOnAfterExpensivePct", label: "Response after expensive overs", unit: "% bowled again", note: "After an over of 12+" },
  { key: "predictabilityPct", label: "Tactical predictability", unit: "% same bowler per over", note: "Higher = easier for the opposition to plan for" },
];

export default function CaptaincySection({ team, season, embedded }: { team: string; season?: number; embedded?: boolean }) {
  const q = useCaptaincy(team, season);
  if (q.isError) return <Failed error={q.error} />;
  if (!q.data) return <section className={panel}><Loading what="captaincy intelligence" /></section>;
  const d = q.data, o = d.observed;
  return (
    <div className="space-y-4">
      <Tabbed label="Captaincy views" tabs={[["behaviour", "Behaviour"], ["decisions", "Toss & promotions"], ["rotation", "Bowling rotation"], ["replays", "Decision replays"]]} panes={[
        <>
      <section className={panel} aria-label="Captaincy behaviour">
        <Title>Captaincy & Tactics · {team} {d.season}</Title>
        <Table className="mt-3" head={["Behaviour", team, "League (mean of sides)", "Definition"]}>
          {ROWS.map((r) => {
            const a = o.ours[r.key], b = o.league[r.key];
            return (
              <tr key={r.key}>
                <td className={`${cell} font-bold text-white`}>{r.label}<div className="text-[10px] font-normal text-white/45">{r.unit}</div></td>
                <td className={`${cell} font-mono text-white`}>{fmt(a)}</td>
                <td className={`${cell} font-mono text-white/70`}>{fmt(b)}{a !== null && b !== null && <span className={`ml-1 text-[10px] ${a > b ? "text-sky-300" : "text-amber-300"}`}>{a > b ? "▲" : a < b ? "▼" : ""}</span>}</td>
                <td className={`${cell} text-[11px] text-white/55`}>{r.note}</td>
              </tr>
            );
          })}
        </Table>
      </section>
        </>,
        <MatchDecisions key="m" d={d} team={team} />,
        <>
      <section className={panel} aria-label="Bowling rotation map">
        <Title>{embedded ? "Bowling rotation: who is under- and over-used" : "Bowling rotation map · chance of bowling each over (given he bowled)"}</Title>
        {!embedded && <Table className="mt-3" head={["Bowler", "Inns", "Ov/inns", ...Array.from({ length: 20 }, (_, i) => `${i + 1}`), "Kept on after 12+"]}>
          {d.rotation.map((b) => (
            <tr key={b.id}>
              <td className={`${cell} whitespace-nowrap text-white`}>{b.name}<div className="text-[10px] text-white/45">{b.archetype ?? "type unknown"}</div></td>
              <td className={`${cell} font-mono`}>{b.innings}</td>
              <td className={`${cell} font-mono`}>{b.oversPerInnings}</td>
              {b.overChance.map((v, i) => <td key={i} className="px-0.5 py-1.5"><span title={`Over ${i + 1}: ${Math.round(v * 100)}%`} className="block h-5 w-full min-w-[14px] rounded-[2px]" style={{ background: "var(--team-accent)", opacity: 0.06 + v * 0.94 }} /></td>)}
              <td className={`${cell} font-mono`}>{b.keptOnAfterExpensive ? `${Math.round(b.keptOnAfterExpensive.rate * 100)}% (${b.keptOnAfterExpensive.chances})` : "—"}</td>
            </tr>
          ))}
        </Table>}
        <div className="mt-3 grid gap-3 md:grid-cols-2 text-[11px]">
          <div className={`${box} p-2.5`}>
            <b className="text-white">Underused bowlers</b>
            <div className="mt-1 text-white/70">{d.underusedBowlers.length ? d.underusedBowlers.map((b) => `${b.name}: ${b.oversPerInnings} overs/inns at ${fmt(b.economy)} (side ${d.observed.sideEconomy})`).join(" · ") : "None: every economical regular bowled 3+ overs per innings."}</div>
          </div>
          <div className={`${box} p-2.5`}>
            <b className="text-white">Venue adaptation (spin share of overs)</b>
            <div className="mt-1 text-white/70">{d.venueAdaptation.length ? d.venueAdaptation.map((v) => `${v.venue.split(",")[0]} ${fmt(v.spinOverPct, "%")} (${v.innings} inns)`).join(" · ") : "No venue with 2+ innings."}</div>
          </div>
        </div>
      </section>
        </>,
        <>
      <section className={panel} aria-label="Decision replays">
        <Title>Significant decisions · Decision Replay by match</Title>
        <p className="mt-1 text-[11px] text-white/60">Replay re-simulates the fielding captain's bowler choices at the chase's turning points. It shows {team}'s captaincy when {team} bowled second, and the opposition's when {team} chased.</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {d.replayMatches.map((m) => (
            <Link key={m.matchId} href={withReturn(`/ai-analyst/decision-replay?match=${m.matchId}`)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold ${m.oursFielding ? "border-[var(--team-accent)]/60 bg-[var(--team-accent)]/10 text-white" : "border-white/15 bg-white/5 text-white/65"} hover:brightness-125`}>
              <Rewind className="h-3 w-3" /> vs {m.opponent} · {m.won === null ? "NR" : m.won ? "W" : "L"} · {m.oursFielding ? `${team} fielding` : `${m.opponent} fielding`}
            </Link>
          ))}
        </div>
      </section>
        </>,
      ]} />
    </div>
  );
}

const Stat = ({ label, ours, league, unit = "" }: { label: string; ours: number | null; league?: number | null; unit?: string }) => (
  <div className={`${box} p-3`}>
    <div className="text-[10px] font-bold uppercase tracking-wide text-white/50">{label}</div>
    <div className="mt-1 font-mono text-lg font-black text-white">{fmt(ours, unit)}</div>
    {league !== undefined && <div className="text-[10px] text-white/45">League {fmt(league, unit)}</div>}
  </div>
);

function MatchDecisions({ d, team }: { d: Captaincy; team: string }) {
  const t = d.toss, pr = d.promotions;
  return (
    <>
      <section className={panel} aria-label="Toss decisions">
        <Title>Toss decisions</Title>
        <p className="mt-1 text-[12px] text-white/75">{team} won {t.ours.tossesWon} of {t.ours.played} tosses and chose to field {t.ours.choseField} {t.ours.choseField === 1 ? "time" : "times"}, bat {t.ours.choseBat} {t.ours.choseBat === 1 ? "time" : "times"}.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
          <Stat label="Chose to field" ours={t.ours.fieldPct} league={t.league.fieldPct} unit="%" />
          <Stat label="Won after fielding first" ours={t.ours.winPctAfterField} unit="%" />
          <Stat label="Won after batting first" ours={t.ours.winPctAfterBat} unit="%" />
          <Stat label="Toss winners who won (league)" ours={t.league.tossWinnerWinPct} unit="%" />
        </div>
      </section>

      <section className={panel} aria-label="Batting promotions">
        <Title>Batting promotions</Title>
        <p className="mt-1 text-[12px] text-white/75">Times a batter went in two or more places above his usual spot: {pr.promotions} ({fmt(pr.perMatch)} a match, league {fmt(pr.leaguePerMatch)}).{pr.runsVsParPerPromotion !== null && ` On average each promotion was worth ${pr.runsVsParPerPromotion > 0 ? "+" : ""}${pr.runsVsParPerPromotion} runs against par.`}</p>
        {pr.rows.length > 0 && (
          <Table className="mt-3" head={["Date", "Opponent", "Batter", "Usual", "Batted", "Came in", "Score", "vs par"]}>
            {pr.rows.map((r, i) => (
              <tr key={`${r.matchId}-${i}`}>
                <td className={`${cell} text-white/60`}>{r.date}</td><td className={cell}>{r.opponent}</td><td className={`${cell} font-bold text-white`}>{r.player}</td>
                <td className={`${cell} font-mono`}>No. {r.usualSlot}</td><td className={`${cell} font-mono`}>No. {r.batted}</td><td className={`${cell} font-mono`}>Over {r.enteredOver}</td>
                <td className={`${cell} font-mono`}>{r.runs} ({r.balls})</td><td className={`${cell} font-mono ${r.runsVsPar >= 0 ? "text-sky-300" : "text-amber-300"}`}>{r.runsVsPar > 0 ? "+" : ""}{r.runsVsPar}</td>
              </tr>
            ))}
          </Table>
        )}
      </section>
    </>
  );
}
