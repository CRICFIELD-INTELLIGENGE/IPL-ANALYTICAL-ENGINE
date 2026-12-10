// Strategy Playbook: several feasible ways for a franchise to spend its purse, where each puts its premium money,
// which sets each strategy enters, rivals' effective buying power, and how the best strategy changes after
// the events entered in the Live room. Data: /api/auction-plan/playbook (static fallback /data/auction-playbook.json).
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Layers } from "lucide-react";
import { Card, ErrorBanner, Loading, SectionTitle, Select } from "@/components/decision/module-shell";
import { TeamLogo } from "@/components/team-logo";
import { cr } from "@/lib/auction-nexus";
import { apiGet, apiPost } from "@/lib/discovery-api";

const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"] as const;
type TierId = "T1" | "T2" | "T3" | "T4" | "T5";
interface Pick { roleId: string; srNo: number | null; name: string | null; set: string | null; tier: TierId | null; p50: number; fit: number | null; quality: number | null }
interface Strategy { archetype: string; picks: Pick[]; spendLakh: number; leftLakh: number; scores: { quality: number; completion: number; budget: number; availability: number; timing: number; future: number; overall: number } }
interface TeamPb {
  team: string; purseLakh: number; slots: number; overseasSlots: number; contingencyLakh: number; fillerReserveLakh: number; spendCapLakh: number;
  roles: { id: string; role: string; priority: string; family: string; overseas: boolean; byTier: Record<TierId, { srNo: number; name: string; set: string; fit: number; quality: number; p50: number }[]> }[];
  feasible: number; explored: number; best: Strategy[]; leaderboard: Strategy[];
  windows: { mandateId: string; role: string; priority: string; overseas: boolean; earliest: { name: string; set: string } | null; bestRegular: Opt | null; bestAccelerated: (Opt & { outlook: string; rivals: number }) | null; latestSafeSet: string | null; regularLeft: number; acceleratedLeft: number; reliableAcceleratedLeft: number; advice: string; waitRisk: "High" | "Medium" | "Low"; prematureRisk: "Higher" | "Lower"; currentSet: number }[];
  entry: { set: string; setNo: number; by: Record<string, { tier: TierId; label: string; name: string; roleId: string; lakh: number } | null> }[];
}
type Opt = { srNo: number; name: string; set: string; setNo: number; fit: number; p50: number };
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
const th = "sticky top-0 z-10 bg-white dark:bg-[#0b1220] px-2 py-2 text-left font-semibold whitespace-nowrap";
const box = "mt-2 max-h-[60vh] overflow-auto rounded-lg border border-slate-200 dark:border-white/10";
const OUTLOOK_CLS: Record<string, string> = { Scheduled: "text-emerald-600 dark:text-emerald-300", "Likely shortlisted": "text-sky-600 dark:text-sky-300", Possible: "text-amber-600 dark:text-amber-300", Unlikely: "text-rose-600 dark:text-rose-300" };
const RISK_CLS = { High: "text-rose-600 dark:text-rose-300 font-semibold", Medium: "text-amber-600 dark:text-amber-300", Low: "text-emerald-600 dark:text-emerald-300" } as const;
const h3 = "mt-5 text-sm font-bold text-slate-900 dark:text-white";

export default function StrategyPlaybook({ initialTeam = "DC" }: { initialTeam?: string }) {
  const [team, setTeam] = useState(TEAMS.includes(initialTeam as (typeof TEAMS)[number]) ? initialTeam : "DC");
  const [useLive, setUseLive] = useState(false);
  const official = useQuery({ queryKey: ["auction-playbook"], queryFn: fetchPlaybook, staleTime: 2 * 60_000 });
  const events = useMemo(() => (useLive ? liveEvents() : []), [useLive]);
  const scenario = useQuery({ queryKey: ["auction-playbook-live", events], queryFn: () => apiPost<Pb>("/api/auction-plan/playbook", { events }), enabled: useLive && events.length > 0, staleTime: 30_000 });
  const pb = useLive && events.length ? scenario.data : official.data;
  const err = official.error ?? scenario.error;

  if (err) return <ErrorBanner error={err} />;
  if (!pb) return <Loading label="Building recruitment strategies…" />;
  const t = pb.teams[team], base = official.data?.teams[team];
  const tierLabel = (id: TierId | null) => pb.tiers.find((x) => x.id === id)?.label ?? "—";
  const rivals = [...pb.rivals].sort((a, b) => b.flexibleLakh - a.flexibleLakh);

  return (
    <Card>
      <SectionTitle icon={<Layers className="w-4 h-4 text-amber-400" />} title="Strategy playbook" sub="Several feasible ways to spend the purse: where the premium money goes, which sets to attack, and rivals' real buying power" />
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Select label="Franchise" value={team} onChange={setTeam} options={TEAMS.map((x) => ({ value: x, label: x }))} />
        <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300"><input type="checkbox" checked={useLive} onChange={(e) => setUseLive(e.target.checked)} /> Replay my Live room entries ({liveEvents().length})</label>
        {scenario.isFetching && <span className="text-[11px] text-amber-500">re-planning…</span>}
      </div>
      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
        <TeamLogo team={team} size="inline w-4 h-4 mr-1 align-[-3px]" /><b className="text-slate-900 dark:text-white">{team}</b>: purse {cr(t.purseLakh)} · {t.slots} slots ({t.overseasSlots} overseas) · {t.roles.length} open roles · contingency {cr(t.contingencyLakh)}{t.fillerReserveLakh ? ` · ${cr(t.fillerReserveLakh)} kept for squad-fillers` : ""} · spend cap {cr(t.spendCapLakh)} · <b>{t.feasible}</b> distinct strategies kept ({t.explored.toLocaleString("en-IN")} branches explored)
        <span className="text-slate-500"> · {pb.events.official} official event{pb.events.official === 1 ? "" : "s"}{pb.events.scenario ? `, ${pb.events.scenario} of yours` : ""}</span>
      </p>

      {useLive && base && pb !== official.data && (
        <div className="mt-3 rounded-lg border border-amber-400/40 bg-amber-400/5 p-2.5 text-xs text-slate-700 dark:text-slate-200">
          <b>Live switchboard:</b> before your entries the best was <b>{base.best.slice().sort((a, b) => b.scores.overall - a.scores.overall)[0]?.archetype ?? "—"}</b>; now it is <b>{t.best.slice().sort((a, b) => b.scores.overall - a.scores.overall)[0]?.archetype ?? "no feasible strategy"}</b>. Strategies kept: {base.feasible} → {t.feasible}. Archetypes no longer possible: {base.best.filter((s) => !t.best.some((x) => x.archetype === s.archetype)).map((s) => s.archetype).join(", ") || "none"}.
        </div>
      )}

      <h3 className={h3}>Investment matrix <span className="font-normal text-xs text-slate-500">· best strategy of each kind, role by role</span></h3>
      <div className={box}>
        <table className="w-full min-w-[900px] text-xs tabular-nums">
          <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr><th className={th}>Role</th>{t.best.map((s) => <th key={s.archetype} className={th}>{s.archetype}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {t.roles.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="px-2 py-1.5"><b>{r.priority}</b> {r.role}<span className="text-[10px] text-slate-500"> · {r.overseas ? "OS" : "IND"}</span></td>
                {t.best.map((s) => { const p = s.picks.find((x) => x.roleId === r.id); return (
                  <td key={s.archetype} className="px-2 py-1.5 whitespace-nowrap">{p?.name ? <><span className={`rounded px-1 text-[10px] font-semibold ${TIER_CLS[p.tier!]}`}>{p.tier}</span> {p.name} <span className="text-slate-500">{cr(p.p50)}</span></> : <span className="text-slate-400">unfilled</span>}</td>
                ); })}
              </tr>
            ))}
            <tr className="font-semibold"><td className="px-2 py-1.5">Spend · left</td>{t.best.map((s) => <td key={s.archetype} className="px-2 py-1.5 whitespace-nowrap">{cr(s.spendLakh)} · {cr(s.leftLakh)}</td>)}</tr>
            <tr className="font-semibold"><td className="px-2 py-1.5">Overall (model)</td>{t.best.map((s) => <td key={s.archetype} className="px-2 py-1.5">{s.scores.overall}</td>)}</tr>
          </tbody>
        </table>
      </div>

      <h3 className={h3}>Options by spending tier <span className="font-normal text-xs text-slate-500">· best-quality credible candidate per tier (expected price)</span></h3>
      <div className={box}>
        <table className="w-full min-w-[900px] text-xs tabular-nums">
          <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr><th className={th}>Role</th>{pb.tiers.map((x) => <th key={x.id} className={th}>{x.id} {x.label} <span className="normal-case font-normal">{x.min ? `${cr(x.min)}+` : "< ₹1 Cr"}</span></th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {t.roles.map((r) => (
              <tr key={r.id}><td className="px-2 py-1.5"><b>{r.priority}</b> {r.id}</td>
                {pb.tiers.map((x) => { const o = r.byTier[x.id]?.[0]; return <td key={x.id} className="px-2 py-1.5 whitespace-nowrap">{o ? <>{o.name} <span className="text-slate-500">{cr(o.p50)} · q{o.quality}</span></> : <span className="text-slate-400">—</span>}</td>; })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className={h3}>Strategy leaderboard <span className="font-normal text-xs text-slate-500">· top 25 of {t.feasible}</span></h3>
      <div className={box}>
        <table className="w-full min-w-[780px] text-xs tabular-nums">
          <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr>{["#", "Kind", "Overall", "Quality", "Completion", "Headroom", "Availability", "Timing", "Youth", "Spend", "Premium buys"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {t.leaderboard.map((s, i) => (
              <tr key={i}><td className="px-2 py-1.5 text-slate-500">{i + 1}</td><td className="px-2 py-1.5 whitespace-nowrap">{s.archetype}</td><td className="px-2 py-1.5 font-bold">{s.scores.overall}</td>
                <td className="px-2 py-1.5">{s.scores.quality}</td><td className="px-2 py-1.5">{s.scores.completion}</td><td className="px-2 py-1.5">{s.scores.budget}</td><td className="px-2 py-1.5">{s.scores.availability}</td><td className="px-2 py-1.5">{s.scores.timing}</td><td className="px-2 py-1.5">{s.scores.future}</td>
                <td className="px-2 py-1.5 whitespace-nowrap">{cr(s.spendLakh)}</td>
                <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">{s.picks.filter((p) => p.p50 >= 300).map((p) => `${p.name} ${cr(p.p50)}`).join(", ") || "none"}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className={h3}>Recruitment entry window <span className="font-normal text-xs text-slate-500">· regular rounds run through set {pb.format.regularThroughSet} (player {pb.format.regularThroughPlayer}); later players return only if nominated</span></h3>
      <div className={box}>
        <table className="w-full min-w-[1100px] text-xs tabular-nums">
          <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Role", "Earliest chance", "Best in regular rounds", "Best in accelerated rounds", "Latest safe set", "Waiting risk", "Spending-early risk", "Advice"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {t.windows.map((w) => (
              <tr key={w.mandateId} className="align-top">
                <td className="px-2 py-1.5"><b>{w.priority}</b> {w.role}<span className="text-[10px] text-slate-500"> · {w.overseas ? "OS" : "IND"}</span></td>
                <td className="px-2 py-1.5 whitespace-nowrap">{w.earliest ? `${w.earliest.name} (${w.earliest.set})` : "—"}</td>
                <td className="px-2 py-1.5 whitespace-nowrap">{w.bestRegular ? <>{w.bestRegular.name} <span className="text-slate-500">{w.bestRegular.set} · fit {w.bestRegular.fit} · {cr(w.bestRegular.p50)}</span></> : "—"}<div className="text-[10px] text-slate-500">{w.regularLeft} credible left</div></td>
                <td className="px-2 py-1.5 whitespace-nowrap">{w.bestAccelerated ? <>{w.bestAccelerated.name} <span className="text-slate-500">{w.bestAccelerated.set} · fit {w.bestAccelerated.fit}</span> <span className={OUTLOOK_CLS[w.bestAccelerated.outlook]}>{w.bestAccelerated.outlook}</span></> : "—"}<div className="text-[10px] text-slate-500">{w.acceleratedLeft} credible, {w.reliableAcceleratedLeft} likely to be called</div></td>
                <td className="px-2 py-1.5">{w.latestSafeSet ?? "—"}</td>
                <td className={`px-2 py-1.5 ${RISK_CLS[w.waitRisk]}`}>{w.waitRisk}</td>
                <td className="px-2 py-1.5">{w.prematureRisk}</td>
                <td className="px-2 py-1.5 whitespace-nowrap font-semibold">{w.advice}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className={h3}>Auction entry matrix <span className="font-normal text-xs text-slate-500">· where each strategy spends, set by set</span></h3>
      <div className={box}>
        <table className="w-full min-w-[780px] text-xs">
          <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr><th className={th}>Set</th>{t.best.map((s) => <th key={s.archetype} className={th}>{s.archetype}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {t.entry.map((r) => (
              <tr key={r.set}><td className="px-2 py-1.5 font-semibold">{r.set}</td>
                {t.best.map((s) => { const e = r.by[s.archetype]; return <td key={s.archetype} className="px-2 py-1.5 whitespace-nowrap">{e ? <><span className={`rounded px-1 text-[10px] font-semibold ${TIER_CLS[e.tier]}`}>{tierLabel(e.tier)}</span> <span className="text-slate-600 dark:text-slate-300">{e.name}</span></> : <span className="text-slate-400">skip</span>}</td>; })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className={h3}>Rival buying power <span className="font-normal text-xs text-slate-500">· purse minus what each team's other open roles are budgeted to need</span></h3>
      <div className={box}>
        <table className="w-full min-w-[700px] text-xs tabular-nums">
          <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Team", "Purse", "Protected", "Flexible", "Slots", "Batting", "Pace", "Spin", "All-rounder"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {rivals.map((r) => (
              <tr key={r.team} className={r.team === team ? "bg-amber-400/10" : ""}>
                <td className="px-2 py-1.5 font-semibold whitespace-nowrap"><TeamLogo team={r.team} size="inline w-4 h-4 mr-1 align-[-3px]" />{r.team}</td>
                <td className="px-2 py-1.5">{cr(r.purseLakh)}</td><td className="px-2 py-1.5">{cr(r.protectedLakh)}</td><td className="px-2 py-1.5 font-bold">{cr(r.flexibleLakh)}</td><td className="px-2 py-1.5">{r.slots} ({r.overseasSlots} OS)</td>
                {["Batting", "Pace", "Spin", "All-rounder"].map((f) => <td key={f} className="px-2 py-1.5">{r.demand[f] ?? <span className="text-slate-400">—</span>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="mt-4 text-[11px] text-slate-600 dark:text-slate-300">
        <summary className="cursor-pointer font-semibold">How the playbook works</summary>
        <ul className="mt-2 list-disc pl-4 space-y-0.5">
          {pb.notes.map((n) => <li key={n}>{n}</li>)}
          <li>Overall = {Object.entries(pb.weights).map(([k, v]) => `${Math.round(v * 100)}% ${k}`).join(", ")}. Headroom rewards keeping up to 25% of the purse free; unspent money beyond that earns nothing.</li>
          <li>{pb.format.note} Outlook labels (Scheduled, Likely shortlisted = 2+ franchises with a genuine open need, Possible, Unlikely) are rules on current demand, not probabilities. Sources: {pb.format.sources.join(", ")}.</li>
          <li>Tiers by expected price: {pb.tiers.map((x) => `${x.id} ${x.label} ${x.min ? cr(x.min) + "+" : "under ₹1 Cr"}`).join(" · ")}. Capped status and tier are independent.</li>
        </ul>
      </details>
    </Card>
  );
}
