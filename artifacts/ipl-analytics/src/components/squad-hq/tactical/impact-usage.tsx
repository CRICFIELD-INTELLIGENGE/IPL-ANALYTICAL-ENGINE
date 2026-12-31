// Impact Player season usage (moved from Captaincy & Tactics), substitution preferences, Decision Replay links and
// the recruitment implications of the rule for this franchise.
import { useState } from "react";
import { Link } from "wouter";
import { Rewind, Target } from "lucide-react";
import { btn, panel, sel, Title } from "../hq-shared";
import { useCaptaincy, useTacticalSeasons, withReturn } from "@/lib/tactical-api";
import { useImpactPlayer, type FranchiseIntelligenceTeam } from "@/lib/franchise-intelligence-api";
import type { HqUrl } from "@/pages/squad-hq";
import { box, cell, Failed, fmt, Loading, Table } from "./evidence";
import { strategyHref } from "@/lib/squad-hq-model";

const Stat = ({ label, ours, league, unit = "" }: { label: string; ours: number | null; league?: number | null; unit?: string }) => (
  <div className={`${box} p-3`}>
    <div className="text-[10px] font-bold uppercase tracking-wide text-white/50">{label}</div>
    <div className="mt-1 font-mono text-lg font-black text-white">{fmt(ours, unit)}</div>
    {league !== undefined && <div className="text-[10px] text-white/45">League {fmt(league, unit)}</div>}
  </div>
);

export function ImpactSeasonUsage({ team, season }: { team: string; season?: number }) {
  const q = useCaptaincy(team, season);
  if (q.isError) return <Failed error={q.error} />;
  if (!q.data) return <section className={panel}><Loading what="Impact Player usage" /></section>;
  const d = q.data, ip = d.impactPlayer;
  return (
    <section className={panel} aria-label="Impact Player season usage">
      <Title>
        Season substitution log · {team} {d.season}
      </Title>
      {!ip.available ? <p className="mt-2 text-xs text-white/55">{ip.reason}</p> : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
            <Stat label="Substitutions" ours={ip.ours.subs} />
            <Stat label="Brought in while batting" ours={ip.ours.whileBattingPct} league={ip.league.whileBattingPct} unit="%" />
            <Stat label="Average over of the swap" ours={ip.ours.meanOver} league={ip.league.meanOver} />
            <Stat label="Swapped inside 6 overs" ours={ip.ours.beforeOver7Pct} league={ip.league.beforeOver7Pct} unit="%" />
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div><h4 className="text-[11px] font-black uppercase tracking-wide text-[var(--team-accent)]">Most used Impact Players</h4><ul className="mt-1 space-y-0.5 text-[12px]">{ip.mostUsedIn.map((x) => <li key={x.name}><b className="text-white">{x.name}</b> <span className="text-white/55">× {x.times}</span></li>)}</ul></div>
            <div><h4 className="text-[11px] font-black uppercase tracking-wide text-[var(--team-accent)]">Most often taken off</h4><ul className="mt-1 space-y-0.5 text-[12px]">{ip.mostReplaced.map((x) => <li key={x.name}><b className="text-white">{x.name}</b> <span className="text-white/55">× {x.times}</span></li>)}</ul></div>
          </div>
          <div className="mt-3 grid gap-1.5 md:grid-cols-2">
            {ip.matches.map((m, i) => (
              <div key={`${m.matchId}-${i}`} className="rounded-2xl border border-white/5 bg-white/[0.02] px-3 py-2">
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-white/40"><span>{m.date}</span><span>over {m.over} · while {m.whileBatting ? "batting" : "bowling"}</span></div>
                <div className="mt-1 flex items-center gap-1.5 text-[12px]"><b className="text-[#34d399]">{m.playerIn}</b><span className="text-white/30">in for</span><span className="text-[#f87171]">{m.playerOut}</span></div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="relative h-1 flex-1 rounded-full bg-white/5"><span className="absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-[var(--team-accent)]" style={{ left: `calc(${Math.min(100, Math.max(0, (Number(m.over) / 20) * 100))}% - 5px)` }} /></div>
                  <Link href={withReturn(`/ai-analyst/decision-replay?match=${m.matchId}`)} className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--team-accent)] hover:underline"><Rewind className="h-3 w-3" />Replay</Link>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-white/45">Replay re-runs the match at its turning points so the substitution can be compared with the alternatives that were available.</p>
        </>
      )}
    </section>
  );
}

export function ImpactRecruitment({ team, intel, setUrl, from, to }: { team: string; intel?: FranchiseIntelligenceTeam; setUrl: (patch: Partial<HqUrl>, push?: boolean) => void; from?: number; to?: number }) {
  const q = useImpactPlayer(team, from, to);
  const rr = q.data?.range;
  const td = q.data?.teamData;
  const linked = (intel?.mandates ?? []).filter((m) => /impact/i.test(`${m.deployment} ${m.replacing}`));
  const total = td ? td.battingImpacts + td.bowlingImpacts : 0;
  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <section className={`${panel} lg:col-span-5`} aria-label="Substitution preferences">
        <Title>Substitution preferences · {rr ? (rr.from === rr.to ? rr.from : `${rr.from}–${rr.to}`) : "no Impact seasons in range"}</Title>
        {td && total > 0 ? (
          <div className="mt-3 space-y-2.5 text-xs">
            {([["Bowler out → batter in", td.battingImpacts, "bg-sky-400"], ["Batter out → bowler in", td.bowlingImpacts, "bg-[var(--team-accent)]"]] as const).map(([label, n, bar]) => (
              <div key={label}>
                <div className="flex justify-between text-white/80"><span>{label}</span><b className="font-mono text-white">{Math.round((n / total) * 100)}% <span className="text-white/45">({n})</span></b></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10"><div className={`h-full ${bar}`} style={{ width: `${(n / total) * 100}%` }} /></div>
              </div>
            ))}
            <p className="text-white/60">{td.subsUsed} of {td.matches2023_2026} matches used a substitute · won {td.winPctWithSub}% of those.</p>
          </div>
        ) : <p className="mt-2 text-xs text-white/55">{q.isLoading ? "Loading…" : "No substitution record."}</p>}
      </section>

      <section className={`${panel} lg:col-span-7`} aria-label="How the rule changed recruitment">
        <Title right={<Link href={strategyHref(team)} className={btn}>Auction Strategy <Target className="h-3 w-3" /></Link>}>How the rule changes recruitment</Title>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 text-[11px]">
          <div className={`${box} p-2.5`}>
            <b className="text-white">Before (2018–22)</b>
            <ul className="mt-1 space-y-0.5 text-white/70"><li>• Squad built around 11 active players</li><li>• All-rounders carried batting depth</li><li>• Few specialist combinations</li></ul>
          </div>
          <div className={`${box} p-2.5`}>
            <b className="text-white">Impact era (2023–)</b>
            <ul className="mt-1 space-y-0.5 text-white/70"><li>• A 12th specialist, batting or bowling</li><li>• Batting depth can come off the bench</li><li>• Overseas mix changes by toss result</li></ul>
          </div>
        </div>
        <div className="mt-3">
          <div className="text-[10px] font-black uppercase tracking-wide text-[var(--team-accent)]">{team} purchases tied to the Impact Player plan</div>
          {linked.length ? (
            <ul className="mt-1.5 space-y-1 text-xs">
              {linked.map((m) => <li key={m.id} className="flex flex-wrap items-center gap-1.5"><span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-black text-rose-300">{m.priority}</span><b className="text-white">{m.role}</b><span className="text-white/60">({m.nationality}) · {m.deployment}</span></li>)}
            </ul>
          ) : <p className="mt-1 text-xs text-white/60">No mandate is tied to the Impact Player slot; the options come from the retained squad.</p>}
          <p className="mt-2 text-[10px] text-white/45">An overseas Impact Player can only come in while the XI has fewer than four overseas players.</p>
        </div>
      </section>
    </div>
  );
}
