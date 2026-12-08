import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeftRight, ArrowRight, Layers, Search, ShieldAlert, Target, Wallet, Zap } from "lucide-react";
import { playerSlug } from "@/lib/aggregates";
import { type ScoutRow } from "@/lib/scout-lab-3";
import { groupOfRegistry, purchaseError, type Purchase } from "@/lib/squad-hq-model";
import type { TabProps } from "@/pages/squad-hq";
import { btn, btnHi, panel, StatTile, Title } from "./hq-shared";

export const toPurchase = (r: Pick<ScoutRow, "listSrNo" | "name" | "overseas" | "setCode" | "role" | "bowlingStyle"> & { reserveLakh: number }): Omit<Purchase, "priceLakh"> =>
  ({ listSrNo: r.listSrNo, name: r.name, reserveLakh: r.reserveLakh, overseas: r.overseas, group: groupOfRegistry(r), setCode: r.setCode });

const PRIORITY_BADGE: Record<string, string> = {
  P0: "border-red-400/50 bg-red-500/15 text-red-200",
  P1: "border-amber-400/50 bg-amber-500/15 text-amber-200",
  P2: "border-sky-400/50 bg-sky-500/15 text-sky-200",
  P3: "border-white/20 bg-white/10 text-white/75",
};

const budgetKey = (team: string) => `cf:squad-hq-mandate-budget:v2:${team}`;

export default function RecruitmentTab({ team, setUrl, intelData, digitalTwin, scenarios }: TabProps) {
  const intel = intelData?.team;
  const isShedgeBrar = team === "GT" || team === "PBKS";
  const isMi = team === "MI";
  const [sbCase, setSbCase] = useState<"case_a" | "case_b">("case_a");
  const [miPlan, setMiPlan] = useState<"plan_a" | "plan_b">("plan_a");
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

  // Filter Digital Twin pool specifically to the selected mandate
  const candidates = useMemo(() => {
    if (!activeMandate || !digitalTwin?.pool) return [];
    const wantOs = activeMandate.nationality === "OS";
    const direct = digitalTwin.pool
      .filter((p) => p.overseas === wantOs && p.fits.some((f) => f.team === team && f.mandateId === activeMandate.id))
      .map((p) => ({ player: p, fit: p.fits.find((f) => f.team === team && f.mandateId === activeMandate.id)! }))
      .sort((a, b) => b.fit.fitScore - a.fit.fitScore);
    if (direct.length > 0) return direct;
    // Fallback: match same nationality & any team fit for same tactical family
    return digitalTwin.pool
      .filter((p) => p.overseas === wantOs && p.fits.some((f) => f.team === team))
      .map((p) => ({ player: p, fit: p.fits.find((f) => f.team === team)! }))
      .sort((a, b) => b.fit.fitScore - a.fit.fitScore)
      .slice(0, 6);
  }, [activeMandate, digitalTwin?.pool, team]);

  if (!intel) {
    return <section className={panel}><p className="text-xs text-white/60">Loading {team} recruitment strategy…</p></section>;
  }

  return (
    <div className="space-y-4">
      {/* A. Franchise Recruitment Verdict */}
      <section className={panel} aria-label="Franchise recruitment verdict">
        <Title
          right={
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn} onClick={() => setUrl({ tab: "tactical" }, true)}>
                Historical Evidence <ArrowRight className="h-3 w-3" />
              </button>
              <Link href={`/scout?team=${team}&mode=fit`} className={btnHi}>
                <Search className="h-3 w-3" /> Find Suitable Players in Scout Lab
              </Link>
            </div>
          }
        >
          Franchise Recruitment Verdict · {intel.name}
        </Title>
        <p className="mt-2 text-sm font-bold text-white">{intel.signatureTactic}</p>
        <p className="mt-1 text-xs text-white/70">{intel.philosophy}</p>

        {isShedgeBrar && intelData?.scenarios?.shedgeBrar && (
          <div className="mt-3 rounded-lg border border-amber-400/30 bg-amber-500/[0.06] p-3 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                <ArrowLeftRight className="h-3.5 w-3.5" /> {intelData.scenarios.shedgeBrar.label}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {intelData.scenarios.shedgeBrar.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSbCase(opt.id as "case_a" | "case_b")}
                    aria-pressed={sbCase === opt.id}
                    className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                      sbCase === opt.id ? "border-amber-300/70 bg-amber-400/20 text-amber-100" : "border-white/15 bg-black/25 text-white/70"
                    }`}
                  >
                    {opt.id === "case_a" ? "Case A: Shedge → GT / Gurnoor → PBKS" : "Case B: No Trade"}
                  </button>
                ))}
              </div>
            </div>
            {sbOverride?.retainedDelta && <p className="text-xs text-amber-100/90">{sbOverride.retainedDelta}</p>}
          </div>
        )}

        {isMi && intelData?.scenarios?.miStrategy && (
          <div className="mt-3 rounded-lg border border-sky-400/30 bg-sky-500/[0.06] p-3 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-200">
                <Zap className="h-3.5 w-3.5" /> {intelData.scenarios.miStrategy.label}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {intelData.scenarios.miStrategy.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMiPlan(opt.id as "plan_a" | "plan_b")}
                    aria-pressed={miPlan === opt.id}
                    className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                      miPlan === opt.id ? "border-sky-300/70 bg-sky-400/20 text-sky-100" : "border-white/15 bg-black/25 text-white/70"
                    }`}
                  >
                    {opt.id === "plan_a" ? "Plan A: All-Rounder Lineage" : "Plan B: Two-Spinner (Ghazanfar)"}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-white/70">{intelData.scenarios.miStrategy.options.find((o) => o.id === miPlan)?.summary}</p>
          </div>
        )}
      </section>

      {/* B. Canonical Recruitment Board */}
      <section className={panel} aria-label="Canonical recruitment board">
        <Title right={<span className="text-[11px] text-white/60">Click a mandate to inspect requirement-specific candidates &amp; Plan A/B/C</span>}>
          Canonical Recruitment Board
        </Title>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <StatTile icon={Layers} label={`Total (${indCount} IND · ${osCount} OS)`} value={mandates.length} />
          <StatTile icon={ShieldAlert} label="Critical (P0)" value={p0Count} />
          <StatTile icon={Target} label="High (P1)" value={p1Count} />
          <StatTile icon={Wallet} label={`Purse (${sbOverride?.purseStatus ?? intel.purseStatus})`} value={`₹${effectivePurseCr.toFixed(2)} Cr`} />
          <StatTile icon={Wallet} label="Allocated Budget" value={totalAllocatedCr > 0 ? `₹${totalAllocatedCr.toFixed(2)} Cr` : "Pending"} />
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {mandates.map((m) => {
            const selected = activeMandate?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMandateId(m.id)}
                aria-pressed={selected}
                className={`text-left rounded-xl border p-3 transition-colors ${
                  selected ? "border-[var(--team-accent)] bg-[var(--team-accent)]/12" : "border-white/10 bg-black/20 hover:border-white/25"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-white/70">{m.id} · {m.nationality}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${PRIORITY_BADGE[m.priority] ?? ""}`}>{m.priority}</span>
                </div>
                <div className="mt-1 text-sm font-bold text-white">{m.role}</div>
                <div className="mt-0.5 text-[11px] text-white/60">{m.deployment} · Replacing: {m.replacing}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* C. Requirement-Specific Candidate Shortlist & Plan A / B / C */}
      {activeMandate && (
        <section className={panel} aria-label="Requirement-specific candidate panel">
          <Title
            right={
              <label className="flex items-center gap-1.5 text-xs text-white/75">
                Allocated budget: ₹
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  placeholder="Pending"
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
              {activeMandate.id}: {activeMandate.role} ({activeMandate.nationality} · {activeMandate.priority})
            </span>
          </Title>
          <p className="mt-1 text-xs text-white/65">
            Gap: <b>{activeMandate.gapType}</b> · Target deployment: <b>{activeMandate.deployment}</b> · Benchmark: <b>{activeMandate.replacing}</b>
          </p>

          {candidates.length > 0 ? (
            <div className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/20">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-white/55">
                  <tr>
                    <th className="px-3 py-2">Plan</th>
                    <th className="px-3 py-2">Player</th>
                    <th className="px-3 py-2">Set</th>
                    <th className="px-3 py-2">Archetype</th>
                    <th className="px-3 py-2">Quality</th>
                    <th className="px-3 py-2">Fit</th>
                    <th className="px-3 py-2">Reserve</th>
                    <th className="px-3 py-2">Est. Market (P50)</th>
                    <th className="px-3 py-2">Max Bid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {candidates.slice(0, 8).map(({ player: p, fit }, idx) => {
                    const planTag = idx === 0 ? "Plan A" : idx === 1 ? "Plan B" : idx === 2 ? "Plan C" : "Depth";
                    return (
                      <tr key={p.name}>
                        <td className="px-3 py-2 font-mono text-[11px] text-amber-300">{planTag}</td>
                        <td className="px-3 py-2 font-bold text-white">
                          <Link href={`/players/${playerSlug(p.name)}`} className="hover:underline">
                            {p.name}
                          </Link>{" "}
                          {p.overseas && <span className="text-amber-300">✈</span>}
                        </td>
                        <td className="px-3 py-2 font-mono text-white/70">{p.set}</td>
                        <td className="px-3 py-2 text-white/75">{p.archetype}</td>
                        <td className="px-3 py-2 font-mono">{p.quality}/100</td>
                        <td className="px-3 py-2 font-mono font-bold text-[var(--team-accent)]">{fit.fitScore}/100</td>
                        <td className="px-3 py-2 font-mono text-white/70">₹{p.basePriceCr} Cr</td>
                        <td className="px-3 py-2 font-mono text-sky-300">₹{p.monteCarlo.p50Cr} Cr</td>
                        <td className="px-3 py-2 font-mono text-white">₹{fit.recommendedMaxBidCr} Cr</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-3 text-xs text-white/60">
              No direct {activeMandate.nationality} match in the top 80 Digital Twin pool yet —{" "}
              <Link href={`/scout?team=${team}&mode=fit`} className="text-[var(--team-accent)] underline">
                search the full 282-player Scout Lab registry →
              </Link>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
