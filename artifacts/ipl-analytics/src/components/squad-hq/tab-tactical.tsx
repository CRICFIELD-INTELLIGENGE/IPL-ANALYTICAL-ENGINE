import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowRight, BarChart3, BookOpen, Brain, Download, Info, Printer, Swords } from "lucide-react";
import { playerSlug } from "@/lib/aggregates";
import { isActive } from "@/lib/squad-hq-model";
import type { TabProps } from "@/pages/squad-hq";
import { btn, btnHi, panel, Title } from "./hq-shared";
import { CaptaincySection, PlaybookSection, UtilizationSection } from "./tactical-extra-sections";
import { ImpactPlayerSection } from "./impact-player-section";
import { FieldingIntelligenceSection } from "./fielding-intelligence-section";

type SubTab = "season" | "batting" | "bowling" | "fielding" | "utilization" | "opposition" | "captaincy" | "impact" | "brain" | "playbook";

export default function TacticalTab({ team, official, setUrl, intelData, tacticalDna }: TabProps) {
  const [sub, setSub] = useState<SubTab>("season");
  const [win, setWin] = useState<"2026" | "2025_2026" | "2008_2026">("2026");
  const [matchIdx, setMatchIdx] = useState(0);
  const [selectedOpp, setSelectedOpp] = useState<string>("");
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

  const dna = tacticalDna;
  const wData = dna?.windows[win] ?? dna?.windows["2025_2026"] ?? dna?.windows["2008_2026"];
  const depData = dna?.deployment[win] ?? dna?.deployment["2025_2026"];
  const csData = dna?.counterstrategyByWindow?.[win] ?? dna?.counterstrategy;
  const timeline = dna?.matchTimeline2026 ?? [];
  const selectedMatch = timeline[matchIdx] ?? timeline[0];
  const intel = intelData?.team;
  const activePlayers = official?.players.filter(isActive) ?? [];
  const oppList = csData?.oppositionMatrix ?? [];
  const activeOpp = oppList.find((o) => o.opponent === selectedOpp) ?? oppList[0];

  const exportDossier = () => {
    const payload = { team, season: 2027, window: win, tacticalDna: wData, deployment: depData, departureImpact: dna?.departureImpact ?? [], matchTimeline2026: timeline, strategy: intel };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `${team}-tactical-dossier-2027.json` });
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (!dna || !wData) {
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
              <button type="button" className={btn} onClick={exportDossier}>
                <Download className="h-3 w-3" /> Export Dossier
              </button>
              <button type="button" className={btn} onClick={() => window.print()}>
                <Printer className="h-3 w-3" /> Print
              </button>
              <button type="button" className={btnHi} onClick={() => setUrl({ tab: "recruitment" }, true)}>
                Recruitment Strategy <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          }
        >
          <span className="inline-flex items-center gap-1.5">
            <BarChart3 className="h-4 w-4 text-[var(--team-accent)]" />
            Franchise Tactical Dossier · {team}
          </span>
        </Title>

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

          <div className="flex gap-1.5" role="group" aria-label="Analytical window">
            {(
              [
                ["2026", "2026 Season"],
                ["2025_2026", "2025–2026"],
                ["2008_2026", "2008–2026"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setWin(k)}
                aria-pressed={win === k}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-bold ${
                  win === k
                    ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15 text-white"
                    : "border-[#2a4468] bg-[#081325]/60 text-[#8fa2bc] hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 grid gap-2 text-[11px] text-[#a7b9d1] md:grid-cols-2">
          <div className="rounded-lg border border-white/10 bg-black/20 px-3 py-2">
            <strong className="text-white">Analytical Scope:</strong> Historical metrics reflect players who represented {team} in {win.replace("_", "–")} ({wData.matches} matches, {wData.winPct}% win), separate from 2027 retained availability.
          </div>
          <div className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 flex items-start gap-2">
            <Info className="h-3.5 w-3.5 shrink-0 text-[var(--team-accent)] mt-0.5" />
            <span>
              <strong className="text-white">Percentile Benchmark:</strong> Batting ranks phase Run Rate across franchises; Bowling ranks phase Economy (lower economy = higher percentile).
            </span>
          </div>
        </div>
      </section>

      {/* SUB-TAB 1: Season Review & Match Timeline */}
      {sub === "season" && (
        <div className="space-y-4">
          {timeline.length > 0 && (
            <section className={panel} aria-label="2026 Match-by-match tactical review">
              <Title right={<span className="text-[11px] text-white/55">Click a match to inspect phase execution</span>}>
                2026 Match-by-Match Tactical Timeline ({timeline.length} matches)
              </Title>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {timeline.map((m, idx) => (
                  <button
                    key={m.matchId}
                    type="button"
                    onClick={() => setMatchIdx(idx)}
                    aria-pressed={matchIdx === idx}
                    className={`rounded-md border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                      matchIdx === idx
                        ? "border-[var(--team-accent)] bg-[var(--team-accent)]/20 text-white"
                        : m.won
                          ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200 hover:border-emerald-300"
                          : "border-rose-400/35 bg-rose-500/10 text-rose-200 hover:border-rose-300"
                    }`}
                  >
                    vs {m.opponent} · {m.won ? "W" : "L"}
                  </button>
                ))}
              </div>
              {selectedMatch && (
                <div className="mt-3 rounded-lg border border-white/10 bg-black/20 p-3 grid gap-3 sm:grid-cols-5 text-xs">
                  <div className="sm:col-span-2">
                    <div className="text-[10px] uppercase tracking-wider text-white/50">{selectedMatch.date} · {selectedMatch.venue}</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {team} vs {selectedMatch.opponent} — <span className={selectedMatch.won ? "text-emerald-300" : "text-rose-300"}>{selectedMatch.won ? "Won" : "Lost"}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--team-accent)] font-semibold">Primary diagnosis: {selectedMatch.diagnosis}</div>
                  </div>
                  <div className="rounded bg-white/[0.03] p-2">
                    <div className="text-[10px] text-white/50">PP Bat / Bowl</div>
                    <div className="font-mono font-bold text-white">{selectedMatch.ppBatRR} RR / {selectedMatch.ppBowlEcon} Ec</div>
                  </div>
                  <div className="rounded bg-white/[0.03] p-2">
                    <div className="text-[10px] text-white/50">Death Bat RR</div>
                    <div className="font-mono font-bold text-sky-300">{selectedMatch.deathBatRR} RR</div>
                  </div>
                  <div className="rounded bg-white/[0.03] p-2">
                    <div className="text-[10px] text-white/50">Death Bowl Econ</div>
                    <div className="font-mono font-bold text-amber-300">{selectedMatch.deathBowlEcon} Econ</div>
                  </div>
                </div>
              )}
            </section>
          )}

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

          <section className={panel} aria-label="10-Dimension Franchise Scorecard">
            <Title>10-Dimension Franchise Intelligence Scorecard</Title>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {wData.scorecard.map((s) => (
                <div key={s.dimension} className="rounded-lg border border-white/10 bg-black/20 p-2.5 text-xs">
                  <div className="text-[11px] text-white/60 truncate">{s.dimension}</div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="font-mono text-lg font-black text-white">{s.score}</span>
                    <span className="text-[11px] font-mono text-[var(--team-accent)]">{s.raw}</span>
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
              <Title>Batter Deployment &amp; Phase Strike Rates ({win.replace("_", "–")})</Title>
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
        </div>
      )}

      {/* SUB-TAB 3: Bowling Over-by-Over Lab */}
      {sub === "bowling" && (
        <div className="space-y-4">
          <section className={panel} aria-label="Over-by-over bowling run concession">
            <Title>Over-by-Over Run Concession Fingerprint (Overs 1–20)</Title>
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
              <Title>Bowler Over-Utilization Heatmap ({win.replace("_", "–")})</Title>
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

      {/* SUB-TAB 5: Player Utilization */}
      {sub === "utilization" && (
        <UtilizationSection
          team={team}
          win={win}
          wData={wData}
          depData={depData}
          timeline={timeline}
          dna={dna}
          intel={intel}
          activePlayers={activePlayers}
          setUrl={setUrl}
        />
      )}

      {/* SUB-TAB 5: Opposition Analysis & Counterstrategy */}
      {sub === "opposition" && csData && (
        <div className="space-y-4">
          {csData.partnerships.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 text-xs">
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                  Best Partnership We Are At ({win.replace("_", "–")})
                </div>
                <div className="mt-1 text-sm font-black text-white">
                  Partnership focus · {csData.partnerships[0].pair}
                </div>
                <div className="mt-0.5 text-[11px] text-white/80">
                  {csData.partnerships[0].runs} runs ({csData.partnerships[0].balls} balls) · RR {csData.partnerships[0].rr} · {csData.partnerships[0].bndPct}% boundaries
                </div>
              </div>
              {(() => {
                const danger = [...csData.partnerships].sort((a, b) => b.rr - a.rr)[0];
                return (
                  <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-3 text-xs">
                    <div className="text-[10px] font-black uppercase tracking-wider text-rose-300">
                      Highest-Threat / Danger Tempo ({win.replace("_", "–")})
                    </div>
                    <div className="mt-1 text-sm font-black text-white">
                      {danger.pair}
                    </div>
                    <div className="mt-0.5 text-[11px] text-white/80">
                      Run Rate {danger.rr} RPO · {danger.bndPct}% boundary rate ({danger.runs} off {danger.balls} balls)
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
          {activeOpp && (
            <section className={panel} aria-label="Opposition selector and counterstrategy">
              <Title right={<Link href={`/ai-analyst/opposition-map?team=${team}&opp=${activeOpp.opponent}`} className={btnHi}><Swords className="h-3 w-3" /> Deep Dive vs {activeOpp.opponent}</Link>}>
                Opposition Selector &amp; Counterstrategy Blueprint
              </Title>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {oppList.map((o) => (
                  <button
                    key={o.opponent}
                    type="button"
                    onClick={() => setSelectedOpp(o.opponent)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-bold ${
                      activeOpp.opponent === o.opponent
                        ? "border-[var(--team-accent)] bg-[var(--team-accent)]/20 text-white"
                        : "border-[#2a4468] bg-[#081325]/60 text-[#8fa2bc] hover:text-white"
                    }`}
                  >
                    vs {o.opponent} ({o.risk})
                  </button>
                ))}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-sky-300 font-bold">Batting Matchup Focus</div>
                  <p className="mt-1 text-white/90">{activeOpp.batMatchup}</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">Bowling-Window Exploitation</div>
                  <p className="mt-1 text-white/90">{activeOpp.bowlMatchup}</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--team-accent)] font-bold">Matchup Risk &amp; Venue Plan</div>
                  <p className="mt-1 text-white/90">
                    <b>{activeOpp.risk} Risk</b> · Prioritize early spin / death-pace matchups from BCEI pairs below.
                  </p>
                </div>
              </div>
            </section>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className={panel} aria-label="Partnership scoring intelligence">
              <Title>Top Batting Partnerships ({win.replace("_", "–")})</Title>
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
                    {csData.partnerships.map((p) => (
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

            <section className={panel} aria-label="Bowling combination effectiveness index">
              <Title>Bowling Combination Effectiveness (BCEI · {win.replace("_", "–")})</Title>
              <div className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/20">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[10px] uppercase text-white/55">
                    <tr>
                      <th className="px-3 py-2">Bowling Pair</th>
                      <th className="px-3 py-2">Overs</th>
                      <th className="px-3 py-2">Econ</th>
                      <th className="px-3 py-2">Wkts</th>
                      <th className="px-3 py-2">BCEI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {csData.bowlingPairs.map((bp) => (
                      <tr key={bp.pair}>
                        <td className="px-3 py-2 font-bold text-white">{bp.pair}</td>
                        <td className="px-3 py-2 font-mono">{bp.overs}</td>
                        <td className="px-3 py-2 font-mono text-sky-300">{bp.econ}</td>
                        <td className="px-3 py-2 font-mono">{bp.wickets}</td>
                        <td className="px-3 py-2 font-mono font-black text-[var(--team-accent)]">{bp.bcei}/100</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className={panel} aria-label="2027 projected opposition matchup matrix">
            <Title right={<Link href={`/ai-analyst/opposition-map?team=${team}`} className={btnHi}><Swords className="h-3 w-3" /> Open AI Opposition Map</Link>}>
              2027 Projected Opposition Matrix ({team} vs 9 Rivals)
            </Title>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {csData.oppositionMatrix.map((o) => (
                <div key={o.opponent} className="rounded-lg border border-white/10 bg-black/20 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <Link href={`/squad-hq/${o.opponent}?tab=overview`} className="font-black text-white hover:underline">vs {o.opponent}</Link>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      o.risk === "High" ? "bg-rose-500/20 text-rose-300" : o.risk === "Medium" ? "bg-amber-500/20 text-amber-200" : "bg-emerald-500/20 text-emerald-300"
                    }`}>{o.risk} Risk</span>
                  </div>
                  <div className="text-[11px] text-white/70">Bat focus: <b className="text-white/90">{o.batMatchup}</b></div>
                  <div className="text-[11px] text-white/70">Bowl focus: <b className="text-white/90">{o.bowlMatchup}</b></div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 6: Captaincy & Tactics */}
      {sub === "captaincy" && (
        <CaptaincySection
          team={team}
          win={win}
          wData={wData}
          depData={depData}
          timeline={timeline}
          dna={dna}
          intel={intel}
          activePlayers={activePlayers}
          setUrl={setUrl}
        />
      )}

      {/* SUB-TAB 7: Impact Player Intelligence */}
      {sub === "impact" && (
        <ImpactPlayerSection team={team} intel={intel} setUrl={setUrl} />
      )}

      {/* SUB-TAB 7: Franchise Brain Map */}
      {sub === "brain" && dna.brainMap && (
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
          {intel && (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 text-xs">
              <div className="rounded-lg border border-white/10 bg-black/20 p-3">
                <div className="text-[10px] uppercase tracking-wider text-sky-300 font-bold">Team-Building &amp; Coaching Philosophy</div>
                <p className="mt-1 text-[#a7b9d1]">{intel.philosophy}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/20 p-3">
                <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">Recruitment &amp; Archetype Preferences</div>
                <p className="mt-1 text-[#a7b9d1]">
                  {intel.indianSlots} Indian &amp; {intel.overseasSlots} OS slots open · Priority archetypes:{" "}
                  {intel.mandates.slice(0, 3).map((m) => m.role).join(", ")}.
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 8: 2027 Tactical Playbook */}
      {sub === "playbook" && (
        <PlaybookSection
          team={team}
          win={win}
          wData={wData}
          depData={depData}
          timeline={timeline}
          dna={dna}
          intel={intel}
          activePlayers={activePlayers}
          setUrl={setUrl}
        />
      )}
    </div>
  );
}
