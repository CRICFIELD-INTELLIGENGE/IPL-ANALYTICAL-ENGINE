import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowDown, ArrowRight, ArrowUp, FlaskConical, Layers, Lightbulb, ListOrdered, Search, Target, Timer, Users, Wallet } from "lucide-react";
import { playerSlug } from "@/lib/aggregates";
import { type ScoutRow, TEAMS } from "@/lib/scout-lab-3";
import { groupOfRegistry, type Purchase } from "@/lib/squad-hq-model";
import { POLICIES, cr, crRange, useAuctionScenario, useOrderScenario, useTeamAuctionPlan, type Advice, type Candidate, type Gates, type MandatePlan, type RoadSet, type Strategy } from "@/lib/auction-plan-api";
import { ledgerBySr, useTargetLedger } from "@/lib/target-ledger";
import type { TabProps } from "@/pages/squad-hq";
import { btn, btnHi, panel, Title } from "./hq-shared";
import { AlternativesView, PrioritiesView, SetBudgetTable } from "./auction-alternatives";
import { SquadFieldingProjection } from "@/components/fielding/fielding-widgets";

export const toPurchase = (r: Pick<ScoutRow, "listSrNo" | "name" | "overseas" | "setCode" | "role" | "bowlingStyle"> & { reserveLakh: number }): Omit<Purchase, "priceLakh"> =>
  ({ listSrNo: r.listSrNo, name: r.name, reserveLakh: r.reserveLakh, overseas: r.overseas, group: groupOfRegistry(r), setCode: r.setCode });

const PRIORITY_BADGE: Record<string, string> = {
  P0: "border-red-400/50 bg-red-500/15 text-red-200",
  P1: "border-amber-400/50 bg-amber-500/15 text-amber-200",
  P2: "border-sky-400/50 bg-sky-500/15 text-sky-200",
};
const ADVICE: Record<Advice, string> = {
  "Must Pursue": "bg-red-500/20 text-red-200 border-red-400/50",
  "Priority Buy": "bg-amber-500/20 text-amber-200 border-amber-400/50",
  "Buy at Value": "bg-emerald-500/15 text-emerald-200 border-emerald-400/40",
  "Conditional Buy": "bg-sky-500/15 text-sky-200 border-sky-400/40",
  "Wait for Alternatives": "bg-white/10 text-white/75 border-white/20",
  "Preserve Purse": "bg-white/5 text-white/55 border-white/15",
  Pass: "bg-white/5 text-white/40 border-white/10",
};
const IMPORTANCE: Record<string, string> = { High: "text-red-300", Medium: "text-amber-300", Low: "text-white/50" };
const BASIS: Record<string, string> = { model: "model value", editorial: "market buzz, unverified", simulation: "simulated", reserve: "reserve" };
const VIEWS = [["priorities", "1 · Needs & budget"], ["board", "2 · Who to target"], ["sets", "3 · When to buy"], ["alts", "Bargains & backups"], ["whatif", "What if…"]] as const;
type View = (typeof VIEWS)[number][0];
const PLAN = ["Plan A", "Plan B", "Plan C", "Depth", "Depth"];
const chip = "inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-black/25 px-2.5 py-1.5";

/** Deeper planning tools for the Strategy playbook: bargains/backups and what-if scenarios (the overview lives in auction/strategy-overview). */
export default function PlanningTools({ team }: { team: string }) {
  const strategy: Strategy = "balanced";
  const { data } = useTeamAuctionPlan(team, strategy);
  if (!data) return null;
  return (
    <div className="space-y-4">
      <details className={panel}><summary className="cursor-pointer text-sm font-bold text-white">Bargains &amp; backups</summary><div className="mt-3"><AlternativesView data={data} team={team} /></div></details>
      <details className={panel}><summary className="cursor-pointer text-sm font-bold text-white">What-if scenarios</summary><div className="mt-3 space-y-4"><WhatIf team={team} strategy={strategy} mandates={data.plan.mandates} /><OrderView team={team} mandates={data.plan.mandates} sets={data.roadmap} /></div></details>
    </div>
  );
}

export function MandateDetail({ m, team, gates }: { m: MandatePlan; team: string; gates: Gates }) {
  const b = m.budget;
  return (
    <>
      <Title right={<Link href={`/scout?team=${team}&mode=fit`} className="text-[11px] font-bold text-[var(--team-accent)] hover:underline">More in Scout Lab →</Link>}>
        <span className="inline-flex items-center gap-1.5"><Target className="h-3.5 w-3.5 text-[var(--team-accent)]" />{m.req.role}</span>
      </Title>
      <p className="mt-1 text-xs text-white/65">Why: <b>{m.req.gapType}</b> · Used as: <b>{m.req.deployment}</b></p>
      {m.status === "filled" && <p className="mt-3 text-sm font-bold text-emerald-300">Filled by {m.filledBy?.name} for {cr(m.filledBy?.priceLakh ?? 0)}.</p>}
      {b && (
        <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11px] sm:grid-cols-5">
          {([["Minimum", cr(b.minimum)], ["Recommended", cr(b.recommended)], ["Comfortable", `${cr(b.comfortable[0])}–${cr(b.comfortable[1])}`], ["Walk away above", cr(b.maximum)], ["Fallback costs", cr(b.contingency)]] as const).map(([k, v]) => (
            <div key={k} className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-1.5"><div className="text-white/50">{k}</div><div className="font-mono text-sm font-bold text-white">{v}</div></div>
          ))}
        </div>
      )}
      {m.plans.length > 0 ? (
        <div className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/20">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-white/55">
              <tr><th className="px-3 py-2">Plan</th><th className="px-3 py-2">Player · what he does</th><th className="px-3 py-2">Set · base</th><th className="px-3 py-2" title="Role fit: how well his own record does this job (not overall value)">Role fit</th><th className="px-3 py-2">{gates.pricePoint ? "Expected price" : "Likely price"}</th><th className="px-3 py-2">Stop at</th><th className="px-3 py-2">Also chasing</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {m.plans.map((p, i) => <PlanRow key={p.srNo} p={p} tag={PLAN[i]} point={gates.pricePoint} />)}
            </tbody>
          </table>
        </div>
      ) : m.status === "open" && <p className="mt-3 text-xs text-white/60">No direct or conditional match on the auction list for this role.</p>}
      {!!m.others?.length && (
        <details className="mt-2 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-white/65">
          <summary className="cursor-pointer font-bold text-white/80">Other routes to this role ({m.others.length})</summary>
          {(["development", "structural", "thin"] as const).map((g) => {
            const xs = m.others!.filter((p) => p.group === g);
            return xs.length ? (
              <div key={g} className="mt-1.5">
                <div className="text-[10px] uppercase tracking-wider text-white/45">{xs[0].groupLabel}</div>
                <ul className="space-y-0.5">{xs.map((p) => (
                  <li key={p.srNo}><Link href={`/players/${playerSlug(p.name)}`} className="font-bold text-white hover:underline">{p.name}</Link>{p.overseas && <span className="text-amber-300"> ✈</span>} · {p.pathway} · fit {p.score} · {p.market.source === "reserve" ? `base ${cr(p.reserveLakh)}, no market estimate` : `base ${cr(p.reserveLakh)}, likely ${cr(p.market.p10)}–${cr(p.market.p90)}`}</li>
                ))}</ul>
              </div>
            ) : null;
          })}
        </details>
      )}
    </>
  );
}

function PlanRow({ p, tag, point }: { p: Candidate; tag: string; point: boolean }) {
  return (
    <tr>
      <td className="px-3 py-2 font-mono text-[11px] font-bold text-amber-300">{tag}{p.group === "conditional" && <span className="block text-[9px] font-normal text-amber-200/80">conditional</span>}</td>
      <td className="px-3 py-2 font-bold text-white">
        <Link href={`/players/${playerSlug(p.name)}`} className="hover:underline">{p.name}</Link> {p.overseas && <span className="text-amber-300">✈</span>}
        {p.pathway && <span className="block max-w-[260px] truncate text-[10px] font-normal text-white/75">{p.pathway}</span>}
        <span className="block max-w-[260px] truncate text-[10px] font-normal text-white/55" title={p.reasons.join(" · ")}>{p.reasons[0] ?? p.country}</span>
      </td>
      <td className="px-3 py-2 font-mono text-white/70">{p.set}<span className="block text-[10px] text-white/45">base {cr(p.reserveLakh)}</span></td>
      <td className="px-3 py-2 font-mono font-bold text-[var(--team-accent)]">{p.score}</td>
      <td className="px-3 py-2 font-mono text-sky-300">
        {p.market.source === "reserve" ? <span className="text-[10px] text-white/45">No market estimate</span>
          : point ? <>{cr(p.market.p50)} <span className="text-[10px] text-white/45">{cr(p.market.p10)}–{cr(p.market.p90)}{p.market.basis ? ` · ${BASIS[p.market.basis]}` : ""}</span></>
          : <>{cr(p.market.p10)}–{cr(p.market.p90)}</>}
      </td>
      <td className="px-3 py-2 font-mono font-bold text-emerald-300">{p.maxBidLakh ? cr(p.maxBidLakh) : <span className="font-normal text-white/45">Above budget</span>}</td>
      <td className="px-3 py-2 text-white/65">{p.rivals.length ? p.rivals.slice(0, 3).map((r) => r.team).join(", ") : "—"}</td>
    </tr>
  );
}

function WhatIf({ team, strategy, mandates }: { team: string; strategy: Strategy; mandates: MandatePlan[] }) {
  const pool = useMemo(() => {
    const seen = new Map<number, Candidate>();
    for (const m of mandates) for (const p of m.plans) if (!seen.has(p.srNo)) seen.set(p.srNo, p);
    return [...seen.values()];
  }, [mandates]);
  const [srNo, setSrNo] = useState<number>(0);
  const [buyer, setBuyer] = useState<string>("");
  const [price, setPrice] = useState<number>(0);
  const run = useAuctionScenario();
  const player = pool.find((p) => p.srNo === srNo) ?? pool[0];
  const buyerTeam = buyer || player?.rivals[0]?.team || TEAMS.find((t) => t !== team)!;
  const priceLakh = price || player?.market.p50 || 30;
  useEffect(() => { setPrice(0); setBuyer(""); run.reset(); }, [srNo, team]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!player) return <section className={panel}><p className="text-xs text-white/60">No targets to test.</p></section>;

  const mine = run.data?.ripple.teams.find((t) => t.team === team);
  const field = "rounded-md border border-white/15 bg-[#081325] px-2 py-1 text-[12px] text-white";
  return (
    <section className={panel} aria-label="What if">
      <Title><span className="inline-flex items-center gap-1.5"><FlaskConical className="h-3.5 w-3.5 text-[var(--team-accent)]" /> What If a Target Goes Elsewhere?</span></Title>
      <p className="mt-1 text-xs text-white/60">Try a sale and see how {team}'s plan changes. This is a simulation only and never changes the real squads.</p>
      <div className="mt-3 flex flex-wrap items-end gap-2 text-[11px] text-white/70">
        <label className="flex flex-col gap-1">Player
          <select className={field} value={player.srNo} onChange={(e) => setSrNo(Number(e.target.value))}>
            {pool.map((p) => <option key={p.srNo} value={p.srNo}>{p.name} ({p.set})</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">Bought by
          <select className={field} value={buyerTeam} onChange={(e) => setBuyer(e.target.value)}>
            {TEAMS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">Price (₹ lakh)
          <input type="number" min={player.reserveLakh} step={5} className={`${field} w-24 font-mono`} value={priceLakh} onChange={(e) => setPrice(Number(e.target.value))} />
        </label>
        <button type="button" className={btnHi} disabled={run.isPending}
          onClick={() => run.mutate({ team, strategy, events: [{ type: "sold", srNo: player.srNo, team: buyerTeam, priceLakh: Math.round(priceLakh) }] })}>
          {run.isPending ? "Running…" : "Run"}
        </button>
        <button type="button" className={btn} disabled={run.isPending}
          onClick={() => run.mutate({ team, strategy, events: [{ type: "unsold", srNo: player.srNo }] })}>
          Goes unsold
        </button>
      </div>
      {run.error && <p className="mt-3 text-xs text-red-300">{(run.error as Error).message}</p>}
      {run.data && (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div className="rounded-lg border border-white/10 bg-black/25 p-3 text-xs">
            <div className="font-bold text-white">What changes for {team}</div>
            <ul className="mt-1.5 space-y-1 text-white/80">
              {mine?.newlyFilled.map((f) => <li key={f.role}>Fills <b>{f.role}</b> with {f.by}.</li>)}
              {mine?.switchedPlanA.map((s) => {
                const role = mandates.find((m) => m.req.mandateId === s.mandateId)?.req.role ?? s.mandateId;
                return <li key={s.mandateId}><b>{role}</b>: Plan A moves from {s.from ?? "—"} to {s.to ?? "no one left"}.</li>;
              })}
              {mine && mine.purseBefore !== mine.purseAfter && <li>Purse: {cr(mine.purseBefore)} → {cr(mine.purseAfter)}.</li>}
              {!mine && <li>No change to {team}'s Plan A for any role.</li>}
            </ul>
            {run.data.insights.length > 0 && <ul className="mt-2 space-y-1 border-t border-white/10 pt-2 text-white/70">{run.data.insights.map((t) => <li key={t}>{t}</li>)}</ul>}
          </div>
          <div className="rounded-lg border border-white/10 bg-black/25 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-white"><Layers className="h-3.5 w-3.5 text-[var(--team-accent)]" /> Ripple across the market</div>
            <ul className="mt-1.5 space-y-1 text-white/80">
              {run.data.ripple.teams.filter((t) => t.team !== team).slice(0, 5).map((t) => (
                <li key={t.team}><b>{t.team}</b>: {[...t.newlyFilled.map((f) => `fills ${f.role}`), ...(t.switchedPlanA.length ? [`${t.switchedPlanA.length} Plan A change${t.switchedPlanA.length > 1 ? "s" : ""}`] : [])].join(", ") || `purse ${cr(t.purseAfter)}`}</li>
              ))}
              {run.data.opportunities?.map((o) => (
                <li key={`opp-${o.srNo}`}>Unsold, so cheaper later: an alternative pick for {o.teams.length ? <b>{o.teams.join(", ")}</b> : "no franchise"}.</li>
              ))}
              {run.data.ripple.demand.filter((d) => !d.gone).slice(0, 5).map((d) => (
                <li key={d.srNo}>{d.name} ({d.set}): teams keen {d.before} → {d.after}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}

function OrderView({ team, mandates, sets }: { team: string; mandates: MandatePlan[]; sets: RoadSet[] }) {
  const targets = useMemo(() => {
    const seen = new Set<number>();
    // Players with a simulated price first: order changes cannot move a price that sits at the base.
    return mandates.filter((m) => m.status === "open").flatMap((m) => m.plans.slice(0, 2)).filter((p) => (seen.has(p.srNo) ? false : (seen.add(p.srNo), true)))
      .sort((a, b) => Number(a.market.source === "reserve") - Number(b.market.source === "reserve"));
  }, [mandates]);
  const [kind, setKind] = useState<"player" | "set">("player");
  const [srNo, setSrNo] = useState(0);
  const [when, setWhen] = useState<"early" | "late">("early");
  const [setCode, setSetCode] = useState("");
  const run = useOrderScenario();
  useEffect(() => run.reset(), [team]); // eslint-disable-line react-hooks/exhaustive-deps
  const player = targets.find((p) => p.srNo === srNo) ?? targets[0];
  const code = setCode || sets[Math.min(5, sets.length - 1)]?.code || "";
  const field = "rounded-md border border-white/15 bg-[#081325] px-2 py-1 text-[12px] text-white";
  const go = () => run.mutate(kind === "player" && player ? { team, [when]: [player.srNo] } : { team, setOrder: [code] });
  const r = run.data;
  const arrow = (shift: "up" | "down" | null) =>
    shift === "up" ? <ArrowUp className="inline h-3 w-3 text-red-300" aria-label="likely dearer" /> : shift === "down" ? <ArrowDown className="inline h-3 w-3 text-emerald-300" aria-label="likely cheaper" /> : null;
  return (
    <section className={panel} aria-label="Auction order">
      <Title><span className="inline-flex items-center gap-1.5"><ListOrdered className="h-3.5 w-3.5 text-[var(--team-accent)]" /> What If the Auction Order Changes?</span></Title>
      <p className="mt-1 text-xs text-white/60">Call a target first or last in his set, or bring a set forward, and compare likely prices with the official order. Arrows mark changes bigger than normal simulation noise. Simulated auctions only, not real bids.</p>
      <div className="mt-3 flex flex-wrap items-end gap-2 text-[11px] text-white/70">
        <div role="group" aria-label="Change" className="flex rounded-lg border border-white/15 p-0.5 font-bold">
          {([["player", "Move a target"], ["set", "Bring a set forward"]] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setKind(id)} className={`rounded-md px-2.5 py-1 ${kind === id ? "bg-[var(--team-accent)] text-[var(--team-ink,#000)]" : "text-white/70"}`}>{label}</button>
          ))}
        </div>
        {kind === "player" ? (
          <>
            <label className="flex flex-col gap-1">Target
              <select className={field} value={player?.srNo ?? 0} onChange={(e) => setSrNo(Number(e.target.value))}>
                {targets.map((p) => <option key={p.srNo} value={p.srNo}>{p.name} ({p.set})</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">Called
              <select className={field} value={when} onChange={(e) => setWhen(e.target.value as "early" | "late")}>
                <option value="early">first in his set</option><option value="late">last in his set</option>
              </select>
            </label>
          </>
        ) : (
          <label className="flex flex-col gap-1">Set to open the auction
            <select className={field} value={code} onChange={(e) => setSetCode(e.target.value)}>
              {sets.map((s) => <option key={s.code} value={s.code}>Set {s.setNo} · {s.code}</option>)}
            </select>
          </label>
        )}
        <button type="button" className={btnHi} disabled={run.isPending} onClick={go}>{run.isPending ? "Simulating…" : "Run"}</button>
      </div>
      {run.error && <p className="mt-3 text-xs text-red-300">{(run.error as Error).message}</p>}
      {r && (
        <div className="mt-3 grid gap-3 lg:grid-cols-5">
          <div className="overflow-x-auto rounded-lg border border-white/10 bg-black/20 lg:col-span-3">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-white/55">
                <tr><th className="px-3 py-2">{team} target</th><th className="px-3 py-2">Official order</th><th className="px-3 py-2">This order</th><th className="px-1 py-2" /></tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {r.targets.map((t) => (
                  <tr key={t.srNo} className={t.moved ? "bg-[var(--team-accent)]/10" : ""}>
                    <td className="px-3 py-1.5 font-bold text-white">{t.name} <span className="font-mono text-[10px] font-normal text-white/45">{t.set}</span><span className="block text-[10px] font-normal text-white/50">{t.plan} · {t.role}</span></td>
                    <td className="px-3 py-1.5 font-mono text-white/75">{t.official ? crRange(t.official) : <span className="text-white/45">near base</span>}</td>
                    <td className="px-3 py-1.5 font-mono text-sky-300">{t.scenario ? crRange(t.scenario) : <span className="text-white/45">near base</span>}</td>
                    <td className="px-1 py-1.5">{arrow(t.shift)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 lg:col-span-2">
            <div className="rounded-lg border border-white/10 bg-black/25 p-3 text-xs">
              <div className="font-bold text-white">{team} likely total spend</div>
              <div className="mt-1 text-white/75">Official order: <b className="font-mono text-white">{cr(r.team.spendOfficial.p10)}–{cr(r.team.spendOfficial.p90)}</b></div>
              <div className="text-white/75">This order: <b className="font-mono text-sky-300">{cr(r.team.spendScenario.p10)}–{cr(r.team.spendScenario.p90)}</b></div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/25 p-3 text-xs">
              <div className="font-bold text-white">Biggest price moves</div>
              {r.movers.length ? (
                <ul className="mt-1.5 space-y-1 text-white/80">
                  {r.movers.slice(0, 6).map((m) => (
                    <li key={m.srNo} className="flex items-center gap-1.5">
                      {m.direction === "up" ? <ArrowUp className="h-3 w-3 shrink-0 text-red-300" /> : <ArrowDown className="h-3 w-3 shrink-0 text-emerald-300" />}
                      <span className="truncate"><b>{m.name}</b> <span className="text-white/45">{m.set}</span></span>
                      <span className="ml-auto shrink-0 font-mono text-[11px] text-white/65">{crRange(m.official)} → {crRange(m.scenario)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-1.5 text-white/60">No player's likely price moves much with this change.</p>}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** Every player who can do this role, in the team's order, beyond Plan A-C. Same list the Navigator and Sets tabs use. */
export function FullList({ roleId }: { roleId: string }) {
  const q = useTargetLedger();
  const role = q.data?.roles.find((r) => r.roleId === roleId);
  if (!role) return null;
  const by = ledgerBySr(q.data);
  const rest = role.list.filter((x) => !x.band.startsWith("Plan"));
  if (!rest.length) return null;
  return (
    <details className="mt-3 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-xs">
      <summary className="cursor-pointer font-bold text-white/80">Everyone else who can do this job ({rest.length}): if A, B and C go early or get too expensive</summary>
      <ol className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {rest.map((x) => { const p = by.get(x.srNo); return p ? (
          <li key={x.srNo} className="flex items-baseline gap-1.5 text-white/75">
            <span className="w-6 shrink-0 text-right font-mono text-white/40">{x.rank}.</span>
            <b className="text-white">{p.name}</b>
            <span className="text-[10px] text-white/45">{p.set} · {cr(p.p50)} · fit {x.fit}{x.band === "Possible option" ? " · outside option" : ""}{p.outlook !== "Scheduled" ? ` · ${p.outlook.toLowerCase()}` : ""}</span>
          </li>) : null; })}
      </ol>
    </details>
  );
}
