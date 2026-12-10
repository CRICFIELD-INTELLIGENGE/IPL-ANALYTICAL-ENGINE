import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowRight, BarChart3, BookOpen, Brain } from "lucide-react";
import { playerSlug } from "@/lib/aggregates";
import { isActive } from "@/lib/squad-hq-model";
import type { TabProps } from "@/pages/squad-hq";
import { btnHi, panel, Title } from "./hq-shared";
import SeasonReviewSection from "./tactical/season-review";
import WarRoomSection from "./tactical/war-room";
import CaptaincySection from "./tactical/captaincy";
import PlaybookSection from "./tactical/playbook";
import BrainMapSection from "./tactical/brain-map";
import RetainedDossiers from "./tactical/retained-dossiers";
import { ImpactPlayerSection } from "./impact-player-section";
import { ImpactRecruitment, ImpactSeasonUsage } from "./tactical/impact-usage";
import { FieldingIntelligenceSection } from "./fielding-intelligence-section";
import { readParam, writeParams } from "./tactical/evidence";
import { dnaWindow, dnaWindowExact, dnaWindowLabel, readScope, scopeLabel, SeasonScopePicker, writeScope, type Scope } from "./tactical/season-scope";
import { useTacticalSeasons } from "@/lib/tactical-api";
import { strategyHref } from "@/lib/squad-hq-model";

const SUBS = ["season", "batting", "bowling", "fielding", "utilization", "opposition", "captaincy", "impact", "brain", "playbook"] as const;
const LEGACY: Record<string, SubTab> = { counterstrategy: "opposition", "war-room": "opposition", gaps: "playbook" };
type SubTab = (typeof SUBS)[number];
const initialSub = (): SubTab => { const v = readParam("sec"); return v && LEGACY[v] ? LEGACY[v] : (SUBS as readonly string[]).includes(v ?? "") ? (v as SubTab) : "season"; };

export default function TacticalTab({ team, setUrl, dna: roleDna, tacticalDna, tacticalError, onRetryTactical, intelData }: TabProps) {
  const [sub, setSubState] = useState<SubTab>(initialSub);
  const [opp, setOppState] = useState<string | null>(() => readParam("opp"));
  const setSub = (v: SubTab) => { setSubState(v); writeParams({ sec: v }); };
  const setOpp = (o: string) => { setOppState(o); writeParams({ opp: o }); };
  const [scope, setScopeState] = useState<Scope>(readScope);
  const setScope = (s: Scope) => { setScopeState(s); writeScope(s); };
  const win = dnaWindow(scope);
  const queryClient = useQueryClient();

  useEffect(() => {
    void queryClient.prefetchQuery({
      queryKey: ["fielding-team", team, win],
      queryFn: async () => {
        const res = await fetch(`/api/fielding/team/${encodeURIComponent(team)}?season=${encodeURIComponent(win)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      },
      staleTime: 300_000,
    });
  }, [queryClient, team, win]);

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
        <Title
          right={
            <div className="flex flex-wrap items-center gap-2">
              <Link href={strategyHref(team)} className={btnHi}>
                Auction Strategy <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          }
        >
          <span className="inline-flex items-center gap-1.5">
            <BarChart3 className="h-4 w-4 text-[var(--team-accent)]" />
            Tactical Intelligence · {team}
          </span>
        </Title>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1d3456] bg-black/20 px-3 py-2">
          <span className="text-[11px] font-black uppercase tracking-wide text-white/60">Seasons · <span className="text-white">{scopeLabel(scope)}</span></span>
          <SeasonScopePicker scope={scope} onChange={setScope} />
        </div>
        {!dnaWindowExact(scope) && <p className="mt-1.5 text-[10px] text-amber-300/80">Batting, Bowling, Fielding and the Brain Map show {winLabel}, the shortest precomputed window covering {scopeLabel(scope)}. Pick a preset for exact seasons.</p>}
        {scope.from !== scope.to && season !== undefined && <p className="mt-1.5 text-[10px] text-white/45">Match-by-match views (Season Review, Captaincy, substitution log, Playbook fixes) show {season}, the last season of the range.</p>}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#1d3456] pt-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Tactical Intelligence sections">
            {(
              [
                ["season", "Season Review"],
                ["batting", "Batting Intelligence"],
                ["bowling", "Bowling Intelligence"],
                ["fielding", "Fielding Intelligence"],
                ["utilization", "Player Utilization"],
                ["opposition", "Opposition Analysis"],
                ["captaincy", "Captaincy & Tactics"],
                ["impact", "Impact Player Intelligence"],
                ["brain", "Franchise Brain Map"],
                ["playbook", "2027 Tactical Playbook"],
              ] as const
            ).map(([id, label], idx) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={sub === id}
                onClick={() => setSub(id)}
                className={`rounded-md border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                  sub === id
                    ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15 text-white"
                    : "border-[#2a4468] bg-[#081325]/60 text-[#8fa2bc] hover:text-white"
                }`}
              >
                {idx + 1}. {label}
              </button>
            ))}
          </div>

        </div>

      </section>

      {/* SUB-TAB 1: Season Review & Match Timeline */}
      {sub === "season" && (
        <div className="space-y-4">
          <SeasonReviewSection team={team} season={season} onWarRoom={(o) => { setOpp(o); setSub("opposition"); }} />

          <section className={panel} aria-label="Team tactical phase map">
            <Title right={<span className="text-xs font-semibold text-[var(--team-accent)]">{wData.diagnosis}</span>}>
              Team Tactical Phase Map (League Percentile 0–100)
            </Title>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {(
                [
                  ["Powerplay (Overs 1–6)", wData.phaseScores.ppBat, wData.bat.pp.rr, wData.phaseScores.ppBowl, wData.bowl.pp.econ],
                  ["Middle (Overs 7–15)", wData.phaseScores.midBat, wData.bat.mid.rr, wData.phaseScores.midBowl, wData.bowl.mid.econ],
                  ["Death (Overs 16–20)", wData.phaseScores.deathBat, wData.bat.death.rr, wData.phaseScores.deathBowl, wData.bowl.death.econ],
                ] as const
              ).map(([label, batScore, batRr, bowlScore, bowlEcon]) => (
                <div key={label} className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-2.5 text-xs">
                  <div className="font-bold text-white">{label}</div>
                  <div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-sky-300">Batting ({batRr} RR)</span>
                      <span className="font-mono font-bold text-white">{batScore}/100</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-sky-400" style={{ width: `${batScore}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--team-accent)]">Bowling ({bowlEcon} Econ)</span>
                      <span className="font-mono font-bold text-white">{bowlScore}/100</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-[var(--team-accent)]" style={{ width: `${bowlScore}%` }} />
                    </div>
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
          <section className={panel} aria-label="Batting scoring composition by phase">
            <Title>Batting Scoring Composition by Phase (% of legal balls)</Title>
            <div className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/20">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[10px] uppercase text-white/55">
                  <tr>
                    <th className="px-3 py-2">Phase</th>
                    <th className="px-3 py-2">Run Rate</th>
                    <th className="px-3 py-2">Dots %</th>
                    <th className="px-3 py-2">Singles %</th>
                    <th className="px-3 py-2">2s / 3s %</th>
                    <th className="px-3 py-2">Fours %</th>
                    <th className="px-3 py-2">Sixes %</th>
                    <th className="px-3 py-2">Balls / Boundary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {(
                    [
                      ["Powerplay (1–6)", wData.bat.pp],
                      ["Middle (7–15)", wData.bat.mid],
                      ["Death (16–20)", wData.bat.death],
                    ] as const
                  ).map(([name, d]) => (
                    <tr key={name}>
                      <td className="px-3 py-2 font-bold text-white">{name}</td>
                      <td className="px-3 py-2 font-mono text-[var(--team-accent)] font-bold">{d.rr}</td>
                      <td className="px-3 py-2 font-mono">{d.dotPct}%</td>
                      <td className="px-3 py-2 font-mono">{d.singlesPct ?? "—"}%</td>
                      <td className="px-3 py-2 font-mono">{d.twosThreesPct ?? "—"}%</td>
                      <td className="px-3 py-2 font-mono text-sky-300">{d.foursPct ?? "—"}%</td>
                      <td className="px-3 py-2 font-mono text-amber-300">{d.sixesPct ?? "—"}%</td>
                      <td className="px-3 py-2 font-mono">{d.ballsPerBnd ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {depData && (
            <section className={panel} aria-label="Batting deployment table">
              <Title>Batter Deployment &amp; Phase Strike Rates ({winLabel})</Title>
              <div className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/20">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[10px] uppercase text-white/55">
                    <tr>
                      <th className="px-3 py-2">Batter</th>
                      <th className="px-3 py-2">Inns</th>
                      <th className="px-3 py-2">Runs</th>
                      <th className="px-3 py-2">SR</th>
                      <th className="px-3 py-2">Avg Entry Ov</th>
                      <th className="px-3 py-2">PP SR</th>
                      <th className="px-3 py-2">Mid SR</th>
                      <th className="px-3 py-2">Death SR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {depData.batters.map((b) => (
                      <tr key={b.name}>
                        <td className="px-3 py-2 font-bold text-white">
                          <Link href={`/players/${playerSlug(b.name)}`} className="hover:underline">{b.name}</Link>
                        </td>
                        <td className="px-3 py-2 font-mono text-white/70">{b.innings}</td>
                        <td className="px-3 py-2 font-mono">{b.runs}</td>
                        <td className="px-3 py-2 font-mono text-sky-300">{b.sr}</td>
                        <td className="px-3 py-2 font-mono text-white/75">{b.avgEntryOver}</td>
                        <td className="px-3 py-2 font-mono">{b.ppSR ?? "—"}</td>
                        <td className="px-3 py-2 font-mono">{b.midSR ?? "—"}</td>
                        <td className="px-3 py-2 font-mono text-amber-300">{b.deathSR ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {pships && (
          <section className={panel} aria-label="Partnership scoring intelligence">
            <Title>Top Batting Partnerships ({winLabel})</Title>
            <div className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/20">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[10px] uppercase text-white/55">
                  <tr>
                    <th className="px-3 py-2">Partnership</th>
                    <th className="px-3 py-2">Runs (Balls)</th>
                    <th className="px-3 py-2">RR</th>
                    <th className="px-3 py-2">Bnd %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {pships.partnerships.map((p) => (
                    <tr key={p.pair}>
                      <td className="px-3 py-2 font-bold text-white">{p.pair}</td>
                      <td className="px-3 py-2 font-mono">{p.runs} ({p.balls})</td>
                      <td className="px-3 py-2 font-mono text-[var(--team-accent)]">{p.rr}</td>
                      <td className="px-3 py-2 font-mono text-sky-300">{p.bndPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          )}
        </div>
      )}

      {/* SUB-TAB 3: Bowling Over-by-Over Lab */}
      {sub === "bowling" && (
        <div className="space-y-4">
          <section className={panel} aria-label="Over-by-over bowling run concession">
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

          {depData && (
            <section className={panel} aria-label="Bowling over-utilization heatmap">
              <Title>Bowling rotation: who bowls which over ({winLabel})</Title>
              <div className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/20">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[10px] uppercase text-white/55">
                    <tr>
                      <th className="px-3 py-2">Bowler</th>
                      <th className="px-3 py-2">Overs</th>
                      <th className="px-3 py-2">Wkts</th>
                      <th className="px-3 py-2">Econ</th>
                      <th className="px-3 py-2">PP / Mid / Death</th>
                      <th className="px-3 py-2">Overs 1–20 Heatmap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {depData.bowlers.map((bw) => {
                      const maxOv = Math.max(1, ...bw.overHeatmap);
                      return (
                        <tr key={bw.name}>
                          <td className="px-3 py-2 font-bold text-white">
                            <Link href={`/players/${playerSlug(bw.name)}`} className="hover:underline">{bw.name}</Link>
                          </td>
                          <td className="px-3 py-2 font-mono">{bw.overs}</td>
                          <td className="px-3 py-2 font-mono">{bw.wickets}</td>
                          <td className="px-3 py-2 font-mono text-[var(--team-accent)]">{bw.econ}</td>
                          <td className="px-3 py-2 font-mono text-white/75">{bw.ppOvers} / {bw.midOvers} / {bw.deathOvers}</td>
                          <td className="px-3 py-2">
                            <div className="flex gap-0.5">
                              {bw.overHeatmap.map((v, idx) => (
                                <span
                                  key={idx}
                                  className="w-2 h-3.5 rounded-[1px]"
                                  style={{
                                    backgroundColor: v === 0 ? "rgba(255,255,255,0.07)" : "var(--team-accent, #b9ed56)",
                                    opacity: v === 0 ? 1 : 0.25 + (v / maxOv) * 0.75,
                                  }}
                                  title={`Over ${idx + 1}: ${v} overs`}
                                />
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* SUB-TAB 4: Fielding Intelligence */}
      {sub === "fielding" && <FieldingIntelligenceSection team={team} win={win} />}

      {sub === "utilization" && <RetainedDossiers team={team} dna={roleDna.data} since={scope.from} until={scope.to} />}

      {sub === "opposition" && <WarRoomSection team={team} opponent={opp} setOpponent={setOpp} since={scope.from} until={scope.to} />}

      {sub === "captaincy" && <CaptaincySection team={team} season={season} />}

      {sub === "impact" && (
        <div className="space-y-4">
          <ImpactPlayerSection team={team} intel={intelData?.team} setUrl={setUrl} from={scope.from} to={scope.to} />
          <ImpactRecruitment team={team} intel={intelData?.team} setUrl={setUrl} from={scope.from} to={scope.to} />
          <ImpactSeasonUsage team={team} season={season} />
        </div>
      )}

      {/* SUB-TAB 5: Franchise Brain Map */}
      {sub === "brain" && (
        <div className="space-y-4">
        {dna.brainMap && (
        <section className={panel} aria-label="Franchise Brain Map">
          <Title right={<Link href={`/dugout/${team}`} className={btnHi}><BookOpen className="h-3 w-3" /> Historical Evolution in Team Dugout</Link>}>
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
        <PlaybookSection team={team} season={season} intel={intelData} departures={dna.departureImpact} onOpponent={(o) => { setOpp(o); setSub("opposition"); }} />
      )}
    </div>
  );
}
