import { useState } from "react";
import { AlertTriangle, ArrowRight, ChevronDown, ChevronRight, Gavel, Layers, Network, RotateCcw, ShieldCheck, Sparkles, Target, Wallet } from "lucide-react";
import { Card, ErrorBanner, Loading, Pill, SectionTitle, Segmented, Tile } from "@/components/decision/module-shell";
import { cr, useWarRoomScenario, useWarRoomState, useWithdrawalEval, type ScenarioEvent, type WarRoomState } from "@/lib/auction-plan-api";
import { TEAMS } from "@/lib/scout-lab-3";

type SubView = "playbook" | "pace" | "rankings" | "nominations" | "live";

export function WarRoomPanel({ team }: { team: string }) {
  const baseQuery = useWarRoomState(team);
  const scenarioMut = useWarRoomScenario();
  const withdrawMut = useWithdrawalEval();

  const [sub, setSub] = useState<SubView>("playbook");
  const [events, setEvents] = useState<ScenarioEvent[]>([]);
  const [overrideBoultCap, setOverrideBoultCap] = useState(false);
  const [expandedSr, setExpandedSr] = useState<number | null>(null);
  const [deptFilter, setDeptFilter] = useState<string>("all");

  // Live Auction Room event builder
  const [eventSrNo, setEventSrNo] = useState<number>(23); // Deepak Chahar default
  const [eventTeam, setEventTeam] = useState<string>(team);
  const [eventPriceLakh, setEventPriceLakh] = useState<number>(1000);
  const [withdrawBidLakh, setWithdrawBidLakh] = useState<number>(1050);

  const wr: WarRoomState | undefined = scenarioMut.data ?? baseQuery.data;
  const isSimulated = Boolean(scenarioMut.data && events.length > 0);

  const applyEvents = (next: ScenarioEvent[], nextOverride = overrideBoultCap) => {
    setEvents(next);
    scenarioMut.mutate({ team, events: next, options: { overrideBoultCap: nextOverride } });
  };

  const resetScenario = () => {
    setEvents([]);
    setOverrideBoultCap(false);
    scenarioMut.reset();
    withdrawMut.reset();
  };

  if (baseQuery.isLoading) return <Loading label={`Loading ${team} War Room engine…`} />;
  if (baseQuery.isError) return <ErrorBanner error={baseQuery.error} />;
  if (!wr) return null;

  const totalPool = Math.max(1, wr.budget.departments.reduce((a, d) => a + d.currentAllocationLakh, 0));
  const depts = [...new Set(wr.rankings.map((r) => r.departmentId))];
  const filteredRankings = wr.rankings.filter((r) => deptFilter === "all" || r.departmentId === deptFilter);

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">{wr.strategy.name} · War Room Engine</span>
              <Pill tone={isSimulated ? "info" : "good"}>
                {isSimulated ? `Hypothetical Scenario (${events.length} events)` : "Confirmed Live State"}
              </Pill>
              <Pill tone="neutral">{wr.phase.toUpperCase()} WINDOW</Pill>
            </div>
            <p className="text-xs text-slate-500 dark:text-muted-foreground mt-1">{wr.strategy.philosophy}</p>
          </div>
          {isSimulated && (
            <button onClick={resetScenario} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold hover:border-amber-400/50">
              <RotateCcw className="w-3.5 h-3.5" /> Reset Scenario
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <Tile label="Remaining Purse" value={cr(wr.budget.actualRemainingPurseLakh)} sub={`${cr(wr.budget.moneySpentLakh)} spent`} />
          <Tile label="Vacancies" value={String(wr.budget.remainingVacancies)} sub={`${wr.budget.remainingIndianVacancies} IND · ${wr.budget.remainingOverseasVacancies} OS`} />
          <Tile label="Partner Cap" value={cr(wr.budget.partnerBudgetLakh)} sub="Complementary pacer" />
          <Tile label="Essential Floor" value={cr(wr.budget.minimumRequiredForUnfulfilledLakh)} sub={`${cr(wr.budget.sharedTransferableLakh)} transferable`} />
          <Tile label="Nomination Cards" value={String(wr.nominationRequestsRemaining)} sub="Accelerated allowance" />
        </div>

        {wr.budget.warnings.length > 0 && (
          <div className="mt-3 space-y-1">
            {wr.budget.warnings.map((w) => (
              <div key={w} className="flex items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {w}
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <Segmented
            label="War Room View"
            value={sub}
            onChange={setSub}
            options={[
              { value: "playbook", label: "Strategy & Budget" },
              { value: "pace", label: "Pace-Pair Engine" },
              { value: "rankings", label: "5-Axis Rankings" },
              { value: "nominations", label: "Nomination Cards" },
              { value: "live", label: "Live Room & Withdrawal" },
            ]}
          />
        </div>
      </Card>

      {sub === "playbook" && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card>
            <SectionTitle icon={<Wallet className="w-4 h-4 text-amber-400" />} title="Dynamic Budget Allocations" sub={wr.budget.roadmapTrigger} />
            <div className="mt-3 flex h-7 overflow-hidden rounded-lg border border-white/10">
              {wr.budget.departments.map((d, i) => {
                const colors = ["bg-amber-400 text-slate-950", "bg-teal-400 text-slate-950", "bg-sky-400 text-slate-950", "bg-indigo-400 text-slate-950", "bg-purple-400 text-slate-950"];
                const pct = Math.max(4, Math.round((d.currentAllocationLakh / totalPool) * 100));
                return (
                  <div key={d.id} style={{ width: `${pct}%` }} className={`${colors[i % colors.length]} flex items-center justify-center text-[11px] font-bold tabular-nums px-1 truncate`} title={`${d.label}: ${cr(d.currentAllocationLakh)}`}>
                    {(d.currentAllocationLakh / 100).toFixed(1)}
                  </div>
                );
              })}
            </div>
            <div className="mt-3 space-y-2">
              {wr.budget.departments.map((d) => (
                <div key={d.id} className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{d.label}</span>
                    <span className="font-mono font-bold text-amber-300">{cr(d.remainingLakh)} left <span className="text-slate-400 font-normal">/ {cr(d.currentAllocationLakh)}</span></span>
                  </div>
                  {d.filledBy.length > 0 && (
                    <div className="mt-1 text-[11px] text-emerald-300">
                      Filled: {d.filledBy.map((b) => `${b.name} (${cr(b.priceLakh)})`).join(", ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <SectionTitle icon={<Layers className="w-4 h-4 text-amber-400" />} title="Conditional Set Roadmap" sub={wr.budget.activeRouteLabel} />
            <div className="mt-3 space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {wr.strategy.roadmap.map((r) => (
                <div key={r.setNo} className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-amber-300">Set {r.setNo} · {r.setCode} — {r.headline}</span>
                    <Pill tone={r.stance === "primary" || r.stance === "scarcity" ? "bad" : r.stance === "recovery" || r.stance === "bargain" ? "info" : "neutral"}>{r.stance}</Pill>
                  </div>
                  {r.targets.length > 0 && <div className="mt-1 text-[11px] font-semibold text-white/90">Targets: {r.targets.join(", ")}</div>}
                  <div className="mt-1 text-[11px] text-muted-foreground">{r.notes}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {sub === "pace" && wr.pacePairs && (
        <div className="space-y-4">
          <div className="grid lg:grid-cols-2 gap-4">
            {[wr.pacePairs.routeA, wr.pacePairs.routeB].map((rt) => (
              <Card key={rt.id}>
                <div className="flex items-center justify-between gap-2">
                  <SectionTitle icon={<Network className="w-4 h-4 text-amber-400" />} title={rt.label} sub={rt.summary} />
                  <Pill tone={wr.pacePairs?.recommendedRoute === rt.id ? "good" : "neutral"}>
                    Score {rt.score}{wr.pacePairs?.recommendedRoute === rt.id ? " · Recommended" : ""}
                  </Pill>
                </div>
                <div className="mt-3 space-y-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Affordable Partners (≤ {cr(wr.pacePairs!.partnerBudgetLakh)})</div>
                  {rt.affordablePartners.slice(0, 6).map((p) => (
                    <div key={p.srNo} className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-1.5 text-xs">
                      <span className="font-semibold text-white">{p.name} <span className="text-muted-foreground font-normal">({cr(p.reserveLakh)} base)</span></span>
                      <span className="font-mono text-amber-300">exp {cr(p.expectedLakh)}</span>
                    </div>
                  ))}
                  {rt.affordablePartners.length === 0 && <div className="text-xs text-rose-300">No affordable partners in this route under current cap.</div>}
                </div>
              </Card>
            ))}
          </div>
          <Card>
            <SectionTitle icon={<Sparkles className="w-4 h-4 text-amber-400" />} title="Top Complementary Pace Combinations" sub="Evaluated on phase balance, Chepauk suitability, left/right-arm variety, and portfolio budget" />
            <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {wr.pacePairs.feasiblePairs.slice(0, 6).map((pr, idx) => (
                <div key={idx} className={`rounded-xl border p-3 text-xs ${pr.fitsBudget ? "border-emerald-400/30 bg-emerald-500/5" : "border-white/10 bg-white/5 opacity-70"}`}>
                  <div className="flex items-center justify-between font-bold text-white">
                    <span>{pr.indian.name} + {pr.overseas.name}</span>
                    <span className="text-amber-300">#{idx + 1}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">{pr.explanation}</div>
                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    <span>Combined exp: <b>{cr(pr.combinedExpectedLakh)}</b></span>
                    {pr.competitiveAffordable ? <Pill tone="good">Affordable if contested</Pill>
                      : pr.expectedAffordable ? <Pill tone="info">At expected price</Pill>
                      : pr.fitsBudget ? <Pill tone="neutral">Only near reserve</Pill>
                      : <Pill tone="bad">Over Cap</Pill>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {sub === "rankings" && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle icon={<Target className="w-4 h-4 text-amber-400" />} title="5-Axis Department Rankings" sub="Tactical · Value · Execution · Complementary · Nomination — click any row for full decision explanation" />
            <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="rounded-lg border border-white/15 bg-[#081325] px-2.5 py-1.5 text-xs text-white">
              <option value="all">All departments</option>
              {depts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-muted-foreground text-left">
                  <th className="py-2 pr-2">Player</th>
                  <th>Dept</th>
                  <th>Window</th>
                  <th className="text-right">Base</th>
                  <th className="text-right">Max Bid</th>
                  <th className="text-center">Tac / Val / Exe / Cmp / Nom</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredRankings.slice(0, 35).map((r) => {
                  const isOpen = expandedSr === r.srNo;
                  return (
                    <>
                      <tr key={r.srNo} onClick={() => setExpandedSr(isOpen ? null : r.srNo)} className="border-b border-white/5 hover:bg-white/5 cursor-pointer">
                        <td className="py-2 pr-2 font-semibold text-white flex items-center gap-1.5">
                          {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-amber-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                          {r.name} <span className="text-[10px] text-muted-foreground font-normal">({r.set})</span>
                        </td>
                        <td className="text-muted-foreground">{r.departmentId}</td>
                        <td>{r.recruitmentWindow}</td>
                        <td className="text-right font-mono">{cr(r.reserveLakh)}</td>
                        <td className="text-right font-mono font-bold text-amber-300">{cr(r.maxFeasibleBidLakh)}</td>
                        <td className="text-center font-mono">{r.tacticalRank} / {r.valueRank} / {r.executionRank} / {r.complementaryRank} / {r.nominationRank}</td>
                        <td><Pill tone={r.basePriceFeasible ? "good" : "bad"}>{r.basePriceFeasible ? r.starterOrBackup : "Over Base"}</Pill></td>
                      </tr>
                      {isOpen && (
                        <tr key={`${r.srNo}-exp`} className="bg-white/5">
                          <td colSpan={7} className="p-3 text-xs space-y-1.5">
                            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {Object.entries(r.decisionExplanation).map(([k, v]) => (
                                <div key={k} className="rounded-lg border border-white/10 bg-[#081325] p-2">
                                  <div className="text-[10px] uppercase tracking-wider text-amber-400">{k}</div>
                                  <div className="text-white/90 mt-0.5">{v}</div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {sub === "nominations" && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {wr.nominations.map((card) => (
            <Card key={card.id}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-white">{card.department}</span>
                <Pill tone={card.priority === "High" ? "bad" : card.priority === "Medium" ? "info" : "neutral"}>{card.priority} · {card.assignedRequests} req</Pill>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">{card.condition}</p>
              <div className="mt-3 space-y-1.5">
                {card.candidates.map((c) => (
                  <div key={c.name} className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-1.5 text-xs">
                    <span className={c.poolStatus === "unavailable" ? "line-through text-slate-500" : "text-white font-medium"}>{c.name} <span className="text-[10px] text-muted-foreground">({c.set})</span>{c.requested && <span className="ml-1.5 rounded bg-amber-400/15 px-1 text-[9px] font-bold uppercase text-amber-300">Your request</span>}</span>
                    <span className="text-[10px] font-mono text-amber-300">{c.note}</span>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {sub === "live" && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card>
            <SectionTitle icon={<Gavel className="w-4 h-4 text-amber-400" />} title="Live Auction Event Simulator" sub="Test confirmed or hypothetical events without mutating official state" />
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase text-muted-foreground">Player</span>
                <select value={eventSrNo} onChange={(e) => setEventSrNo(Number(e.target.value))} className="rounded-lg border border-white/15 bg-[#081325] px-2 py-1.5 text-white">
                  {wr.rankings.slice(0, 40).map((r) => <option key={r.srNo} value={r.srNo}>#{r.srNo} {r.name} ({r.set})</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase text-muted-foreground">Buyer</span>
                <select value={eventTeam} onChange={(e) => setEventTeam(e.target.value)} className="rounded-lg border border-white/15 bg-[#081325] px-2 py-1.5 text-white">
                  {TEAMS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase text-muted-foreground">Price (₹ Lakh)</span>
                <input type="number" step={25} min={30} value={eventPriceLakh} onChange={(e) => setEventPriceLakh(Number(e.target.value))} className="rounded-lg border border-white/15 bg-[#081325] px-2 py-1.5 text-white" />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => applyEvents([...events, { type: "sold", srNo: eventSrNo, team: eventTeam, priceLakh: eventPriceLakh }])} className="rounded-lg bg-amber-400 text-slate-950 px-3 py-1.5 text-xs font-bold hover:bg-amber-300">Record Sale</button>
              <button onClick={() => applyEvents([...events, { type: "unsold", srNo: eventSrNo }])} className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold">Mark Unsold</button>
              <button onClick={() => applyEvents([...events, { type: "phase", phase: wr.phase === "regular" ? "accelerated" : "regular" }])} className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold">Toggle Accelerated</button>
              <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground ml-auto cursor-pointer">
                <input type="checkbox" checked={overrideBoultCap} onChange={(e) => { setOverrideBoultCap(e.target.checked); applyEvents(events, e.target.checked); }} />
                Override Boult ₹5 Cr cap
              </label>
            </div>

            <div className="mt-4 pt-3 border-t border-white/10">
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Current Bid (₹ Lakh):</span>
                  <input type="number" step={25} min={30} value={withdrawBidLakh} onChange={(e) => setWithdrawBidLakh(Number(e.target.value))} className="w-24 rounded-lg border border-white/15 bg-[#081325] px-2 py-1 text-white" />
                </label>
                <button onClick={() => withdrawMut.mutate({ team, srNo: eventSrNo, currentBidLakh: withdrawBidLakh, events, options: { overrideBoultCap } })} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 text-slate-950 px-3 py-1.5 text-xs font-bold hover:bg-emerald-400">
                  Evaluate Bid / Withdrawal <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </Card>

          <Card>
            <SectionTitle icon={<ShieldCheck className="w-4 h-4 text-emerald-400" />} title="Withdrawal & Look-Ahead Intelligence" sub="Three-valuation comparison, rival purse depletion & branch simulation" />
            {!withdrawMut.data ? (
              <p className="text-xs text-muted-foreground mt-3">Select a player and current bid on the left, then click Evaluate Bid / Withdrawal.</p>
            ) : (
              <div className="mt-3 space-y-3 text-xs">
                <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3">
                  <div className="font-bold text-amber-300">{withdrawMut.data.recommendedAction}</div>
                  <p className="text-white/90 mt-1">{withdrawMut.data.explanation}</p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Tile label="Intrinsic" value={cr(withdrawMut.data.intrinsicTacticalValueLakh)} />
                  <Tile label="Portfolio-Adj" value={cr(withdrawMut.data.portfolioAdjustedValueLakh)} />
                  <Tile label="Withdraw At" value={cr(withdrawMut.data.recommendedWithdrawalThresholdLakh)} />
                </div>
                {withdrawMut.data.lookAheadBranches.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Look-Ahead Simulation Branches</div>
                    {withdrawMut.data.lookAheadBranches.map((b) => (
                      <div key={b.id} className="rounded-lg border border-white/10 bg-white/5 p-2">
                        <div className="flex justify-between font-semibold text-white"><span>{b.label}</span><span className="text-amber-300">XII Score {b.expectedSquadQualityScore}</span></div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">{b.keyOutcome} · Purse left: {cr(b.remainingPurseAfterLakh)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
