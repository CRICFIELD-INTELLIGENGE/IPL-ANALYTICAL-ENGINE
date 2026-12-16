import { Link } from "wouter";
import { ArrowRight, Gavel, Sparkles } from "lucide-react";
import { PlayerAvatar } from "@/components/player-avatar";
import { TeamLogo } from "@/components/team-logo";
import { pulseMoney } from "@/lib/pulse-auction";
import type { PulseHookResult } from "@/lib/pulse-helpers";

export function AuctionLatestResultsSection({ pulse }: { pulse: PulseHookResult }) {
  const intel = pulse.intel;
  const sales = intel?.postSaleIntel?.slice(0, 3) ?? [];
  const upcoming = intel?.marketIntel?.mostContestedUpcoming?.slice(0, 3) ?? [];
  const hasSales = sales.length > 0;

  return (
    <section
      aria-label={hasSales ? "Latest auction results" : "Upcoming auction players"}
      className="rounded-[24px] border border-white/10 bg-[#081322] p-4 sm:p-5 shadow-xl space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
            {hasSales ? <Gavel className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black uppercase tracking-tight text-white">
              {hasSales ? "Latest Auction Results" : "Upcoming Watchlist · Predictions"}
            </h2>
            <p className="text-[11px] text-slate-400">
              {hasSales
                ? "Most recent confirmed signings and tactical fits."
                : "Top contested eligible players before the hammer drops (CricField prediction)."}
            </p>
          </div>
        </div>
        <Link
          href="/pulse"
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-amber-300 transition-colors min-h-[38px]"
        >
          View Live Auction <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {hasSales ? (
        <div className="grid gap-2.5 sm:grid-cols-3">
          {sales.map((s) => (
            <Link
              key={s.srNo}
              href="/pulse?tab=Results"
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 hover:border-emerald-400/50 transition-colors min-w-0"
            >
              <PlayerAvatar
                pool="auction-2027"
                name={s.name}
                auctionLot={s.srNo}
                className="w-11 h-11 rounded-xl overflow-hidden shrink-0 bg-white/10"
                imgClassName="w-full h-full object-cover object-top"
                disableHover
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-black text-white truncate">{s.name}</div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-300 mt-0.5">
                  <TeamLogo team={s.team} size="w-4 h-4 shrink-0" />
                  <span className="font-bold">{s.team}</span>
                  <span className="font-mono font-bold text-emerald-400">{pulseMoney(s.priceLakh)}</span>
                </div>
                {s.mandateFulfilled && (
                  <div className="text-[10px] text-slate-400 truncate mt-0.5">{s.mandateFulfilled}</div>
                )}
              </div>
            </Link>
          ))}
        </div>
      ) : upcoming.length > 0 ? (
        <div className="grid gap-2.5 sm:grid-cols-3">
          {upcoming.map((u) => (
            <Link
              key={u.srNo}
              href="/pulse?tab=Player+Pool"
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 hover:border-amber-400/50 transition-colors min-w-0"
            >
              <PlayerAvatar
                pool="auction-2027"
                name={u.name}
                auctionLot={u.srNo}
                className="w-11 h-11 rounded-xl overflow-hidden shrink-0 bg-white/10"
                imgClassName="w-full h-full object-cover object-top"
                disableHover
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-black text-white truncate">{u.name}</span>
                  <span className="text-[9.5px] font-mono uppercase text-purple-300 shrink-0">Prediction</span>
                </div>
                <div className="text-[11px] font-mono font-bold text-amber-300 mt-0.5">
                  {pulseMoney(u.expectedRangeLakh[0])}–{pulseMoney(u.expectedRangeLakh[1])}
                </div>
                <div className="text-[10px] text-slate-400 truncate mt-0.5">
                  {u.setCode} · {u.topBidders.slice(0, 3).join(", ") || `${u.biddersCount} bidders`}
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="text-xs text-slate-400 py-2">
          Live results and upcoming nominations appear here as the auction progresses.
        </div>
      )}
    </section>
  );
}
