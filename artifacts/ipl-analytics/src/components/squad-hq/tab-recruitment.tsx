import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeftRight, ArrowRight, Layers, Search, ShieldAlert, Target, Wallet, Zap } from "lucide-react";
import { playerSlug } from "@/lib/aggregates";
import { type ScoutRow } from "@/lib/scout-lab-3";
import { groupOfRegistry, type Purchase } from "@/lib/squad-hq-model";
import type { TabProps } from "@/pages/squad-hq";
import { btn, btnHi, panel, StatTile, Title } from "./hq-shared";
import { SquadFieldingProjection } from "@/components/fielding/fielding-widgets";

export const toPurchase = (r: Pick<ScoutRow, "listSrNo" | "name" | "overseas" | "setCode" | "role" | "bowlingStyle"> & { reserveLakh: number }): Omit<Purchase, "priceLakh"> =>
  ({ listSrNo: r.listSrNo, name: r.name, reserveLakh: r.reserveLakh, overseas: r.overseas, group: groupOfRegistry(r), setCode: r.setCode });

const PRIORITY_BADGE: Record<string, string> = {
  P0: "border-red-400/50 bg-red-500/15 text-red-200",
  P1: "border-amber-400/50 bg-amber-500/15 text-amber-200",
  P2: "border-sky-400/50 bg-sky-500/15 text-sky-200",
  P3: "border-white/20 bg-white/10 text-white/75",
};

const budgetKey = (team: string) => `cf:squad-hq-mandate-budget:v2:${team}`;

export default function RecruitmentTab({ team, setUrl, intelData, digitalTwin }: TabProps) {
  const intel = intelData?.team;
  const isShedgeBrar = team === "GT" || team === "PBKS";
  const isMi = team === "MI";
  const [sbCase, setSbCase] = useState<"case_a" | "case_b">("case_a");
  const [miPlan, setMiPlan] = useState<"plan_a" | "plan_b">("plan_a");
  const [view, setView] = useState<"mandates" | "sets">("mandates");
  const [selectedMandateId, setSelectedMandateId] = useState<string>("");
  const [budgets, setBudgets] = useState<Record<string, number>>({});

  useEffect(() => {
    try { setBudgets(JSON.parse(localStorage.getItem(budgetKey(team)) ?? "{}")); }
    catch { setBudgets({}); }
    setSelectedMandateId("");
  }, [team]);

  const sbOverride = isShedgeBrar ? intel?.scenarioOverrides?.shedgeBrar?.[sbCase] : undefined;
  const miOverride = isMi ? intel?.scenarioOverrides?.miStrategy?.[miPlan] : undefined;
  const mandates = miOverride?.mandates ?? intel?.mandates ?? [];
  const effectivePurseCr = sbOverride?.purseCr ?? intel?.purseCr ?? 0;

  const activeMandate = useMemo(
    () => mandates.find((m) => m.id === selectedMandateId) ?? mandates[0],
    [mandates, selectedMandateId],
  );

  const p0Count = mandates.filter((m) => m.priority === "P0").length;
  const p1Count = mandates.filter((m) => m.priority === "P1").length;
  const indCount = mandates.filter((m) => m.nationality === "IND").length;
  const osCount = mandates.filter((m) => m.nationality === "OS").length;

  const setBudget = (id: string, cr: number) => {
    const next = { ...budgets, [id]: Math.max(0, Number(cr.toFixed(2))) };
    setBudgets(next);
    try { localStorage.setItem(budgetKey(team), JSON.stringify(next)); } catch { /* ignore */ }
  };

  const totalAllocatedCr = mandates.reduce((s, m) => s + (budgets[m.id] ?? 0), 0);

  const candidates = useMemo(() => {
    if (!activeMandate || !digitalTwin?.pool) return [];
    const wantOs = activeMandate.nationality === "OS";
    const direct = digitalTwin.pool
      .filter((p) => p.overseas === wantOs && p.fits.some((f) => f.team === team && f.mandateId === activeMandate.id))
      .map((p) => ({ player: p, fit: p.fits.find((f) => f.team === team && f.mandateId === activeMandate.id)! }))
      .sort((a, b) => b.fit.fitScore - a.fit.fitScore);
    if (direct.length > 0) return direct;
    return digitalTwin.pool
      .filter((p) => p.overseas === wantOs && p.fits.some((f) => f.team === team))
      .map((p) => ({ player: p, fit: p.fits.find((f) => f.team === team)! }))
      .sort((a, b) => b.fit.fitScore - a.fit.fitScore)
      .slice(0, 6);
  }, [activeMandate, digitalTwin?.pool, team]);

  if (!intel) {
    return <section className={panel}><p className="text-xs text-white/60">Loading {team} auction strategy…</p></section>;
  }

  return (
    <div className="space-y-4">
      {/* Compact Header & KPIs */}
      <section className={panel} aria-label="Auction strategy header">
        <Title
          right={
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Auction Strategy View" className="flex rounded-lg border border-white/15 p-0.5 text-[11px] font-bold">
                <button type="button" onClick={() => setView("mandates")} className={`rounded-md px-2.5 py-1 ${view === "mandates" ? "bg-[var(--team-accent)] text-[var(--team-ink,#000)]" : "text-white/70"}`}>
                  Mandates &amp; Plan A/B/C
                </button>
                <button type="button" onClick={() => setView("sets")} className={`rounded-md px-2.5 py-1 ${view === "sets" ? "bg-[var(--team-accent)] text-[var(--team-ink,#000)]" : "text-white/70"}`}>
                  Set-Wise &amp; Rivalries
                </button>
              </div>
              <button type="button" className={btn} onClick={() => setUrl({ tab: "tactical" }, true)}>
                Tactical Evidence <ArrowRight className="h-3 w-3" />
              </button>
              <Link href={`/scout?team=${team}&mode=fit`} className={btnHi}>
                <Search className="h-3 w-3" /> Scout Lab
              </Link>
            </div>
          }
        >
          Auction Strategy · {intel.name}
        </Title>
        <p className="mt-1.5 text-xs text-white/75">{intel.signatureTactic} — {intel.philosophy}</p>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <StatTile icon={Layers} label={`Mandates (${indCount} IND · ${osCount} OS)`} value={mandates.length} />
          <StatTile icon={ShieldAlert} label="Critical (P0)" value={p0Count} />
          <StatTile icon={Target} label="High (P1)" value={p1Count} />
          <StatTile icon={Wallet} label={`Purse (${sbOverride?.purseStatus ?? intel.purseStatus})`} value={`₹${effectivePurseCr.toFixed(2)} Cr`} />
          <StatTile icon={Wallet} label="Allocated Budget" value={totalAllocatedCr > 0 ? `₹${totalAllocatedCr.toFixed(2)} Cr` : "Pending"} />
        </div>

        {isShedgeBrar && intelData?.scenarios?.shedgeBrar && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-amber-500/[0.06] px-3 py-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200">
              <ArrowLeftRight className="h-3.5 w-3.5" /> {intelData.scenarios.shedgeBrar.label}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {intelData.scenarios.shedgeBrar.options.map((opt) => (
                <button key={opt.id} type="button" onClick={() => setSbCase(opt.id as "case_a" | "case_b")}
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${sbCase === opt.id ? "border-amber-300/70 bg-amber-400/20 text-amber-100" : "border-white/15 bg-black/25 text-white/70"}`}>
                  {opt.id === "case_a" ? "Case A: Shedge → GT / Gurnoor → PBKS" : "Case B: No Trade"}
                </button>
              ))}
            </div>
          </div>
        )}

        {isMi && intelData?.scenarios?.miStrategy && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-400/30 bg-sky-500/[0.06] px-3 py-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-200">
              <Zap className="h-3.5 w-3.5" /> {intelData.scenarios.miStrategy.label}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {intelData.scenarios.miStrategy.options.map((opt) => (
                <button key={opt.id} type="button" onClick={() => setMiPlan(opt.id as "plan_a" | "plan_b")}
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${miPlan === opt.id ? "border-sky-300/70 bg-sky-400/20 text-sky-100" : "border-white/15 bg-black/25 text-white/70"}`}>
                  {opt.id === "plan_a" ? "Plan A: All-Rounder Lineage" : "Plan B: Two-Spinner (Ghazanfar)"}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <SquadFieldingProjection team={team} />

      {/* Master-Detail View: Mandates + Plan A / B / C */}
      {view === "mandates" && (
        <div className="grid gap-4 lg:grid-cols-12">
          <section className={`${panel} lg:col-span-4`} aria-label="Priority requirements list">
            <Title>Priority Mandates ({mandates.length})</Title>
            <div className="mt-2.5 max-h-[520px] space-y-1.5 overflow-y-auto pr-1">
              {mandates.map((m) => {
                const selected = activeMandate?.id === m.id;
                const alloc = budgets[m.id];
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMandateId(m.id)}
                    aria-pressed={selected}
                    className={`w-full text-left rounded-lg border p-2.5 transition-colors ${
                      selected ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15" : "border-white/10 bg-black/25 hover:border-white/25"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-white/65">{m.id} · {m.nationality} · {m.gapType}</span>
                      <span className={`rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${PRIORITY_BADGE[m.priority] ?? ""}`}>{m.priority}</span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">{m.role}</span>
                      {alloc ? <span className="font-mono text-[11px] text-emerald-300">₹{alloc} Cr</span> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className={`${panel} lg:col-span-8`} aria-label="Plan A, B, C candidates and ceilings">
            {activeMandate && (
              <>
                <Title
                  right={
                    <label className="flex items-center gap-1.5 text-xs text-white/75">
                      Budget cap: ₹
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        placeholder="0.0"
                        value={budgets[activeMandate.id] ?? ""}
                        onChange={(e) => setBudget(activeMandate.id, Number(e.target.value))}
                        className="w-20 rounded border border-white/15 bg-[#081325] px-2 py-1 text-right font-mono text-white"
                      />
                      Cr
                    </label>
                  }
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Target className="h-3.5 w-3.5 text-[var(--team-accent)]" />
                    {activeMandate.id}: {activeMandate.role} ({activeMandate.nationality})
                  </span>
                </Title>
                <p className="mt-1 text-xs text-white/65">
                  Reason: <b>{activeMandate.gapType}</b> · Deployment: <b>{activeMandate.deployment}</b> · Benchmark: <b>{activeMandate.replacing}</b>
                </p>

                {candidates.length > 0 ? (
                  <div className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/20">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-white/55">
                        <tr>
                          <th className="px-3 py-2">Plan</th>
                          <th className="px-3 py-2">Player</th>
                          <th className="px-3 py-2">Set</th>
                          <th className="px-3 py-2">Compatibility</th>
                          <th className="px-3 py-2">Base</th>
                          <th className="px-3 py-2">Est. P50</th>
                          <th className="px-3 py-2">Max Bid</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {candidates.slice(0, 8).map(({ player: p, fit }, idx) => {
                          const planTag = idx === 0 ? "Plan A" : idx === 1 ? "Plan B" : idx === 2 ? "Plan C" : "Depth";
                          return (
                            <tr key={p.name}>
                              <td className="px-3 py-2 font-mono text-[11px] font-bold text-amber-300">{planTag}</td>
                              <td className="px-3 py-2 font-bold text-white">
                                <Link href={`/players/${playerSlug(p.name)}`} className="hover:underline">{p.name}</Link>{" "}
                                {p.overseas && <span className="text-amber-300">✈</span>}
                                <span className="block text-[10px] font-normal text-white/55">{p.archetype}</span>
                              </td>
                              <td className="px-3 py-2 font-mono text-white/70">{p.set}</td>
                              <td className="px-3 py-2 font-mono font-bold text-[var(--team-accent)]">{fit.fitScore}/100</td>
                              <td className="px-3 py-2 font-mono text-white/70">₹{p.basePriceCr} Cr</td>
                              <td className="px-3 py-2 font-mono text-sky-300">₹{p.monteCarlo.p50Cr} Cr</td>
                              <td className="px-3 py-2 font-mono font-bold text-emerald-300">₹{fit.recommendedMaxBidCr} Cr</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-white/60">
                    No direct {activeMandate.nationality} match in the top 80 Digital Twin pool —{" "}
                    <Link href={`/scout?team=${team}&mode=fit`} className="text-[var(--team-accent)] underline">
                      search all 282 Scout Lab players →
                    </Link>
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* Compact Set-Wise Strategy & Competing Franchises View */}
      {view === "sets" && (
        <div className="grid gap-4 lg:grid-cols-12">
          {digitalTwin?.pool && (
            <section className={`${panel} lg:col-span-8`} aria-label="Set-wise strategy">
              <Title>Set-Wise Target Strategy &amp; Budget Allocation</Title>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                {Array.from(
                  digitalTwin.pool
                    .filter((p) => p.fits.some((f) => f.team === team))
                    .reduce((map, p) => {
                      const arr = map.get(p.set) ?? [];
                      arr.push(p);
                      map.set(p.set, arr);
                      return map;
                    }, new Map<string, typeof digitalTwin.pool>())
                    .entries(),
                )
                  .slice(0, 8)
                  .map(([setCode, players]) => {
                    const top = [...players].sort((a, b) => (b.fits.find((f) => f.team === team)?.fitScore ?? 0) - (a.fits.find((f) => f.team === team)?.fitScore ?? 0))[0];
                    const topFit = top?.fits.find((f) => f.team === team);
                    return (
                      <div key={setCode} className="rounded-lg border border-white/10 bg-black/25 p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="rounded bg-[var(--team-accent)]/20 px-1.5 py-0.5 font-mono text-[10px] font-black text-[var(--team-accent)]">Set {setCode}</span>
                          <span className="text-[10px] text-white/55">{players.length} fits</span>
                        </div>
                        <div className="mt-1.5 font-bold text-white truncate">{top?.name}</div>
                        <div className="mt-0.5 text-[11px] text-white/65">P50 ₹{top?.monteCarlo.p50Cr} Cr · Max ₹{topFit?.recommendedMaxBidCr ?? "—"} Cr</div>
                      </div>
                    );
                  })}
              </div>
            </section>
          )}

          <section className={`${panel} lg:col-span-4`} aria-label="Competing franchises">
            <Title>Competing Franchises</Title>
            <div className="mt-3 space-y-2 text-xs">
              {(intelData?.biddingRivalries ?? []).slice(0, 4).map((r) => (
                <div key={r.profile} className="rounded-lg border border-white/10 bg-black/25 p-2.5">
                  <div className="font-bold text-white">{r.profile}</div>
                  <div className="mt-0.5 text-[11px] text-white/65">
                    Rivals: <b className="text-[var(--team-accent)]">{r.teams.join(", ")}</b> · {r.intensity}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
