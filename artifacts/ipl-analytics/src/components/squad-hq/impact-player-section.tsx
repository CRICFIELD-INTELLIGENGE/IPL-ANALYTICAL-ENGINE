import { useState } from "react";
import { EraShift, IpvRankings, LeagueImpact } from "./tactical/impact-visuals";
import { Link } from "wouter";
import { AlertTriangle, ArrowRight, ArrowRightLeft, Flame, ShieldCheck, Sparkles, Target, TrendingUp, Zap } from "lucide-react";
import { playerSlug } from "@/lib/aggregates";
import { useImpactPlayer, type FranchiseIntelligenceTeam } from "@/lib/franchise-intelligence-api";
import type { HqUrl } from "@/pages/squad-hq";
import { btn, btnHi, panel, Title } from "./hq-shared";
import { strategyHref } from "@/lib/squad-hq-model";

interface ImpactSectionProps {
  team: string;
  intel?: FranchiseIntelligenceTeam;
  setUrl: (patch: Partial<HqUrl>, push?: boolean) => void;
  from?: number;
  to?: number;
}

export function ImpactPlayerSection({ team, intel, setUrl, from, to, part }: ImpactSectionProps & { part?: "usage" | "strategy" | "players" | "league" }) {
  const { data, isLoading } = useImpactPlayer(team, from, to);
  const [stance, setStance] = useState<"bat_first" | "bowl_first">("bat_first");

  if (data && !data.teamData) {
    return (
      <section className={panel}>
        <p className="text-xs text-white/70">The Impact Player rule began in 2023. Choose seasons from 2023 onwards to see how {team} used it.</p>
      </section>
    );
  }
  if (isLoading || !data || !data.teamData) {
    return (
      <section className={panel}>
        <p className="text-xs text-white/60">Loading Impact Player intelligence for {team}…</p>
      </section>
    );
  }

  const td = data.teamData;
  const r = data.range ?? { from: 2023, to: 2026 };
  const rl = r.from === r.to ? `${r.from}` : `${r.from}–${r.to}`;
  const evo = data.iplEvolution;
  const maxHeat = Math.max(1, ...td.timingHeatmap);
  const pb = td.playbook2027;

  return (
    <div className="space-y-4">
      {(!part || part === "usage") && (<>
      <div className="grid gap-4 lg:grid-cols-12">
        <section className={`${panel} lg:col-span-6`} aria-label="Franchise Impact Player utilization">
          <Title right={<span className="text-[11px] font-mono text-[var(--team-accent)]">{td.subsUsed} subs in {td.matches2023_2026} matches</span>}>
            <span className="inline-flex items-center gap-1.5">
              <Zap className="h-4 w-4 text-[var(--team-accent)]" /> {team} · Impact Player Utilization ({rl})
            </span>
          </Title>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg border border-white/10 bg-black/25 p-2.5">
              <div className="text-[10px] text-white/55">Batting Impacts</div>
              <div className="mt-1 text-xl font-black text-sky-300">{td.battingImpacts} <span className="text-xs text-white/60">({td.batImpactPct}%)</span></div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/25 p-2.5">
              <div className="text-[10px] text-white/55">Bowling Impacts</div>
              <div className="mt-1 text-xl font-black text-amber-300">{td.bowlingImpacts} <span className="text-xs text-white/60">({td.bowlImpactPct}%)</span></div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/25 p-2.5">
              <div className="text-[10px] text-white/55">Win % With Sub</div>
              <div className="mt-1 text-xl font-black text-emerald-300">{td.winPctWithSub}%</div>
            </div>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2 text-xs">
            <div className="rounded-lg border border-white/10 bg-black/20 p-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Most Frequently Brought In</div>
              <ul className="mt-1.5 space-y-1">
                {td.topSubIn.map((p) => (
                  <li key={p.player} className="flex justify-between">
                    <Link href={`/players/${playerSlug(p.player)}`} className="font-semibold text-white hover:underline">{p.player}</Link>
                    <span className="font-mono text-white/70">{p.count}×</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/20 p-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">Most Frequently Replaced</div>
              <ul className="mt-1.5 space-y-1">
                {td.topSubOut.map((p) => (
                  <li key={p.player} className="flex justify-between">
                    <Link href={`/players/${playerSlug(p.player)}`} className="font-semibold text-white hover:underline">{p.player}</Link>
                    <span className="font-mono text-white/70">{p.count}×</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className={`${panel} lg:col-span-6`} aria-label="IPL evolution before vs after Impact Player">
          <Title>
            <span className="inline-flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-sky-300" /> IPL Evolution: Pre-Rule (2018–22) vs Impact Era (2023–26)
            </span>
          </Title>
          <EraShift rows={([
            ["Avg 1st Innings Score", evo.preRule2018_2022.avgFirstInns, evo.impactEra2023_2026.avgFirstInns, ""],
            ["Powerplay Run Rate", evo.preRule2018_2022.ppRR, evo.impactEra2023_2026.ppRR, ""],
            ["Middle-Over Run Rate", evo.preRule2018_2022.midRR, evo.impactEra2023_2026.midRR, ""],
            ["Death-Over Run Rate", evo.preRule2018_2022.deathRR, evo.impactEra2023_2026.deathRR, ""],
            ["Boundary %", evo.preRule2018_2022.boundaryPct, evo.impactEra2023_2026.boundaryPct, "%"],
            ["200+ Totals Frequency", evo.preRule2018_2022.totals200PlusPct, evo.impactEra2023_2026.totals200PlusPct, "%"],
            ["Wickets Lost / Innings", evo.preRule2018_2022.wktsPerInns, evo.impactEra2023_2026.wktsPerInns, ""],
          ] as const).map(([label, pre, post, suffix]) => ({ label, pre, post, suffix }))} />
        </section>
      </div>

      </>)}
      {(!part || part === "strategy") && (<>
      <section className={panel} aria-label="2027 Impact Player Strategy Optimizer">
        <Title
          right={
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Innings stance" className="flex rounded-lg border border-white/15 p-0.5 text-[11px] font-bold">
                <button type="button" onClick={() => setStance("bat_first")} className={`rounded-md px-2.5 py-1 ${stance === "bat_first" ? "bg-[var(--team-accent)] text-[var(--team-ink,#000)]" : "text-white/70"}`}>
                  Batting First
                </button>
                <button type="button" onClick={() => setStance("bowl_first")} className={`rounded-md px-2.5 py-1 ${stance === "bowl_first" ? "bg-[var(--team-accent)] text-[var(--team-ink,#000)]" : "text-white/70"}`}>
                  Bowling First
                </button>
              </div>
              <Link href={strategyHref(team)} className={btnHi}>
                <Target className="h-3 w-3" /> Auction Implications
              </Link>
            </div>
          }
        >
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-[var(--team-accent)]" /> Impact Player Strategy Optimizer · 2027 Playbook
          </span>
        </Title>

        <div className="mt-3 grid gap-3 lg:grid-cols-12 text-xs">
          <div className="rounded-xl border border-[#1d3456] bg-[#071222]/85 p-3 lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-sky-300">
                {stance === "bat_first" ? "Batting-First Configuration" : "Bowling-First Configuration"}
              </span>
              <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${pb.osImpactAllowed ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-200"}`}>
                {pb.osImpactAllowed ? <ShieldCheck className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                {pb.osInStartingXI}/4 OS in XI
              </span>
            </div>
            <p className="text-[12px] text-white/85">
              {stance === "bat_first"
                ? `Start with batting depth through #8, then introduce ${pb.primaryOption?.player ?? "specialist bowler"} before defending.`
                : `Start with 5 front-line bowlers in the XI, then sub in ${pb.secondaryOption?.player ?? pb.primaryOption?.player ?? "impact batter"} during the chase.`}
            </p>
            {!pb.osImpactAllowed && (
              <p className="rounded border border-amber-400/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                Rule Guard: Starting XI already has 4 Overseas players — only an <strong>Indian</strong> Impact Player can be introduced unless one OS slot is rested.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-[#1d3456] bg-[#071222]/85 p-3 lg:col-span-7">
            <div className="text-[10px] font-black uppercase tracking-wider text-[var(--team-accent)]">
              Curated 2027 Impact Options &amp; Recruitment Triggers
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {pb.allOptions.slice(0, 4).map((opt) => (
                <div key={opt.option} className="rounded-lg border border-white/10 bg-black/25 p-2">
                  <div className="text-[10px] font-bold text-white/50">Option {opt.option}</div>
                  <div className="font-bold text-white">{opt.player}</div>
                  <div className="text-[11px] text-[#a7b9d1]">{opt.purpose}</div>
                </div>
              ))}
            </div>
            {intel && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-white/55">Key P0/P1 unlocks:</span>
                {intel.mandates.slice(0, 3).map((m) => (
                  <span key={m.id} className="rounded border border-white/10 bg-black/25 px-2 py-0.5 text-white/80">
                    {m.priority} {m.role} ({m.nationality})
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      </>)}
      {(!part || part === "players") && (<>
      <div className="grid gap-4 lg:grid-cols-12">
        <section className={`${panel} lg:col-span-5`} aria-label="Substitution timing heatmap">
          <Title>Substitution Timing Heatmap (Overs 1–20)</Title>
          <p className="mt-1 text-[11px] text-white/60">When {team} introduces Impact Players across match overs ({rl}).</p>
          <div className="mt-3 grid grid-cols-10 gap-1.5">
            {td.timingHeatmap.map((cnt, i) => {
              const alpha = Math.max(0.1, cnt / maxHeat);
              return (
                <div
                  key={i}
                  className="rounded-lg border border-white/5 py-1.5 text-center text-[10px]"
                  style={{ background: cnt > 0 ? `color-mix(in srgb, var(--team-accent) ${Math.round(15 + alpha * 65)}%, transparent)` : "rgba(255,255,255,0.03)" }}
                >
                  <div className="text-white/60">O{i + 1}</div>
                  <div className="font-mono font-black text-white">{cnt}</div>
                </div>
              );
            })}
          </div>
        </section>

        <section className={`${panel} lg:col-span-7`} aria-label="Individual Impact Player IPV rankings">
          <Title right={<Link href={`/pressurelab?team=${team}`} className={btn}><Flame className="h-3 w-3 text-amber-300" /> Pressure Lab</Link>}>
            Individual Impact Player Effectiveness &amp; IPV ({rl})
          </Title>
          <IpvRankings rows={td.rankings.slice(0, 8)} />
        </section>
      </div>

      </>)}
      {(!part || part === "league") && (<>
      <div className="grid gap-4 lg:grid-cols-12">
        <section className={`${panel} lg:col-span-6`} aria-label="Match-by-match substitution timeline">
          <Title>Recent Impact Player Substitutions</Title>
          <div className="mt-3 max-h-[300px] space-y-1.5 overflow-y-auto pr-1 text-xs">
            {td.timeline.slice(0, 10).map((m, idx) => (
              <div key={`${m.date}-${idx}`} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/25 px-2.5 py-2">
                <div className="min-w-0">
                  <div className="font-bold text-white">
                    {m.season} · vs {m.opponent} <span className="text-white/50 font-normal">(Inn {m.innings}, Ov {m.over})</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#a7b9d1]">
                    <span className="text-emerald-300 font-semibold">IN: {m.inPlayer}</span>
                    <ArrowRightLeft className="h-3 w-3 text-white/40" />
                    <span className="text-rose-300">OUT: {m.outPlayer}</span>
                  </div>
                </div>
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${m.won ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}>
                  {m.won ? "W" : "L"} · {m.direction.replace(" Impact", "")}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className={`${panel} lg:col-span-6`} aria-label="10-franchise Impact Player comparison">
          <Title right={<Link href={`/stats?view=impact`} className={btn}>League Stats <ArrowRight className="h-3 w-3" /></Link>}>
            10-Franchise Impact Player Comparison ({rl})
          </Title>
          <LeagueImpact rows={data.leagueComparison} team={team} />
        </section>
      </div>
      </>)}
    </div>
  );
}
