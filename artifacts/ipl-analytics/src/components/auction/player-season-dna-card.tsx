import { useState } from "react";
import { Link } from "wouter";
import { Activity, ArrowRight, Target } from "lucide-react";
import { usePlayerDna } from "@/lib/franchise-intelligence-api";
import { strategyHref } from "@/lib/squad-hq-model";

export function PlayerSeasonDnaCard({ playerName }: { playerName?: string }) {
  const { data, isLoading } = usePlayerDna(playerName);
  const [windowKey, setWindowKey] = useState<"2026" | "2025_2026">("2026");

  if (isLoading || !data) return null;
  const entries = data.seasons[windowKey] ?? [];
  const fallbackEntries = entries.length ? entries : data.seasons["2025_2026"] ?? [];
  const hasAnything = fallbackEntries.length > 0 || data.departures.length > 0 || Boolean(data.auctionProfile);
  if (!hasAnything) return null;

  const activeEntries = entries.length ? entries : fallbackEntries;
  const activeLabel = entries.length && windowKey === "2026" ? "2026 Season" : "2025–2026 Cycle";

  return (
    <section
      aria-label="Season Tactical DNA and Deployment"
      className="rounded-[10px] border border-[#1d3456] bg-[linear-gradient(160deg,#0d1c33,#0a1629)] p-4 sm:p-5 space-y-4 mt-4 shadow-[0_6px_24px_#0005]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1d3456] pb-3">
        <div>
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-lime-300">
            <Activity className="w-3.5 h-3.5" />
            Season Tactical DNA &amp; Deployment ({activeLabel})
          </div>
          <p className="text-[11px] text-white/60 mt-0.5">
            Computed from {data.sourceDb} · mapped to Squad HQ &amp; 2027 Auction Intelligence
          </p>
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Season DNA window">
          {(
            [
              ["2026", "2026"],
              ["2025_2026", "2025–2026"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setWindowKey(k)}
              aria-pressed={windowKey === k}
              className={`rounded-[6px] border px-2.5 py-1 text-xs font-semibold transition-colors ${
                windowKey === k
                  ? "border-lime-400/60 bg-lime-400/15 text-lime-200"
                  : "border-[#173140] bg-[#04111b] text-white/65 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {activeEntries.length > 0 && (
        <div className="space-y-3">
          {activeEntries.map((e) => (
            <div key={e.team} className="rounded-[9px] border border-white/10 bg-white/[0.02] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Franchise Deployment · {e.team}</span>
                <Link
                  href={`/squad-hq/${e.team}?tab=overview`}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:underline"
                >
                  Open {e.team} Squad HQ <ArrowRight className="w-3 h-3" />
                </Link>
              </div>

              {e.batting && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
                  <div className="rounded bg-white/[0.03] p-2">
                    <div className="text-[10px] text-white/50">Runs (Inns)</div>
                    <div className="font-mono font-bold text-white">{e.batting.runs} ({e.batting.innings})</div>
                  </div>
                  <div className="rounded bg-white/[0.03] p-2">
                    <div className="text-[10px] text-white/50">Strike Rate</div>
                    <div className="font-mono font-bold text-sky-300">{e.batting.sr}</div>
                  </div>
                  <div className="rounded bg-white/[0.03] p-2">
                    <div className="text-[10px] text-white/50">Avg Entry Ov</div>
                    <div className="font-mono font-bold text-white">{e.batting.avgEntryOver}</div>
                  </div>
                  <div className="rounded bg-white/[0.03] p-2">
                    <div className="text-[10px] text-white/50">PP SR</div>
                    <div className="font-mono font-bold text-white">{e.batting.ppSR ?? "—"}</div>
                  </div>
                  <div className="rounded bg-white/[0.03] p-2">
                    <div className="text-[10px] text-white/50">Mid SR</div>
                    <div className="font-mono font-bold text-white">{e.batting.midSR ?? "—"}</div>
                  </div>
                  <div className="rounded bg-white/[0.03] p-2">
                    <div className="text-[10px] text-white/50">Death SR</div>
                    <div className="font-mono font-bold text-amber-300">{e.batting.deathSR ?? "—"}</div>
                  </div>
                </div>
              )}

              {e.bowling && (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-xs">
                    <div className="rounded bg-white/[0.03] p-2">
                      <div className="text-[10px] text-white/50">Overs / Wkts</div>
                      <div className="font-mono font-bold text-white">{e.bowling.overs} / {e.bowling.wickets}</div>
                    </div>
                    <div className="rounded bg-white/[0.03] p-2">
                      <div className="text-[10px] text-white/50">Economy</div>
                      <div className="font-mono font-bold text-lime-300">{e.bowling.econ}</div>
                    </div>
                    <div className="rounded bg-white/[0.03] p-2">
                      <div className="text-[10px] text-white/50">Avg 1st Over</div>
                      <div className="font-mono font-bold text-white">{e.bowling.avgFirstOver ?? "—"}</div>
                    </div>
                    <div className="rounded bg-white/[0.03] p-2">
                      <div className="text-[10px] text-white/50">PP / Mid / Death</div>
                      <div className="font-mono font-bold text-white">{e.bowling.ppOvers}/{e.bowling.midOvers}/{e.bowling.deathOvers}</div>
                    </div>
                    <div className="rounded bg-white/[0.03] p-2 col-span-3 sm:col-span-1">
                      <div className="text-[10px] text-white/50 mb-1">Overs 1–20 Map</div>
                      <div className="flex gap-0.5">
                        {e.bowling.overHeatmap.map((v, idx) => {
                          const maxOv = Math.max(1, ...e.bowling!.overHeatmap);
                          return (
                            <span
                              key={idx}
                              className="w-1.5 h-3 rounded-[1px]"
                              style={{
                                backgroundColor:
                                  v === 0 ? "rgba(255,255,255,0.08)" : `rgba(185, 237, 86, ${0.25 + (v / maxOv) * 0.75})`,
                              }}
                              title={`Over ${idx + 1}: ${v} overs`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {data.departures.length > 0 && (
        <div className="rounded-[9px] border border-amber-400/25 bg-amber-500/[0.05] p-3 text-xs space-y-1.5">
          <div className="font-semibold text-amber-200">2027 Departure Workload Impact (2025–2026 Team Share)</div>
          {data.departures.map((d) => (
            <div key={d.team} className="flex flex-wrap items-center justify-between gap-2 text-white/80">
              <span>
                Released/Traded from <b className="text-white">{d.team}</b>: Bat {d.impact.batRunSharePct}% · PP {d.impact.ppBowlSharePct}% · Mid {d.impact.midBowlSharePct}% · Death {d.impact.deathBowlSharePct}%
              </span>
              <Link href={strategyHref(d.team)} className="text-amber-300 hover:underline font-semibold">
                View {d.team} Replacement Need →
              </Link>
            </div>
          ))}
        </div>
      )}

      {data.auctionProfile && (
        <div className="rounded-[9px] border border-[#173140] bg-white/[0.02] p-3.5 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-white">
              <Target className="w-3.5 h-3.5 text-sky-300" />
              2027 Auction Profile · {data.auctionProfile.archetype}
            </span>
            <span className="font-mono text-lime-300 font-bold">
              Quality {data.auctionProfile.quality}/100 · Fair ₹{data.auctionProfile.fairValueCr} Cr · Est. P50 ₹{data.auctionProfile.monteCarlo.p50Cr} Cr
            </span>
          </div>
          {data.auctionProfile.fits.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {data.auctionProfile.fits.slice(0, 4).map((f) => (
                <Link
                  key={`${f.team}-${f.mandateId}`}
                  href={strategyHref(f.team)}
                  className="rounded-[6px] border border-white/10 bg-white/[0.03] px-2.5 py-1 hover:border-white/30"
                >
                  <b className="text-white">{f.team}</b> · Fit {f.fitScore}/100 ({f.priority}) · Max ₹{f.recommendedMaxBidCr} Cr
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
