// Live War Room: pick the nominated player and the current bid, get a call for all ten franchises, then record the
// result. Entered events are a private scenario kept in this browser; official results come from the server.
import { Fragment, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Radio, RotateCcw, Trash2 } from "lucide-react";
import { Card, ErrorBanner, Loading, SectionTitle, Select } from "@/components/decision/module-shell";
import { useFranchiseRanks } from "@/lib/franchise-rank";
import { TeamLogo } from "@/components/team-logo";
import { cr, type NexusPlayer } from "@/lib/auction-nexus";
import { apiPost } from "@/lib/discovery-api";
import { writeScenario } from "@/lib/scenario-events";

const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"] as const;
type Call = "Attack" | "Selective bid" | "Wait" | "Pivot" | "Opportunistic" | "Skip";
type Ev = { type: "sold"; srNo: number; team: string; priceLakh: number } | { type: "unsold"; srNo: number };
interface WithdrawalSummary {
  intrinsicTacticalValueLakh: number;
  portfolioAdjustedValueLakh: number;
  strategicContinuationValueLakh: number;
  maxFeasibleBidLakh: number;
  recommendedWithdrawalThresholdLakh: number;
  recommendedAction: string;
  expectedSavingsLakh: number;
  fulfillLaterConfidence: string;
  missAllAlternativesRisk: string;
  revisedRecruitmentRoute: string;
  expectedRivalConsequences: string;
  explanation: string;
  lookAheadBranches: { id: string; label: string; expectedSquadQualityScore: number; remainingPurseAfterLakh: number; keyOutcome: string }[];
}
interface TeamCall { team: string; call: Call; maxBidLakh: number | null; reason: string; mandate: { id: string; role: string; priority: string; fit: number; plan: string | null } | null; alternatives: { srNo: number; name: string; set: string; fit: number; p50: number; outlook: string }[]; ifWin: string; ifLose: string; competitors: string[]; state: { purse: number; slots: number; overseasSlots: number; openMandates: number }; withdrawal?: WithdrawalSummary }
interface LiveResult { player: { srNo: number; name: string; set: string; country: string; overseas: boolean; reserveLakh: number; status: string; price: { p10: number; p50: number; p90: number }; ability: number | null; form: number | null }; bidLakh: number; calls: TeamCall[]; events: { official: number; scenario: number }; baseline: { builtAt: string; stale: boolean }; notes: string[] }

const KEY = "cricfield-war-room-events";
const CALL_CLS: Record<Call, string> = {
  Attack: "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/40",
  "Selective bid": "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/40",
  Opportunistic: "bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/40",
  Wait: "bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/40",
  Pivot: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/40",
  Skip: "bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-400/30",
};
const ORDER: Record<Call, number> = { Attack: 0, "Selective bid": 1, Opportunistic: 2, Pivot: 3, Wait: 4, Skip: 5 };
const th = "sticky top-0 z-10 bg-white dark:bg-[#0b1220] px-2 py-2 text-left font-semibold whitespace-nowrap";

function loadEvents(): Ev[] { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } }

export default function LiveWarRoom({ players, team = "MI" }: { players: NexusPlayer[]; team?: string }) {
  const ranks = useFranchiseRanks();
  const [events, setEvents] = useState<Ev[]>(loadEvents);
  useEffect(() => { writeScenario(events); }, [events]);
  const done = useMemo(() => new Set(events.map((e) => e.srNo)), [events]);
  const order = useMemo(() => [...players].sort((a, b) => a.setNo - b.setNo || a.id - b.id), [players]);
  const [srNo, setSrNo] = useState<number>(() => order.find((p) => !done.has(p.id))?.id ?? order[0]?.id);
  const [bidText, setBidText] = useState("");
  const [winner, setWinner] = useState<string>("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const bid = bidText ? Math.round(Number(bidText)) : null;

  const q = useQuery({
    queryKey: ["war-room-live", events, srNo, bid],
    queryFn: () => apiPost<LiveResult>("/api/auction-plan/live-call", { events, srNo, bidLakh: bid && bid > 0 ? bid : null }),
    enabled: srNo != null, staleTime: 30_000, retry: 1, placeholderData: (prev) => prev,
  });
  const r = q.data;
  const calls = useMemo(() => [...(r?.calls ?? [])].sort((a, b) => ORDER[a.call] - ORDER[b.call] || (b.maxBidLakh ?? 0) - (a.maxBidLakh ?? 0)), [r]);
  const next = () => { const i = order.findIndex((p) => p.id === srNo); const n = order.slice(i + 1).find((p) => !done.has(p.id)); if (n) { setSrNo(n.id); setBidText(""); setWinner(""); setExpanded(null); } };
  const record = (e: Ev) => { setEvents((xs) => [...xs, e]); next(); };
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  return (
    <Card>
      <SectionTitle icon={<Radio className="w-4 h-4 text-rose-400" />} title="Live war room" sub="Nominated player, current bid, and what each franchise should do now" />
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Select label="Nominated player" value={srNo} onChange={(v) => { setSrNo(Number(v)); setExpanded(null); }} className="min-w-[260px]"
          options={order.map((p) => ({ value: p.id, label: `${p.set} · ${p.name}${done.has(p.id) ? " (entered)" : ""}` }))} />
        <label className="text-xs text-slate-500 dark:text-slate-300">Current bid (₹ lakh)
          <input inputMode="numeric" value={bidText} onChange={(e) => setBidText(e.target.value.replace(/\D/g, ""))} placeholder={r ? String(r.player.reserveLakh) : "reserve"}
            className="mt-1 block w-28 rounded-md border border-slate-300 dark:border-white/15 bg-transparent px-2 py-1.5 text-sm tabular-nums" /></label>
        <button onClick={next} className="rounded-md border border-slate-300 dark:border-white/15 px-2.5 py-1.5 text-xs hover:border-amber-400">Next player →</button>
        <span className="text-[11px] text-slate-500">{r ? `${r.events.official} official event${r.events.official === 1 ? "" : "s"} · ${r.events.scenario} entered by you` : ""}</span>
      </div>

      {q.isError && <div className="mt-3"><ErrorBanner error={q.error} /></div>}
      {!r && q.isLoading && <Loading label="Working out calls for all ten franchises…" />}
      {r && (
        <>
          <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
            <b className="text-slate-900 dark:text-white">{r.player.name}</b> ({r.player.set}, {r.player.overseas ? r.player.country : "Indian"}) · reserve {cr(r.player.reserveLakh)} · bid now <b>{cr(r.bidLakh)}</b> · expected {cr(r.player.price.p50)} ({cr(r.player.price.p10)}–{cr(r.player.price.p90)}, model estimate) · ability {r.player.ability ?? "—"} · form {r.player.form ?? "—"}
            {q.isFetching && <span className="ml-2 text-amber-500">updating…</span>}
          </p>
          <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
            <table className="w-full min-w-[900px] text-xs tabular-nums">
              <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">
                <tr><th className={th}>Team</th><th className={th}>Call</th><th className={th}>Max bid</th><th className={th} title="His place in that team's 1–282 order, whether or not it will bid">Rank on their table</th><th className={th}>Role it fills</th><th className={th}>Why</th><th className={th}>Purse · slots</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {calls.map((c) => {
                  const open = expanded === c.team;
                  return (
                    <Fragment key={c.team}>
                      <tr className="cursor-pointer align-top hover:bg-amber-400/5" onClick={() => setExpanded(open ? null : c.team)} aria-expanded={open}>
                        <td className="px-2 py-1.5 whitespace-nowrap"><span className="inline-flex items-center gap-1.5 font-semibold">{open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}<TeamLogo team={c.team} size="w-4 h-4" />{c.team}</span></td>
                        <td className="px-2 py-1.5"><span className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-semibold ${CALL_CLS[c.call]}`}>{c.call}</span></td>
                        <td className="px-2 py-1.5 font-bold whitespace-nowrap">{c.maxBidLakh != null ? cr(c.maxBidLakh) : "—"}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap">{(() => { const x = ranks?.get(c.team)?.get(r.player.srNo); return x ? <span title={x.note}><b>#{x.rank}</b> <span className="text-slate-500">of {x.of}</span></span> : "…"; })()}</td>
                        <td className="px-2 py-1.5">{c.mandate ? <><b>{c.mandate.priority}</b> {c.mandate.role} <span className="text-slate-500">· fit {c.mandate.fit}{c.mandate.plan ? ` · Plan ${c.mandate.plan}` : ""}</span></> : <span className="text-slate-400">—</span>}</td>
                        <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">{c.mandate ? c.reason : (ranks?.get(c.team)?.get(r.player.srNo)?.note ?? c.reason)}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap text-slate-500">{cr(c.state.purse)} · {c.state.slots} ({c.state.overseasSlots} OS)</td>
                      </tr>
                      {open && (
                        <tr><td colSpan={7} className="bg-slate-50 dark:bg-white/[0.03] px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                          <p><b className="text-slate-900 dark:text-white">If they win him:</b> {c.ifWin}</p>
                          <p><b className="text-slate-900 dark:text-white">If they lose him:</b> {c.ifLose}</p>
                          {c.competitors.length > 0 && <p><b>Bidding against:</b> {c.competitors.join(", ")}</p>}
                          {c.withdrawal && (
                            <div className="mt-2 rounded border border-amber-500/25 bg-amber-500/5 p-2 space-y-1">
                              <p><b>Withdrawal Intelligence:</b> {c.withdrawal.recommendedAction} · Walk-away {cr(c.withdrawal.recommendedWithdrawalThresholdLakh)} · Intrinsic {cr(c.withdrawal.intrinsicTacticalValueLakh)} · Portfolio {cr(c.withdrawal.portfolioAdjustedValueLakh)} · Continuation {cr(c.withdrawal.strategicContinuationValueLakh)}</p>
                              <p>{c.withdrawal.explanation}</p>
                              <p><b>Rival impact:</b> {c.withdrawal.expectedRivalConsequences} · <b>Route:</b> {c.withdrawal.revisedRecruitmentRoute}</p>
                            </div>
                          )}
                          {c.alternatives.length > 0 && <p><b>Options left later:</b> {c.alternatives.map((a) => `${a.name} (${a.set}, fit ${a.fit}, ~${cr(a.p50)}, ${a.outlook.toLowerCase()})`).join(" · ")}</p>}
                          <p className="text-slate-500">{c.state.openMandates} open role{c.state.openMandates === 1 ? "" : "s"} left</p>
                        </td></tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-slate-300 dark:border-white/15 p-2.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Record result <span className="font-normal text-slate-500">(your scenario, saved in this browser, never official)</span></span>
            <Select label="Sold to" value={winner} onChange={setWinner} options={[{ value: "", label: "Team…" }, ...TEAMS.map((t) => ({ value: t, label: t }))]} />
            <button disabled={!winner} onClick={() => record({ type: "sold", srNo: r.player.srNo, team: winner, priceLakh: r.bidLakh })}
              className="rounded-md bg-amber-500 px-2.5 py-1.5 text-xs font-semibold text-black disabled:opacity-40">Sold at {cr(r.bidLakh)}</button>
            <button onClick={() => record({ type: "unsold", srNo: r.player.srNo })} className="rounded-md border border-slate-300 dark:border-white/15 px-2.5 py-1.5 text-xs">Unsold</button>
            <button disabled={!events.length} onClick={() => setEvents((xs) => xs.slice(0, -1))} className="ml-auto inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-white/15 px-2 py-1.5 text-xs disabled:opacity-40"><RotateCcw className="w-3 h-3" />Undo</button>
            <button disabled={!events.length} onClick={() => { if (confirm("Clear all events you entered?")) setEvents([]); }} className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-white/15 px-2 py-1.5 text-xs disabled:opacity-40"><Trash2 className="w-3 h-3" />Clear</button>
          </div>
          {events.length > 0 && (
            <ol className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              {events.map((e, i) => <li key={i} className="rounded border border-slate-200 dark:border-white/10 px-1.5 py-0.5">{i + 1}. {byId.get(e.srNo)?.name ?? `#${e.srNo}`}: {e.type === "sold" ? `${e.team} ${cr(e.priceLakh)}` : "unsold"}</li>)}
            </ol>
          )}
          <ul className="mt-3 list-disc pl-4 text-[11px] text-slate-500 space-y-0.5">
            {r.notes.map((n) => <li key={n}>{n}</li>)}
            {r.baseline.stale && <li>Role budgets were set before the latest official results; purse and slot limits are still live.</li>}
          </ul>
        </>
      )}
    </Card>
  );
}
