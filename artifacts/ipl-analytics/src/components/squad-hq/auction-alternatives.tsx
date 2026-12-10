import { Fragment, useState } from "react";
import { Link } from "wouter";
import { Search } from "lucide-react";
import { playerSlug } from "@/lib/aggregates";
import { cr, type AltClass, type BudgetPolicy, type SetBudget, type AltPick, type AltRole, type Gates, type TeamBody } from "@/lib/auction-plan-api";
import { panel, Title } from "./hq-shared";

// Squad HQ › Auction Strategy: 01 Recruitment Priorities, 02 Budget Planning and 04 Alternative Opportunities.
const CLASS_STYLE: Record<AltClass, string> = {
  "Tactical Upgrade": "border-emerald-400/50 bg-emerald-500/15 text-emerald-200",
  "Opportunistic Buy": "border-cyan-400/50 bg-cyan-500/15 text-cyan-200",
  Contingency: "border-amber-400/50 bg-amber-500/15 text-amber-200",
  "Structural Alternative": "border-violet-400/50 bg-violet-500/15 text-violet-200",
  "Future Investment": "border-sky-400/50 bg-sky-500/15 text-sky-200",
  "Squad Depth": "border-white/25 bg-white/10 text-white/75",
  Redundant: "border-white/15 bg-white/5 text-white/45",
  Avoid: "border-red-400/40 bg-red-500/10 text-red-200",
};
const P_BADGE: Record<string, string> = { P0: "border-red-400/50 bg-red-500/15 text-red-200", P1: "border-amber-400/50 bg-amber-500/15 text-amber-200", P2: "border-sky-400/50 bg-sky-500/15 text-sky-200" };
const SCOUT_ROLE: Record<string, string | undefined> = { Batting: "BAT", Wicketkeeping: "WK", "All-rounders": "AR", "Fast bowling": "BOWL", "Spin bowling": "BOWL" };
const FILTERS = [["all", "All"], ["bat", "Batting"], ["bowl", "Bowling"], ["ar", "All-rounders"], ["wk", "Wicketkeepers"], ["future", "Future"]] as const;
const inFilter = (f: string, r: AltRole) => f === "all" || (f === "bat" && r.category === "Batting") || (f === "bowl" && /bowling/.test(r.category)) || (f === "ar" && r.category === "All-rounders") || (f === "wk" && r.category === "Wicketkeeping") || (f === "future" && r.category === "Future");
const price = (m: { p10: number; p50: number; p90: number }, g: Gates) => (g.pricePoint ? `expected ${cr(m.p50)}` : `likely ${cr(m.p10)}–${cr(m.p90)}`);

export function PrioritiesView({ data, onOpen, replacing }: { data: TeamBody; onOpen: (mandateId: string) => void; replacing?: Map<string, string> }) {
  const { plan } = data;
  return (
    <section className={panel} aria-label="Recruitment priorities">
      <Title>01 · Recruitment Priorities</Title>
      <p className="mt-1 text-xs text-white/60">The curated P0/P1/P2 mandates for {plan.team}. Same list as the franchise brief, highest priority first. A low budget means the role is cheap in this pool, not that it matters less. Click a role to open its target board.</p>
      <div className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/20">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-white/55">
            <tr><th className="px-3 py-2">ID</th><th className="px-3 py-2">Priority</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Replacing / upgrade</th><th className="px-3 py-2">Gap</th><th className="px-3 py-2">Slot</th><th className="px-3 py-2">Plan A</th><th className="px-3 py-2">Credible</th><th className="px-3 py-2">Budget</th></tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {plan.mandates.map((m) => (
              <tr key={m.req.mandateId} className="cursor-pointer hover:bg-white/5" onClick={() => onOpen(m.req.mandateId)}>
                <td className="px-3 py-2 font-mono text-[10px] text-white/50">{m.req.mandateId}</td>
                <td className="px-3 py-2"><span className={`rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${P_BADGE[m.req.priority] ?? ""}`}>{m.req.priority}</span></td>
                <td className="px-3 py-2 font-bold text-white">{m.req.role}<div className="text-[10px] font-normal text-white/50">{m.req.deployment}</div></td>
                <td className="px-3 py-2 text-white/60">{replacing?.get(m.req.mandateId) ?? "—"}</td>
                <td className="px-3 py-2 text-white/70">{m.req.gapType}</td>
                <td className="px-3 py-2 text-white/70">{m.req.overseas ? "Overseas" : "Indian"}</td>
                <td className="px-3 py-2 text-white/85">{m.status === "filled" ? <span className="text-emerald-300">Filled: {m.filledBy?.name}</span> : m.plans[0]?.name ?? "No eligible player"}</td>
                <td className="px-3 py-2 font-mono text-white/70">{m.status === "filled" ? "—" : m.credible}</td>
                <td className="px-3 py-2 font-mono text-emerald-300">{m.budget ? cr(m.budget.recommended) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TacticsList data={data} />
      <WhyList data={data} />
    </section>
  );
}

/** Why this player? Plan A against B and C for every open priority, built from the record and the shared market. */
function WhyList({ data }: { data: TeamBody }) {
  const open = data.plan.mandates.filter((m) => m.status === "open" && m.why?.length);
  if (!open.length) return null;
  return (
    <div className="mt-4">
      <h4 className="text-[11px] font-bold uppercase tracking-wider text-white/70">Why this player?</h4>
      <p className="mt-0.5 text-[10px] text-white/50">Plan A against the next two fits for each priority: the record figure the role is judged on (last 36 months, with the league figure for the same overs), fit score, median price across the simulated auctions, set order, rival priorities and what is left in the purse. Samples under 120 balls are flagged.</p>
      <div className="mt-2 grid gap-2 md:grid-cols-2">
        {open.map((m) => (
          <details key={m.req.mandateId} className="rounded-lg border border-white/10 bg-black/20 p-2.5 text-xs">
            <summary className="flex cursor-pointer items-center gap-2"><span className={`rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${P_BADGE[m.req.priority] ?? ""}`}>{m.req.priority}</span><b className="text-white">{m.req.role}</b><span className="ml-auto text-white/55">{m.plans[0]?.name ?? "No fit"}</span></summary>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-white/70">{m.why!.map((w, i) => <li key={i}>{w}</li>)}</ul>
          </details>
        ))}
      </div>
    </div>
  );
}

const PLAY_TONE: Record<string, string> = { "go-early": "text-rose-300", "be-patient": "text-cyan-300", spread: "text-amber-300", "hard-to-fill": "text-orange-300", steady: "text-emerald-300" };
/** How to play each open priority in the room, from the Auction Nexus simulation (the same data as the Nexus page). */
function TacticsList({ data }: { data: TeamBody }) {
  const open = data.plan.mandates.filter((m) => m.status === "open" && m.tactics);
  if (!open.length) return null;
  return (
    <div className="mt-4">
      <h4 className="text-[11px] font-bold uppercase tracking-wider text-white/70">How to play each priority</h4>
      <p className="mt-0.5 text-[10px] text-white/50">From 10,000 simulated auctions in which every franchise weighs buying now against a later candidate and the rivals chasing the same profile. Shares are simulation outputs, not validated predictions.</p>
      <ul className="mt-2 grid gap-2 md:grid-cols-2">
        {open.map((m) => { const t = m.tactics!; return (
          <li key={m.req.mandateId} className="rounded-lg border border-white/10 bg-black/20 p-2.5 text-xs">
            <div className="flex items-center gap-2"><span className={`rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${P_BADGE[m.req.priority] ?? ""}`}>{m.req.priority}</span><b className="text-white">{m.req.role}</b></div>
            <div className={`mt-1 font-semibold ${PLAY_TONE[t.play] ?? ""}`}>{t.headline}</div>
            <p className="mt-0.5 text-white/65">{t.detail}</p>
            {t.fill && t.fill.by.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1">{t.fill.by.map((b) => <span key={b.id} className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-white/75">{b.name} · {b.set} · {Math.round(b.share * 100)}% · ~{cr(b.priceP50)}</span>)}</div>}
          </li>); })}
      </ul>
    </div>
  );
}

export function BudgetView({ data }: { data: TeamBody }) {
  const { plan } = data, p = plan.purse;
  const open = plan.mandates.filter((m) => m.status === "open" && m.budget);
  const seg = (v: number) => `${Math.max(0, (v / Math.max(1, p.totalLakh)) * 100)}%`;
  return (
    <section className={panel} aria-label="Budget planning">
      <Title>02 · Budget Planning</Title>
      <p className="mt-1 text-xs text-white/60">
        Budget split <b className="text-white">{plan.budgetPolicy?.selected.key ?? `${Math.round(p.capShare * 100)}%`}</b>: up to {cr(p.primaryCapLakh)} goes to the curated priorities.
        The rest stays free for alternative and opportunistic buys.
      </p>
      {plan.budgetPolicy && <PolicyPanel bp={plan.budgetPolicy} />}
      <div className="mt-3 flex h-4 w-full overflow-hidden rounded-md border border-white/10 bg-black/30" role="img"
        aria-label={`Purse ${cr(p.totalLakh)}: priorities ${cr(p.allocatedLakh)}, alternatives ${cr(p.alternativesReserveLakh)}, squad fill ${cr(p.reservedForSquadFillLakh)}`}>
        <div style={{ width: seg(p.allocatedLakh) }} className="bg-[var(--team-accent)]" />
        <div style={{ width: seg(p.alternativesReserveLakh) }} className="bg-cyan-400/50" />
        <div style={{ width: seg(p.reservedForSquadFillLakh) }} className="bg-white/25" />
      </div>
      <div className="mt-2 grid gap-1.5 text-[11px] sm:grid-cols-3 lg:grid-cols-6">
        {([
          ["Purse remaining", cr(p.totalLakh), "Official figure plus announced trades"],
          ["Already spent", cr(p.spentLakh), "Verified auction buys"],
          ["Kept for squad fill", cr(p.reservedForSquadFillLakh), "Base price for each slot no priority covers"],
          ["Priority cap", cr(p.primaryCapLakh), `${Math.round(p.capShare * 100)}% of spendable`],
          ["Allocated to priorities", cr(p.allocatedLakh), `${open.length} open role${open.length === 1 ? "" : "s"}`],
          ["Free for alternatives", cr(p.alternativesReserveLakh), "Spendable minus allocated"],
        ] as const).map(([k, v, d]) => (
          <div key={k} className="rounded-md border border-white/10 bg-black/25 px-2.5 py-1.5"><div className="text-white/55">{k}</div><b className="font-mono text-sm text-white">{v}</b><div className="text-[10px] text-white/40">{d}</div></div>
        ))}
      </div>
      <div className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/20">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-white/55">
            <tr><th className="px-3 py-2">Role</th><th className="px-3 py-2">Minimum</th><th className="px-3 py-2">Recommended</th><th className="px-3 py-2">Comfortable</th><th className="px-3 py-2">Walk away at</th><th className="px-3 py-2">Fallback</th><th className="px-3 py-2">Share</th></tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {open.map((m) => (
              <tr key={m.req.mandateId}>
                <td className="px-3 py-2 text-white"><span className={`mr-1.5 rounded-full border px-1.5 text-[10px] font-bold ${P_BADGE[m.req.priority] ?? ""}`}>{m.req.priority}</span>{m.req.role}</td>
                <td className="px-3 py-2 font-mono text-white/70">{cr(m.budget!.minimum)}</td>
                <td className="px-3 py-2 font-mono text-emerald-300">{cr(m.budget!.recommended)}</td>
                <td className="px-3 py-2 font-mono text-white/70">{cr(m.budget!.comfortable[0])}–{cr(m.budget!.comfortable[1])}</td>
                <td className="px-3 py-2 font-mono text-amber-300">{cr(m.budget!.maximum)}</td>
                <td className="px-3 py-2 font-mono text-white/70">{cr(m.budget!.contingency)}</td>
                <td className="px-3 py-2 font-mono text-white/60">{p.allocatedLakh ? Math.round((m.budget!.recommended / p.allocatedLakh) * 100) : 0}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[10px] text-white/45">Walk-away prices never exceed the priority cap minus the cheapest credible price of the other open roles. Prices are the canonical price-if-sold (model value where it exists, otherwise the Auction Nexus simulation).</p>
      {plan.setBudgets && plan.setBudgets.length > 0 && <SetBudgetTable sets={plan.setBudgets} />}
    </section>
  );
}

/** Overview + side-by-side comparison of the 90:10 / 80:20 / 70:30 splits for this franchise. */
function PolicyPanel({ bp }: { bp: BudgetPolicy }) {
  return (
    <div className="mt-3 rounded-lg border border-white/10 bg-black/20 p-3" aria-label="Budget strategy">
      <div className="text-[11px] font-bold uppercase tracking-wider text-white/55">Budget strategy</div>
      <p className="mt-1 text-xs text-white/75">
        Recommended: <b className="text-emerald-300">{bp.recommended.key}</b>. {bp.reason}
      </p>
      <div className="mt-2 grid gap-1.5 text-[11px] sm:grid-cols-4">
        {([
          ["Protected squad reserve", cr(bp.protectedLakh), `${bp.protectedSlots} slot${bp.protectedSlots === 1 ? "" : "s"} at base price to reach 18`],
          ["Spendable", cr(bp.spendableLakh), "Purse minus the protected reserve"],
          ["Essential roles (P0)", cr(bp.essentialLakh), "Cheapest credible price, must fit in priority"],
          ["Wanted Plan A (P0 + P1)", cr(bp.wantedLakh), "Expected price if sold"],
        ] as const).map(([k, v, d]) => (
          <div key={k} className="rounded-md border border-white/10 bg-black/25 px-2.5 py-1.5"><div className="text-white/55">{k}</div><b className="font-mono text-sm text-white">{v}</b><div className="text-[10px] text-white/40">{d}</div></div>
        ))}
      </div>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-white/55">
            <tr><th className="px-2 py-1.5">Split</th><th className="px-2 py-1.5">Priority</th><th className="px-2 py-1.5">Flexibility</th><th className="px-2 py-1.5">Feasible</th><th className="px-2 py-1.5">Covers Plan A</th><th className="px-2 py-1.5">Note</th></tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {bp.policies.map((x) => (
              <tr key={x.key} className={x.key === bp.selected.key ? "bg-white/[0.04]" : ""}>
                <td className="px-2 py-1.5 font-bold text-white">{x.key}{x.key === bp.recommended.key && <span className="ml-1 text-[10px] text-emerald-300">recommended</span>}</td>
                <td className="px-2 py-1.5 font-mono text-white/80">{cr(x.priorityLakh)}</td>
                <td className="px-2 py-1.5 font-mono text-white/80">{cr(x.flexibilityLakh)}</td>
                <td className={`px-2 py-1.5 font-bold ${x.feasible ? "text-emerald-300" : "text-red-300"}`}>{x.feasible ? "Yes" : "No"}</td>
                <td className="px-2 py-1.5 text-white/70">{x.coversWanted ? "Yes" : `Short ${cr(x.shortfallLakh)}`}</td>
                <td className="px-2 py-1.5 text-[11px] text-white/60">{x.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Set-by-set money inside the one priority budget: Plan A commits once; Plan B/C are conditional and add nothing. */
function SetBudgetTable({ sets }: { sets: SetBudget[] }) {
  return (
    <div className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/20" aria-label="Set-wise budget">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-white/55">
          <tr><th className="px-3 py-2">Set</th><th className="px-3 py-2">Commit (Plan A)</th><th className="px-3 py-2">Only if Plan A missed</th><th className="px-3 py-2">Committed</th><th className="px-3 py-2">Priority left after</th></tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {sets.map((s) => (
            <tr key={s.setNo}>
              <td className="px-3 py-2 font-mono text-white/80">{s.code}</td>
              <td className="px-3 py-2 text-white/80">{s.primary.map((x) => `${x.target} (${x.role}, ${cr(x.budgetLakh)})`).join("; ") || "—"}</td>
              <td className="px-3 py-2 text-white/55">{s.conditional.map((x) => `${x.target} — Plan ${x.plan} for ${x.role}, ${cr(x.budgetLakh)}`).join("; ") || "—"}</td>
              <td className="px-3 py-2 font-mono text-emerald-300">{cr(s.committedLakh)}</td>
              <td className="px-3 py-2 font-mono text-white/70">{cr(s.priorityLeftLakh)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-3 py-1.5 text-[10px] text-white/45">One purse: conditional rows reuse the money of the Plan A they replace, so totals are never counted twice.</p>
    </div>
  );
}

export function AlternativesView({ data, team }: { data: TeamBody; team: string }) {
  const a = data.alternatives;
  const [filter, setFilter] = useState<string>("all");
  const [hideWeak, setHideWeak] = useState(true);
  const roles = a.roles.filter((r) => inFilter(filter, r) && (!hideWeak || !["Redundant", "Avoid"].includes(r.classification)));
  return (
    <div className="space-y-4">
      <section className={panel} aria-label="Alternative opportunities">
        <Title>04 · Alternative Opportunities</Title>
        <p className="mt-1 text-xs text-white/60">
          Every other role {team} could buy for, beyond the curated priorities, ranked by the same engine. Retained and unavailable players are never listed.
          Money available outside the priority roles under this budget split: <b className="text-white">{cr(a.reserveLakh)}</b>.
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Role filter" className="flex flex-wrap rounded-lg border border-white/15 p-0.5 text-[11px] font-bold">
            {FILTERS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)}
                className={`rounded-md px-2.5 py-1 ${filter === id ? "bg-[var(--team-accent)] text-[var(--team-ink,#000)]" : "text-white/70"}`}>{label}</button>
            ))}
          </div>
          <label className="flex items-center gap-1.5 text-[11px] text-white/65"><input type="checkbox" checked={hideWeak} onChange={(e) => setHideWeak(e.target.checked)} /> Hide redundant and avoid</label>
        </div>
      </section>

      {a.assessments.length > 0 && (
        <section className={panel} aria-label="Alternative acquisition assessment">
          <Title>One target or two specialists?</Title>
          <div className="mt-2.5 grid gap-2 lg:grid-cols-2">
            {a.assessments.map((x) => (
              <div key={x.mandateId} className="rounded-lg border border-white/10 bg-black/25 p-3 text-xs">
                <div className="mb-1.5 font-bold text-white"><span className={`mr-1.5 rounded-full border px-1.5 text-[10px] ${P_BADGE[x.priority] ?? ""}`}>{x.priority}</span>{x.role}</div>
                <div className="grid grid-cols-2 gap-2">
                  {([["Primary plan", x.original], ["Two specialists", x.alternative]] as const).map(([label, s]) => (
                    <div key={label} className="rounded-md border border-white/10 p-2">
                      <div className="text-[10px] font-bold uppercase text-white/50">{label}</div>
                      {s.players.map((p) => <div key={p.name} className="text-white/85">{p.name} <span className="text-white/45">fit {p.score} · {cr(p.priceLakh)}</span></div>)}
                      <div className="mt-1 text-[10px] text-white/55">Cost {cr(s.costLakh)} · {s.slots} slot{s.slots > 1 ? "s" : ""} · {s.overseas} overseas · purse after {cr(s.purseAfterLakh)}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-1.5 text-white/75">{x.verdict}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        {roles.map((r) => <RoleCard key={r.id} r={r} team={team} gates={data.gates} />)}
        {roles.length === 0 && <p className="text-xs text-white/55">No roles in this filter.</p>}
      </div>
    </div>
  );
}

function RoleCard({ r, team, gates }: { r: AltRole; team: string; gates: Gates }) {
  const [open, setOpen] = useState<number | null>(null);
  const scout = new URLSearchParams({ team, mode: "fit", origin: r.overseas ? "overseas" : "indian", ...(SCOUT_ROLE[r.category] ? { role: SCOUT_ROLE[r.category]! } : {}) });
  return (
    <section className={panel} aria-label={r.label}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-sm font-black text-white">{r.label}</div>
          <div className="text-[11px] text-white/55">{r.adds} · {r.candidates} credible option{r.candidates === 1 ? "" : "s"}</div>
        </div>
        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${CLASS_STYLE[r.classification]}`}>{r.classification}</span>
      </div>
      <p className="mt-1 text-[11px] text-white/70">{r.reason}</p>
      <ul className="mt-2 space-y-1">
        {r.picks.map((p) => (
          <li key={`${p.kind}-${p.srNo}`} className="rounded-md border border-white/10 bg-black/25">
            <button type="button" className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs" aria-expanded={open === p.srNo} onClick={() => setOpen(open === p.srNo ? null : p.srNo)}>
              <span className="w-20 shrink-0 text-[10px] font-bold uppercase text-[var(--team-accent)]">{p.kind}</span>
              <span className="min-w-0 flex-1 truncate font-bold text-white">{p.name} <span className="font-mono text-[10px] font-normal text-white/45">{p.set}</span></span>
              <span className="shrink-0 font-mono text-[11px] text-white/70">fit {p.score}</span>
              <span className="shrink-0 font-mono text-[11px] text-emerald-300">{cr(gates.pricePoint ? p.market.p50 : p.market.p10)}</span>
            </button>
            {open === p.srNo && <PickDetail p={p} gates={gates} />}
          </li>
        ))}
      </ul>
      <Link href={`/scout?${scout}`} className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--team-accent)] hover:underline"><Search className="h-3 w-3" /> Explore in Scout Lab</Link>
    </section>
  );
}

function PickDetail({ p, gates }: { p: AltPick; gates: Gates }) {
  const rows: [string, string][] = [
    ["Why", p.why.join(" · ") || "Fits the role profile"],
    ["Recent form", p.form == null ? "No recent senior T20 form on record" : `${Math.round(p.form)} (pool percentile)`],
    ["XI", p.xi],
    ["Fit with squad", p.complements],
    ["Impact Player", p.impactPlayer ? "Suited to the Impact Player role: strong specialist who does not walk into the XI" : "Not an obvious Impact Player use"],
    ["Slot", p.slot],
    ["Price", `${price(p.market, gates)}${p.maxBidLakh ? ` · stop at ${cr(p.maxBidLakh)}` : " · above what this budget split can spare"}`],
    ["Budget", p.budgetEffect],
    ["Planned target", p.sacrifice],
  ];
  return (
    <dl className="grid gap-x-3 gap-y-0.5 border-t border-white/10 px-2 py-1.5 text-[11px] sm:grid-cols-[110px_1fr]">
      {rows.map(([k, v]) => <Fragment key={k}><dt className="text-white/45">{k}</dt><dd className="text-white/80">{v}</dd></Fragment>)}
      <dt className="text-white/45">Profile</dt>
      <dd><Link href={`/players/${playerSlug(p.name)}`} className="text-[var(--team-accent)] hover:underline">{p.name}</Link> <span className="text-white/45">{p.country} · {p.capped}{p.age ? ` · ${p.age}` : ""} · {p.evidence === "record" ? "phase record" : "profile only"}</span></dd>
    </dl>
  );
}
