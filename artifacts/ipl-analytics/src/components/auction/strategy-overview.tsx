// Auction Strategy Sub-Tab: Bento-Grid War Room & Conditional Execution Dashboard.
// Strictly scoped to the Auction Strategy sub-tab; consumes the shared franchise-state engine
// (war-room-engine + assurance-strategy + withdrawal-engine) without modifying other tabs.
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Compass,
  Flame,
  GitBranch,
  Layers,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { TeamLogo } from "@/components/team-logo";
import {
  cr,
  useWarRoomScenario,
  useWarRoomState,
  type ScenarioEvent,
  type WarRoomOptionsClient,
  type WarRoomState,
} from "@/lib/auction-plan-api";
import { useScenarioEvents } from "@/lib/scenario-events";

type ConditionalPreset = {
  id: string;
  label: string;
  steps: { code: string; title: string; detail: string }[];
  events: (wr: WarRoomState) => ScenarioEvent[];
  options?: Partial<WarRoomOptionsClient>;
};

function findSr(wr: WarRoomState, name: string): number | null {
  const low = name.toLowerCase();
  const r = wr.rankings.find((x) => x.name.toLowerCase() === low);
  if (r) return r.srNo;
  for (const d of wr.assuranceReport.departments) {
    const t = d.topFive.find((x) => x.name.toLowerCase() === low);
    if (t) return t.srNo;
  }
  for (const n of wr.nominations) {
    const c = n.candidates.find((x) => x.name.toLowerCase() === low && x.srNo > 0);
    if (c) return c.srNo;
  }
  return null;
}

function presetsForTeam(team: string, wr: WarRoomState): ConditionalPreset[] {
  if (team === "CSK") {
    const avesh = findSr(wr, "Avesh Khan") ?? 24;
    const deepak = findSr(wr, "Deepak Chahar") ?? 23;
    const boult = findSr(wr, "Trent Boult") ?? 20;
    const tushar = findSr(wr, "Tushar Deshpande") ?? 25;
    return [
      {
        id: "avesh",
        label: "Avesh Route",
        steps: [
          { code: "S1", title: "Target Avesh (Set 4)", detail: "Buy up to ₹10–12 Cr" },
          { code: "S2", title: "Lock OS PP Partner", detail: "₹4.0 Cr partner cap" },
          { code: "S3", title: "Set 7 Indian Spin AR", detail: "Protect ₹6–8 Cr (Khilan/Veer)" },
          { code: "S4", title: "Close Regular Window", detail: "Preserve ₹2 Cr LHB + ₹2 Cr OS" },
        ],
        events: () => [{ type: "sold", srNo: avesh, team: "CSK", priceLakh: 1200 }],
      },
      {
        id: "deepak",
        label: "Deepak Route",
        steps: [
          { code: "S1", title: "Target Deepak (Set 4)", detail: "Buy at ₹10 Cr (PP + bat depth)" },
          { code: "S2", title: "Lock OS Death Partner", detail: "₹4.0 Cr (Baartman / Gleeson)" },
          { code: "S3", title: "Boost Spin AR to ₹8 Cr", detail: "Attack Khilan Patel in Set 7" },
          { code: "S4", title: "Close Regular Window", detail: "Keep ₹2 Cr seam + ₹2 Cr flex" },
        ],
        events: () => [{ type: "sold", srNo: deepak, team: "CSK", priceLakh: 1000 }],
      },
      {
        id: "boult",
        label: "Boult Route",
        steps: [
          { code: "S1", title: "Boult-First Cap", detail: "Hard cap ₹5.0 Cr unless overridden" },
          { code: "S2", title: "If won ≤ ₹5–6 Cr", detail: "₹8 Cr Indian death partner" },
          { code: "S3", title: "Promote IND Death", detail: "Sakariya / Shelar / Safvan" },
          { code: "S4", title: "Set 7 Indian ARs", detail: "₹8 Cr Spin AR + ₹2 Cr Seam AR" },
        ],
        events: () => [{ type: "sold", srNo: boult, team: "CSK", priceLakh: 500 }],
      },
      {
        id: "tushar",
        label: "Tushar Route",
        steps: [
          { code: "S1", title: "Value IND Pacer (Set 4)", detail: "Tushar Deshpande at ₹6.0 Cr" },
          { code: "S2", title: "₹8 Cr OS PP Partner", detail: "Baker / Muzarabani / Madushanka" },
          { code: "S3", title: "Attack Set 7 Spin AR", detail: "Full ₹8.0 Cr Khilan/Veer pot" },
          { code: "S4", title: "Close Regular Window", detail: "Strongest remaining balance" },
        ],
        events: () => [{ type: "sold", srNo: tushar, team: "CSK", priceLakh: 600 }],
      },
      {
        id: "all_missed",
        label: "All-Missed Recovery",
        steps: [
          { code: "S1", title: "Set 4 Targets Missed", detail: "Purse untouched (₹28.05 Cr)" },
          { code: "S2", title: "Set 6 Bargain Check", detail: "Rana / Lomror only if cheap" },
          { code: "S3", title: "Set 7 Scarcity Attack", detail: "Joint AR ceiling up to ₹12 Cr" },
          { code: "S4", title: "Set 9/12 Pace Recovery", detail: "Raju / Tiwari / Baker / Beardman" },
        ],
        events: () => [
          { type: "sold", srNo: deepak, team: "MI", priceLakh: 1100 },
          { type: "sold", srNo: avesh, team: "DC", priceLakh: 1100 },
          { type: "sold", srNo: boult, team: "RCB", priceLakh: 900 },
          { type: "unsold", srNo: tushar },
        ],
      },
    ];
  }

  if (team === "SRH") {
    const topOpener = wr.assuranceReport.departments[0]?.topFive[0]?.srNo ?? 1;
    const topFinisher = wr.assuranceReport.departments[1]?.topFive[0]?.srNo ?? 15;
    const yeswanth = findSr(wr, "Bailapudi Yeswanth") ?? 65;
    return [
      {
        id: "opener_value",
        label: "Opener Value Route",
        steps: [
          { code: "S1", title: "Secure OS Opener", detail: "Acquired ≤ ₹6 Cr (SRH-01)" },
          { code: "S2", title: "Protect Finisher Floor", detail: "Hold ₹8 Cr for SRH-02 No. 6/7" },
          { code: "S3", title: "Transfer Surplus", detail: "Boost Spin AR & OS Pace AR" },
          { code: "S4", title: "Keep Ellis / Malinga", detail: "4th OS locked at death" },
        ],
        events: () => [{ type: "sold", srNo: topOpener, team: "SRH", priceLakh: 600 }],
      },
      {
        id: "opener_premium",
        label: "Opener Premium Route",
        steps: [
          { code: "S1", title: "Pay Up for SRH-01", detail: "₹14 Cr ceiling for Travis replacement" },
          { code: "S2", title: "Protect IND Finisher", detail: "₹8 Cr bracket stays ring-fenced" },
          { code: "S3", title: "Trim Secondary Pots", detail: "Value-only SRH-05 / SRH-06" },
          { code: "S4", title: "Preserve ₹1.05 Cr", detail: "General reserve intact" },
        ],
        events: () => [{ type: "sold", srNo: topOpener, team: "SRH", priceLakh: 1400 }],
      },
      {
        id: "opener_missed",
        label: "Opener Missed Recovery",
        steps: [
          { code: "S1", title: "Top Opener Lost", detail: "Protect realistic recovery floor" },
          { code: "S2", title: "Lock IND Finisher", detail: "Prioritise SRH-02 in Sets 6–7" },
          { code: "S3", title: "Activate IND Backup Opener", detail: "SRH-05 unlocks 2nd OS bowler" },
          { code: "S4", title: "Accelerated OS Opener", detail: "Target recall / late value" },
        ],
        events: () => [{ type: "sold", srNo: topOpener, team: "DC", priceLakh: 1500 }],
      },
      {
        id: "no_carse",
        label: "Without Brydon Carse",
        steps: [
          { code: "S1", title: "Carse Unavailable", detail: "No. 8 pace AR cover needed" },
          { code: "S2", title: "Elevate SRH-04", detail: "OS finishing pace AR priority up" },
          { code: "S3", title: "Balance IND Finisher", detail: "SRH-02 remains essential" },
          { code: "S4", title: "Protect Ellis / Malinga", detail: "Adjust Playing XII OS split" },
        ],
        events: () => [],
        options: { withCarse: false },
      },
      {
        id: "yeswanth_premium",
        label: "Yeswanth @ ₹5 Cr",
        steps: [
          { code: "S1", title: "Leg-Spinner Acquired", detail: "Yeswanth (#65) at ₹5 Cr" },
          { code: "S2", title: "Specialist Spin Only", detail: "Not a No. 7 batting AR" },
          { code: "S3", title: "Protect SRH-02 Finisher", detail: "Keep ₹8 Cr finisher floor" },
          { code: "S4", title: "Rebalance Remaining", detail: "Trim SRH-03 / SRH-05 headroom" },
        ],
        events: () => [
          { type: "sold", srNo: yeswanth, team: "SRH", priceLakh: 500 },
          { type: "sold", srNo: topFinisher, team: "MI", priceLakh: 900 },
        ],
      },
    ];
  }

  // Generic franchise-specific presets for the remaining 8 franchises
  const p0 = wr.assuranceReport.departments.find((d) => d.priority === "P0") ?? wr.assuranceReport.departments[0];
  const p0Top = p0?.topFive[0];
  return [
    {
      id: "p0_secured",
      label: `Win ${p0?.departmentId ?? "P0"} Target`,
      steps: [
        { code: "S1", title: `Secure ${p0Top?.name ?? "Top Target"}`, detail: `At ~${cr(p0Top?.expectedAcquisitionLakh ?? 500)}` },
        { code: "S2", title: "Protect Recovery Floors", detail: "Keep minimums for open roles" },
        { code: "S3", title: "Shift Surplus", detail: "Boost remaining P0/P1 brackets" },
        { code: "S4", title: "Close Regular Window", detail: "Preserve accelerated reserve" },
      ],
      events: () => (p0Top ? [{ type: "sold", srNo: p0Top.srNo, team, priceLakh: p0Top.expectedAcquisitionLakh }] : []),
    },
    {
      id: "p0_missed",
      label: `Miss ${p0?.departmentId ?? "P0"} Target`,
      steps: [
        { code: "S1", title: "First Choice Sold", detail: "Purse remains untouched" },
        { code: "S2", title: "Protect Recovery Floor", detail: "Do not over-transfer budget" },
        { code: "S3", title: "Pivot to Plan B", detail: p0?.topFive[1]?.name ?? "Next credible fit" },
        { code: "S4", title: "Nomination Insurance", detail: "Reserve card for acceleration" },
      ],
      events: () => (p0Top ? [{ type: "sold", srNo: p0Top.srNo, team: team === "MI" ? "DC" : "MI", priceLakh: p0Top.expectedAcquisitionLakh + 100 }] : []),
    },
  ];
}

function AssuranceRing({ pct }: { pct: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, pct));
  return (
    <svg viewBox="0 0 84 84" className="w-20 h-20 shrink-0" aria-hidden="true">
      <circle cx="42" cy="42" r={r} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="8" />
      <circle
        cx="42"
        cy="42"
        r={r}
        fill="none"
        stroke="#f59e0b"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={`${(v / 100) * c} ${c}`}
        transform="rotate(-90 42 42)"
      />
      <text x="42" y="40" textAnchor="middle" fill="currentColor" fontSize="16" fontWeight="800">
        {v}%
      </text>
      <text x="42" y="53" textAnchor="middle" fill="currentColor" opacity="0.65" fontSize="7.5" fontWeight="600">
        ASSURANCE
      </text>
    </svg>
  );
}

export default function StrategyOverview({
  team,
  teamName,
  playerSrNo,
  onPlaybook,
  onRole,
}: {
  team: string;
  teamName: string;
  playerSrNo?: number | null;
  onPlaybook: () => void;
  onRole: (id: string, pos?: string) => void;
}) {
  const globalEvents = useScenarioEvents();
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [withCarse, setWithCarse] = useState(true);
  const [cumminsAvailable, setCumminsAvailable] = useState(true);
  const [ellisAvailable, setEllisAvailable] = useState(true);
  const [malingaAvailable, setMalingaAvailable] = useState(true);

  useEffect(() => {
    setSelectedPresetId(null);
    setWithCarse(true);
    setCumminsAvailable(true);
    setEllisAvailable(true);
    setMalingaAvailable(true);
  }, [team]);

  const baseOpts: WarRoomOptionsClient = {
    withCarse: team === "SRH" ? withCarse : undefined,
    cumminsAvailable: team === "SRH" ? cumminsAvailable : undefined,
    ellisAvailable: team === "SRH" ? ellisAvailable : undefined,
    malingaAvailable: team === "SRH" ? malingaAvailable : undefined,
    playerSrNo: playerSrNo ?? undefined,
  };

  const baseQuery = useWarRoomState(team, baseOpts);
  const scenMut = useWarRoomScenario();

  const presets = useMemo(() => (baseQuery.data ? presetsForTeam(team, baseQuery.data) : []), [team, baseQuery.data]);
  const activePreset = presets.find((p) => p.id === selectedPresetId) ?? null;

  const wr: WarRoomState | undefined = (selectedPresetId && scenMut.data) ? scenMut.data : baseQuery.data;
  const isSimulated = Boolean(selectedPresetId || globalEvents.length > 0);

  const selectPreset = (preset: ConditionalPreset | null) => {
    if (!preset || !baseQuery.data) {
      setSelectedPresetId(null);
      scenMut.reset();
      return;
    }
    setSelectedPresetId(preset.id);
    const mergedEvents = [...globalEvents, ...preset.events(baseQuery.data)];
    scenMut.mutate({
      team,
      events: mergedEvents,
      options: { ...baseOpts, ...(preset.options ?? {}) },
    } as never);
  };

  if (baseQuery.isLoading && !wr) {
    return (
      <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-5 text-xs text-slate-500 dark:text-slate-400">
        Loading {teamName} War Room Engine…
      </section>
    );
  }
  if (baseQuery.isError || !wr) {
    return (
      <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-5 text-xs text-rose-500">
        Auction Strategy engine is unavailable right now.
      </section>
    );
  }

  const ar = wr.assuranceReport;
  const b = wr.budget;

  // Dynamic Budget Brackets: CSK uses explicit ₹10 + ₹6 + ₹6 + ₹2 + ₹2 + ₹2 Cr structure;
  // SRH uses explicit ₹14 + ₹8 + ₹6 + ₹6 + ₹4 + ₹1.10 Cr structure; other teams use their configured pools.
  const budgetBars = (() => {
    if (team === "CSK") {
      const paceDept = b.departments.find((d) => d.id === "pace_pair");
      const paceCount = paceDept?.filledBy.length ?? 0;
      const primaryAlloc = paceCount >= 1 ? paceDept!.filledBy[0].priceLakh : 1000;
      const partnerAlloc = paceCount >= 2 ? paceDept!.filledBy[1].priceLakh : paceCount === 1 ? b.partnerBudgetLakh : 600;
      const spin = b.departments.find((d) => d.id === "ind_spin_ar");
      const seam = b.departments.find((d) => d.id === "ind_flex_ar");
      const lhb = b.departments.find((d) => d.id === "lhb_backup");
      const flex = b.departments.find((d) => d.id === "flex_os");
      return [
        { id: "pace_primary", label: "Primary pacer (frontline)", allocLakh: primaryAlloc, remLakh: paceCount >= 1 ? 0 : primaryAlloc, maxLakh: 1600 },
        { id: "pace_partner", label: "Complementary pacer (partner)", allocLakh: partnerAlloc, remLakh: paceCount >= 2 ? 0 : partnerAlloc, maxLakh: 1600 },
        { id: "ind_spin_ar", label: "Indian spin all-rounder (No. 7)", allocLakh: spin?.currentAllocationLakh ?? 600, remLakh: spin?.remainingLakh ?? 600, maxLakh: 1600 },
        { id: "ind_flex_ar", label: "Indian flexible / seam AR", allocLakh: seam?.currentAllocationLakh ?? 200, remLakh: seam?.remainingLakh ?? 200, maxLakh: 1600 },
        { id: "lhb_backup", label: "Left-handed batting backup", allocLakh: lhb?.currentAllocationLakh ?? 200, remLakh: lhb?.remainingLakh ?? 200, maxLakh: 1600 },
        { id: "flex_os", label: "Flexible overseas acquisition", allocLakh: flex?.currentAllocationLakh ?? 200, remLakh: flex?.remainingLakh ?? 200, maxLakh: 1600 },
      ];
    }
    const maxPool = Math.max(100, ...ar.departments.map((d) => d.currentAllocationLakh));
    return ar.departments.filter((d) => d.originalBracketLakh > 0 || d.currentAllocationLakh > 0).map((d) => ({
      id: d.departmentId,
      label: d.departmentLabel,
      allocLakh: d.currentAllocationLakh,
      remLakh: d.remainingLakh,
      maxLakh: maxPool,
    }));
  })();

  const totalBracketAlloc = budgetBars.reduce((a, x) => a + x.allocLakh, 0);
  const openMandates = ar.mandates.filter((m) => m.status === "Open");
  const filledMandates = ar.mandates.filter((m) => m.status === "Filled");
  const totalMandates = Math.max(1, ar.mandates.length);
  const assurancePct = Math.round(((filledMandates.length + ar.departments.filter((d) => d.status !== "Filled" && d.attainability !== "Scarce").length * 0.65) / totalMandates) * 100);
  const criticalGaps = ar.departments.filter((d) => d.status !== "Filled" && d.attainability === "Scarce").length;

  const navPosForDept = (deptId: string, label: string) => {
    const low = (deptId + " " + label).toLowerCase();
    if (/spin.*ar|spin all/.test(low)) return "spin-ar";
    if (/pace.*ar|seam.*ar|finishing pace/.test(low)) return "pace-ar";
    if (/opener/.test(low)) return "opener";
    if (/finisher/.test(low)) return "finisher";
    if (/death/.test(low)) return "pace-death";
    if (/powerplay/.test(low)) return "pace-pp";
    if (/wrist|leg/.test(low)) return "wrist";
    return "middle";
  };

  return (
    <div className="space-y-4">
      {/* TOP HERO HEADER + 6-KPI STRIP */}
      <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <TeamLogo team={team} size="w-12 h-12" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  {teamName} · <span className="text-amber-500 dark:text-amber-400">War Room Engine</span>
                </h2>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  isSimulated
                    ? "border-sky-500/40 bg-sky-500/15 text-sky-600 dark:text-sky-300"
                    : "border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                }`}>
                  {isSimulated ? `Scenario Preview${activePreset ? ` · ${activePreset.label}` : ""}` : "Confirmed Live State"}
                </span>
                <span className="rounded-full border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                  {wr.phase === "accelerated" ? "Accelerated Window" : `Regular Window (Lots 1–${ar.regularCutoffLot})`}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{wr.strategy.philosophy}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {team === "SRH" && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-1 text-[11px]">
                <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={withCarse} onChange={(e) => setWithCarse(e.target.checked)} /> Carse</label>
                <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={cumminsAvailable} onChange={(e) => setCumminsAvailable(e.target.checked)} /> Cummins</label>
                <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={ellisAvailable} onChange={(e) => setEllisAvailable(e.target.checked)} /> Ellis</label>
                <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={malingaAvailable} onChange={(e) => setMalingaAvailable(e.target.checked)} /> Malinga</label>
              </div>
            )}
            {selectedPresetId && (
              <button
                type="button"
                onClick={() => selectPreset(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-600 dark:text-amber-300 hover:bg-amber-500/20"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset to Live
              </button>
            )}
          </div>
        </div>

        {/* 6 KPI TILES */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { icon: <Wallet className="w-4 h-4 text-amber-400" />, val: cr(b.actualRemainingPurseLakh), lbl: "REMAINING PURSE" },
            { icon: <Users className="w-4 h-4 text-amber-400" />, val: String(b.remainingVacancies), lbl: "VACANCIES" },
            { icon: <Sparkles className="w-4 h-4 text-amber-400" />, val: String(b.remainingOverseasVacancies), lbl: "OVERSEAS SLOTS" },
            { icon: <Layers className="w-4 h-4 text-amber-400" />, val: cr(ar.regularEnvelopeLakh), lbl: "REGULAR ENVELOPE" },
            { icon: <Zap className="w-4 h-4 text-amber-400" />, val: cr(ar.acceleratedReserveLakh), lbl: "ACCELERATED RESERVE" },
            { icon: <Target className="w-4 h-4 text-amber-400" />, val: `${filledMandates.length}/${totalMandates} · ${cr(b.minimumRequiredForUnfulfilledLakh)}`, lbl: "MIN ASSURANCE FLOOR" },
          ].map((k) => (
            <div key={k.lbl} className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] px-3 py-2.5 flex items-center gap-2.5">
              {k.icon}
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-bold tabular-nums text-slate-900 dark:text-white truncate">{k.val}</div>
                <div className="text-[9px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 truncate">{k.lbl}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* MAIN 2-COLUMN BENTO GRID */}
      <div className="grid lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-7 space-y-4">
          {/* 1. Auction Window Strategy (Horizontal Set Timeline) */}
          <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Auction Window Strategy</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Key target sets across the regular window; click any set to open Navigator.</p>
                </div>
              </div>
              <button type="button" onClick={onPlaybook} className="inline-flex items-center gap-1 text-xs font-semibold text-amber-500 hover:underline">
                View full plan <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="mt-4 relative">
              <div className="hidden sm:block absolute top-2 left-6 right-6 h-px bg-slate-200 dark:bg-white/15" aria-hidden="true" />
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {ar.conditionalRoadmap.slice(0, 5).map((step, idx) => {
                  const urgency = step.stance === "primary" || step.stance === "scarcity" ? "High"
                    : step.stance === "recovery" || step.stance === "bargain" ? "Medium" : "Low";
                  const urgCls = urgency === "High"
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30"
                    : urgency === "Medium"
                      ? "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30"
                      : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30";
                  return (
                    <button
                      key={`${step.setNo}-${step.setCode}`}
                      type="button"
                      onClick={() => onRole("", "opener")}
                      className={`group text-left rounded-lg border p-2.5 transition-colors hover:border-amber-400/60 ${
                        idx === 0 ? "border-amber-400/50 bg-amber-500/[0.06]" : "border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02]"
                      }`}
                    >
                      <div className="hidden sm:flex justify-center mb-2">
                        <span className={`w-2.5 h-2.5 rounded-full border ${idx === 0 ? "bg-amber-400 border-amber-300" : "bg-slate-400 dark:bg-slate-600 border-white/20"}`} />
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white text-center">Set {step.setNo} · {step.setCode}</div>
                      <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 text-center line-clamp-2 min-h-[28px]">{step.headline}</div>
                      <div className="mt-2 flex justify-center">
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${urgCls}`}>{urgency}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 2. Conditional Strategy Engine */}
          <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Conditional Strategy Engine</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Simulate gain/miss routes without mutating confirmed auction state.</p>
                </div>
              </div>
              {scenMut.isPending && <span className="text-[11px] text-amber-400">Recalculating…</span>}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {presets.map((p) => {
                const active = activePreset?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPreset(active ? null : p)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "border-amber-400 bg-amber-400 text-slate-950"
                        : "border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:border-amber-400/50"
                    }`}
                  >
                    {p.label} {active ? "✓" : ""}
                  </button>
                );
              })}
            </div>

            {(() => {
              const shown = activePreset ?? presets[0];
              if (!shown) return null;
              return (
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {shown.steps.map((st, i) => (
                    <div key={st.code} className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">{st.code}</span>
                        {i < shown.steps.length - 1 && <ArrowRight className="w-3 h-3 text-slate-400 hidden sm:block" />}
                      </div>
                      <div className="mt-1.5 text-[11px] font-bold text-slate-900 dark:text-white">{st.title}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{st.detail}</div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </section>

          {/* 3. Dynamic Budget Brackets */}
          <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Dynamic Budget Brackets</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{b.roadmapTrigger}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-semibold tabular-nums">
                <span className="rounded border border-slate-200 dark:border-white/15 px-2 py-0.5 text-slate-700 dark:text-slate-200">{cr(totalBracketAlloc)} Allocated</span>
                <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-600 dark:text-amber-300">{cr(b.actualRemainingPurseLakh)} Purse Left</span>
              </div>
            </div>

            <div className="mt-3.5 space-y-2.5">
              {budgetBars.map((bar) => {
                const maxRef = Math.max(100, ...budgetBars.map((x) => x.allocLakh));
                const pct = Math.max(4, Math.min(100, Math.round((bar.allocLakh / maxRef) * 100)));
                return (
                  <div key={bar.id} className="grid grid-cols-12 items-center gap-2 text-xs">
                    <div className="col-span-5 sm:col-span-4 truncate text-slate-700 dark:text-slate-200 font-medium" title={bar.label}>
                      {bar.label}
                    </div>
                    <div className="col-span-4 sm:col-span-6 h-2.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="col-span-3 sm:col-span-2 text-right tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {cr(bar.allocLakh)}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN */}
        <div className="lg:col-span-5 space-y-4">
          {/* 1. Tactical Recruitment Matrix (CSK Pace Pair Matrix OR Franchise Role Matrix) */}
          <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-400" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {team === "CSK" && wr.pacePairs ? "Pace Pair Matrix" : "Tactical Recruitment Matrix"}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {team === "CSK" && wr.pacePairs
                    ? "Complementary Indian + overseas pace combinations across phases."
                    : `${teamName} role combinations & top canonical fits.`}
                </p>
              </div>
            </div>

            {team === "CSK" && wr.pacePairs ? (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-1.5 text-left">Route / Phase</th>
                      <th className="py-1.5 text-left">Indian Option</th>
                      <th className="py-1.5 text-left">Overseas Option</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    <tr>
                      <td className="py-2 font-semibold text-amber-500">Route A (IND PP + OS Death)</td>
                      <td className="py-2">
                        <button type="button" onClick={() => onRole("pace_pair", "pace-pp")} className="hover:underline text-left font-medium">
                          {wr.pacePairs.routeA.indianPool.slice(0, 2).map((x) => x.name).join(" / ") || "—"}
                        </button>
                      </td>
                      <td className="py-2">
                        <button type="button" onClick={() => onRole("pace_pair", "pace-death")} className="hover:underline text-left font-medium">
                          {wr.pacePairs.routeA.overseasPool.slice(0, 2).map((x) => x.name).join(" / ") || "—"}
                        </button>
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 font-semibold text-sky-500 dark:text-sky-300">Route B (IND Death + OS PP)</td>
                      <td className="py-2">
                        <button type="button" onClick={() => onRole("pace_pair", "pace-death")} className="hover:underline text-left font-medium">
                          {wr.pacePairs.routeB.indianPool.slice(0, 2).map((x) => x.name).join(" / ") || "—"}
                        </button>
                      </td>
                      <td className="py-2">
                        <button type="button" onClick={() => onRole("pace_pair", "pace-pp")} className="hover:underline text-left font-medium">
                          {wr.pacePairs.routeB.overseasPool.slice(0, 2).map((x) => x.name).join(" / ") || "—"}
                        </button>
                      </td>
                    </tr>
                    {wr.pacePairs.feasiblePairs.slice(0, 3).map((pair, idx) => (
                      <tr key={`${pair.route}-${pair.indian.name}-${pair.overseas.name}`}>
                        <td className="py-2 font-semibold text-emerald-500 whitespace-nowrap">
                          {idx === 0 ? "Best Auction Pair" : `Option ${idx + 1}`} · {pair.route === "route_a" ? "Route A" : "Route B"}
                        </td>
                        <td colSpan={2} className="py-2 text-slate-600 dark:text-slate-300">
                          <span className="font-semibold text-slate-900 dark:text-white">{pair.indian.name} + {pair.overseas.name}</span>{" "}
                          <span className="text-amber-500 font-semibold">(~{cr(pair.combinedExpectedLakh)})</span>
                          <div className="text-[10px] text-slate-500">{pair.explanation}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-1.5 text-left">Mandate</th>
                      <th className="py-1.5 text-left">Top Target</th>
                      <th className="py-1.5 text-right">Max Bid</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {ar.departments.slice(0, 5).map((d) => (
                      <tr key={d.departmentId} className="hover:bg-amber-500/5 cursor-pointer" onClick={() => onRole(d.departmentId, navPosForDept(d.departmentId, d.departmentLabel))}>
                        <td className="py-1.5 pr-2">
                          <span className="font-semibold text-amber-500 mr-1">{d.priority}</span>
                          <span className="font-medium text-slate-900 dark:text-white">{d.departmentLabel}</span>
                        </td>
                        <td className="py-1.5 text-slate-600 dark:text-slate-300">
                          {d.status === "Filled" ? `Filled: ${d.filledBy[0]?.name}` : (d.topFive[0]?.name ?? "—")}
                        </td>
                        <td className="py-1.5 text-right tabular-nums font-semibold">
                          {d.status === "Filled" ? cr(d.filledBy[0]?.priceLakh ?? 0) : d.topFive[0] ? cr(d.topFive[0].conditionalMaxBidLakh) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 2. Recruitment Assurance */}
          <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recruitment Assurance</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Attainability of filling key roles under live constraints.</p>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-4">
              <AssuranceRing pct={assurancePct} />
              <div className="grid grid-cols-3 gap-3 flex-1">
                <div>
                  <div className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
                    {b.departments.reduce((a, d) => a + d.filledBy.length, 0)}/{b.remainingVacancies + b.departments.reduce((a, d) => a + d.filledBy.length, 0)}
                  </div>
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Confirmed secured</div>
                </div>
                <div>
                  <div className="text-base font-bold tabular-nums text-slate-900 dark:text-white">{b.remainingOverseasVacancies}</div>
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Overseas slots</div>
                </div>
                <div>
                  <div className="text-base font-bold tabular-nums text-slate-900 dark:text-white">{criticalGaps}</div>
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Scarce gaps</div>
                </div>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ar.departments.map((d) => {
                const risk = d.status === "Filled"
                  ? "Secure"
                  : d.attainability === "Scarce"
                    ? (d.currentAllocationLakh < d.originalBracketLakh * 0.5 ? "Critical risk" : "Scarce")
                    : d.attainability === "Moderate"
                      ? (d.currentAllocationLakh < d.originalBracketLakh * 0.5 ? "Financially constrained" : "Competitive")
                      : "Strong supply";
                const tone = risk === "Secure" ? "border-emerald-500/30 text-emerald-500"
                  : risk === "Critical risk" || risk === "Scarce" ? "border-rose-500/30 text-rose-400"
                  : risk === "Financially constrained" || risk === "Competitive" ? "border-amber-500/30 text-amber-400"
                  : "border-sky-500/30 text-sky-400";
                return (
                  <span key={d.departmentId} className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold ${tone}`} title={`${d.departmentLabel}: ${risk}`}>
                    {d.priority} · {risk}
                  </span>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-emerald-600 dark:text-emerald-300 font-medium">
              ● {filledMandates.length === 0
                ? (criticalGaps === 0 ? "Pre-auction — forecast feasibility" : `${criticalGaps} scarce department${criticalGaps === 1 ? "" : "s"} · Pre-auction forecast`)
                : (criticalGaps === 0 ? "On track" : `${criticalGaps} scarce department${criticalGaps === 1 ? "" : "s"}`)} · {filledMandates.length} confirmed secured · {openMandates.length} open · {ar.availabilityContext.note}
            </p>
          </section>

          {/* 3. Nomination Readiness */}
          <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Nomination Readiness</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {filledMandates.length === 0 && !isSimulated ? "Pre-auction provisional · Conditional · " : ""}
                    {wr.nominationRequestsRemaining} configurable requests for unresolved departments.
                  </p>
                </div>
              </div>
              <button type="button" onClick={onPlaybook} className="text-xs font-semibold text-amber-500 hover:underline">
                Manage →
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-2">
              {wr.nominations.slice(0, 6).map((nom, idx) => {
                const topCand = nom.candidates.find((c) => c.poolStatus !== "unavailable" && c.baseFeasible) ?? nom.candidates[0];
                return (
                  <div key={nom.id} className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-2 text-center">
                    <div className="text-[10px] font-bold text-amber-500">Nom {idx + 1}</div>
                    <div className="mt-1 text-[10px] font-semibold text-slate-900 dark:text-white truncate" title={topCand?.name ?? nom.department}>
                      {topCand?.name ?? nom.department}
                    </div>
                    <div className="text-[9px] text-slate-500 dark:text-slate-400 truncate">
                      {filledMandates.length === 0 && !isSimulated && nom.priority !== "Fulfilled" ? `Provisional · ${nom.priority}` : nom.priority}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4. Navigator Handoff */}
          <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Compass className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Navigator Handoff</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Inspect full scouting profiles, ranks &amp; alternatives by role.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const firstOpen = ar.departments.find((d) => d.status !== "Filled") ?? ar.departments[0];
                onRole(firstOpen?.departmentId ?? "", firstOpen ? navPosForDept(firstOpen.departmentId, firstOpen.departmentLabel) : "opener");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 transition-colors"
            >
              Open Recruitment Navigator <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </section>
        </div>
      </div>

      {/* BOTTOM 2-COLUMN SECTION */}
      <div className="grid lg:grid-cols-2 gap-4">
        {/* Set Priorities Before Accelerated */}
        <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4">
          <div className="flex items-center gap-2 mb-3">
            <Flame className="w-4 h-4 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Set Priorities Before Accelerated</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Lock core roles in regular sets while protecting accelerated reserve ({cr(ar.acceleratedReserveLakh)}).</p>
            </div>
          </div>
          <ol className="space-y-2 text-xs">
            {ar.departments.filter((d) => d.status !== "Filled").slice(0, 3).map((d, i) => (
              <li key={d.departmentId} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] px-3 py-2">
                <span className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 font-bold text-[11px] inline-flex items-center justify-center">{i + 1}</span>
                  <b>{d.departmentLabel}</b>
                  <span className="text-slate-500 dark:text-slate-400">({d.topFive[0]?.setCode ?? "Pool"})</span>
                </span>
                <span className="tabular-nums font-semibold text-amber-600 dark:text-amber-300">
                  Target ≤ {cr(d.currentAllocationLakh)}
                </span>
              </li>
            ))}
          </ol>
        </section>

        {/* Market Signals & Withdrawal Intelligence */}
        <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Market Signals &amp; Withdrawal</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Live read on rival demand, supply scarcity &amp; walk-away thresholds.</p>
            </div>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            {wr.activeWithdrawal ? (
              <>
                <li>
                  <b className="text-slate-900 dark:text-white">{wr.activeWithdrawal.playerName}:</b> {wr.activeWithdrawal.recommendedAction} (Walk-away {cr(wr.activeWithdrawal.recommendedWithdrawalThresholdLakh)} · Feasible cap {cr(wr.activeWithdrawal.maxFeasibleBidLakh)}).
                </li>
                <li>{wr.activeWithdrawal.marketPressure.summary}</li>
                <li>{wr.activeWithdrawal.expectedRivalConsequences}</li>
              </>
            ) : (
              <li>No active withdrawal signal for this state; select a player or scenario route to inspect walk-away thresholds.</li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
