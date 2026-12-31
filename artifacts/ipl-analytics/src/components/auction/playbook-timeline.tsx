// Playbook Execution Dashboard: when to bid, which prospects to prioritise in each set,
// conditional win/miss/overpriced decision trees, rival watch, accelerated nominations, and AI execution insight.
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle, Bot, CheckCircle2, ChevronLeft, ChevronRight, Clock,
  Compass, GitBranch, Info, Layers, ShieldAlert, Sparkles, Users, XCircle,
} from "lucide-react";
import { PlayerAvatar } from "@/components/player-avatar";
import { TeamLogo } from "@/components/team-logo";
import {
  PLANS,
  cr,
  useTeamAuctionPlan,
  useWarRoomScenario,
  useWarRoomState,
  type Candidate,
  type MandatePlan,
  type PlanKey,
  type WarRoomState,
} from "@/lib/auction-plan-api";
import { AcceleratedViews, SetOpportunities } from "./set-opportunities";
import { fetchClassification, type V10BoardEntryClient } from "@/lib/auction-classification";
import { fetchRegistry, type RegistryRow } from "@/lib/auction-2027-registry";
import { apiPost } from "@/lib/discovery-api";
import { useScenarioEvents } from "@/lib/scenario-events";

type ExecAction = "BUY" | "CONDITIONAL BID" | "VALUE BID" | "WAIT" | "PASS" | "NOMINATE";

interface CarouselProspect {
  srNo: number;
  name: string;
  setCode: string;
  setNo: number;
  overseas: boolean;
  country: string;
  primaryRole: string;
  skills: string[];
  v10Rank: number | null;
  v10Nat: string | null;
  mandateRole: string;
  priority: string;
  entryLakh: number;
  valueLakh: number;
  stretchLakh: number;
  action: ExecAction;
  reason: string;
  fit: number;
  competingTeams: string[];
  backupName: string | null;
  backupSet: string | null;
}

const ACTION_STYLE: Record<ExecAction, string> = {
  BUY: "border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
  "CONDITIONAL BID": "border-amber-400/50 bg-amber-400/15 text-amber-700 dark:text-amber-300",
  "VALUE BID": "border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300",
  WAIT: "border-slate-400/40 bg-slate-500/10 text-slate-600 dark:text-slate-300",
  PASS: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300",
  NOMINATE: "border-violet-500/50 bg-violet-500/15 text-violet-700 dark:text-violet-300",
};

export default function PlaybookTimeline({ team, teamName }: { team: string; teamName: string }) {
  const [pk, setPk] = useState<PlanKey>("A");
  const [showAboutPlans, setShowAboutPlans] = useState(false);
  const [selectedSetNo, setSelectedSetNo] = useState<number | "ACCEL">("ACCEL");
  const [selectedSrNo, setSelectedSrNo] = useState<number | null>(null);
  const [expandedCardSr, setExpandedCardSr] = useState<number | null>(null);
  const [checkpointOutcome, setCheckpointOutcome] = useState<"pending" | "won" | "missed">("pending");
  const carouselRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPk("A");
    setSelectedSrNo(null);
    setExpandedCardSr(null);
    setCheckpointOutcome("pending");
  }, [team]);

  const globalEvents = useScenarioEvents();
  const planQ = useTeamAuctionPlan(team, "balanced", "", pk);
  const wrBaseQ = useWarRoomState(team, { playerSrNo: selectedSrNo ?? undefined });
  const wrScen = useWarRoomScenario();
  const classQ = useQuery({ queryKey: ["auction-classification"], queryFn: fetchClassification, staleTime: 5 * 60_000 });
  const regQ = useQuery({ queryKey: ["auction27-all"], queryFn: () => fetchRegistry({ pageSize: 400, sort: "list" }), staleTime: 5 * 60_000 });

  useEffect(() => {
    if (globalEvents.length > 0) {
      wrScen.mutate({ team, events: globalEvents, options: { playerSrNo: selectedSrNo ?? undefined } } as never);
    } else {
      wrScen.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team, globalEvents.length, selectedSrNo]);

  const wr: WarRoomState | undefined = globalEvents.length > 0 && wrScen.data ? wrScen.data : wrBaseQ.data;
  const pb = planQ.data;

  // Map V10 universal ranks + entry details by lot
  const v10ByLot = useMemo(() => {
    // Entry details only: ranks come from the mandate's own approved board (Candidate.v10), never a best rank across boards.
    const m = new Map<number, { entry: V10BoardEntryClient }>();
    for (const b of classQ.data?.v10Boards ?? []) for (const e of b.entries) if (!m.has(e.lot)) m.set(e.lot, { entry: e });
    return m;
  }, [classQ.data]);

  const regularSets = useMemo(() => {
    if (!pb || !wr) return [];
    const byNo = new Map<number, { setNo: number; code: string; demandCount: number; status: "primary" | "conditional" | "wait" }>();
    for (const s of pb.roadmap) {
      if (s.setNo <= 12) {
        byNo.set(s.setNo, { setNo: s.setNo, code: s.code, demandCount: 0, status: "wait" });
      }
    }
    const setNoByCode = new Map(pb.roadmap.map((r) => [r.code, r.setNo]));
    // Mark primary & conditional sets from both Playbook mandates and War Room assurance topFive (for all 10 teams)
    for (const d of wr.assuranceReport.departments) {
      if (d.status === "Filled") continue;
      d.topFive.forEach((cand, idx) => {
        const sNo = setNoByCode.get(cand.setCode);
        if (!sNo || sNo > 12) return;
        const cur = byNo.get(sNo);
        if (!cur) return;
        cur.demandCount += 1;
        if (d.priority === "P0" && idx <= 2) cur.status = "primary";
        else if (cur.status !== "primary") cur.status = "conditional";
      });
    }
    for (const m of pb.plan.mandates) {
      if (m.status !== "open") continue;
      m.plans.forEach((c, idx) => {
        const sNo = setNoByCode.get(c.set);
        if (!sNo || sNo > 12) return;
        const cur = byNo.get(sNo);
        if (!cur) return;
        cur.demandCount += 1;
        if (idx === 0 && m.req.priority === "P0") cur.status = "primary";
        else if (cur.status !== "primary") cur.status = "conditional";
      });
    }
    return [...byNo.values()].sort((a, b) => a.setNo - b.setNo);
  }, [pb, wr]);

  // Default selected set to the first primary regular set
  useEffect(() => {
    if (!regularSets.length) return;
    const firstPrimary = regularSets.find((s) => s.status === "primary") ?? regularSets.find((s) => s.demandCount > 0) ?? regularSets[0];
    if (firstPrimary) setSelectedSetNo(firstPrimary.setNo);
  }, [team, regularSets.length]);

  const setProspects = useMemo((): CarouselProspect[] => {
    if (!pb || !wr) return [];
    const setMap = new Map(pb.roadmap.map((r) => [r.code, r.setNo]));
    const openMandates = pb.plan.mandates.filter((m) => m.status === "open");
    const mandateCandBySr = new Map<number, { m: MandatePlan; c: Candidate; idx: number }>();
    for (const m of openMandates) {
      [...m.plans, ...(m.others ?? [])].forEach((c: Candidate, idx: number) => {
        if (!mandateCandBySr.has(c.srNo)) mandateCandBySr.set(c.srNo, { m, c, idx });
      });
    }
    const wrRankBySr = new Map(wr.rankings.map((r) => [r.srNo, r]));
    const topFiveBySr = new Map<number, { deptLabel: string; priority: string; maxBidLakh: number; idx: number }>();
    for (const d of wr.assuranceReport.departments) {
      if (d.status === "Filled") continue;
      d.topFive.forEach((cand, idx) => {
        if (!topFiveBySr.has(cand.srNo)) {
          topFiveBySr.set(cand.srNo, { deptLabel: d.departmentLabel, priority: d.priority, maxBidLakh: cand.conditionalMaxBidLakh, idx });
        }
      });
    }

    const regRows: RegistryRow[] = (regQ.data?.rows ?? []).filter((row) =>
      selectedSetNo === "ACCEL" ? row.setNo > 12 : row.setNo === selectedSetNo,
    );

    const out: CarouselProspect[] = [];
    const seen = new Set<number>();

    const buildFromRegistry = (row: RegistryRow) => {
      if (seen.has(row.listSrNo)) return;
      seen.add(row.listSrNo);
      const mc = mandateCandBySr.get(row.listSrNo);
      const wrR = wrRankBySr.get(row.listSrNo);
      const tf = topFiveBySr.get(row.listSrNo);
      const v10 = v10ByLot.get(row.listSrNo);
      const entry = v10?.entry;

      const valueLakh = mc?.c.market.p50 ?? row.expectedLakh ?? row.reservePriceLakh;
      const entryLakh = row.reservePriceLakh;
      const stretchLakh = mc?.c.maxBidLakh ?? tf?.maxBidLakh ?? wrR?.maxFeasibleBidLakh ?? mc?.m.budget?.maximum ?? valueLakh;
      const isTarget = Boolean(mc || tf || (wrR && wrR.tacticalRank <= 12));

      let action: ExecAction = "PASS";
      if (selectedSetNo === "ACCEL") {
        action = isTarget ? "NOMINATE" : "PASS";
      } else if (mc && mc.idx === 0 && mc.m.req.priority === "P0") {
        action = "BUY";
      } else if (tf && tf.idx === 0 && tf.priority === "P0") {
        action = "BUY";
      } else if (mc && mc.idx <= 2) {
        action = "CONDITIONAL BID";
      } else if (tf) {
        action = "CONDITIONAL BID";
      } else if (isTarget && valueLakh <= stretchLakh) {
        action = "VALUE BID";
      } else if (isTarget) {
        action = "WAIT";
      }

      // Skip PASS in Accelerated view to keep the 195-player carousel focused on viable targets; show ALL players in S1-S12!
      if (selectedSetNo === "ACCEL" && action === "PASS") return;

      const mandateRole = mc?.m.req.role ?? tf?.deptLabel ?? wrR?.departmentLabel ?? "No open mandate";
      const priority = mc?.m.req.priority ?? tf?.priority ?? (isTarget ? "P1" : "—");
      const nextAlt = mc?.m.plans[mc.idx + 1] ?? mc?.m.plans[0];
      const reason =
        action === "BUY"
          ? `Best ${priority} fit for ${mandateRole} in Plan ${pk}; pursue up to ${cr(stretchLakh)}.`
          : action === "CONDITIONAL BID"
            ? `Strong ${mandateRole} option (e.g. if primary missed or within ${cr(stretchLakh)}).`
            : action === "VALUE BID"
              ? `Viable value alternative for ${mandateRole} at ~${cr(valueLakh)}.`
              : action === "WAIT"
                ? `Hold unless price drops below ${cr(stretchLakh)}; better fits exist later.`
                : action === "NOMINATE"
                  ? `Accelerated nomination candidate if ${mandateRole} remains unresolved.`
                  : `${row.specialism} (${row.overseas ? "OS" : "IND"}) is not a priority need for ${team} in this set.`;

      out.push({
        srNo: row.listSrNo,
        name: row.name,
        setCode: row.setCode,
        setNo: row.setNo,
        overseas: row.overseas,
        country: row.country,
        primaryRole: entry?.primaryTacticalRole || row.jobs?.main[0] || row.specialism,
        skills: [
          ...(entry?.bowlingPhases ?? []).slice(0, 2),
          ...(entry?.tacticalSkills ?? []).slice(0, 2),
          ...(row.battingHand ? [row.battingHand] : []),
        ].filter(Boolean).slice(0, 3),
        // The approved board for the mandate this row is for; no mandate → no rank (never a best rank on another board).
        v10Rank: mc?.c.v10?.rank ?? null,
        v10Nat: mc?.c.v10 ? mc.c.v10.board.split("-")[1] : null,
        mandateRole,
        priority,
        entryLakh,
        valueLakh,
        stretchLakh,
        action,
        reason,
        fit: Math.round(mc?.c.score ?? (wrR ? Math.max(50, 95 - wrR.tacticalRank * 2) : 40)),
        competingTeams: wrR?.competingFranchises.map((cf: { team: string }) => cf.team) ?? mc?.c.rivals.map((rv) => rv.team) ?? [],
        backupName: nextAlt && nextAlt.srNo !== row.listSrNo ? nextAlt.name : null,
        backupSet: nextAlt && nextAlt.srNo !== row.listSrNo ? nextAlt.set : null,
      });
    };

    regRows.forEach(buildFromRegistry);

    // Fallback if registry hasn't finished loading yet
    if (!regRows.length) {
      for (const m of openMandates) {
        m.plans.forEach((c: Candidate, idx: number) => {
          const sNo = setMap.get(c.set) ?? 99;
          const inWindow = selectedSetNo === "ACCEL" ? sNo > 12 : sNo === selectedSetNo;
          if (!inWindow || seen.has(c.srNo)) return;
          seen.add(c.srNo);
          const v10 = v10ByLot.get(c.srNo);
          const entry = v10?.entry;
          const wrR = wrRankBySr.get(c.srNo);
          const stretchLakh = c.maxBidLakh ?? m.budget?.maximum ?? wrR?.maxFeasibleBidLakh ?? c.market.p90;
          const action: ExecAction = selectedSetNo === "ACCEL" ? "NOMINATE" : idx === 0 && m.req.priority === "P0" ? "BUY" : "CONDITIONAL BID";
          out.push({
            srNo: c.srNo,
            name: c.name,
            setCode: c.set,
            setNo: sNo,
            overseas: entry?.overseas ?? c.overseas,
            country: entry?.country ?? c.country,
            primaryRole: entry?.primaryTacticalRole || m.req.role,
            skills: [...(entry?.bowlingPhases ?? []).slice(0, 2), ...(entry?.battingHand ? [entry.battingHand] : [])].filter(Boolean).slice(0, 3),
            v10Rank: c.v10?.rank ?? null,
            v10Nat: c.v10 ? c.v10.board.split("-")[1] : null,
            mandateRole: m.req.role,
            priority: m.req.priority,
            entryLakh: entry?.reservePriceLakh ?? c.reserveLakh,
            valueLakh: c.market.p50,
            stretchLakh,
            action,
            reason: `Plan ${pk} ${m.req.priority} option for ${m.req.role}.`,
            fit: Math.round(c.score),
            competingTeams: wrR?.competingFranchises.map((cf: { team: string }) => cf.team) ?? c.rivals.map((rv) => rv.team),
            backupName: null,
            backupSet: null,
          });
        });
      }
    }

    const ACTION_ORDER: Record<ExecAction, number> = { BUY: 0, "CONDITIONAL BID": 1, "VALUE BID": 2, WAIT: 3, NOMINATE: 4, PASS: 5 };
    return out.sort((a, b) => ACTION_ORDER[a.action] - ACTION_ORDER[b.action] || (a.v10Rank ?? 999) - (b.v10Rank ?? 999) || b.fit - a.fit);
  }, [pb, wr, regQ.data, selectedSetNo, v10ByLot, pk, team]);

  const activeProspect = setProspects.find((p) => p.srNo === selectedSrNo) ?? setProspects[0] ?? null;

  useEffect(() => {
    if (setProspects.length && !setProspects.some((p) => p.srNo === selectedSrNo)) {
      setSelectedSrNo(setProspects[0].srNo);
    }
  }, [setProspects, selectedSrNo]);

  const advisorMut = useMutation({
    mutationFn: (question: string) =>
      apiPost<{ answer: string; action: string }>("/api/auction-plan/live/advisor", {
        team,
        srNo: activeProspect?.srNo,
        currentBidLakh: activeProspect?.valueLakh,
        question,
        events: globalEvents,
      }),
  });

  if (planQ.isError || wrBaseQ.isError) {
    return (
      <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-5 text-xs text-rose-500">
        Playbook execution engine is unavailable right now.
      </section>
    );
  }
  if (!pb || !wr) {
    return (
      <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-5 text-xs text-slate-500">
        Loading {teamName} execution playbook…
      </section>
    );
  }

  const info = PLANS.find((p) => p.key === pk)!;
  const openMandates = wr.assuranceReport.mandates.filter((m) => m.status === "Open");
  const nextCriticalSet = regularSets.find((s) => s.status === "primary") ?? regularSets.find((s) => s.demandCount > 0);
  const unsoldRecalls = globalEvents.filter((e) => e.type === "unsold");

  // Unresolved accelerated nominations from WarRoomState + V10 ranks
  const accelNoms = wr.nominations.filter((n) => n.priority !== "Fulfilled").slice(0, 6);

  const scrollCarousel = (dir: -1 | 1) => {
    carouselRef.current?.scrollBy({ left: dir * 320, behavior: "smooth" });
  };

  return (
    <div className="space-y-4">
      {/* Row 1: Compact Playbook Header & Status Strip */}
      <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <TeamLogo team={team} size="w-9 h-9" />
            <div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                Playbook · {teamName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Auction execution — when to bid, when to wait, and what comes next.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 text-xs tabular-nums w-full sm:w-auto">
            <div className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1.5">
              <div className="text-[9px] uppercase tracking-wider text-slate-500">Purse</div>
              <div className="font-bold text-slate-900 dark:text-white">{cr(wr.budget.actualRemainingPurseLakh)}</div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1.5">
              <div className="text-[9px] uppercase tracking-wider text-slate-500">Slots</div>
              <div className="font-bold text-slate-900 dark:text-white">{wr.budget.remainingVacancies} ({wr.budget.remainingOverseasVacancies} OS)</div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1.5">
              <div className="text-[9px] uppercase tracking-wider text-slate-500">Next Critical</div>
              <div className="font-bold text-amber-500">{nextCriticalSet ? `Set ${nextCriticalSet.setNo} (${nextCriticalSet.code})` : "Accelerated"}</div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1.5">
              <div className="text-[9px] uppercase tracking-wider text-slate-500">Open Roles</div>
              <div className="font-bold text-slate-900 dark:text-white">{openMandates.length}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Row 2: Horizontal Plan A–D Selector */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 overflow-x-auto pb-1 flex-1 [scrollbar-width:none]">
            {PLANS.map((p) => {
              const active = p.key === pk;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPk(p.key)}
                  className={`min-w-[210px] flex-1 shrink-0 whitespace-nowrap rounded-xl border px-3 py-2 text-left transition-colors ${
                    active
                      ? "border-amber-400 bg-amber-400 text-black shadow-sm"
                      : "border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] text-slate-800 dark:text-slate-200 hover:border-amber-400/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-xs font-bold">
                    <span>Plan {p.key} — {p.name}</span>
                    <span className={`text-[10px] font-semibold ${active ? "text-black/75" : "text-slate-500"}`}>({p.split})</span>
                  </div>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setShowAboutPlans((v) => !v)}
            aria-label="About Plans"
            title="About Plans"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-2 text-xs text-slate-600 dark:text-slate-300 hover:border-amber-400 shrink-0"
          >
            <Info className="w-4 h-4" /> <span className="hidden sm:inline">About Plans</span>
          </button>
        </div>
        {showAboutPlans && (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-3 text-xs text-slate-600 dark:text-slate-300 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {PLANS.map((p) => (
              <div key={p.key} className="rounded-lg border border-slate-100 dark:border-white/5 p-2">
                <div className="font-bold text-slate-900 dark:text-white">Plan {p.key} · {p.name} ({p.split})</div>
                <p className="mt-1 text-[11px]">{p.text}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Row 3: Interactive Auction Execution Timeline */}
      <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-3">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
            <Clock className="w-4 h-4 text-amber-400" />
            <span>Auction Timeline <span className="font-normal text-slate-500">(Regular Window — Sets 1–12)</span></span>
          </div>
          <div className="hidden sm:flex items-center gap-3 text-[10px] text-slate-500">
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" />Primary</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sky-400" />Conditional</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-slate-400" />Wait / Selective</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {regularSets.map((s) => {
            const active = selectedSetNo === s.setNo;
            const dot = s.status === "primary" ? "bg-amber-400" : s.status === "conditional" ? "bg-sky-400" : "bg-slate-400";
            return (
              <button
                key={s.setNo}
                type="button"
                onClick={() => setSelectedSetNo(s.setNo)}
                className={`min-w-[68px] rounded-lg border px-2 py-1.5 text-center transition-colors shrink-0 ${
                  active
                    ? "border-amber-400 bg-amber-400/15 text-slate-900 dark:text-white"
                    : "border-slate-200 dark:border-white/10 hover:border-amber-400/40 text-slate-600 dark:text-slate-300"
                }`}
              >
                <div className="flex items-center justify-center gap-1 text-[11px] font-bold">
                  <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
                  S{s.setNo}
                </div>
                <div className="text-[10px] text-slate-500">{s.code}</div>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSelectedSetNo("ACCEL")}
            className={`min-w-[120px] rounded-lg border px-3 py-1.5 text-center transition-colors shrink-0 ${
              selectedSetNo === "ACCEL"
                ? "border-violet-400 bg-violet-500/15 text-slate-900 dark:text-white"
                : "border-slate-200 dark:border-white/10 hover:border-violet-400/40 text-slate-600 dark:text-slate-300"
            }`}
          >
            <div className="text-[11px] font-bold">Accelerated</div>
            <div className="text-[10px] text-slate-500">Sets 13–40</div>
          </button>
        </div>
      </section>

      {/* Row 4: Main 2-Column Execution Workspace (65% Carousel / 35% Decision Tree + Rival Watch) */}
      <div className="grid gap-4 lg:grid-cols-[1.85fr_1fr]">
        {/* Left: Player Prospect Carousel */}
        <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {selectedSetNo === "ACCEL" ? "Accelerated Window" : `Set ${selectedSetNo}`} · Execution Focus
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {setProspects.length} {team} Plan {pk} prospect{setProspects.length === 1 ? "" : "s"} in this window · Click a card for Decision Tree &amp; details
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => scrollCarousel(-1)} aria-label="Previous prospects" className="rounded-lg border border-slate-200 dark:border-white/10 p-1.5 hover:border-amber-400">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => scrollCarousel(1)} aria-label="Next prospects" className="rounded-lg border border-slate-200 dark:border-white/10 p-1.5 hover:border-amber-400">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {selectedSetNo === "ACCEL" && (
            <div className="mb-3">
              <AcceleratedViews team={team} />
            </div>
          )}

          {setProspects.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 dark:border-white/10 p-6 text-center text-xs text-slate-500">
              No unresolved Plan {pk} priority targets appear in {selectedSetNo === "ACCEL" ? "the Accelerated window" : `Set ${selectedSetNo}`}. Select another set in the timeline above to inspect active execution targets.
            </div>
          ) : (
            <div ref={carouselRef} className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2">
              {setProspects.map((p) => {
                const isSelected = activeProspect?.srNo === p.srNo;
                const isExpanded = expandedCardSr === p.srNo;
                return (
                  <div
                    key={p.srNo}
                    onClick={() => { setSelectedSrNo(p.srNo); setExpandedCardSr(isExpanded ? null : p.srNo); }}
                    className={`min-w-[250px] sm:min-w-[260px] max-w-[85vw] sm:max-w-[280px] snap-start rounded-xl border p-3 cursor-pointer transition-all shrink-0 flex flex-col justify-between ${
                      isSelected
                        ? "border-amber-400 bg-amber-400/[0.04] ring-1 ring-amber-400/30"
                        : "border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02] hover:border-amber-400/50"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlayerAvatar pool="auction-2027"
                            name={p.name} auctionLot={p.srNo}
                            className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-200 dark:bg-white/10"
                            imgClassName="w-full h-full object-cover object-top"
                            disableHover
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-slate-900 dark:text-white truncate">{p.name}</div>
                            <div className="text-[10px] text-slate-500 truncate">{p.country} · #{p.srNo} · {p.setCode}</div>
                            <div className="text-[10px] font-medium text-amber-500 truncate">{p.primaryRole}</div>
                          </div>
                        </div>
                        {p.v10Rank != null && (
                          <div className="text-right shrink-0">
                            <div className="text-sm font-extrabold text-slate-900 dark:text-white">#{p.v10Rank}</div>
                            <div className="text-[9px] uppercase text-slate-500">Tactical Rank {p.v10Nat}</div>
                          </div>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1">
                        {p.skills.map((sk) => (
                          <span key={sk} className="rounded border border-slate-200 dark:border-white/10 px-1.5 py-0.5 text-[10px] text-slate-600 dark:text-slate-300">
                            {sk}
                          </span>
                        ))}
                      </div>

                      <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-lg border border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-[#0b1220] p-2 text-center tabular-nums">
                        <div>
                          <div className="text-[9px] uppercase text-slate-500">Entry</div>
                          <div className="text-[11px] font-bold text-slate-900 dark:text-white">{cr(p.entryLakh)}</div>
                        </div>
                        <div>
                          <div className="text-[9px] uppercase text-slate-500">Value</div>
                          <div className="text-[11px] font-bold text-slate-900 dark:text-white">{cr(p.valueLakh)}</div>
                        </div>
                        <div>
                          <div className="text-[9px] uppercase text-slate-500">Stretch</div>
                          <div className="text-[11px] font-bold text-amber-500">≤ {cr(p.stretchLakh)}</div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 space-y-1.5">
                      <div className={`rounded-lg border px-2 py-1 text-center text-[11px] font-bold ${ACTION_STYLE[p.action]}`}>
                        {p.action} · {p.priority}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2">{p.reason}</p>
                      {isExpanded && (
                        <div className="pt-2 border-t border-slate-200 dark:border-white/10 text-[10px] space-y-1 text-slate-600 dark:text-slate-300">
                          <div><b>Mandate:</b> {p.mandateRole} (Fit {p.fit})</div>
                          <div><b>Rivals:</b> {p.competingTeams.length ? p.competingTeams.join(", ") : "Low / selective"}</div>
                          {p.backupName && <div><b>If missed:</b> {p.backupName} ({p.backupSet})</div>}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Conditional Decision Tree + Rival Watch */}
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <GitBranch className="w-4 h-4 text-amber-400" />
              <span>Conditional Decision Tree</span>
            </div>
            {activeProspect ? (
              <div className="space-y-2 text-xs">
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2.5">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" /> If Won ({activeProspect.name})
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    Fulfils {activeProspect.priority} {activeProspect.mandateRole}. Purse drops by ~{cr(activeProspect.valueLakh)} and shifts focus to remaining open mandates.
                  </p>
                </div>
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-2.5">
                  <div className="flex items-center gap-1.5 font-bold text-rose-600 dark:text-rose-300">
                    <XCircle className="w-3.5 h-3.5" /> If Missed
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {activeProspect.backupName
                      ? `Pivot to ${activeProspect.backupName} (${activeProspect.backupSet}) and protect remaining departmental recovery floor.`
                      : `Preserve ${cr(activeProspect.stretchLakh)} allocation and escalate accelerated nomination priority.`}
                  </p>
                </div>
                {wr.activeWithdrawal && (
                  <div className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-2.5">
                    <div className="flex items-center gap-1.5 font-bold text-amber-600 dark:text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5" /> If Overpriced (&gt; {cr(wr.activeWithdrawal.recommendedWithdrawalThresholdLakh)})
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                      {wr.activeWithdrawal.recommendedAction}. {wr.activeWithdrawal.revisedRecruitmentRoute}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Select a set with active prospects to inspect win/miss branches.</p>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Users className="w-4 h-4 text-amber-400" />
                <span>Rival Watch</span>
              </div>
              <span className="text-[10px] text-slate-500">Qualitative demand</span>
            </div>
            <div className="space-y-1.5 text-xs">
              {(() => {
                const wrCand = activeProspect ? wr.rankings.find((r) => r.srNo === activeProspect.srNo) : null;
                const rivals = (wrCand?.competingFranchises ?? []).filter((r) => r.team !== team);
                if (!rivals.length) {
                  return (
                    <p className="text-[11px] text-slate-500">
                      Low rival contention projected for {activeProspect?.name ?? "this window"} under current franchise purses.
                    </p>
                  );
                }
                return rivals.slice(0, 5).map((r) => {
                  const intensity = /P0|Primary|High/i.test(r.demandType) ? "High" : /P1|Moderate/i.test(r.demandType) ? "Medium" : "Conditional";
                  return (
                    <div key={r.team} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 dark:border-white/5 px-2.5 py-1.5">
                      <span className="inline-flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                        <TeamLogo team={r.team} size="w-4 h-4" />
                        {r.team}
                      </span>
                      <span className="text-[11px] text-slate-500">{cr(r.remainingPurseLakh)} · {r.demandType}</span>
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        intensity === "High" ? "bg-rose-500/15 text-rose-500" : intensity === "Medium" ? "bg-amber-400/15 text-amber-500" : "bg-slate-500/10 text-slate-400"
                      }`}>
                        {intensity}
                      </span>
                    </div>
                  );
                });
              })()}
            </div>
          </section>
        </div>
      </div>

      {/* Row 5: Supporting Intelligence Grid (Accelerated Nominations, Recall Intelligence, Set Exit Checkpoint) */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4 lg:col-span-2">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Accelerated Nominations</span>
            </div>
            <span className="text-[10px] text-slate-500">{wr.nominationRequestsRemaining} requests available</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-white/10">
                <tr>
                  <th className="py-1.5 text-left">Player</th>
                  <th className="py-1.5 text-left">Department</th>
                  <th className="py-1.5 text-left">Set · Lot</th>
                  <th className="py-1.5 text-left">Base</th>
                  <th className="py-1.5 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {accelNoms.map((nom) => {
                  const cand = nom.candidates.find((c) => c.requested) ?? nom.candidates.find((c) => c.poolStatus !== "unavailable" && c.baseFeasible) ?? nom.candidates[0];
                  if (!cand) return null;
                  return (
                    <tr key={nom.id}>
                      <td className="py-1.5 pr-2">
                        <div className="flex items-center gap-2">
                          <PlayerAvatar pool="auction-2027" name={cand.name} auctionLot={cand.srNo} className="w-6 h-6 rounded-full overflow-hidden shrink-0" imgClassName="w-full h-full object-cover object-top" disableHover />
                          <span className="font-semibold text-slate-900 dark:text-white">{cand.name}</span>
                        </div>
                      </td>
                      <td className="py-1.5 pr-2 text-slate-600 dark:text-slate-300">{nom.department}</td>
                      <td className="py-1.5 pr-2 text-slate-500">#{cand.srNo} · {cand.set}</td>
                      <td className="py-1.5 pr-2">{cr(cand.reserveLakh)}</td>
                      <td className="py-1.5">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${ACTION_STYLE[nom.priority === "High" ? "NOMINATE" : "WAIT"]}`}>
                          {nom.priority === "High" ? "Nominate" : "Conditional"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white mb-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <span>Recall Intelligence</span>
            </div>
            {unsoldRecalls.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No confirmed unsold players yet. Recall recommendations will appear as eligible players become available.
              </p>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {unsoldRecalls.length} unsold player{unsoldRecalls.length === 1 ? "" : "s"} eligible for end-of-auction recall evaluation.
              </p>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Layers className="w-4 h-4 text-amber-400" />
                <span>Set Exit Checkpoint</span>
              </div>
              <span className="text-[10px] text-amber-500 font-semibold">Scenario</span>
            </div>
            <div className="flex gap-1 text-[10px]">
              {(["pending", "won", "missed"] as const).map((o) => (
                <button key={o} type="button" onClick={() => setCheckpointOutcome(o)}
                  className={`rounded border px-2 py-0.5 font-semibold capitalize ${checkpointOutcome === o ? "border-amber-400 bg-amber-400/15 text-amber-500" : "border-slate-200 dark:border-white/10 text-slate-500"}`}>
                  {o}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
              <div className="rounded border border-slate-100 dark:border-white/5 p-2">
                <div className="text-[9px] uppercase text-slate-500">Projected Purse</div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {cr(
                    checkpointOutcome === "won" && activeProspect
                      ? Math.max(0, wr.budget.actualRemainingPurseLakh - activeProspect.valueLakh)
                      : wr.budget.actualRemainingPurseLakh,
                  )}
                </div>
              </div>
              <div className="rounded border border-slate-100 dark:border-white/5 p-2">
                <div className="text-[9px] uppercase text-slate-500">Vacancies After</div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {checkpointOutcome === "won" && activeProspect ? Math.max(0, wr.budget.remainingVacancies - 1) : wr.budget.remainingVacancies}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Row 6: AI Execution Insight */}
      <section className="rounded-xl border border-amber-400/30 bg-amber-400/[0.04] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 flex-1 min-w-[260px]">
          <Bot className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
          <div className="text-xs text-slate-700 dark:text-slate-200">
            <span className="font-bold text-amber-500 mr-1.5">AI Execution Insight:</span>
            {advisorMut.data?.answer ??
              (activeProspect
                ? `${selectedSetNo === "ACCEL" ? "Accelerated Window" : `Set ${selectedSetNo}`} centres on ${activeProspect.name} (${activeProspect.mandateRole}, stop at ${cr(activeProspect.stretchLakh)}). ${info.text}`
                : `${teamName} holds ${cr(wr.budget.actualRemainingPurseLakh)} across ${wr.budget.remainingVacancies} vacancies. Focus on ${nextCriticalSet ? `Set ${nextCriticalSet.setNo} (${nextCriticalSet.code})` : "Accelerated nominations"}.`)}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={advisorMut.isPending}
            onClick={() => advisorMut.mutate("Should we bid or withdraw at this price?")}
            className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-600 dark:text-amber-300 hover:bg-amber-400/25 disabled:opacity-50"
          >
            {advisorMut.isPending ? "Analysing…" : "Explain bid ceiling"}
          </button>
          <button
            type="button"
            disabled={advisorMut.isPending}
            onClick={() => advisorMut.mutate("What is Plan B if missed?")}
            className="rounded-lg border border-slate-300 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-400 disabled:opacity-50"
          >
            Compare alternatives
          </button>
        </div>
      </section>
    </div>
  );
}
