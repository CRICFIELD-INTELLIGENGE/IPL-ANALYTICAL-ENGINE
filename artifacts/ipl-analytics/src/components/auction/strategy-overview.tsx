// Auction Strategy overview: one verdict, two headline cards, one priority board, two alerts. Detail lives in the playbook.
import { Fragment, useState } from "react";
import { ArrowRight } from "lucide-react";
import { TeamLogo } from "@/components/team-logo";
import { PLANS, cr, useTeamAuctionPlan, useWarRoomState, type MandatePlan, type PlanKey, type Strategy } from "@/lib/auction-plan-api";
import { useAssuranceSummary } from "./recruitment-assurance";

/** The Navigator position closest to a team role, so its table opens on the same kind of player. */
function navPosition(r: MandatePlan["req"]): string {
  if (r.discipline === "ar") return r.bowl === "spin" ? "spin-ar" : "pace-ar";
  if (r.discipline === "wk" || r.wkCapable) return "keeper";
  if (r.discipline === "bowl") {
    if (r.bowl === "spin") return r.leftArm || r.spin === "left" ? "left-spin" : r.spin === "wrist" || r.spin === "leg" ? "wrist" : "off";
    if (r.leftArm) return "left-pace";
    return r.phase === "pp" ? "pace-pp" : r.phase === "mid" || r.phase === "middle" ? "pace-mid" : "pace-death";
  }
  return ({ opener: "opener", top: "top", middle: "middle", finisher: "finisher" } as Record<string, string>)[r.bat ?? ""] ?? "middle";
}

const PRIORITY: Record<string, string> = { P0: "Must-have", P1: "Important", P2: "Backup", P3: "Development" };

function Ring({ pct, label, sub, tone }: { pct: number | null; label: string; sub: string; tone: string }) {
  const r = 36, c = 2 * Math.PI * r, v = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  return (
    <div className="strategy-ring">
      <svg viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--workspace-raised)" strokeWidth="9" />
        {v > 0 && <circle cx="42" cy="42" r={r} fill="none" stroke={tone} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 42 42)" />}
        <text x="42" y="48" textAnchor="middle" fill="currentColor" fontSize="18" fontWeight="700">{pct == null ? "—" : `${pct}%`}</text>
      </svg>
      <div><b>{label}</b><span>{sub}</span></div>
    </div>
  );
}

export default function StrategyOverview({ team, teamName, verdict, onPlaybook, onRole }: { team: string; teamName: string; verdict?: string; onPlaybook: () => void; onRole: (id: string, pos?: string) => void }) {
  const strategy: Strategy = "balanced";
  const [pk, setPk] = useState<PlanKey>("A");
  const { data, error } = useTeamAuctionPlan(team, strategy, "", pk);
  const warRoomQ = useWarRoomState(team);
  const planInfo = PLANS.find((p) => p.key === pk)!;
  const assurance = useAssuranceSummary(team);

  if (!data) return <section className="strategy-card"><p className="strategy-muted">{error ? "Auction strategy is unavailable right now." : `Loading ${team} auction strategy…`}</p></section>;
  const { plan } = data;
  const wrBudget = warRoomQ.data?.budget ?? plan.warRoomBudget;
  const pacePairs = warRoomQ.data?.pacePairs ?? null;
  const strategyDepth = plan.franchiseStrategy?.strategyDepth ?? warRoomQ.data?.strategy.strategyDepth ?? "franchise_configured";
  const bp = plan.budgetPolicy;
  const sel = bp?.selected;
  const mustHave = plan.mandates.filter((m) => m.status === "open" && m.req.priority === "P0").length;
  // Board already names every Plan A; keep only league-wide supply warnings.
  const alerts = data.insights.filter((t) => !/ priority: /.test(t)).slice(0, 2);
  const s = assurance?.summary;

  return (
    <div className="strategy-overview space-y-4">
      <section className="strategy-verdict" aria-label="Executive verdict">
        <TeamLogo team={team} size="w-16 h-16" />
        <div>
          <p className="strategy-eyebrow">
            Executive verdict · {strategyDepth === "reference_deck" ? "Full 10-slide conditional deck" : "Configured franchise strategy"}
          </p>
          <h3>{verdict ?? plan.franchiseStrategy?.signatureTactic ?? `${teamName}: fill ${plan.slots.openMandates} roles with ${cr(plan.purse.totalLakh)}.`}</h3>
          <p>{wrBudget?.roadmapTrigger ?? (mustHave ? `${mustHave} must-have role${mustHave === 1 ? "" : "s"} first. ` : "")}</p>
          {plan.franchiseStrategy?.strategyCaveat && <p className="strategy-muted">{plan.franchiseStrategy.strategyCaveat}</p>}
          {plan.marquee && <p>{plan.marquee.note}</p>}
          {plan.flexible?.map((f) => <p key={f.srNo}>{f.name} fits {f.options.map((o) => o.role).join(" or ")}: {f.skipViable ? "the stronger side comes from other buys" : `use him for ${f.options.find((o) => o.mandateId === f.recommended)?.role}`}. {f.reason}</p>)}
        </div>
      </section>

      <div className="strategy-row">
        <section className="strategy-card" aria-label="Recruitment assurance">
          <h3>Recruitment assurance</h3>
          {s ? (
            <>
              <div className="strategy-rings">
                <Ring pct={s.coveragePct} tone="var(--workspace-accent)" label="Key roles filled" sub={`${s.covered} of ${s.essential} must-have & important · aim 60%`} />
                <Ring pct={s.planASuccessPct} tone="#5b8def" label="First choices won" sub={s.planASecured ? `${s.planASecured} so far · aim 50%` : "None bought yet · aim 50%"} />
              </div>
              <p className="strategy-status">Status: {assurance!.status.toLowerCase()} · {assurance!.phase} window</p>
            </>
          ) : <p className="strategy-muted">Loading the official pool…</p>}
        </section>

        {wrBudget ? (
          <section className="strategy-card" aria-label="Dynamic department budget">
            <h3>Dynamic department budget</h3>
            <p className="strategy-muted">{wrBudget.activeRouteLabel}</p>
            <div className="mt-2 space-y-1.5 text-xs">
              {wrBudget.departments.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{d.label}</span>
                  <span className="tabular-nums font-semibold">
                    {cr(d.remainingLakh)} <span className="strategy-muted">/ {cr(d.currentAllocationLakh)}</span>
                  </span>
                </div>
              ))}
            </div>
            <p className="strategy-legend mt-2">
              <span>Purse left <b>{cr(wrBudget.actualRemainingPurseLakh)}</b></span>
              <span>Essential floor <b>{cr(wrBudget.minimumRequiredForUnfulfilledLakh)}</b></span>
              <span>Partner cap <b>{cr(wrBudget.partnerBudgetLakh)}</b></span>
            </p>
          </section>
        ) : bp && sel && (
          <section className="strategy-card" aria-label="Recruitment plan">
            <h3>Recruitment plan</h3>
            <select className="strategy-select" value={pk} onChange={(e) => setPk(e.target.value as PlanKey)} aria-label="Recruitment plan">
              {PLANS.map((p) => <option key={p.key} value={p.key}>Plan {p.key} · {p.name} ({p.split})</option>)}
            </select>
            <p className="strategy-muted">{planInfo.text}</p>
            <div className="strategy-bar" aria-hidden="true">
              <span style={{ flex: sel.share }}>{Math.round(sel.share * 100)}%</span>
              <span style={{ flex: 1 - sel.share }}>{Math.round((1 - sel.share) * 100)}%</span>
            </div>
            <p className="strategy-legend"><span>Needed roles <b>{cr(sel.priorityLakh)}</b></span><span>Kept free <b>{cr(sel.flexibilityLakh)}</b></span></p>
            <p className="strategy-muted">{sel.feasible ? sel.note : `Hard to fund: ${sel.note}`}</p>
          </section>
        )}
      </div>

      {pacePairs && (
        <section className="strategy-card" aria-label="Complementary pace-pair routes">
          <div className="strategy-head">
            <h3>Complementary pace-pair routes</h3>
            <span className="strategy-muted">Recommended: {pacePairs.recommendedRoute === "route_a" ? pacePairs.routeA.label : pacePairs.routeB.label}</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 mt-2 text-xs">
            {[pacePairs.routeA, pacePairs.routeB].map((rt) => (
              <div key={rt.id} className="rounded-lg border border-white/10 p-2.5">
                <div className="font-semibold">{rt.label} · Score {rt.score}</div>
                <p className="strategy-muted mt-1">{rt.summary}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="strategy-card" aria-label="Priority board">
        <div className="strategy-head"><h3>Priority board</h3><span className="strategy-muted">Click a role to see everyone who can fill it, in list order</span></div>
        <div className="strategy-table">
          <table>
            <thead><tr><th>Priority</th><th>Role</th><th>Plan {pk} target</th><th>Set</th><th>Options</th><th>Plan to pay</th><th>Stop at</th></tr></thead>
            <tbody>
              {plan.mandates.map((m) => {
                const id = m.req.mandateId, a = m.plans[0], go = () => onRole(id, navPosition(m.req));
                return (
                  <Fragment key={id}>
                    <tr className="strategy-board-row" tabIndex={0} onClick={go} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }}>
                      <td><span className={`strategy-pill p-${m.req.priority}`}>{m.req.priority} {PRIORITY[m.req.priority] ?? ""}</span></td>
                      <td><b>{m.req.role}</b> <span className={`strategy-pill ${m.req.overseas ? "os" : "ind"}`}>{m.req.overseas ? "OS" : "IND"}</span></td>
                      {m.status === "filled"
                        ? <td colSpan={5} className="strategy-filled">Filled by {m.filledBy?.name} · {cr(m.filledBy?.priceLakh ?? 0)}</td>
                        : <>
                          <td><b>{a?.name ?? "No evidenced option"}</b>{m.planned === false && <span className="strategy-muted" title="No affordable target fits this plan's budget alongside the other roles"> · left to the auction</span>}</td>
                          <td className="strategy-muted">{a?.set ?? "—"}</td>
                          <td className="strategy-muted">{m.credible}</td>
                          <td><b>{m.budget ? cr(m.budget.recommended) : "—"}</b></td>
                          <td className="strategy-stop" title="His own bid ceiling; the department maximum is a separate limit">{m.plans[0]?.maxBidLakh != null ? cr(m.plans[0].maxBidLakh) : m.budget ? cr(m.budget.maximum) : "—"}</td>
                        </>}
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {alerts.length > 0 && (
        <section className="strategy-card" aria-label="Market alerts">
          <h3>Market alerts</h3>
          <ul className="strategy-alerts">{alerts.map((t) => <li key={t}>{t}</li>)}</ul>
        </section>
      )}

      <p className="strategy-next">When each target comes up, and the backup if we lose him:
        <button type="button" onClick={onPlaybook}>Playbook <ArrowRight size={14} aria-hidden="true" /></button>
      </p>
    </div>
  );
}
