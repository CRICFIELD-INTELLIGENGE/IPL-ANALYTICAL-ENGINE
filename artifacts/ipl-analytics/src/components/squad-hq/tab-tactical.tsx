import { useState } from "react";
import { useLocation } from "wouter";
import { Link } from "@/components/site-link";
import { ArrowRight, BarChart3, BookOpen, Brain, Compass, History, Layers, Users } from "lucide-react";
import { playerSlug } from "@/lib/aggregates";
import { isActive } from "@/lib/squad-hq-model";
import type { TabProps } from "@/pages/squad-hq";
import { btnHi, panel, Title } from "./hq-shared";
import { Tabbed } from "./tactical/sub-tabs";
import SeasonReviewSection from "./tactical/season-review";
import CaptaincySection from "./tactical/captaincy";
import PlaybookSection from "./tactical/playbook";
import BrainMapSection from "./tactical/brain-map";
import RetainedDossiers from "./tactical/retained-dossiers";
import { BatterDeployment, BowlerRotation, PartnershipBars, ScoringMix } from "./tactical/batting-visuals";
import { ImpactPlayerSection } from "./impact-player-section";
import { ImpactRecruitment, ImpactSeasonUsage } from "./tactical/impact-usage";
import { FieldingIntelligenceSection } from "./fielding-intelligence-section";
import { readParam, writeParams } from "./tactical/evidence";
import { dnaWindow, dnaWindowExact, dnaWindowLabel, readScope, scopeLabel, SeasonScopePicker, writeScope, type Scope } from "./tactical/season-scope";
import { useTacticalSeasons } from "@/lib/tactical-api";
import { strategyHref } from "@/lib/squad-hq-model";

const SUBS = ["season", "batting", "bowling", "fielding", "utilization", "captaincy", "impact", "brain", "playbook"] as const;
const LEGACY: Record<string, SubTab> = { gaps: "playbook" };
type SubTab = (typeof SUBS)[number];
const initialSub = (): SubTab => { const v = readParam("sec"); return v && LEGACY[v] ? LEGACY[v] : (SUBS as readonly string[]).includes(v ?? "") ? (v as SubTab) : "season"; };

export default function TacticalTab({ team, setUrl, dna: roleDna, tacticalDna, tacticalError, onRetryTactical, intelData, embedded }: TabProps) {
  const [sub, setSubState] = useState<SubTab>(initialSub);
  const [, navigate] = useLocation();
  const setSub = (v: SubTab) => { setSubState(v); writeParams({ sec: v }); };
  const openWarRoom = (o: string) => navigate(`/team/${team.toUpperCase()}?view=performance&tab=opposition&opp=${o}`);
  const [scope, setScopeState] = useState<Scope>(readScope);
  const setScope = (s: Scope) => { setScopeState(s); writeScope(s); };
  const win = dnaWindow(scope);

  // Match-level views cover one season: the last season of the chosen range that this franchise played.
  const teamSeasons = useTacticalSeasons(team).data?.seasons;
  const season = teamSeasons?.includes(scope.to) ? scope.to : teamSeasons?.find((y) => y <= scope.to) ?? teamSeasons?.[0];

  const dna = tacticalDna;
  const wData = dna?.windows[win] ?? dna?.windows["2025_2026"] ?? dna?.windows["2008_2026"];
  const winLabel = dnaWindowLabel(win);
  const depData = dna?.deployment[win] ?? dna?.deployment["2025_2026"];
  const pships = dna?.counterstrategyByWindow?.[win] ?? dna?.counterstrategy;

  if (!dna || !wData) {
    if (tacticalError) {
      return (
        <section className={panel} role="alert">
          <p className="text-xs text-amber-200">
            Could not load {team} tactical intelligence ({tacticalError instanceof Error ? tacticalError.message : "API unavailable"}).
          </p>
          {onRetryTactical && (
            <button type="button" onClick={onRetryTactical} className={`${btnHi} mt-2`}>
              Retry
            </button>
          )}
        </section>
      );
    }
    return (
      <section className={panel}>
        <p className="text-xs text-white/60">Loading {team} historical tactical intelligence…</p>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <section className={panel} aria-label="Tactical Intelligence controls">
        <Title>
          <span className="inline-flex items-center gap-1.5">
            <BarChart3 className="h-4 w-4 text-[var(--team-accent)]" />
            Tactical Intelligence · {team}
          </span>
        </Title>

        {!embedded && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1d3456] bg-black/20 px-3 py-2">
          <span className="text-[11px] font-black uppercase tracking-wide text-white/60">Seasons · <span className="text-white">{scopeLabel(scope)}</span></span>
          <SeasonScopePicker scope={scope} onChange={setScope} />
        </div>}
        {!dnaWindowExact(scope) && <p className="mt-1.5 text-[10px] text-amber-300/80">Batting, Bowling, Fielding and the Brain Map show {winLabel}, the shortest precomputed window covering {scopeLabel(scope)}. Pick a preset for exact seasons.</p>}
        {scope.from !== scope.to && season !== undefined && <p className="mt-1.5 text-[10px] text-white/45">Match-by-match views (Season Review, Captaincy, substitution log, Playbook fixes) show {season}, the last season of the range.</p>}

        <div className={`mt-3 flex flex-wrap items-center justify-between gap-3 ${embedded ? "" : "border-t border-[#1d3456] pt-3"}`}>
          <div className="grid w-full grid-cols-1 gap-1 sm:grid-cols-2 sm:gap-2 xl:grid-cols-4" role="tablist" aria-label="Tactical Intelligence sections">
            {(
              [
                [History, "Look back", [["season", "Season Review"], ["captaincy", "Captaincy & Tactics"]]],
                [Layers, "The units", [["batting", "Batting"], ["bowling", "Bowling"], ["fielding", "Fielding"]]],
                [Users, "The squad", [["utilization", "Player Utilization"], ["impact", "Impact Players"]]],
                [Compass, "Plan ahead", [["brain", "Brain Map"], ["playbook", "2027 Playbook"]]],
              ] as const
            ).map(([Icon, group, items]) => (
              <div key={group} className="rounded-xl border border-white/5 bg-white/[0.02] p-1.5 sm:p-2.5 flex items-center gap-2 sm:block">
                <div className="mb-0 w-[74px] shrink-0 sm:w-auto sm:mb-1.5 flex items-center gap-1 sm:gap-1.5 text-[8.5px] sm:text-[9px] font-black uppercase tracking-wider sm:tracking-widest text-white/35"><Icon className="h-3 w-3 text-[var(--team-accent)]" />{group}</div>
                <div className="flex min-w-0 flex-nowrap gap-1 overflow-x-auto [scrollbar-width:none] sm:flex-wrap sm:gap-1.5 sm:overflow-visible">
                  {items.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={sub === id}
                      onClick={() => setSub(id as SubTab)}
                      className={`shrink-0 whitespace-nowrap rounded-md sm:rounded-lg border px-1.5 py-0.5 sm:px-2 sm:py-1 text-[9.5px] sm:text-[10px] font-bold transition-colors ${
                        sub === id ? "border-[var(--team-accent)] bg-[var(--team-accent)]/20 text-white" : "border-white/5 bg-white/[0.02] text-white/50 hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  {group === "Plan ahead" && (
                    <Link href={strategyHref(team)} className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-1.5 py-0.5 sm:px-2 sm:py-1 text-[9.5px] sm:text-[10px] font-black uppercase tracking-wide text-[var(--team-accent)] hover:text-white">
                      Auction Strategy <ArrowRight className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>

        </div>

      </section>

      {/* SUB-TAB 1: Season Review & Match Timeline */}
      {sub === "season" && (
        <div className="space-y-4">
          <SeasonReviewSection team={team} season={season} onWarRoom={openWarRoom} />

          <section className={`${panel} ${embedded ? "hidden" : ""}`} aria-label="Team tactical phase map">
            <Title right={<span className="text-xs font-semibold text-[var(--team-accent)]">{wData.diagnosis}</span>}>
              Team Tactical Phase Map (League Percentile 0–100)
            </Title>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {(
                [
                  ["Powerplay", "Overs 1–6", wData.phaseScores.ppBat, wData.bat.pp.rr, wData.phaseScores.ppBowl, wData.bowl.pp.econ],
                  ["Middle", "Overs 7–15", wData.phaseScores.midBat, wData.bat.mid.rr, wData.phaseScores.midBowl, wData.bowl.mid.econ],
                  ["Death", "Overs 16–20", wData.phaseScores.deathBat, wData.bat.death.rr, wData.phaseScores.deathBowl, wData.bowl.death.econ],
                ] as const
              ).map(([label, overs, batScore, batRr, bowlScore, bowlEcon]) => (
                <div key={label} className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
                  <div className="text-[9px] font-black uppercase tracking-widest text-white/30">{label} · {overs}</div>
                  <div className="mt-3 flex items-center justify-around gap-2">
                    {([["Batting", batScore, `${batRr} RR`, "var(--team-accent)"], ["Bowling", bowlScore, `${bowlEcon} Econ`, "#94a3b8"]] as const).map(([k, score, sub, color]) => {
                      const r = 34, c = 2 * Math.PI * r;
                      return (
                        <div key={k} className="text-center">
                          <svg viewBox="0 0 84 84" className="h-[84px] w-[84px] -rotate-90" role="img" aria-label={`${k} ${score} out of 100`}>
                            <circle cx="42" cy="42" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="7" />
                            <circle cx="42" cy="42" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} />
                            <text x="42" y="42" transform="rotate(90 42 42)" textAnchor="middle" dominantBaseline="central" className="fill-white text-[20px] font-black">{score}</text>
                          </svg>
                          <div className="mt-1 text-[10px] font-black uppercase tracking-widest" style={{ color }}>{k}</div>
                          <div className="text-[10px] font-bold text-white/40">{sub}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

        </div>
      )}

      {/* SUB-TAB 2: Batting Scoring Lab */}
      {sub === "batting" && (
        <div className="space-y-4">
          <Tabbed label="Batting views" tabs={[["mix", "Scoring mix"], ["batters", "Batters"], ["pships", "Partnerships"]]} panes={[
            <ScoringMix key="m" title="Batting Scoring Composition by Phase" phases={[["Powerplay (1–6)", wData.bat.pp], ["Middle (7–15)", wData.bat.mid], ["Death (16–20)", wData.bat.death]]} />,
            depData ? <BatterDeployment key="b" title={`Batter Deployment & Phase Strike Rates (${winLabel})`} batters={depData.batters} /> : null,
            pships ? <PartnershipBars key="p" title={`Top Batting Partnerships (${winLabel})`} pairs={pships.partnerships} /> : null,
          ]} />
        </div>
      )}

      {/* SUB-TAB 3: Bowling Over-by-Over Lab */}
      {sub === "bowling" && (
        <div className="space-y-4">
          <section className={`${panel} ${embedded ? "hidden" : ""}`} aria-label="Over-by-over bowling run concession">
            <Title>Runs conceded, over by over (1–20)</Title>
            {wData.bowlOverEcon && (
              <div className="mt-3 grid grid-cols-10 sm:grid-cols-20 gap-1.5 items-end pt-2">
                {wData.bowlOverEcon.map((econ, i) => {
                  const high = econ >= 10.5;
                  return (
                    <div key={i} className="flex flex-col items-center gap-1" title={`Over ${i + 1}: ${econ} econ`}>
                      <span className={`text-[9px] font-mono ${high ? "text-rose-300 font-bold" : "text-white/60"}`}>{econ}</span>
                      <div className="w-full h-20 rounded bg-white/[0.06] flex items-end overflow-hidden">
                        <div
                          className={`w-full ${high ? "bg-rose-400" : "bg-[var(--team-accent)]"}`}
                          style={{ height: `${Math.min(100, Math.max(12, (econ / 14) * 100))}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-mono text-white/55">{i + 1}</span>
                    </div>
                  );
                })}
              </div>
            )}
            {wData.bowlDamage && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-lg border border-white/10 bg-black/20 p-2.5">
                  <div className="text-[10px] text-white/55">10+ Run Overs</div>
                  <div className="text-lg font-black text-amber-300 tabular-nums">{wData.bowlDamage.pct10Plus}%</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/20 p-2.5">
                  <div className="text-[10px] text-white/55">15+ Run Overs</div>
                  <div className="text-lg font-black text-rose-300 tabular-nums">{wData.bowlDamage.pct15Plus}%</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/20 p-2.5">
                  <div className="text-[10px] text-white/55">Boundaries / Over</div>
                  <div className="text-lg font-black text-white tabular-nums">{wData.bowlDamage.bndsPerOver}</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/20 p-2.5">
                  <div className="text-[10px] text-white/55">Overs Sampled</div>
                  <div className="text-lg font-black text-white tabular-nums">{wData.bowlDamage.totalOvers}</div>
                </div>
              </div>
            )}
          </section>

          {depData && <BowlerRotation title={`Bowling rotation: who bowls which over (${winLabel})`} bowlers={depData.bowlers} />}
        </div>
      )}

      {/* SUB-TAB 4: Fielding Intelligence */}
      {sub === "fielding" && <FieldingIntelligenceSection team={team} win={win} />}

      {sub === "utilization" && <RetainedDossiers team={team} dna={roleDna.data} since={scope.from} until={scope.to} />}

      {sub === "captaincy" && <CaptaincySection team={team} season={season} embedded={embedded} />}

      {sub === "impact" && (
        <Tabbed label="Impact Player views" tabs={[["usage", "Usage & era"], ["strategy", "2027 strategy"], ["players", "Timing & players"], ["league", "League & log"], ["season", "Season usage"], ["recruit", "Recruitment"]]} panes={[
          <ImpactPlayerSection key="u" part="usage" team={team} intel={intelData?.team} setUrl={setUrl} from={scope.from} to={scope.to} />,
          <ImpactPlayerSection key="s" part="strategy" team={team} intel={intelData?.team} setUrl={setUrl} from={scope.from} to={scope.to} />,
          <ImpactPlayerSection key="p" part="players" team={team} intel={intelData?.team} setUrl={setUrl} from={scope.from} to={scope.to} />,
          <ImpactPlayerSection key="l" part="league" team={team} intel={intelData?.team} setUrl={setUrl} from={scope.from} to={scope.to} />,
          <ImpactSeasonUsage key="su" team={team} season={season} />,
          <ImpactRecruitment key="r" team={team} intel={intelData?.team} setUrl={setUrl} from={scope.from} to={scope.to} />,
        ]} />
      )}

      {/* SUB-TAB 5: Franchise Brain Map */}
      {sub === "brain" && (
        <div className="space-y-4">
        {dna.brainMap && (
        <section className={panel} aria-label="Franchise Brain Map">
          <Title right={<Link href={embedded ? `/team/${team.toUpperCase()}?view=overview#history` : `/dugout/${team}`} className={btnHi}><BookOpen className="h-3 w-3" /> {embedded ? "Franchise timeline" : "Historical Evolution in Team Dugout"}</Link>}>
            <span className="inline-flex items-center gap-1.5">
              <Brain className="h-4 w-4 text-[var(--team-accent)]" />
              Franchise Brain Map · {dna.brainMap.archetype}
            </span>
          </Title>
          <p className="mt-2 text-xs text-white/80">{dna.brainMap.summary}</p>
          <p className="mt-1 text-[11px] text-[var(--team-accent)]">Research thesis: {dna.brainMap.researchQuestion}</p>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="rounded-lg border border-white/10 bg-black/20 p-3">
              <div className="text-[10px] text-white/55">2027 Retention Pattern</div>
              <div className="mt-1 text-xl font-black text-white">{dna.brainMap.retentionRatePct}% Retained</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/20 p-3">
              <div className="text-[10px] text-white/55">Win % (All-Time → 2025–26)</div>
              <div className="mt-1 text-xl font-black text-sky-300">{dna.brainMap.allTimeWinPct}% → {dna.brainMap.recentWinPct}%</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/20 p-3">
              <div className="text-[10px] text-white/55">PP Bat RR (All-Time → Recent)</div>
              <div className="mt-1 text-xl font-black text-[var(--team-accent)]">{dna.brainMap.ppAggressionAllTime} → {dna.brainMap.ppAggressionRecent}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/20 p-3">
              <div className="text-[10px] text-white/55">Death Econ (All-Time → Recent)</div>
              <div className="mt-1 text-xl font-black text-amber-300">{dna.brainMap.deathBowlAllTime} → {dna.brainMap.deathBowlRecent}</div>
            </div>
          </div>
          {intelData?.team && (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 text-xs">
              <div className="rounded-lg border border-white/10 bg-black/20 p-3">
                <div className="text-[10px] uppercase tracking-wider text-sky-300 font-bold">Team-Building &amp; Coaching Philosophy</div>
                <p className="mt-1 text-[#a7b9d1]">{intelData.team.philosophy}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/20 p-3">
                <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">Recruitment &amp; Archetype Preferences</div>
                <p className="mt-1 text-[#a7b9d1]">
                  {intelData.team.indianSlots} Indian &amp; {intelData.team.overseasSlots} OS slots open · Priority archetypes:{" "}
                  {intelData.team.mandates.slice(0, 3).map((m) => m.role).join(", ")}.
                </p>
              </div>
            </div>
          )}
        </section>
        )}
        <BrainMapSection team={team} />
        </div>
      )}

      {sub === "playbook" && (
        <PlaybookSection team={team} season={season} intel={intelData} departures={dna.departureImpact} onOpponent={openWarRoom} />
      )}
    </div>
  );
}
