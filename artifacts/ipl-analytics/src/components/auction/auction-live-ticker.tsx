import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { Gavel, Radio, Sparkles, Wallet } from "lucide-react";
import { TeamLogo } from "@/components/team-logo";
import { pulseMoney } from "@/lib/pulse-auction";
import type { AuctionCampaignMode } from "@/lib/auction-campaign";
import type { PulseHookResult } from "@/lib/pulse-helpers";
import type { LiveFeedView } from "@/lib/live-auction-sync";

export function AuctionLiveTicker({
  mode,
  pulse,
  liveFeed,
  countdownLabel,
}: {
  mode: AuctionCampaignMode;
  pulse: PulseHookResult;
  liveFeed?: LiveFeedView;
  countdownLabel?: string;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  const intel = pulse.intel;
  const onBlock = intel?.onBlockIntel;
  const recentSales = intel?.postSaleIntel ?? [];
  const upcoming = intel?.marketIntel?.mostContestedUpcoming ?? [];
  const teams = pulse.model.teams;

  // Gentle auto-scroll that respects prefers-reduced-motion and pauses on user interaction.
  useEffect(() => {
    const el = railRef.current;
    if (!el || typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (paused) return;

    const timer = window.setInterval(() => {
      if (!el || el.scrollWidth <= el.clientWidth + 8) return;
      if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) {
        el.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        el.scrollBy({ left: 1, behavior: "auto" });
      }
    }, 36);
    return () => window.clearInterval(timer);
  }, [paused]);

  const statusText =
    mode === "live"
      ? "LIVE NOW"
      : mode === "post"
        ? "AUCTION COMPLETE"
        : countdownLabel
          ? `PRE-AUCTION · ${countdownLabel}`
          : "AUCTION DAY";

  const statusTone =
    mode === "live"
      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
      : mode === "post"
        ? "border-sky-500/40 bg-sky-500/15 text-sky-300"
        : "border-amber-400/40 bg-amber-400/15 text-amber-300";

  return (
    <div
      className="w-full rounded-2xl border border-white/10 bg-[#081322]/95 px-2.5 py-2 shadow-lg"
      aria-label="Live auction ticker"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div
        ref={railRef}
        className="no-scrollbar flex items-center gap-2 overflow-x-auto whitespace-nowrap"
      >
        <Link
          href="/pulse"
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-black uppercase tracking-wider ${statusTone}`}
        >
          {mode === "live" ? (
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          ) : (
            <Radio className="w-3.5 h-3.5" />
          )}
          <span>{statusText}</span>
        </Link>

        {onBlock && (
          <Link
            href="/pulse?tab=Live+Auction"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-white hover:border-amber-400"
          >
            <Gavel className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="text-amber-300 font-bold">On Block:</span>
            <span>{onBlock.name}</span>
            <span className="font-mono text-emerald-400">
              {onBlock.currentBidLakh != null
                ? `${pulseMoney(onBlock.currentBidLakh)}${onBlock.currentBidder ? ` (${onBlock.currentBidder})` : ""}`
                : `Base ${pulseMoney(onBlock.basePriceLakh)}`}
            </span>
          </Link>
        )}

        {recentSales.slice(0, 5).map((s) => (
          <Link
            key={`sale-${s.srNo}`}
            href="/pulse?tab=Results"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white hover:border-emerald-400/50"
          >
            <TeamLogo team={s.team} size="w-4 h-4 shrink-0" />
            <span className="font-bold">{s.name}</span>
            <span className="text-white/50">→</span>
            <span className="font-semibold">{s.team}</span>
            <span className="font-mono font-bold text-emerald-400">{pulseMoney(s.priceLakh)}</span>
          </Link>
        ))}

        {recentSales.length === 0 &&
          upcoming.slice(0, 4).map((u) => (
            <Link
              key={`up-${u.srNo}`}
              href="/pulse?tab=Player+Pool"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white/90 hover:border-amber-400/50"
            >
              <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="font-semibold">{u.name}</span>
              <span className="text-white/50">({u.setCode})</span>
              <span className="font-mono text-amber-300">
                Est. {pulseMoney(u.expectedRangeLakh[0])}–{pulseMoney(u.expectedRangeLakh[1])}
              </span>
            </Link>
          ))}

        {teams.slice(0, 10).map((t) => (
          <Link
            key={`purse-${t.code}`}
            href="/pulse?tab=Franchises"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-white/25"
          >
            <TeamLogo team={t.code} size="w-4 h-4 shrink-0" />
            <span className="font-bold">{t.code}</span>
            <Wallet className="w-3 h-3 text-slate-400 shrink-0" />
            <span className="font-mono text-emerald-400">
              {t.remaining != null ? pulseMoney(t.remaining) : "—"}
            </span>
          </Link>
        ))}

        {liveFeed?.lastConfirmedUpdate && (
          <Link
            href="/pulse"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/10 px-2.5 py-1.5 text-[10.5px] font-mono text-slate-400"
          >
            Updated {new Date(liveFeed.lastConfirmedUpdate).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </Link>
        )}
      </div>
    </div>
  );
}
