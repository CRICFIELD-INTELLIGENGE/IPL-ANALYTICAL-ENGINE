import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Info, Shield, Target, Zap } from "lucide-react";
import { Link } from "wouter";
import { playerSlug } from "@/lib/aggregates";
import type { DnaWindow } from "@/lib/franchise-intelligence-api";
import { panel, Title } from "./hq-shared";
import { FieldingSeasonImpact } from "./fielding-season-impact";

type FieldingSubTab = "overview" | "catching" | "ground" | "keeping" | "pressure" | "matches" | "impact";

export interface FieldingTeamResponse {
  team: { teamId: number; code: string; name: string; color: string };
  window: string;
  windowLabel: string;
  summary: {
    matches: number;
    legalBalls: number;
    registeredErrors: number;
    errorsPer100Balls: number;
    directExtraRuns: number;
    directRunsSaved: number;
    catches: number;
    droppedCatches: number;
    runOuts: number;
    clearMissedRunOuts: number;
    possibleMissedRunOuts: number;
    stumpings: number;
    missedStumpings: number;
    keeperErrors: number;
    groundMisfields: number;
    throwRelayErrors: number;
    boundarySaves: number;
    dropsResultingInSix: number;
    coveragePct: number;
  };
  phaseErrors: { powerplay: number; middle: number; death: number };
  seasonTrend: Array<{
    seasonId: string;
    matches: number;
    legalBalls: number;
    registeredErrors: number;
    errorsPer100Balls: number;
    directExtraRuns: number;
    directRunsSaved: number;
    droppedCatches: number;
    clearMissedRunOuts: number;
    groundMisfields: number;
    throwRelayErrors: number;
    keeperErrors: number;
    boundarySaves: number;
    coveragePct: number;
  }>;
  delta2024to2026: {
    errorCountPctChange: number;
    ratePctChange: number;
    fromRate: number;
    toRate: number;
  } | null;
  leagueComparison2026: Array<{
    teamId: number;
    teamCode: string;
    teamName: string;
    color: string;
    matches: number;
    legalBalls: number;
    registeredErrors: number;
    errorsPer100Balls: number;
    directExtraRuns: number;
    directRunsSaved: number;
    catches: number;
    droppedCatches: number;
    groundMisfields: number;
    throwRelayErrors: number;
    keeperErrors: number;
    boundarySaves: number;
    coveragePct: number;
  }>;
  costlyIncidents: Array<{
    eventId: number;
    matchId: string;
    seasonId: string;
    ballLabel: string;
    phase: string;
    pressureState: string;
    primaryCategory: string;
    subClassification: string;
    tags: string[];
    directRunCost: number | null;
    fieldingPosition: string | null;
    commentaryExcerpt: string | null;
    verificationStatus: string;
    fielderName: string;
    fielderId: number | null;
    batterName: string;
    opponent: string;
    matchDate: string | null;
  }>;
  squadFielders: Array<{
    playerId: number;
    name: string;
    role: string | null;
    matches: number;
    catches: number;
    droppedCatches: number;
    runOuts: number;
    stumpings: number;
    missedStumpings: number;
    keeperErrors: number;
    boundarySaves: number;
    groundSaves: number;
    misfields: number;
    throwingErrors: number;
    directHits: number;
    pressureSaves: number;
    pressureErrors: number;
    directRunsSaved: number;
    directRunsConceded: number;
    fraaDirect: number;
    primaryPosition: string | null;
  }>;
  dropCounterfactuals: Array<{
    impactId: number;
    matchId: string;
    seasonId: string;
    ballLabel: string;
    phase: string;
    subClassification: string;
    fielderName: string;
    batterName: string;
    opponent: string;
    batterScoreWhenDropped: number;
    subsequentRuns: number;
    subsequentBoundaries: number;
    partnershipImpact: number;
    expectedWicketValue: number;
    winProbAfterDrop: number;
    winProbIfCaught: number;
    counterfactualWpDiff: number;
    estimatedCatchProb: number;
    difficultyAdjustedCost: number;
    commentaryExcerpt: string | null;
  }>;
  matchReviews: Array<{
    matchId: string;
    date: string | null;
    opponent: string;
    won: number;
    coveragePct: number;
    totalEvents: number;
    errors: number;
    saves: number;
    drops: number;
    misfields: number;
    directExtraRuns: number;
  }>;
}

const SUB_LABELS: Record<string, string> = {
  drop_resulting_in_six: "Drop → Six",
  dropped_catch: "Dropped Catch",
  misfield: "Ground Misfield",
  fumble: "Fumble",
  overthrow: "Overthrow",
  inaccurate_throw: "Wayward Throw",
  relay_error: "Relay Error",
  clear_missed_chance: "Clear Missed Run-Out",
  possible_missed_chance: "Possible Missed Run-Out",
  missed_stumping: "Missed Stumping",
  handling_error: "Keeper Handling",
  collision: "Collision",
  communication_error: "Communication Error",
};

function KpiCard({ label, value, sub, tone = "neutral" }: { label: string; value: string | number; sub?: string; tone?: "neutral" | "warn" | "good" }) {
  const toneClass =
    tone === "warn" ? "text-rose-300" : tone === "good" ? "text-emerald-300" : "text-white";
  return (
    <div className="rounded-lg border border-white/10 bg-[#081325]/80 p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">{label}</p>
      <p className={`mt-1 text-xl font-black tabular-nums ${toneClass}`}>{value}</p>
      {sub && <p className="mt-0.5 text-[10px] text-white/50">{sub}</p>}
    </div>
  );
}

export function FieldingIntelligenceSection({ team, win }: { team: string; win: DnaWindow }) {
  const [subTab, setSubTab] = useState<FieldingSubTab>("overview");
  const { data, isLoading, error, refetch } = useQuery<FieldingTeamResponse>({
    queryKey: ["fielding-team", team, win],
    queryFn: async ({ signal }) => {
      // Abort on unmount/team change or after 20 s. Manual controller: AbortSignal.any needs Safari 17.4+.
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 20_000);
      signal.addEventListener("abort", () => ctl.abort(), { once: true });
      try {
        const res = await fetch(`/api/fielding/team/${encodeURIComponent(team)}?season=${encodeURIComponent(win)}`, { signal: ctl.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      } finally { clearTimeout(timer); }
    },
    staleTime: 300_000,
    gcTime: 900_000,
    retry: false,
  });

  const nav = (
    <section className={panel} aria-label="Fielding Intelligence sub-pages">
      <Title
        right={
          data ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/30 px-2.5 py-1 text-[10px] font-bold text-white/75">
              <Shield className="h-3 w-3 text-[var(--team-accent)]" />
              {data.team.name} · {data.windowLabel} · {data.summary.coveragePct.toFixed(1)}% commentary coverage
            </span>
          ) : null
        }
      >
        Fielding Intelligence
      </Title>

      <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Fielding Intelligence views">
        {(
          [
            ["overview", "Overview"],
            ["catching", "Catching"],
            ["ground", "Ground Fielding"],
            ["keeping", "Wicketkeeping"],
            ["pressure", "Pressure"],
            ["matches", "Match Review"],
            ["impact", "Season Impact"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={subTab === id}
            onClick={() => setSubTab(id)}
            className={`rounded-md border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
              subTab === id
                ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15 text-white"
                : "border-[#2a4468] bg-[#081325]/60 text-[#8fa2bc] hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );

  // Season Impact has its own data source (API with a static fallback), so it works even if the team warehouse call fails.
  if (subTab === "impact") return <div className="space-y-4">{nav}<FieldingSeasonImpact team={team} /></div>;

  if (isLoading || error || !data) {
    return (
      <div className="space-y-4">
        {nav}
        <section className={panel}>
          {isLoading
            ? <p className="text-xs text-white/60">Loading {team} Fielding Intelligence warehouse…</p>
            : <>
                <p className="text-xs text-rose-300">Unable to load Fielding Intelligence for {team}. Season Impact may still be available.</p>
                <button type="button" className="mt-2 text-xs font-bold text-sky-300 underline" onClick={() => void refetch()}>Retry</button>
              </>}
        </section>
      </div>
    );
  }

  const s = data.summary;
  const maxPhase = Math.max(1, data.phaseErrors.powerplay, data.phaseErrors.middle, data.phaseErrors.death);
  const maxBreakdown = Math.max(1, s.groundMisfields, s.droppedCatches, s.throwRelayErrors, s.keeperErrors, s.clearMissedRunOuts);
  const recent24_26 = data.seasonTrend.filter((r) => r.seasonId === "2024" || r.seasonId === "2025" || r.seasonId === "2026");

  return (
    <div className="space-y-4">
      {nav}

      {/* 1. OVERVIEW */}
      {subTab === "overview" && (
        <div className="space-y-4">
          {/* Core KPI Strip */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <KpiCard label="Registered Errors" value={s.registeredErrors} sub={`${s.matches} matches · ${s.legalBalls} balls`} tone="warn" />
            <KpiCard label="Errors / 100 Balls" value={s.errorsPer100Balls.toFixed(2)} sub="Exposure-normalized rate" />
            <KpiCard label="Direct Extra Runs" value={s.directExtraRuns} sub={`${s.directRunsSaved} runs saved`} tone="warn" />
            <KpiCard label="Documented Drops" value={s.droppedCatches} sub={`${s.dropsResultingInSix} drop → six`} tone="warn" />
            <KpiCard label="Clear Missed Run-Outs" value={s.clearMissedRunOuts} sub={`${s.runOuts} completed run-outs`} />
            <KpiCard label="Ground Misfields" value={s.groundMisfields} sub={`${s.boundarySaves} boundary saves`} />
          </div>

          {/* 2024-2026 Trend & Breakdown */}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className={panel}>
              <Title
                right={
                  data.delta2024to2026 ? (
                    <span className={`text-[11px] font-bold ${data.delta2024to2026.ratePctChange > 0 ? "text-rose-300" : "text-emerald-300"}`}>
                      {data.delta2024to2026.ratePctChange > 0 ? "+" : ""}
                      {data.delta2024to2026.ratePctChange}% rate (2024→2026)
                    </span>
                  ) : null
                }
              >
                Fielding Error Breakdown
              </Title>
              <div className="mt-3 space-y-2.5">
                {[
                  { label: "Ground misfields & fumbles", val: s.groundMisfields, color: "bg-amber-400" },
                  { label: "Dropped catches", val: s.droppedCatches, color: "bg-rose-400" },
                  { label: "Throw / relay errors", val: s.throwRelayErrors, color: "bg-orange-400" },
                  { label: "Keeper handling & missed stumpings", val: s.keeperErrors + s.missedStumpings, color: "bg-sky-400" },
                  { label: "Clear missed run-outs", val: s.clearMissedRunOuts, color: "bg-purple-400" },
                ].map((row) => (
                  <div key={row.label}>
                    <div className="flex justify-between text-xs">
                      <span className="text-white/80">{row.label}</span>
                      <span className="font-bold tabular-nums text-white">{row.val}</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div className={`h-full rounded-full ${row.color}`} style={{ width: `${Math.min(100, (row.val / maxBreakdown) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className={panel}>
              <Title right={<span className="text-[10px] text-white/50">Counts, not exposure-adjusted phase error rates</span>}>
                Phase-wise Errors & 2024–2026 Trend
              </Title>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {(
                  [
                    ["Powerplay (1–6)", data.phaseErrors.powerplay],
                    ["Middle (7–15)", data.phaseErrors.middle],
                    ["Death (16–20)", data.phaseErrors.death],
                  ] as const
                ).map(([label, val]) => (
                  <div key={label} className="rounded-lg border border-white/10 bg-black/25 p-2.5">
                    <p className="text-[10px] text-white/55">{label}</p>
                    <p className="mt-1 text-lg font-black tabular-nums text-white">{val}</p>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-[var(--team-accent)]" style={{ width: `${(val / maxPhase) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              {recent24_26.length > 0 && (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                        <th className="py-1.5">Season</th>
                        <th className="py-1.5 text-right">Errors</th>
                        <th className="py-1.5 text-right">Err / 100b</th>
                        <th className="py-1.5 text-right">Drops</th>
                        <th className="py-1.5 text-right">Extra Runs</th>
                        <th className="py-1.5 text-right">Coverage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent24_26.map((r) => (
                        <tr key={r.seasonId} className="border-b border-white/5">
                          <td className="py-1.5 font-bold text-white">{r.seasonId}</td>
                          <td className="py-1.5 text-right tabular-nums text-rose-300">{r.registeredErrors}</td>
                          <td className="py-1.5 text-right tabular-nums text-white">{r.errorsPer100Balls.toFixed(2)}</td>
                          <td className="py-1.5 text-right tabular-nums text-white/80">{r.droppedCatches}</td>
                          <td className="py-1.5 text-right tabular-nums text-white/80">{r.directExtraRuns}</td>
                          <td className="py-1.5 text-right tabular-nums text-emerald-300">{r.coveragePct.toFixed(1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Benchmark & Coverage Note */}
          <section className={panel}>
            <div className="flex items-start gap-2 text-xs text-white/75">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--team-accent)]" />
              <div className="space-y-1">
                <p>
                  <strong className="text-white">Methodology & Coverage Note:</strong> Completed catches, run-outs and stumpings come from Cricsheet dismissals. Drops, misfields and other errors are found by keyword matching on ball-by-ball commentary ({s.coveragePct.toFixed(1)}% coverage), not video review, so some are misread and unmentioned errors are missed. Unknown direct run costs are stored as <code className="text-white/90">NULL</code> rather than zero.
                </p>
              </div>
            </div>
          </section>

          {/* All 10 Franchises 2026 Comparison */}
          <section className={panel}>
            <Title right={<span className="text-[11px] text-white/55">Consistent definitions & commentary coverage · IPL 2026</span>}>
              All 10 Franchises — Fielding Error Rate Comparison (2026)
            </Title>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                    <th className="py-2">Franchise</th>
                    <th className="py-2 text-right">Matches</th>
                    <th className="py-2 text-right">Errors</th>
                    <th className="py-2 text-right">Err / 100b</th>
                    <th className="py-2 text-right">Drops</th>
                    <th className="py-2 text-right">Misfields</th>
                    <th className="py-2 text-right">Throw Err</th>
                    <th className="py-2 text-right">Extra Runs</th>
                    <th className="py-2 text-right">Bnd Saves</th>
                    <th className="py-2 text-right">Coverage</th>
                  </tr>
                </thead>
                <tbody>
                  {data.leagueComparison2026.map((f) => {
                    const isCurrent = f.teamCode === data.team.code;
                    return (
                      <tr key={f.teamId} className={`border-b border-white/5 ${isCurrent ? "bg-[var(--team-accent)]/15 font-bold" : ""}`}>
                        <td className="py-2 text-white">{f.teamCode}</td>
                        <td className="py-2 text-right tabular-nums text-white/75">{f.matches}</td>
                        <td className="py-2 text-right tabular-nums text-rose-300">{f.registeredErrors}</td>
                        <td className="py-2 text-right tabular-nums text-white">{f.errorsPer100Balls.toFixed(2)}</td>
                        <td className="py-2 text-right tabular-nums text-white/80">{f.droppedCatches}</td>
                        <td className="py-2 text-right tabular-nums text-white/80">{f.groundMisfields}</td>
                        <td className="py-2 text-right tabular-nums text-white/80">{f.throwRelayErrors}</td>
                        <td className="py-2 text-right tabular-nums text-amber-300">{f.directExtraRuns}</td>
                        <td className="py-2 text-right tabular-nums text-emerald-300">{f.boundarySaves}</td>
                        <td className="py-2 text-right tabular-nums text-white/60">{f.coveragePct.toFixed(1)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Costly Fielding Incidents */}
          <section className={panel}>
            <Title right={<span className="text-[11px] text-white/55">Commentary-derived & verified incidents</span>}>
              Costly Fielding Incidents
            </Title>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                    <th className="py-2">Opponent</th>
                    <th className="py-2">Ball</th>
                    <th className="py-2">Fielder</th>
                    <th className="py-2">Event</th>
                    <th className="py-2 text-right">Direct Cost</th>
                    <th className="py-2">Excerpt</th>
                  </tr>
                </thead>
                <tbody>
                  {data.costlyIncidents.slice(0, 12).map((inc) => (
                    <tr key={inc.eventId} className="border-b border-white/5 align-top">
                      <td className="py-2 font-bold text-white">{inc.opponent}</td>
                      <td className="py-2 tabular-nums text-white/75">{inc.ballLabel}</td>
                      <td className="py-2 text-white">
                        {inc.fielderId ? (
                          <Link href={`/players/${playerSlug(inc.fielderName)}`} className="hover:text-[var(--team-accent)] underline decoration-white/20">
                            {inc.fielderName}
                          </Link>
                        ) : (
                          inc.fielderName
                        )}
                      </td>
                      <td className="py-2">
                        <span className="inline-flex rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                          {SUB_LABELS[inc.subClassification] ?? inc.subClassification}
                        </span>
                      </td>
                      <td className="py-2 text-right tabular-nums text-amber-300">
                        {inc.directRunCost !== null ? `+${inc.directRunCost}r` : "—"}
                      </td>
                      <td className="max-w-md py-2 text-[11px] text-white/65">{inc.commentaryExcerpt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* 2. CATCHING */}
      {subTab === "catching" && (
        <section className={panel}>
          <Title right={<span className="text-[11px] text-white/55">P0 catches + P1 commentary-derived drops</span>}>
            Catching Intelligence — {data.team.code}
          </Title>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard label="Completed Catches" value={s.catches} tone="good" />
            <KpiCard label="Documented Drops" value={s.droppedCatches} tone="warn" />
            <KpiCard label="Drops → Six" value={s.dropsResultingInSix} tone="warn" />
            <KpiCard
              label="Observed Conversion"
              value={s.catches + s.droppedCatches > 0 ? `${((s.catches / (s.catches + s.droppedCatches)) * 100).toFixed(1)}%` : "—"}
              sub="Subject to commentary coverage"
            />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                  <th className="py-2">Player</th>
                  <th className="py-2 text-right">Matches</th>
                  <th className="py-2 text-right">Catches</th>
                  <th className="py-2 text-right">Drops</th>
                  <th className="py-2 text-right">FRAA Direct</th>
                  <th className="py-2">Primary Zone</th>
                </tr>
              </thead>
              <tbody>
                {data.squadFielders.map((p) => (
                  <tr key={p.playerId} className="border-b border-white/5">
                    <td className="py-2 font-semibold text-white">
                      <Link href={`/players/${playerSlug(p.name)}`} className="hover:text-[var(--team-accent)]">
                        {p.name}
                      </Link>
                    </td>
                    <td className="py-2 text-right tabular-nums text-white/75">{p.matches}</td>
                    <td className="py-2 text-right tabular-nums text-emerald-300">{p.catches}</td>
                    <td className="py-2 text-right tabular-nums text-rose-300">{p.droppedCatches}</td>
                    <td className={`py-2 text-right tabular-nums font-bold ${p.fraaDirect >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                      {p.fraaDirect > 0 ? `+${p.fraaDirect.toFixed(1)}` : p.fraaDirect.toFixed(1)}
                    </td>
                    <td className="py-2 text-white/65">{p.primaryPosition ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 3. GROUND FIELDING */}
      {subTab === "ground" && (
        <section className={panel}>
          <Title>Ground Fielding & Throwing — {data.team.code}</Title>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard label="Boundary Saves" value={s.boundarySaves} tone="good" />
            <KpiCard label="Direct Runs Saved" value={s.directRunsSaved} tone="good" />
            <KpiCard label="Ground Misfields" value={s.groundMisfields} tone="warn" />
            <KpiCard label="Throw / Relay Errors" value={s.throwRelayErrors} tone="warn" />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                  <th className="py-2">Player</th>
                  <th className="py-2 text-right">Bnd Saves</th>
                  <th className="py-2 text-right">Clean Stops</th>
                  <th className="py-2 text-right">Direct Hits</th>
                  <th className="py-2 text-right">Misfields</th>
                  <th className="py-2 text-right">Throw Err</th>
                  <th className="py-2 text-right">Runs Saved</th>
                </tr>
              </thead>
              <tbody>
                {data.squadFielders.map((p) => (
                  <tr key={p.playerId} className="border-b border-white/5">
                    <td className="py-2 font-semibold text-white">{p.name}</td>
                    <td className="py-2 text-right tabular-nums text-emerald-300">{p.boundarySaves}</td>
                    <td className="py-2 text-right tabular-nums text-white/80">{p.groundSaves}</td>
                    <td className="py-2 text-right tabular-nums text-sky-300">{p.directHits}</td>
                    <td className="py-2 text-right tabular-nums text-rose-300">{p.misfields}</td>
                    <td className="py-2 text-right tabular-nums text-amber-300">{p.throwingErrors}</td>
                    <td className="py-2 text-right tabular-nums text-emerald-300">{p.directRunsSaved}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 4. WICKETKEEPING */}
      {subTab === "keeping" && (
        <section className={panel}>
          <Title>Wicketkeeping Intelligence — {data.team.code}</Title>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard label="Stumpings" value={s.stumpings} tone="good" />
            <KpiCard label="Missed Stumpings" value={s.missedStumpings} tone="warn" />
            <KpiCard label="Handling Errors" value={s.keeperErrors} tone="warn" />
            <KpiCard label="Completed Run-Outs" value={s.runOuts} tone="good" />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                  <th className="py-2">Keeper / Fielder</th>
                  <th className="py-2 text-right">Catches</th>
                  <th className="py-2 text-right">Stumpings</th>
                  <th className="py-2 text-right">Missed Stumpings</th>
                  <th className="py-2 text-right">Handling Errors</th>
                </tr>
              </thead>
              <tbody>
                {data.squadFielders
                  .filter((p) => p.stumpings > 0 || p.missedStumpings > 0 || p.keeperErrors > 0 || p.primaryPosition === "Wicketkeeper")
                  .map((p) => (
                    <tr key={p.playerId} className="border-b border-white/5">
                      <td className="py-2 font-semibold text-white">{p.name}</td>
                      <td className="py-2 text-right tabular-nums text-white">{p.catches}</td>
                      <td className="py-2 text-right tabular-nums text-emerald-300">{p.stumpings}</td>
                      <td className="py-2 text-right tabular-nums text-rose-300">{p.missedStumpings}</td>
                      <td className="py-2 text-right tabular-nums text-amber-300">{p.keeperErrors}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 5. PRESSURE & COST OF DROPPED CATCHES */}
      {subTab === "pressure" && (
        <section className={panel}>
          <Title right={<span className="text-[11px] text-white/55">Approximate model · not calibrated</span>}>
            Pressure Fielding & Cost of Dropped Catches — {data.team.code}
          </Title>
          <p className="mt-2 text-[11px] text-white/60">
            Model estimates. Win probabilities come from a hand-set formula on runs, overs and required rate that has not been fitted or checked against match results; treat the swing as a rough guide only. The cost column weights it by the league's observed catch rate for the season, not by how hard this chance was (no tracking data). Subsequent runs are the reprieved batter's own later runs. For an NRR view with each effect kept separate, see Season Impact.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                  <th className="py-2">Opp</th>
                  <th className="py-2">Ball</th>
                  <th className="py-2">Batter (Score)</th>
                  <th className="py-2">Fielder</th>
                  <th className="py-2 text-right">Subseq. Runs</th>
                  <th className="py-2 text-right">WP Drop→Caught</th>
                  <th className="py-2 text-right">WP Swing</th>
                  <th className="py-2 text-right">Diff-Adj Cost</th>
                </tr>
              </thead>
              <tbody>
                {data.dropCounterfactuals.map((dc) => (
                  <tr key={dc.impactId} className="border-b border-white/5">
                    <td className="py-2 font-bold text-white">{dc.opponent}</td>
                    <td className="py-2 tabular-nums text-white/75">{dc.ballLabel}</td>
                    <td className="py-2 text-white">
                      {dc.batterName} <span className="text-white/55">({dc.batterScoreWhenDropped}*)</span>
                    </td>
                    <td className="py-2 text-white/85">{dc.fielderName}</td>
                    <td className="py-2 text-right tabular-nums text-amber-300">+{dc.subsequentRuns} ({dc.subsequentBoundaries}b)</td>
                    <td className="py-2 text-right tabular-nums text-white/75">
                      {dc.winProbAfterDrop}% → {dc.winProbIfCaught}%
                    </td>
                    <td className="py-2 text-right tabular-nums font-bold text-rose-300">{dc.counterfactualWpDiff} pp</td>
                    <td className="py-2 text-right tabular-nums font-bold text-rose-200">{dc.difficultyAdjustedCost} pp</td>
                  </tr>
                ))}
                {data.dropCounterfactuals.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-4 text-center text-white/55">
                      No documented dropped-catch counterfactuals in this window.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 6. MATCH REVIEW */}
      {subTab === "matches" && (
        <section className={panel}>
          <Title>2026 Match-by-Match Fielding Review — {data.team.code}</Title>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                  <th className="py-2">Date</th>
                  <th className="py-2">Opponent</th>
                  <th className="py-2">Result</th>
                  <th className="py-2 text-right">Errors</th>
                  <th className="py-2 text-right">Drops</th>
                  <th className="py-2 text-right">Misfields</th>
                  <th className="py-2 text-right">Saves</th>
                  <th className="py-2 text-right">Extra Runs</th>
                  <th className="py-2 text-right">Coverage</th>
                </tr>
              </thead>
              <tbody>
                {data.matchReviews.map((m) => (
                  <tr key={m.matchId} className="border-b border-white/5">
                    <td className="py-2 tabular-nums text-white/70">{m.date ?? "—"}</td>
                    <td className="py-2 font-bold text-white">
                      <Link href={`/match/${m.matchId}`} className="hover:text-[var(--team-accent)] underline decoration-white/20">
                        vs {m.opponent}
                      </Link>
                    </td>
                    <td className="py-2">
                      {m.won ? (
                        <span className="inline-flex items-center gap-1 text-emerald-300"><CheckCircle2 className="h-3 w-3" /> W</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-300"><AlertTriangle className="h-3 w-3" /> L</span>
                      )}
                    </td>
                    <td className="py-2 text-right tabular-nums text-rose-300">{m.errors}</td>
                    <td className="py-2 text-right tabular-nums text-white/80">{m.drops}</td>
                    <td className="py-2 text-right tabular-nums text-white/80">{m.misfields}</td>
                    <td className="py-2 text-right tabular-nums text-emerald-300">{m.saves}</td>
                    <td className="py-2 text-right tabular-nums text-amber-300">{m.directExtraRuns}</td>
                    <td className="py-2 text-right tabular-nums text-white/60">{m.coveragePct.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
