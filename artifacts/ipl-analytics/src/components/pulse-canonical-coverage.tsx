// Canonical IPL 2027 Live Auction Coverage for Pulse: reads exclusively from /api/auction-plan/pulse-coverage
// (confirmed official state only — never mock/scenario events).
import { useQuery } from "@tanstack/react-query";
import { Activity, Radio, Sparkles, Wallet } from "lucide-react";
import { TeamLogo } from "@/components/team-logo";
import { apiGet } from "@/lib/discovery-api";

interface PulseCoveragePayload {
  status: string;
  phase: string;
  lastConfirmedAt: string;
  sourceStatus: string;
  totals: {
    sold: number;
    unsold: number;
    totalSpentLakh: number;
    totalRemainingPurseLakh: number;
    totalVacancies: number;
  };
  franchises: {
    team: string;
    startingPurseLakh: number;
    spentLakh: number;
    remainingPurseLakh: number;
    acquiredCount: number;
    remainingSlots: number;
    remainingOverseasSlots: number;
    fulfilledRoles: string[];
    unresolvedRoles: string[];
  }[];
  feed: {
    seq: number;
    type: string;
    srNo: number;
    playerName: string;
    setCode: string;
    team: string | null;
    priceLakh: number | null;
    source: string;
  }[];
  insights: { label: string; text: string }[];
}

const cr = (lakh: number) => `₹${(lakh / 100).toFixed(2)} Cr`;

export function PulseCanonicalCoverage() {
  const q = useQuery({
    queryKey: ["pulse-canonical-coverage"],
    queryFn: () => apiGet<PulseCoveragePayload>("/api/auction-plan/pulse-coverage"),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  if (!q.data) return null;
  const d = q.data;

  return (
    <section className="rounded-[20px] border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1020] p-4 sm:p-5 space-y-4 shadow-sm dark:shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Radio className="w-4 h-4 text-rose-500" />
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              IPL 2027 Canonical Auction Coverage
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-white/60">
              {d.status} · Source: {d.sourceStatus} · Last sync {new Date(d.lastConfirmedAt).toLocaleDateString()}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-xs tabular-nums">
          <span className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1">
            Sold: <b>{d.totals.sold}</b> · Unsold: <b>{d.totals.unsold}</b>
          </span>
          <span className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1 inline-flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5 text-amber-400" />
            Remaining: <b>{cr(d.totals.totalRemainingPurseLakh)}</b> ({d.totals.totalVacancies} slots)
          </span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
          <table className="w-full text-xs tabular-nums">
            <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-white/50 border-b border-slate-200 dark:border-white/10">
              <tr>
                <th className="px-2.5 py-2 text-left">Franchise</th>
                <th className="px-2.5 py-2 text-left">Remaining Purse</th>
                <th className="px-2.5 py-2 text-left">Spent</th>
                <th className="px-2.5 py-2 text-left">Vacancies (OS)</th>
                <th className="px-2.5 py-2 text-left">Key Unresolved Roles</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {d.franchises.map((f) => (
                <tr key={f.team}>
                  <td className="px-2.5 py-1.5 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <TeamLogo team={f.team} size="w-4 h-4" />
                      {f.team}
                    </span>
                  </td>
                  <td className="px-2.5 py-1.5 font-semibold text-slate-900 dark:text-white">{cr(f.remainingPurseLakh)}</td>
                  <td className="px-2.5 py-1.5 text-slate-500">{cr(f.spentLakh)}</td>
                  <td className="px-2.5 py-1.5">{f.remainingSlots} ({f.remainingOverseasSlots} OS)</td>
                  <td className="px-2.5 py-1.5 text-[11px] text-slate-500 dark:text-white/60 truncate max-w-[260px]">
                    {f.unresolvedRoles.slice(0, 2).join(" · ") || "All primary filled"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
              <Activity className="w-3.5 h-3.5 text-amber-400" />
              <span>Confirmed Event Feed</span>
            </div>
            {d.feed.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-white/60">
                No confirmed auction sales or passes recorded yet. Live confirmed updates will stream here automatically.
              </p>
            ) : (
              <ul className="space-y-1.5 text-[11px]">
                {d.feed.slice(0, 6).map((ev) => (
                  <li key={ev.seq} className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 dark:text-white truncate">{ev.playerName} ({ev.setCode})</span>
                    <span className="text-amber-500 font-semibold shrink-0">
                      {ev.type === "sold" && ev.team && ev.priceLakh != null ? `${ev.team} ${cr(ev.priceLakh)}` : ev.type}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-amber-400/30 bg-amber-400/[0.04] p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-500">
              <Sparkles className="w-3.5 h-3.5" />
              <span>CricField Live Analysis</span>
            </div>
            {d.insights.map((ins) => (
              <p key={ins.label} className="text-[11px] text-slate-600 dark:text-white/75">
                <b className="text-slate-900 dark:text-white">{ins.label}:</b> {ins.text}
              </p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
