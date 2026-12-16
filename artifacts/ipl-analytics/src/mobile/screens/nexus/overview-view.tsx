import { Layers, Radio, Shield, Users, Wallet } from "lucide-react";
import { TeamLogo } from "@/components/team-logo";
import { cr, pct, type Nexus } from "@/lib/auction-nexus";
import { CODE_NAMES } from "@/lib/team-palette";
import type { LiveFeedView } from "@/lib/live-auction-sync";
import type { PulseHookResult } from "@/lib/pulse-helpers";

export function MobileNexusOverview({
  n,
  team,
  liveFeed,
  pulse,
  onGo,
}: {
  n: Nexus;
  team: string;
  liveFeed?: LiveFeedView;
  pulse: PulseHookResult;
  onGo: (tab: string) => void;
}) {
  const t = n.teams.find((x) => x.team === team) ?? n.teams[0];
  const intel = pulse.intel;
  const availableCount = pulse.model.pending;
  const statusLabel = liveFeed?.auctionCompleted
    ? "COMPLETED"
    : liveFeed?.auctionStarted || pulse.model.sold > 0
      ? "LIVE"
      : "PRE-AUCTION";
  const statusCls =
    statusLabel === "LIVE"
      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
      : statusLabel === "COMPLETED"
        ? "border-sky-500/40 bg-sky-500/15 text-sky-300"
        : "border-amber-400/40 bg-amber-400/15 text-amber-300";

  return (
    <div className="space-y-3">
      {/* Auction Status & Summary */}
      <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="text-sm font-black uppercase tracking-tight text-white">Market Overview</h2>
          </div>
          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black ${statusCls}`}>
            {statusLabel === "LIVE" && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />}
            {statusLabel}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Registered / Avail</div>
            <div className="text-base font-black text-white mt-0.5">
              {n.market.candidates} <span className="text-xs font-semibold text-amber-400">/ {availableCount}</span>
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Auction Sets</div>
            <div className="text-base font-black text-white mt-0.5">{n.market.sets} Sets</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Total Purse</div>
            <div className="text-base font-black text-emerald-400 mt-0.5">{cr(n.market.purseLakh)}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Vacancies (OS)</div>
            <div className="text-base font-black text-white mt-0.5">
              {n.market.slots} <span className="text-xs text-slate-400">({n.market.overseasSlots} OS)</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-white/10">
          <span>Simulations: <b className="text-white">{n.runs.valid.toLocaleString("en-IN")}</b></span>
          <span>Expected sold: <b className="text-white">~{n.market.expectedSold}</b></span>
          <span>Est. spend: <b className="text-amber-300">{cr(n.market.expectedSpendLakh)}</b></span>
        </div>
      </section>

      {/* Selected Franchise Snapshot */}
      {t && (
        <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <TeamLogo team={t.team} size="w-8 h-8 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-black text-white truncate">{CODE_NAMES[t.team] ?? t.team}</div>
                <div className="text-[11px] text-slate-400">{t.squad} in squad · {t.slots} slots ({t.overseasSlots} OS)</div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[9.5px] uppercase text-slate-400">Purse</div>
              <div className="text-sm font-black text-emerald-400 tabular-nums">{cr(t.purseLakh)}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onGo("strategy")}
              className="min-h-[42px] rounded-xl bg-amber-400 px-3 py-2 text-xs font-black text-slate-950 flex items-center justify-center gap-1.5"
            >
              <Shield className="w-3.5 h-3.5" /> {t.team} Strategy
            </button>
            <button
              type="button"
              onClick={() => onGo("live")}
              className="min-h-[42px] rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-bold text-white flex items-center justify-center gap-1.5"
            >
              <Radio className="w-3.5 h-3.5 text-rose-400" /> Live Room
            </button>
          </div>
        </section>
      )}

      {/* Demand & Supply Indicators */}
      {intel?.marketIntel?.roleDemand && intel.marketIntel.roleDemand.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-amber-400" /> Demand vs Supply
            </h3>
            <button type="button" onClick={() => onGo("competition")} className="text-[11px] font-semibold text-amber-400">
              Competition →
            </button>
          </div>
          <div className="space-y-1.5">
            {intel.marketIntel.roleDemand.slice(0, 4).map((r) => (
              <div key={r.role} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-xs">
                <span className="font-semibold text-white truncate">{r.role}</span>
                <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                  {r.openMandatesAcrossLeague} needs · {r.availableCount} avail ·{" "}
                  <b className={r.scarcityLevel === "Critical" ? "text-rose-400" : r.scarcityLevel === "Tight" ? "text-amber-400" : "text-emerald-400"}>
                    {r.scarcityLevel}
                  </b>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Upcoming Sets */}
      <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-amber-400" /> Upcoming Sets
          </h3>
          <button type="button" onClick={() => onGo("sets")} className="text-[11px] font-semibold text-amber-400">
            All {n.sets.length} Sets →
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {n.sets.slice(0, 12).map((s) => (
            <button
              key={s.setNo}
              type="button"
              onClick={() => onGo("sets")}
              className="min-w-[112px] shrink-0 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-left"
            >
              <div className="text-xs font-black text-white">Set {s.setNo} · {s.code}</div>
              <div className="text-[10.5px] text-slate-400 mt-0.5">{s.players.length} players</div>
              <div className="text-[10.5px] font-mono text-amber-300 mt-1">~{s.expectedSold.toFixed(0)} sold</div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
