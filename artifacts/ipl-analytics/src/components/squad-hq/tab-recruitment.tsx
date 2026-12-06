import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useQueries, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Layers, Plane, Plus, Search, Wallet } from "lucide-react";
import { errorText } from "@/lib/discovery-api";
import { formatPurse, roleLabel } from "@/lib/retention-official-api";
import { crore, fetchCandidates, fetchOverview, fetchStrategy, type ScoutRow, type Team } from "@/lib/scout-lab-3";
import { budgetPlans, GAP_ORDER, groupOfRegistry, isActive, NEED_TO_REGISTRY, needClass, purchaseError, type PlanPick, type Purchase } from "@/lib/squad-hq-model";
import type { TabProps } from "@/pages/squad-hq";
import { btn, btnHi, GAP_HEX, GapBadge, h3, Meter, panel, Ring, StatTile, Title } from "./hq-shared";

const budgetKey = (team: string) => `cf:squad-hq-budget:v1:${team}`;
const scoutRole = (team: string, need: string) => `/scout?team=${team}&mode=fit&role=${NEED_TO_REGISTRY[need] ?? ""}`;
export const toPurchase = (r: Pick<ScoutRow, "listSrNo" | "name" | "overseas" | "setCode" | "role" | "bowlingStyle"> & { reserveLakh: number }): Omit<Purchase, "priceLakh"> =>
  ({ listSrNo: r.listSrNo, name: r.name, reserveLakh: r.reserveLakh, overseas: r.overseas, group: groupOfRegistry(r), setCode: r.setCode });

export default function RecruitmentTab({ team, official, url, setUrl, scenarios }: TabProps) {
  const strategy = useQuery({ queryKey: ["scout3-strategy", team], queryFn: () => fetchStrategy(team as Team), staleTime: 300_000, retry: 1 });
  const overview = useQuery({ queryKey: ["scout3-overview", team], queryFn: () => fetchOverview(team as Team), staleTime: 300_000, retry: 1 });
  const active = official?.players.filter(isActive) ?? [];
  const needs = useMemo(() => (official?.needs ?? []).map((n) => {
    const plan = strategy.data?.plans.find((p) => p.need === n.role);
    const prices = plan ? [...plan.planA, ...plan.planB, ...plan.planC].map((t) => t.priceLakh) : [];
    const departed = official?.players.filter((p) => p.decision !== "retained" && p.decision !== "traded_in" && p.group === n.role) ?? [];
    const rated = departed.filter((p) => p.performance?.projection);
    return {
      ...n, cls: needClass(n), plan,
      candidates: overview.data?.teams.find((t) => t.team === team)?.candidates[n.role] ?? null,
      range: prices.length ? [Math.min(...prices), Math.max(...prices)] as const : null,
      impact: rated.length ? rated.reduce((t, p) => t + p.performance!.projection!.rar, 0) : null,
    };
  }).sort((a, b) => GAP_ORDER.indexOf(a.cls) - GAP_ORDER.indexOf(b.cls)), [official, strategy.data, overview.data, team]);
  const selected = needs.find((n) => n.role === url.need) ?? needs[0];
  const select = (role: string) => setUrl({ need: role });

  // Budget allocation per need, in lakh; defaults to the Plan A cost and is saved per team.
  const [budget, setBudget] = useState<Record<string, number>>({});
  useEffect(() => { try { setBudget(JSON.parse(localStorage.getItem(budgetKey(team)) ?? "{}")); } catch { setBudget({}); } }, [team]);
  const planA = (role: string) => strategy.data?.plans.find((p) => p.need === role)?.planA.reduce((t, x) => t + x.priceLakh, 0) ?? 0;
  const alloc = (role: string) => budget[role] ?? Math.round(planA(role));
  const setAlloc = (role: string, lakh: number) => { const next = { ...budget, [role]: Math.max(0, Math.round(lakh)) }; setBudget(next); try { localStorage.setItem(budgetKey(team), JSON.stringify(next)); } catch { /* storage unavailable */ } };
  const allocated = needs.reduce((t, n) => t + alloc(n.role), 0);
  const purse = official?.purse.valueLakh ?? null;

  // Plans A/B/C are rebuilt from each need's candidate pool whenever its budget changes.
  const pools = useQueries({ queries: (strategy.data?.plans ?? []).map((p) => ({
    queryKey: ["squad-hq-plan-pool", team, p.need],
    queryFn: () => fetchCandidates(team as Team, { need: p.need, sort: "ffi", feasible: "true", pageSize: 40 }),
    staleTime: 300_000, retry: 1,
  })) });
  const overseasCap = official?.summary.overseasSlots ?? null;
  const plans = (strategy.data?.plans ?? []).map((p, i) => {
    const pool = new Map<number, PlanPick>();
    for (const t of [...p.planA, ...p.planB, ...p.planC]) pool.set(t.listSrNo, { listSrNo: t.listSrNo, name: t.name, overseas: t.overseas, ffi: t.ffi, priceLakh: t.priceLakh });
    for (const r of pools[i]?.data?.rows ?? []) pool.set(r.listSrNo, { listSrNo: r.listSrNo, name: r.name, overseas: r.overseas, ffi: r.ffi.score, priceLakh: Math.max(r.price.reserveLakh, Math.round(r.price.modelLakh ?? r.price.reserveLakh)) });
    return { need: p.need, picks: budgetPlans([...pool.values()], Math.max(1, p.planA.length), alloc(p.need), overseasCap) };
  });

  const indicators = [
    { label: "Open slots", value: official ? `${Math.max(0, 25 - active.length)}` : "—", icon: Layers },
    { label: "Overseas slots", value: official?.summary.overseasSlots != null ? `${official.summary.overseasSlots}` : "—", icon: Plane },
    { label: "Purse", value: formatPurse(purse), icon: Wallet },
    { label: "Critical / high", value: `${needs.filter((n) => n.cls === "Critical" || n.cls === "High").length}`, icon: AlertTriangle },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{indicators.map((c) => <StatTile key={c.label} icon={c.icon} label={c.label} value={c.value} />)}</div>
      {(strategy.isError || overview.isError) && <p role="alert" className="text-[12px] text-amber-300">Scout Lab is unavailable ({errorText(strategy.error ?? overview.error)}). Gaps below come from the official release; candidates, prices and plans need Scout Lab.</p>}

      <section className={panel} aria-label="Priority gap board">
        <Title>Priority gaps</Title>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-[12px]">
            <thead><tr className="border-b border-white/10 text-left text-[10px] uppercase tracking-wider text-white/50">
              <th className="py-2 pr-2">Priority</th><th className="py-2 pr-2">Role</th><th className="py-2 pr-2 text-right">Options left</th><th className="py-2 pr-2 text-right">Departed</th>
              <th className="py-2 pr-2 text-right" title="Sum of the departed players' projected runs above replacement per match (CricField retention model). Positive: the squad lost value.">Departed RAR</th><th className="py-2 pr-2 text-right">Candidates</th><th className="py-2 pr-2">Price range</th><th className="py-2" />
            </tr></thead>
            <tbody>
              {needs.map((n) => (
                <tr key={n.role} aria-selected={selected?.role === n.role} className={`cursor-pointer border-b border-white/[0.05] ${selected?.role === n.role ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"}`} onClick={() => select(n.role)}>
                  <td className="py-1.5 pr-2"><GapBadge cls={n.cls} /></td>
                  <td className="py-1.5 pr-2 font-bold"><button type="button" onClick={(e) => { e.stopPropagation(); select(n.role); }} className="hover:underline">{roleLabel(n.role)}</button></td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{n.remaining}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{n.departures}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{n.impact == null ? "—" : `${n.impact > 0 ? "+" : ""}${n.impact.toFixed(2)}`}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{n.candidates ?? "—"}</td>
                  <td className="py-1.5 pr-2 tabular-nums">{n.range ? `${crore(n.range[0])} – ${crore(n.range[1])}` : "—"}</td>
                  <td className="py-1.5 text-right"><Link href={scoutRole(team, n.role)} onClick={(e) => e.stopPropagation()} className={btn}><Search className="h-3 w-3" />Find targets</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          {official && !needs.length && <p className="mt-2 text-[12px] text-white/55">No departure-driven gaps are recorded.</p>}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panel} aria-label="Vacancy map">
          <h3 className={h3}>Vacancy map</h3>
          <ul className="mt-3 space-y-2">
            {needs.map((n) => (
              <li key={n.role}>
                <button type="button" onClick={() => select(n.role)} style={{ borderLeft: `3px solid ${GAP_HEX[n.cls]}` }} className={`w-full rounded-lg border p-2 text-left ${selected?.role === n.role ? "border-[var(--team-accent)] bg-white/[0.05]" : "border-white/10 hover:border-white/30"}`}>
                  <span className="flex items-center justify-between text-[12px]"><strong>{roleLabel(n.role)}</strong><GapBadge cls={n.cls} /></span>
                  <span className="mt-1.5 flex flex-wrap gap-1" aria-label={`${n.remaining} kept, ${n.departures} departed`}>
                    {Array.from({ length: n.remaining }, (_, i) => <i key={`k${i}`} className="h-3.5 w-3.5 rounded-sm bg-[var(--team-accent)]" />)}
                    {Array.from({ length: n.departures }, (_, i) => <i key={`d${i}`} className="h-3.5 w-3.5 rounded-sm border border-dashed border-rose-300/70" />)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {selected ? <NeedDetail key={selected.role} team={team} need={selected} weights={overview.data?.method.weights} scenarios={scenarios} official={official} goBuilder={() => setUrl({ tab: "builder", need: undefined }, true)} /> : <section className={panel}><p className="text-[12px] text-white/55">Select a gap.</p></section>}
      </div>

      <section className={panel} aria-label="Budget allocation">
        <Title right={<span className={`text-[12px] font-bold tabular-nums ${purse != null && allocated > purse ? "text-rose-300" : "text-white/70"}`}>Allocated {crore(allocated)} of {formatPurse(purse)}</span>}>Budget allocation</Title>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {needs.map((n) => (
            <label key={n.role} className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-[12px]">
              <span className="flex-1">{roleLabel(n.role)}</span>
              <span className="text-white/50">₹</span>
              <input type="number" min={0} step={0.25} inputMode="decimal" aria-label={`${roleLabel(n.role)} budget in crore`} value={alloc(n.role) / 100}
                onChange={(e) => setAlloc(n.role, Number(e.target.value) * 100)} className="w-20 rounded border border-white/15 bg-[#081325] px-2 py-1 text-right tabular-nums" />
              <span className="text-white/50">Cr</span>
            </label>
          ))}
        </div>
        {purse != null && allocated > purse && <p role="alert" className="mt-2 text-[12px] text-rose-300">Allocations exceed the purse by {crore(allocated - purse)}.</p>}
      </section>

      {strategy.data && (
        <section className={panel} aria-label="Plans A, B and C">
          <Title right={<Link href={`/scout?team=${team}&mode=strategy`} className={btn}>Open in Scout Lab</Link>}>Plans A / B / C</Title>
          <div className="mt-3 space-y-3">
            {plans.map((p) => (
              <div key={p.need} className="grid gap-2 md:grid-cols-[140px_repeat(3,minmax(0,1fr))]">
                <strong className="text-[12px] uppercase">{roleLabel(p.need)} <span className="block text-[11px] font-normal normal-case text-white/50">Budget {crore(alloc(p.need))}</span></strong>
                {p.picks.map((picks, i) => <PlanCell key={i} label={"ABC"[i]} targets={picks} team={team} />)}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function PlanCell({ label, targets, team }: { label: string; targets: PlanPick[]; team: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/20 p-2 text-[11px]">
      <span className="font-mono text-white/45">Plan {label} · {crore(targets.reduce((t, x) => t + x.priceLakh, 0))}</span>
      <ul className="mt-0.5">{targets.map((t) => <li key={t.listSrNo} className="truncate"><Link href={`/scout?team=${team}&p=${t.listSrNo}`} className="hover:underline">{t.name}</Link> <span className="text-white/45">{crore(t.priceLakh)} · FFI {t.ffi ?? "—"}</span></li>)}</ul>
      {!targets.length && <span className="text-white/40">Nothing fits this budget</span>}
    </div>
  );
}

function NeedDetail({ team, need, weights, scenarios, official, goBuilder }: {
  team: string; need: { role: string; remaining: number; departures: number; evidence: { name: string }[] }; weights?: Record<string, number>;
  scenarios: TabProps["scenarios"]; official: TabProps["official"]; goBuilder: () => void;
}) {
  const q = useQuery({ queryKey: ["scout3-need", team, need.role], queryFn: () => fetchCandidates(team as Team, { need: need.role, sort: "ffi", feasible: "true", pageSize: 5 }), staleTime: 300_000, retry: 1 });
  const [msg, setMsg] = useState<string | null>(null);
  const ctx = { officialActive: official?.players.filter(isActive) ?? [], purseLakh: official?.purse.valueLakh ?? null };
  const add = (r: ScoutRow) => {
    const lot = toPurchase({ ...r, reserveLakh: r.price.reserveLakh });
    const price = Math.max(r.price.reserveLakh, Math.round(r.price.modelLakh ?? r.price.reserveLakh));
    const err = purchaseError(scenarios.active, ctx, lot, price);
    if (err) { setMsg(`${r.name}: ${err}`); return; }
    scenarios.update((s) => ({ ...s, purchases: [...s.purchases, { ...lot, priceLakh: price }] }));
    goBuilder();
  };
  return (
    <section className={panel} aria-label={`${roleLabel(need.role)} shortlist`}>
      <Title right={<Link href={scoutRole(team, need.role)} className={btn}><Search className="h-3 w-3" />All candidates</Link>}>{roleLabel(need.role)}: shortlist</Title>
      {q.isError && <p className="mt-2 text-[12px] text-amber-300">{errorText(q.error)}</p>}
      {!q.data && !q.isError && <p className="mt-2 text-[12px] text-white/55">Loading candidates…</p>}
      {msg && <p role="alert" className="mt-2 text-[12px] text-rose-300">{msg}</p>}
      <ul className="mt-3 space-y-2">
        {q.data?.rows.slice(0, 5).map((r) => {
          const owned = scenarios.active.purchases.some((p) => p.listSrNo === r.listSrNo);
          return (
            <li key={r.listSrNo} className="rounded-xl border border-white/10 bg-black/20 p-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Link href={`/scout?team=${team}&p=${r.listSrNo}`} className="text-[13px] font-bold hover:underline">{r.name}</Link>
                <span className="text-[11px] text-white/55">{r.country} · Set {r.setCode}{r.overseas ? " · Overseas" : ""}</span>
                <span className="ml-auto flex gap-1.5">
                  <button type="button" className={btnHi} disabled={owned} onClick={() => add(r)}><Plus className="h-3 w-3" />{owned ? "In plan" : "Add to My Squad"}</button>
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <Ring value={r.ffi.score} color={r.ffi.status === "full" ? "#22D3EE" : "#A78BFA"} label="Franchise fit" />
                <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-1.5">
                  <Meter label="Form" value={r.formScore} color="#34D399" />
                  <Meter label="Pressure" value={r.pressureScore} color="#FB923C" />
                </div>
                <span className="shrink-0 rounded-lg bg-white/[0.06] px-2 py-1 text-right"><b className="block text-[13px] tabular-nums">{crore(Math.max(r.price.reserveLakh, r.price.modelLakh ?? 0))}</b><span className="text-[10px] text-white/50">reserve {crore(r.price.reserveLakh)}</span></span>
              </div>
              {!!r.jobs?.main.length && <div className="mt-2 flex flex-wrap gap-1">{r.jobs.main.map((j) => <span key={j} className="rounded-full bg-[var(--team-accent)]/15 px-2 py-0.5 text-[10px] font-bold text-[var(--team-accent)]">{j}</span>)}</div>}
            </li>
          );
        })}
        {q.data && !q.data.rows.length && <li className="text-[12px] text-white/55">No feasible candidate in the registry for this role.</li>}
      </ul>
    </section>
  );
}
