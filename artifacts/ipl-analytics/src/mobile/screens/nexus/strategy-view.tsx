import { useState } from "react";
import { ChevronDown, ChevronRight, GitBranch, ShieldCheck, Target, Wallet } from "lucide-react";
import { TeamLogo } from "@/components/team-logo";
import { cr, useWarRoomState, type WarRoomState } from "@/lib/auction-plan-api";
import { CODE_NAMES } from "@/lib/team-palette";

type StrategySub = "overview" | "targets" | "budget";

export function MobileAuctionStrategy({
  team,
  onPlaybook,
  onNavigator,
}: {
  team: string;
  onPlaybook: () => void;
  onNavigator: (deptId: string) => void;
}) {
  const [sub, setSub] = useState<StrategySub>("overview");
  const [expandedDept, setExpandedDept] = useState<string | null>(null);
  const q = useWarRoomState(team);
  const wr: WarRoomState | undefined = q.data;

  if (q.isLoading && !wr) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#081322] p-4 text-xs text-slate-400">
        Loading {team} strategy…
      </div>
    );
  }
  if (q.isError || !wr) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300">
        {team} strategy is unavailable right now.
      </div>
    );
  }

  const ar = wr.assuranceReport;
  const b = wr.budget;
  const openDepts = ar.departments.filter((d) => d.status !== "Filled");
  const filledCount = ar.mandates.filter((m) => m.status === "Filled").length;
  const totalMandates = Math.max(1, ar.mandates.length);
  const scarceCount = openDepts.filter((d) => d.attainability === "Scarce").length;

  return (
    <div className="space-y-3">
      {/* 3 Focused Sub-Views: Overview | Targets | Budget */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-1" role="tablist" aria-label="Strategy views">
        {([
          { id: "overview", label: "Overview" },
          { id: "targets", label: `Targets (${ar.departments.length})` },
          { id: "budget", label: "Budget" },
        ] as const).map((tab) => {
          const on = sub === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setSub(tab.id)}
              className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                on ? "bg-amber-400 text-slate-950" : "text-slate-300 hover:bg-white/5"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {sub === "overview" && (
        <div className="space-y-3">
          {/* Franchise Identity + Key Metrics */}
          <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamLogo team={team} size="w-9 h-9 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-black text-white truncate">{CODE_NAMES[team] ?? team}</div>
                  <div className="text-[11px] text-amber-300 font-semibold">{b.activeRouteLabel}</div>
                </div>
              </div>
              <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-300 shrink-0">
                {wr.phase === "accelerated" ? "Accelerated" : "Regular (Sets 1–12)"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Remaining Purse</div>
                <div className="text-base font-black text-emerald-400">{cr(b.actualRemainingPurseLakh)}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Vacancies (OS)</div>
                <div className="text-base font-black text-white">
                  {b.remainingVacancies} <span className="text-xs text-slate-400">({b.remainingOverseasVacancies} OS)</span>
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Assurance</div>
                <div className="text-base font-black text-white">
                  {filledCount}/{totalMandates} filled
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Scarce Gaps</div>
                <div className={`text-base font-black ${scarceCount > 0 ? "text-rose-400" : "text-emerald-400"}`}>
                  {scarceCount}
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{wr.strategy.philosophy}</p>
          </section>

          {/* Top Unresolved Requirements */}
          <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-amber-400" /> Top Unresolved Needs
              </h3>
              <button type="button" onClick={() => setSub("targets")} className="text-[11px] font-semibold text-amber-400">
                All Targets →
              </button>
            </div>
            <div className="space-y-1.5">
              {openDepts.slice(0, 4).map((d) => (
                <div key={d.departmentId} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">
                      <span className="text-amber-400 mr-1">{d.priority}</span>
                      {d.departmentLabel}
                    </div>
                    <div className="text-[10.5px] text-slate-400 truncate">
                      Top: {d.topFive[0]?.name ?? "—"} ({d.attainability})
                    </div>
                  </div>
                  <span className="font-mono font-bold text-amber-300 shrink-0">
                    {d.topFive[0] ? cr(d.topFive[0].conditionalMaxBidLakh) : cr(d.currentAllocationLakh)}
                  </span>
                </div>
              ))}
              {openDepts.length === 0 && (
                <div className="text-xs text-emerald-400">All priority recruitment departments are filled.</div>
              )}
            </div>
          </section>

          {/* Immediate Upcoming Priorities */}
          <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Upcoming Set Priorities
              </h3>
              <button type="button" onClick={onPlaybook} className="text-[11px] font-semibold text-amber-400">
                Playbook →
              </button>
            </div>
            <div className="space-y-1.5">
              {ar.conditionalRoadmap.slice(0, 3).map((step) => (
                <div key={`${step.setNo}-${step.setCode}`} className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">Set {step.setNo} · {step.setCode}</span>
                    <span className="text-[10px] font-semibold uppercase text-amber-300">{step.stance}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{step.headline}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {sub === "targets" && (
        <div className="space-y-2">
          {ar.departments.map((d) => {
            const isOpen = expandedDept === d.departmentId;
            const primary = d.topFive[0];
            const alts = d.topFive.slice(1, 3);
            return (
              <div key={d.departmentId} className="rounded-2xl border border-white/10 bg-[#081322] p-3 text-xs">
                <button
                  type="button"
                  onClick={() => setExpandedDept(isOpen ? null : d.departmentId)}
                  aria-expanded={isOpen}
                  className="w-full flex items-start justify-between gap-2 text-left"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                      <span className="font-black text-amber-400">{d.priority}</span>
                      <span className="font-bold text-white truncate">{d.departmentLabel}</span>
                    </div>
                    <div className="mt-0.5 pl-5 text-[11px] text-slate-400 truncate">
                      {d.status === "Filled"
                        ? `Filled: ${d.filledBy.map((f) => `${f.name} (${cr(f.priceLakh)})`).join(", ")}`
                        : `Primary: ${primary?.name ?? "—"}`}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono font-bold text-white">
                      {d.status === "Filled" ? cr(d.filledBy[0]?.priceLakh ?? 0) : primary ? cr(primary.conditionalMaxBidLakh) : "—"}
                    </div>
                    <div className="text-[10px] text-slate-400">Alloc {cr(d.currentAllocationLakh)}</div>
                  </div>
                </button>

                {isOpen && (
                  <div className="mt-2.5 pt-2.5 border-t border-white/10 space-y-2 text-[11px] text-slate-300">
                    <div className="flex flex-wrap justify-between gap-1">
                      <span>Status: <b className="text-white">{d.status}</b> · {d.attainability}</span>
                      <span>Role: <b className="text-white">{d.priority === "P0" || d.priority === "P1" ? "Starter" : "Backup / Flex"}</b></span>
                    </div>
                    {alts.length > 0 && (
                      <div>Secondary: {alts.map((a) => `${a.name} (≤${cr(a.conditionalMaxBidLakh)})`).join(" · ")}</div>
                    )}
                    {d.dropOffNote && <div className="text-slate-400">{d.dropOffNote}</div>}
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Eligible Candidates ({d.pool.length})</div>
                      {d.pool.slice(0, 8).map((c) => (
                        <div key={c.srNo} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2.5 py-1.5">
                          <span className="truncate font-semibold text-white">
                            {c.approvedRank ? `#${c.approvedRank} ` : ""}{c.name} <span className="text-slate-400 font-normal">({c.setCode})</span>
                          </span>
                          <span className="font-mono text-amber-300 shrink-0">≤{cr(c.conditionalMaxBidLakh)}</span>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigator(d.departmentId)}
                      className="min-h-[36px] inline-flex items-center font-bold text-amber-400"
                    >
                      Open in Recruitment Navigator →
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {wr.budget.otherSignings?.length ? (
            <div className="rounded-xl border border-white/10 p-3 text-xs">
              <p className="font-black uppercase tracking-wider text-white">Other signings</p>
              <p className="mt-1 text-slate-300">{wr.budget.otherSignings.map((o) => `${o.name} (${cr(o.priceLakh)})`).join(" · ")}</p>
            </div>
          ) : null}
        </div>
      )}

      {sub === "budget" && (
        <div className="space-y-3">
          {/* Envelope & Reserves */}
          <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-amber-400" /> Purse &amp; Envelopes
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Regular Envelope</div>
                <div className="text-sm font-black text-white">{cr(ar.regularEnvelopeLakh)}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Accelerated Reserve</div>
                <div className="text-sm font-black text-amber-300">{cr(ar.acceleratedReserveLakh)}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Protected Floor</div>
                <div className="text-sm font-black text-white">{cr(b.minimumRequiredForUnfulfilledLakh)}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Unallocated</div>
                <div className="text-sm font-black text-emerald-400">{cr(b.unallocatedReserveLakh)}</div>
              </div>
            </div>
          </section>

          {/* Dynamic Department Budget Chart */}
          <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-white">Department Allocations</h3>
            <div className="space-y-2">
              {(() => {
                const maxAlloc = Math.max(100, ...ar.departments.map((d) => d.currentAllocationLakh));
                return ar.departments.map((d) => {
                  const pctW = Math.max(4, Math.min(100, Math.round((d.currentAllocationLakh / maxAlloc) * 100)));
                  return (
                    <div key={d.departmentId} className="space-y-1 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-200 truncate">{d.departmentLabel}</span>
                        <span className="font-mono font-bold text-white shrink-0">{cr(d.currentAllocationLakh)}</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-400" style={{ width: `${pctW}%` }} />
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </section>

          {/* Conditional Routes */}
          <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-amber-400" /> Conditional Routes
            </h3>
            <div className="text-[11px] text-slate-300">{b.roadmapTrigger}</div>
            {ar.conditionalRoadmap.slice(0, 5).map((step) => (
              <div key={`route-${step.setNo}-${step.setCode}`} className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5 text-xs">
                <div className="font-bold text-white">Set {step.setNo} · {step.setCode}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{step.conditionalAction}</div>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
