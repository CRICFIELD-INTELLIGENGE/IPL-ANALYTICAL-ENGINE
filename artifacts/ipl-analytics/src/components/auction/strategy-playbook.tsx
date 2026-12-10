// Strategy Playbook: pick a way to spend the purse, then see what each role may cost, every affordable target in the
// same Plan A–C order as Auction Strategy / Live room / Competition, and a set-by-set buying plan. Data:
// /api/auction-plan/playbook (static fallback /data/auction-playbook.json); Live room entries replay through POST.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Layers } from "lucide-react";
import { Card, ErrorBanner, Loading, SectionTitle, Select } from "@/components/decision/module-shell";
import { TeamLogo } from "@/components/team-logo";
import { cr } from "@/lib/auction-nexus";
import { apiGet, apiPost } from "@/lib/discovery-api";
import { PRIORITY_LABEL } from "./auction-guide";

const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"] as const;
type TierId = "T1" | "T2" | "T3" | "T4" | "T5";
type Plan = "A" | "B" | "C" | null;
interface Target { srNo: number; name: string; set: string; setNo: number; plan: Plan; rank: number; fit: number; p50: number; tier: TierId; reliable: boolean }
interface Strategy { archetype: string; spendLakh: number; leftLakh: number; picks: { roleId: string; srNo: number | null; p50: number }[]; scores: { quality: number; completion: number; budget: number; availability: number; timing: number; future: number; overall: number } }
interface GamePlan {
  budgets: { roleId: string; role: string; priority: string; overseas: boolean; tier: TierId | null; budgetLakh: number; targets: Target[] }[];
  sets: { set: string; setNo: number; regular: boolean; rows: { roleId: string; role: string; priority: string; targets: Target[]; more: number; action: string; why: string; ifMissed: string }[] }[];
}
interface TeamPb {
  team: string; purseLakh: number; slots: number; overseasSlots: number; contingencyLakh: number; fillerReserveLakh: number; spendCapLakh: number;
  roles: { id: string }[]; feasible: number; best: Strategy[]; plans: Record<string, GamePlan>;
  windows: { mandateId: string; waitRisk: "High" | "Medium" | "Low"; advice: string; latestSafeSet: string | null }[];
}
interface Pb { format: { regularThroughSet: number; regularThroughPlayer: number; note: string; sources: string[] }; events: { official: number; scenario: number }; tiers: { id: TierId; label: string; min: number }[]; weights: Record<string, number>; rivals: { team: string; purseLakh: number; slots: number; overseasSlots: number; protectedLakh: number; flexibleLakh: number; demand: Record<string, string> }[]; teams: Record<string, TeamPb>; notes: string[] }

async function fetchPlaybook(): Promise<Pb> {
  try { return await apiGet<Pb>("/api/auction-plan/playbook"); }
  catch {
    const r = await fetch(`${import.meta.env.BASE_URL}data/auction-playbook.json`);
    if (!r.ok) throw new Error("Strategy playbook is not available");
    return r.json();
  }
}
const liveEvents = () => { try { return JSON.parse(localStorage.getItem("cricfield-war-room-events") ?? "[]") as unknown[]; } catch { return []; } };

const TIER_CLS: Record<TierId, string> = { T1: "bg-rose-500/20 text-rose-600 dark:text-rose-300", T2: "bg-amber-500/20 text-amber-700 dark:text-amber-300", T3: "bg-sky-500/15 text-sky-700 dark:text-sky-300", T4: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", T5: "bg-slate-500/10 text-slate-600 dark:text-slate-300" };
const ACTION_CLS: Record<string, string> = { Attack: "text-emerald-600 dark:text-emerald-300", Selective: "text-sky-600 dark:text-sky-300", "Last regular chance": "text-amber-600 dark:text-amber-300", "Accelerated: if nominated": "text-slate-500" };
const RISK_CLS = { High: "text-rose-600 dark:text-rose-300 font-semibold", Medium: "text-amber-600 dark:text-amber-300", Low: "text-emerald-600 dark:text-emerald-300" } as const;
const th = "sticky top-0 z-10 bg-white dark:bg-[#0b1220] px-2 py-2 text-left font-semibold whitespace-nowrap";
const box = "mt-2 max-h-[65vh] overflow-auto rounded-lg border border-slate-200 dark:border-white/10";
const h3 = "mt-5 text-sm font-bold text-slate-900 dark:text-white";
const top = (t: TeamPb) => [...t.best].sort((a, b) => b.scores.overall - a.scores.overall)[0];

function Name({ x }: { x: Target }) {
  return <span className="whitespace-nowrap">{x.plan && <span className="mr-1 rounded bg-amber-400/20 px-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">{x.plan}</span>}<b className="text-slate-900 dark:text-white">{x.name}</b> <span className="text-slate-500">{cr(x.p50)}</span></span>;
}

export default function StrategyPlaybook({ initialTeam = "DC" }: { initialTeam?: string }) {
  const [team, setTeam] = useState(TEAMS.includes(initialTeam as (typeof TEAMS)[number]) ? initialTeam : "DC");
  const [pick, setPick] = useState<string | null>(null);
  const [useLive, setUseLive] = useState(false);
  const official = useQuery({ queryKey: ["auction-playbook"], queryFn: fetchPlaybook, staleTime: 2 * 60_000 });
  const events = useMemo(() => (useLive ? liveEvents() : []), [useLive]);
  const scenario = useQuery({ queryKey: ["auction-playbook-live", events], queryFn: () => apiPost<Pb>("/api/auction-plan/playbook", { events }), enabled: useLive && events.length > 0, staleTime: 30_000 });
  const pb = useLive && events.length ? scenario.data : official.data;
  const err = official.error ?? scenario.error;

  if (err) return <ErrorBanner error={err} />;
  if (!pb) return <Loading label="Building recruitment strategies…" />;
  const t = pb.teams[team], base = official.data?.teams[team];
  const best = top(t);
  const s = t.best.find((x) => x.archetype === pick) ?? best;
  const g = s ? t.plans[s.archetype] : null;
  const tierLabel = (id: TierId | null) => pb.tiers.find((x) => x.id === id)?.label ?? "—";
  const win = new Map(t.windows.map((w) => [w.mandateId, w]));
  const rivals = [...pb.rivals].sort((a, b) => b.flexibleLakh - a.flexibleLakh);

  return (
    <Card>
      <SectionTitle icon={<Layers className="w-4 h-4 text-amber-400" />} title="Strategy playbook" sub="Choose how to spend the purse; see what each role may cost, who to target in Plan order, and when in the auction to go for them" />
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Select label="Franchise" value={team} onChange={(v) => { setTeam(v); setPick(null); }} options={TEAMS.map((x) => ({ value: x, label: x }))} />
        <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300"><input type="checkbox" checked={useLive} onChange={(e) => setUseLive(e.target.checked)} /> Replay my Live room entries ({liveEvents().length})</label>
        {scenario.isFetching && <span className="text-[11px] text-amber-500">re-planning…</span>}
      </div>
      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
        <span className="mr-1 inline-block h-4 w-4 align-[-3px]"><TeamLogo team={team} size="w-4 h-4" /></span><b className="text-slate-900 dark:text-white">{team}</b> has <b>{cr(t.purseLakh)}</b> for <b>{t.slots}</b> slots ({t.overseasSlots} overseas) and {t.roles.length} open roles. It can plan to spend up to <b>{cr(t.spendCapLakh)}</b> on them, keeping {cr(t.contingencyLakh)} spare{t.fillerReserveLakh ? ` and ${cr(t.fillerReserveLakh)} for squad-fillers` : ""}.
      </p>

      {useLive && base && pb !== official.data && (
        <div className="mt-3 rounded-lg border border-amber-400/40 bg-amber-400/5 p-2.5 text-xs text-slate-700 dark:text-slate-200">
          <b>After your Live room entries:</b> best strategy {top(base)?.archetype ?? "—"} → <b>{best?.archetype ?? "none feasible"}</b>; feasible strategies {base.feasible} → {t.feasible}. No longer possible: {base.best.filter((x) => !t.best.some((y) => y.archetype === x.archetype)).map((x) => x.archetype).join(", ") || "none"}.
        </div>
      )}

      {!s || !g ? <p className="mt-4 text-sm text-slate-500">No feasible strategy for {team} with the current purse and slots.</p> : (<>
        <h3 className={h3}>1 · Choose a strategy</h3>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {t.best.map((x) => (
            <button key={x.archetype} onClick={() => setPick(x.archetype)} className={`rounded-lg border p-2.5 text-left text-xs transition ${x.archetype === s.archetype ? "border-amber-400 bg-amber-400/10" : "border-slate-200 hover:border-slate-400 dark:border-white/10 dark:hover:border-white/30"}`}>
              <div className="flex items-baseline justify-between"><b className="text-sm text-slate-900 dark:text-white">{x.archetype}</b><span className="font-mono text-slate-500">{x.scores.overall}{x === best ? " · best" : ""}</span></div>
              <div className="mt-0.5 text-slate-600 dark:text-slate-300">Plans {cr(x.spendLakh)} on these roles, keeps {cr(x.leftLakh)}</div>
            </button>
          ))}
        </div>

        <h3 className={h3}>2 · What each role may spend, and who to target <span className="font-normal text-xs text-slate-500">· Plan A–C match Auction Strategy and the Live room; others are affordable alternatives in ranked order</span></h3>
        <div className={box}>
          <table className="w-full min-w-[860px] text-xs tabular-nums">
            <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Role", "Spending level", "Budget", "Targets in order", "Waiting risk"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {g.budgets.map((b) => { const w = win.get(b.roleId); return (
                <tr key={b.roleId} className="align-top">
                  <td className="px-2 py-1.5"><b className="text-slate-900 dark:text-white">{b.role}</b><div className="text-[10px] text-slate-500">{PRIORITY_LABEL[b.priority]} · {b.overseas ? "overseas" : "Indian"}</div></td>
                  <td className="px-2 py-1.5 whitespace-nowrap">{b.tier ? <span className={`rounded px-1 text-[10px] font-semibold ${TIER_CLS[b.tier]}`}>{tierLabel(b.tier)}</span> : <span className="text-slate-400">left unfilled</span>}</td>
                  <td className="px-2 py-1.5 font-mono whitespace-nowrap">{b.tier ? cr(b.budgetLakh) : "—"}</td>
                  <td className="px-2 py-1.5"><div className="flex flex-wrap gap-x-3 gap-y-0.5">{b.targets.slice(0, 5).map((x) => <span key={x.srNo}><Name x={x} /> <span className="text-[10px] text-slate-500">{x.set}</span></span>)}{b.targets.length > 5 && <span className="text-slate-500">+{b.targets.length - 5} more</span>}</div></td>
                  <td className={`px-2 py-1.5 whitespace-nowrap ${w ? RISK_CLS[w.waitRisk] : ""}`}>{w ? `${w.waitRisk}${w.latestSafeSet ? ` · buy by ${w.latestSafeSet}` : ""}` : "—"}</td>
                </tr>
              ); })}
            </tbody>
          </table>
        </div>

        <h3 className={h3}>3 · Set-by-set plan <span className="font-normal text-xs text-slate-500">· in auction order. Who comes up first inside a set is random, so every affordable target in the set is listed</span></h3>
        <div className={box}>
          <table className="w-full min-w-[900px] text-xs tabular-nums">
            <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Set", "Role", "Targets in this set", "Action", "If all are missed"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {g.sets.flatMap((st) => st.rows.map((r, i) => (
                <tr key={`${st.set}-${r.roleId}`} className={`align-top ${st.regular ? "" : "opacity-70"}`}>
                  <td className="px-2 py-1.5 font-semibold whitespace-nowrap">{i === 0 ? <>{st.set}<span className="ml-1 text-[10px] font-normal text-slate-500">#{st.setNo}{st.regular ? "" : " · accelerated"}</span></> : ""}</td>
                  <td className="px-2 py-1.5">{r.role}<div className="text-[10px] text-slate-500">{PRIORITY_LABEL[r.priority]}</div></td>
                  <td className="px-2 py-1.5"><div className="flex flex-wrap gap-x-3">{r.targets.map((x) => <Name key={x.srNo} x={x} />)}{r.more > 0 && <span className="text-slate-500">+{r.more}</span>}</div></td>
                  <td className="px-2 py-1.5"><b className={ACTION_CLS[r.action]}>{r.action}</b><div className="text-[10px] text-slate-500">{r.why}</div></td>
                  <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">{r.ifMissed}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </>)}

      <details className="mt-5 text-xs">
        <summary className="cursor-pointer text-sm font-bold text-slate-900 dark:text-white">Compare strategies</summary>
        <div className={box}>
          <table className="w-full min-w-[640px] tabular-nums">
            <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Strategy", "Overall", "Player quality", "Priorities filled", "Money kept back", "Fit & available", "Likely to be called", "Under 24", "Plans to spend"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {t.best.map((x) => <tr key={x.archetype}><td className="px-2 py-1.5 font-semibold">{x.archetype}</td>{[x.scores.overall, x.scores.quality, x.scores.completion, x.scores.budget, x.scores.availability, x.scores.timing, x.scores.future].map((v, i) => <td key={i} className="px-2 py-1.5">{v}</td>)}<td className="px-2 py-1.5">{cr(x.spendLakh)}</td></tr>)}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-slate-500">{t.feasible} feasible strategies were found; the best of each kind is shown. Weights: player quality {pb.weights.quality * 100}%, priorities filled {pb.weights.completion * 100}%, money kept back {pb.weights.budget * 100}%, fit & available {pb.weights.availability * 100}%, likely to be called {pb.weights.timing * 100}%, under 24 {pb.weights.future * 100}%. Model estimates, not validated.</p>
      </details>

      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-sm font-bold text-slate-900 dark:text-white">Rivals' real buying power</summary>
        <div className={box}>
          <table className="w-full min-w-[640px] tabular-nums">
            <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Team", "Purse", "Needed for other roles", "Free to spend", "Slots", "Batting", "Pace", "Spin", "All-rounder"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {rivals.map((r) => (
                <tr key={r.team} className={r.team === team ? "bg-amber-400/10" : ""}>
                  <td className="px-2 py-1.5 font-semibold"><span className="mr-1 inline-block h-4 w-4 align-[-3px]"><TeamLogo team={r.team} size="w-4 h-4" /></span>{r.team}</td>
                  <td className="px-2 py-1.5">{cr(r.purseLakh)}</td><td className="px-2 py-1.5">{cr(r.protectedLakh)}</td><td className="px-2 py-1.5 font-semibold">{cr(r.flexibleLakh)}</td>
                  <td className="px-2 py-1.5">{r.slots} ({r.overseasSlots} OS)</td>
                  {["Batting", "Pace", "Spin", "All-rounder"].map((f) => <td key={f} className="px-2 py-1.5">{r.demand[f] ?? "—"}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-slate-500">Free to spend = purse minus the recommended budgets of the team's other open roles. Not a hard ceiling: teams can re-prioritise.</p>
      </details>

      <details className="mt-3 text-xs text-slate-600 dark:text-slate-300">
        <summary className="cursor-pointer text-sm font-bold text-slate-900 dark:text-white">How the playbook works</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {pb.notes.map((n) => <li key={n}>{n}</li>)}
          <li>Spending levels by expected price: {pb.tiers.map((x) => `${x.label} ${x.min ? `₹${x.min >= 100 ? `${x.min / 100} Cr` : `${x.min} L`}+` : "under ₹1 Cr"}`).join(" · ")}. A role's targets are every credible player priced below the top of its level.</li>
          <li>{pb.format.note}</li>
          <li>Actions: <b>Attack</b> = the first target for this budget is in this set; <b>Selective</b> = buy if the price holds, more options follow; <b>Last regular chance</b> = no affordable target later in regular rounds; <b>Accelerated</b> = only if a franchise nominates him.</li>
        </ul>
      </details>
    </Card>
  );
}
