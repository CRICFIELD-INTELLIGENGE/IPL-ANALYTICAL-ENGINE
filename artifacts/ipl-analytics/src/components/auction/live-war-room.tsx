// Live War Room: pick the nominated player and the current bid, get a call for all ten franchises, then record the
// result. Entered events are a private scenario kept in this browser; official results come from the server.
import { useLiveFeed } from "@/lib/live-auction-sync";
import { AcceleratedViews, PlayerAssessments, SetOpportunities } from "./set-opportunities";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Bot, ChevronDown, ChevronRight, Filter, Radio, RotateCcw, Send, Trash2 } from "lucide-react";
import { Card, ErrorBanner, Loading, SectionTitle, Select } from "@/components/decision/module-shell";
import { useFranchiseRanks } from "@/lib/franchise-rank";
import { TeamLogo } from "@/components/team-logo";
import { PlayerAvatar } from "@/components/player-avatar";
import { cr, type NexusPlayer } from "@/lib/auction-nexus";
import { apiPost } from "@/lib/discovery-api";
import { writeScenario } from "@/lib/scenario-events";
import type { MockEv } from "@/lib/mock-auction";
import { queryTacticalMatch, TACTICAL_TAG_GROUPS, type TacticalTag } from "@/lib/tactical-matcher";
import MockAuctionPanel from "./mock-auction-panel";

const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"] as const;
type Call = "Attack" | "Selective bid" | "Wait" | "Pivot" | "Opportunistic" | "Skip";
type Ev = MockEv;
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

type LiveMode = "mock" | "advisor" | "live";
interface AdvisorResponse {
  simulated: boolean;
  team: string;
  action: string;
  answer: string;
  facts: { label: string; value: string }[];
  alternatives: { srNo: number; name: string; setCode: string; maxBidLakh: number }[];
}

/** Confirmed unsold players and players added during the auction, straight from the live ledger. */
function LedgerUnsold() {
  const { data } = useLiveFeed(true);
  const unsold = data?.unsold ?? [], late = (data?.lateAdded ?? []).filter((p) => p.team);
  return (
    <div className="mb-3 rounded-lg border border-slate-200 dark:border-white/10 p-3 text-xs">
      <div className="font-semibold text-slate-900 dark:text-white">Unsold so far ({unsold.length})</div>
      <p className="mt-1 text-slate-600 dark:text-slate-300">{unsold.length ? unsold.map((p) => p.name).join(" · ") : "No unsold players yet."}</p>
      {late.length > 0 && <p className="mt-1 text-slate-600 dark:text-slate-300"><span className="font-semibold">Added during the auction:</span> {late.map((p) => `${p.name} → ${p.team} ${cr(p.priceLakh!)}`).join(" · ")}</p>}
    </div>
  );
}

export default function LiveWarRoom({ players, team = "MI" }: { players: NexusPlayer[]; team?: string }) {
  const ranks = useFranchiseRanks();
  const [mode, setMode] = useState<LiveMode>("mock");
  const [events, setEvents] = useState<Ev[]>(loadEvents);
  useEffect(() => { writeScenario(events); }, [events]);
  const done = useMemo(() => new Set(events.flatMap((e) => ("srNo" in e ? [e.srNo] : []))), [events]);
  const order = useMemo(() => [...players].sort((a, b) => a.setNo - b.setNo || a.id - b.id), [players]);
  const [srNo, setSrNo] = useState<number>(() => order.find((p) => !done.has(p.id))?.id ?? order[0]?.id);
  const [bidText, setBidText] = useState("");
  const [winner, setWinner] = useState<string>("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [question, setQuestion] = useState("Should we bid or withdraw at this price?");
  const [showTacticalFinder, setShowTacticalFinder] = useState(false);
  const [finderTags, setFinderTags] = useState<TacticalTag[]>(["middle_order"]);
  const [finderNat, setFinderNat] = useState<"ALL" | "IND" | "OS">("ALL");
  const [finderMaxCr, setFinderMaxCr] = useState<string>("");
  const [finderOpenOnly, setFinderOpenOnly] = useState(true);
  const bid = bidText ? Math.round(Number(bidText)) : null;
  const srRef = useRef(srNo);
  srRef.current = srNo;
  /** Every bid-level field belongs to one player: cleared on player, mode or session change and after each result. */
  const resetBidding = () => { setBidText(""); setWinner(""); setExpanded(null); };
  const choose = (id: number) => { setSrNo(id); resetBidding(); };

  const activeEvents = mode === "live" ? [] : events;
  const q = useQuery({
    queryKey: ["war-room-live", mode, activeEvents, srNo, bid],
    queryFn: () => apiPost<LiveResult>("/api/auction-plan/live-call", { events: activeEvents, srNo, bidLakh: bid && bid > 0 ? bid : null }),
    enabled: srNo != null,
    staleTime: mode === "live" ? 8_000 : 30_000,
    refetchInterval: mode === "live" ? 10_000 : false,
    retry: 1,
    placeholderData: (prev) => prev,
  });
  const tacticalMatchQ = useQuery({
    queryKey: ["war-room-tactical-match", mode, activeEvents, team, finderTags, finderNat, finderMaxCr, finderOpenOnly],
    queryFn: () =>
      queryTacticalMatch({
        mode: mode === "live" ? "official" : "scenario",
        events: activeEvents as any,
        team,
        tags: finderTags,
        matchMode: "all",
        nationality: finderNat,
        maxExpectedLakh: finderMaxCr ? Math.round(Number(finderMaxCr) * 100) : undefined,
        openMandatesOnly: finderOpenOnly,
        availability: "available",
        limit: 12,
      }),
    enabled: showTacticalFinder,
    staleTime: 15_000,
  });
  const advisorMut = useMutation({
    mutationFn: (qText: string) =>
      apiPost<AdvisorResponse>("/api/auction-plan/live/advisor", {
        team,
        srNo,
        currentBidLakh: bid && bid > 0 ? bid : undefined,
        question: qText,
        events: activeEvents,
      }),
  });
  const r = q.data;
  const calls = useMemo(() => [...(r?.calls ?? [])].sort((a, b) => ORDER[a.call] - ORDER[b.call] || (b.maxBidLakh ?? 0) - (a.maxBidLakh ?? 0)), [r]);
  const next = () => { const i = order.findIndex((p) => p.id === srNo); const n = order.slice(i + 1).find((p) => !done.has(p.id)); if (n) choose(n.id); else resetBidding(); };
  const record = (e: Ev) => { setEvents((xs) => [...xs, e]); next(); };
  // The displayed calls may be the previous request (placeholderData) while a new one loads: never record from them.
  const synced = !!r && r.player.srNo === srNo && r.bidLakh === Math.max(bid && bid > 0 ? bid : 0, r.player.reserveLakh) && !q.isFetching;
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  return (
    <Card>
      <LedgerUnsold />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTitle icon={<Radio className="w-4 h-4 text-rose-400" />} title="Live war room" sub="Nominated player, current bid, and what each franchise should do now" />
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/10 p-0.5 bg-slate-50 dark:bg-white/[0.03] text-[11px]">
          {([
            { id: "advisor", label: "Mode A · AI Advisor" },
            { id: "mock", label: "Mode B · Interactive Mock" },
            { id: "live", label: "Mode C · Real Live" },
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => { setMode(m.id); resetBidding(); }}
              className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${mode === m.id ? "bg-amber-400 text-black" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-2.5 sm:gap-3">
        <Select label="Nominated player" value={srNo} onChange={(v) => choose(Number(v))} className="w-full sm:w-auto sm:min-w-[260px]"
          options={order.map((p) => ({ value: p.id, label: `${p.set} · ${p.name}${done.has(p.id) ? " (entered)" : ""}` }))} />
        <div className="flex items-end gap-2">
          <label className="text-xs text-slate-500 dark:text-slate-300">Current bid (₹ lakh)
            <input inputMode="numeric" value={bidText} onChange={(e) => setBidText(e.target.value.replace(/\D/g, ""))} placeholder={r ? String(r.player.reserveLakh) : "reserve"}
              className="mt-1 block w-28 min-h-[40px] rounded-md border border-slate-300 dark:border-white/15 bg-transparent px-2 py-1.5 text-sm tabular-nums" /></label>
          <button onClick={next} className="min-h-[40px] rounded-md border border-slate-300 dark:border-white/15 px-3 py-1.5 text-xs font-semibold hover:border-amber-400">Next player →</button>
        </div>
        <span className="text-[11px] text-slate-500">{r ? `${r.events.official} official event${r.events.official === 1 ? "" : "s"} · ${r.events.scenario} entered by you` : ""}</span>
      </div>

      {q.isError && <div className="mt-3"><ErrorBanner error={q.error} /></div>}
      {!r && q.isLoading && <Loading label="Working out calls for all ten franchises…" />}
      {r && (
        <>
          {/* Current Player + Selected Franchise Decision Hero Card (Mobile & Desktop) */}
          {(() => {
            const myCall = calls.find((c) => c.team === team);
            const np = byId.get(r.player.srNo);
            return (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3 flex items-start gap-3">
                  <PlayerAvatar pool="auction-2027" name={r.player.name} auctionLot={r.player.srNo} className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-200 dark:bg-white/10" imgClassName="w-full h-full object-cover object-top" disableHover />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">{r.player.name}</span>
                      <span className="rounded border border-slate-200 dark:border-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">{r.player.status}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {r.player.set} · {r.player.overseas ? `${r.player.country} (OS)` : "India"}{np ? ` · ${np.role}` : ""}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] tabular-nums">
                      <span>Base: <b>{cr(r.player.reserveLakh)}</b></span>
                      <span>Bid: <b className="text-emerald-500">{cr(r.bidLakh)}</b></span>
                      <span>Est: <b>{cr(r.player.price.p10)}–{cr(r.player.price.p90)}</b></span>
                    </div>
                    {q.isFetching && <div className="text-[10px] text-amber-500">updating…</div>}
                  </div>
                </div>

                {myCall && (
                  <div className="rounded-xl border border-amber-400/35 bg-amber-400/[0.04] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <TeamLogo team={myCall.team} size="w-5 h-5 shrink-0" />
                        <span className="text-xs font-bold text-slate-900 dark:text-white">{myCall.team} Decision</span>
                      </div>
                      <span className={`rounded border px-2 py-0.5 text-[11px] font-bold ${CALL_CLS[myCall.call]}`}>
                        {myCall.withdrawal ? myCall.withdrawal.recommendedAction : myCall.call}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                      <span>Max bid: <b className="text-slate-900 dark:text-white">{myCall.maxBidLakh != null ? cr(myCall.maxBidLakh) : "—"}</b></span>
                      <span>Purse: <b>{cr(myCall.state.purse)}</b></span>
                      <span>Slots: <b>{myCall.state.slots} ({myCall.state.overseasSlots} OS)</b></span>
                    </div>
                    {myCall.mandate && (
                      <div className="text-[11px] text-slate-700 dark:text-slate-200">
                        <b>{myCall.mandate.priority}</b> {myCall.mandate.role} (fit {myCall.mandate.fit})
                      </div>
                    )}
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{myCall.reason}</p>
                    {myCall.alternatives.length > 0 && (
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        Later alternatives: {myCall.alternatives.slice(0, 3).map((a) => `${a.name} (${a.set}, ~${cr(a.p50)})`).join(" · ")}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Mobile expandable 10-franchise call cards (< 768px) */}
          <div className="mt-3 space-y-1.5 md:hidden">
            {calls.map((c) => {
              const open = expanded === c.team;
              const x = ranks?.get(c.team)?.get(r.player.srNo);
              return (
                <div key={c.team} className="rounded-lg border border-slate-200 dark:border-white/10 bg-white/60 dark:bg-white/[0.02]">
                  <button
                    type="button"
                    onClick={() => setExpanded(open ? null : c.team)}
                    aria-expanded={open}
                    className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-left text-xs"
                  >
                    <span className="inline-flex items-center gap-2 font-bold min-w-0">
                      {open ? <ChevronDown className="w-3.5 h-3.5 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
                      <TeamLogo team={c.team} size="w-4 h-4 shrink-0" />
                      <span>{c.team}</span>
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${CALL_CLS[c.call]}`}>{c.call}</span>
                    </span>
                    <span className="tabular-nums font-bold shrink-0">
                      {c.maxBidLakh != null ? cr(c.maxBidLakh) : "—"}
                    </span>
                  </button>
                  {open && (
                    <div className="px-3 pb-2.5 pt-1 border-t border-slate-100 dark:border-white/5 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                      <div><b>Purse · Slots:</b> {cr(c.state.purse)} · {c.state.slots} ({c.state.overseasSlots} OS){x ? ` · Rank #${x.rank} of ${x.of}` : ""}</div>
                      {c.mandate && <div><b>Role:</b> {c.mandate.priority} {c.mandate.role} (fit {c.mandate.fit})</div>}
                      <div>{c.reason}</div>
                      <div><b>If won:</b> {c.ifWin}</div>
                      <div><b>If lost:</b> {c.ifLose}</div>
                      {c.alternatives.length > 0 && <div><b>Later:</b> {c.alternatives.map((a) => `${a.name} (${a.set}, ~${cr(a.p50)})`).join(" · ")}</div>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-2 hidden md:block overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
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

          {mode === "advisor" && (
            <div className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-500">
                  <Bot className="w-4 h-4" /> {team} State-Grounded Auction Advisor
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Should we bid or withdraw at this price?",
                    "Who are our main rivals?",
                    "What is Plan B if missed?",
                    "Which six players should we nominate?",
                  ].map((presetQ) => (
                    <button
                      key={presetQ}
                      type="button"
                      onClick={() => { setQuestion(presetQ); advisorMut.mutate(presetQ); }}
                      className="rounded border border-slate-300 dark:border-white/15 px-2 py-0.5 text-[10px] hover:border-amber-400 text-slate-600 dark:text-slate-300"
                    >
                      {presetQ}
                    </button>
                  ))}
                </div>
              </div>
              <form
                onSubmit={(e) => { e.preventDefault(); if (question.trim()) advisorMut.mutate(question.trim()); }}
                className="flex gap-2"
              >
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={`Ask ${team} advisor about ${r.player.name} or open mandates…`}
                  className="flex-1 rounded-md border border-slate-300 dark:border-white/15 bg-white/70 dark:bg-[#0b1220] px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={advisorMut.isPending || !question.trim()}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-40"
                >
                  <Send className="w-3 h-3" /> {advisorMut.isPending ? "Analysing…" : "Ask"}
                </button>
              </form>
              {advisorMut.isError && <ErrorBanner error={advisorMut.error} />}
              {advisorMut.data && (
                <div className="rounded-md border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0d1422] p-2.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-500">{advisorMut.data.action}</span>
                    <span className="text-[10px] text-slate-500">{advisorMut.data.simulated ? "Scenario state" : "Official state"}</span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{advisorMut.data.answer}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {advisorMut.data.facts.map((f) => (
                      <span key={f.label} className="rounded border border-slate-200 dark:border-white/10 px-2 py-0.5 text-[10px] text-slate-600 dark:text-slate-300">
                        <b className="text-slate-900 dark:text-white">{f.label}:</b> {f.value}
                      </span>
                    ))}
                  </div>
                  {advisorMut.data.alternatives?.length > 0 && (
                    <div className="pt-1.5 border-t border-slate-200 dark:border-white/10">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Top Next Alternatives: </span>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {advisorMut.data.alternatives.map((alt) => (
                          <button
                            key={alt.srNo}
                            type="button"
                            onClick={() => choose(alt.srNo)}
                            className="rounded border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-400/20"
                          >
                            {alt.name} ({alt.setCode}) · max {cr(alt.maxBidLakh)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Selected-Franchise Interactive Tactical Alternative Finder */}
          <div className="mt-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowTacticalFinder((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:text-amber-500"
              >
                <Filter className="w-3.5 h-3.5 text-amber-400" />
                {team} Tactical Alternative Finder
                {showTacticalFinder ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
              <span className="text-[11px] text-slate-500">Live-filtered from shared tactical matching engine</span>
            </div>
            {showTacticalFinder && (
              <div className="mt-3 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <select
                    value={finderNat}
                    onChange={(e) => setFinderNat(e.target.value as "ALL" | "IND" | "OS")}
                    className="rounded border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0b1220] px-2 py-1"
                  >
                    <option value="ALL">All nationalities</option>
                    <option value="IND">Indian only</option>
                    <option value="OS">Overseas only</option>
                  </select>
                  <label className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                    Max est. (Cr):
                    <input
                      type="number"
                      min="0.3"
                      step="0.5"
                      value={finderMaxCr}
                      onChange={(e) => setFinderMaxCr(e.target.value)}
                      placeholder="Any"
                      className="w-16 rounded border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0b1220] px-1.5 py-0.5 tabular-nums"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-600 dark:text-slate-300">
                    <input type="checkbox" checked={finderOpenOnly} onChange={(e) => setFinderOpenOnly(e.target.checked)} />
                    Open mandates only
                  </label>
                </div>
                <div className="flex flex-wrap gap-1">
                  {TACTICAL_TAG_GROUPS.flatMap((g) => g.tags).slice(0, 18).map((tg) => {
                    const active = finderTags.includes(tg.id);
                    return (
                      <button
                        key={tg.id}
                        type="button"
                        onClick={() => setFinderTags((prev) => (active ? prev.filter((x) => x !== tg.id) : [...prev, tg.id]))}
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${active ? "border-amber-400 bg-amber-400/20 text-amber-700 dark:text-amber-300" : "border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-400 hover:border-amber-400/50"}`}
                      >
                        {tg.label}
                      </button>
                    );
                  })}
                </div>
                {tacticalMatchQ.isLoading && <p className="text-[11px] text-slate-500">Matching candidates…</p>}
                {tacticalMatchQ.data && (
                  <div className="overflow-x-auto rounded border border-slate-200 dark:border-white/10">
                    <table className="w-full text-[11px] tabular-nums">
                      <thead className="bg-slate-100/80 dark:bg-white/[0.04] text-left text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="px-2 py-1.5">Filtered</th>
                          <th className="px-2 py-1.5">Tactical Rank</th>
                          <th className="px-2 py-1.5">Player</th>
                          <th className="px-2 py-1.5">Set</th>
                          <th className="px-2 py-1.5">Est. Hammer</th>
                          <th className="px-2 py-1.5">Max Bid</th>
                          <th className="px-2 py-1.5">Rivals</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                        {tacticalMatchQ.data.results.length === 0 ? (
                          <tr><td colSpan={7} className="px-2 py-3 text-center text-slate-500">No available candidates match all selected constraints for {team}.</td></tr>
                        ) : (
                          tacticalMatchQ.data.results.map((m) => (
                            <tr key={m.srNo} className="hover:bg-amber-400/5 cursor-pointer" onClick={() => choose(m.srNo)}>
                              <td className="px-2 py-1.5 font-bold">#{m.filteredRank}</td>
                              <td className="px-2 py-1.5 text-slate-500">{m.approvedTacticalRank != null ? `#${m.approvedTacticalRank}` : "—"}</td>
                              <td className="px-2 py-1.5 font-semibold text-slate-900 dark:text-white">{m.name} <span className="text-[10px] font-normal text-slate-500">({m.overseas ? m.country : "IND"})</span></td>
                              <td className="px-2 py-1.5">{m.setCode}</td>
                              <td className="px-2 py-1.5">{cr(m.expectedMarketLakh)} <span className="text-[10px] text-slate-500">({cr(m.expectedRangeLakh[0])}–{cr(m.expectedRangeLakh[1])})</span></td>
                              <td className="px-2 py-1.5 font-medium">{m.maxFeasibleBidLakh != null ? cr(m.maxFeasibleBidLakh) : "—"}</td>
                              <td className="px-2 py-1.5 text-slate-500">{m.competingTeams.slice(0, 3).map((r2) => r2.team).join(", ") || "Low"}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-slate-300 dark:border-white/15 p-2.5">
            {mode === "live" ? (
              <span className="text-xs text-slate-500">
                <b className="text-emerald-500">Real Live Mode:</b> Displaying official confirmed auction state ({r.events.official} official event{r.events.official === 1 ? "" : "s"}). Local mock scenario events are isolated and excluded here.
              </span>
            ) : (
              <>
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {mode === "mock" ? "Session history" : "Manual simulation · record result"}{" "}
                  <span className="font-normal text-slate-500">(isolated session, never modifies official state)</span>
                </span>
                {mode === "advisor" && <>
                <Select label="Sold to" value={winner} onChange={setWinner} options={[{ value: "", label: "Team…" }, ...TEAMS.map((t) => ({ value: t, label: t }))]} />
                <button disabled={!winner || !synced} title={synced ? undefined : "Waiting for this player's figures"} onClick={() => record({ type: "sold", srNo: r.player.srNo, team: winner, priceLakh: r.bidLakh })}
                  className="rounded-md bg-amber-500 px-2.5 py-1.5 text-xs font-semibold text-black disabled:opacity-40">Sold at {cr(r.bidLakh)}</button>
                <button disabled={!synced} onClick={() => record({ type: "unsold", srNo: r.player.srNo })} className="disabled:opacity-40 rounded-md border border-slate-300 dark:border-white/15 px-2.5 py-1.5 text-xs">Unsold</button>
                </>}
                <button disabled={!events.length} onClick={() => setEvents((xs) => xs.slice(0, -1))} className="ml-auto inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-white/15 px-2 py-1.5 text-xs disabled:opacity-40"><RotateCcw className="w-3 h-3" />Undo</button>
                <button disabled={!events.length} onClick={() => { if (confirm("Clear all events you entered?")) { setEvents([]); resetBidding(); } }} className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-white/15 px-2 py-1.5 text-xs disabled:opacity-40"><Trash2 className="w-3 h-3" />Clear</button>
              </>
            )}
          </div>
          {mode === "mock" && <MockAuctionPanel team={team} players={players} events={events} setEvents={setEvents} srNo={srNo} choose={choose} />}
          {events.length > 0 && (
            <ol className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              {events.filter((e): e is Extract<Ev, { srNo: number }> => "srNo" in e).map((e, i) => <li key={i} className="rounded border border-slate-200 dark:border-white/10 px-1.5 py-0.5">{i + 1}. {byId.get(e.srNo)?.name ?? `#${e.srNo}`}: {e.type === "sold" ? `${e.team} ${cr(e.priceLakh)}` : "unsold"}</li>)}
            </ol>
          )}
          <div className="mt-3"><PlayerAssessments team={team} srNo={r.player.srNo} events={activeEvents} /></div>
          <details className="mt-3 rounded-xl border border-slate-200 dark:border-white/10 p-3">
            <summary className="cursor-pointer text-xs font-bold text-slate-800 dark:text-slate-100">
              {team} Set-by-Set Suggestions &amp; Accelerated Nominations
            </summary>
            <div className="mt-3 space-y-3">
              <SetOpportunities team={team} onOpen={choose} />
              <AcceleratedViews team={team} />
            </div>
          </details>
          <ul className="mt-3 list-disc pl-4 text-[11px] text-slate-500 space-y-0.5">
            {r.notes.map((n) => <li key={n}>{n}</li>)}
            {r.baseline.stale && <li>Role budgets were set before the latest official results; purse and slot limits are still live.</li>}
          </ul>
        </>
      )}
    </Card>
  );
}
