import { useMemo, useState } from "react";
import { Link } from "wouter";
import { Activity, Cpu, Gavel, RotateCcw, Search, ShieldAlert, Sparkles, TrendingUp } from "lucide-react";
import { playerSlug } from "@/lib/aggregates";
import { useAuctionDigitalTwin, useFranchiseIntelligence, type TwinPlayer } from "@/lib/franchise-intelligence-api";

interface SaleRecord {
  player: string;
  team: string | "UNSOLD";
  priceCr: number;
  overseas: boolean;
}

export function AuctionDigitalTwin({
  team,
  defaultTab = "twin",
  focused = false,
}: {
  team: string;
  defaultTab?: "twin" | "fit" | "similarity" | "resilience";
  focused?: boolean;
}) {
  const { data: twin, isLoading } = useAuctionDigitalTwin();
  const { data: intel } = useFranchiseIntelligence();
  const [subTab, setSubTab] = useState<"twin" | "fit" | "similarity" | "resilience">(defaultTab);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [selectedPlayerName, setSelectedPlayerName] = useState<string>("");
  const [customPrice, setCustomPrice] = useState<string>("");
  const [search, setSearch] = useState("");
  const [bmIndex, setBmIndex] = useState(0);
  const [disruptions, setDisruptions] = useState<string[]>([]);

  const soldMap = useMemo(() => new Map(sales.map((s) => [s.player, s])), [sales]);

  const liveTeams = useMemo(() => {
    const baseTeams = intel?.teams ?? [];
    return baseTeams.map((t) => {
      const buys = sales.filter((s) => s.team === t.team);
      const spent = buys.reduce((acc, b) => acc + b.priceCr, 0);
      const osBought = buys.filter((b) => b.overseas).length;
      const remainingPurse = Math.max(0, Number((t.purseCr - spent).toFixed(2)));
      const remainingSlots = Math.max(0, t.vacancies - buys.length);
      const remainingOs = Math.max(0, t.overseasSlots - osBought);
      const reserve = Math.max(0, (remainingSlots - 1) * 0.75);
      const feasibleCeiling = remainingSlots > 0 ? Math.max(0, Number((remainingPurse - reserve).toFixed(2))) : 0;
      return { ...t, buys, remainingPurse, remainingSlots, remainingOs, feasibleCeiling };
    });
  }, [intel?.teams, sales]);

  const activePool = useMemo(() => {
    const pool = twin?.pool ?? [];
    return pool.filter((p) => !search.trim() || p.name.toLowerCase().includes(search.toLowerCase()) || p.archetype.toLowerCase().includes(search.toLowerCase()));
  }, [twin?.pool, search]);

  const currentPlayer: TwinPlayer | undefined = useMemo(() => {
    if (!twin?.pool.length) return undefined;
    return twin.pool.find((p) => p.name === selectedPlayerName) ?? twin.pool.find((p) => !soldMap.has(p.name)) ?? twin.pool[0];
  }, [twin?.pool, selectedPlayerName, soldMap]);

  if (isLoading) {
    return (
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-muted-foreground">
        Initializing Auction Digital Twin &amp; Monte Carlo Simulator…
      </section>
    );
  }
  if (!twin) return null;

  const sellPlayer = (targetTeam: string | "UNSOLD") => {
    if (!currentPlayer) return;
    const price = targetTeam === "UNSOLD" ? 0 : Number(customPrice) > 0 ? Number(customPrice) : currentPlayer.monteCarlo.p50Cr;
    setSales((prev) => [...prev.filter((s) => s.player !== currentPlayer.name), { player: currentPlayer.name, team: targetTeam, priceCr: price, overseas: currentPlayer.overseas }]);
    setCustomPrice("");
    const nextUnsold = twin.pool.find((p) => p.name !== currentPlayer.name && !soldMap.has(p.name));
    if (nextUnsold) setSelectedPlayerName(nextUnsold.name);
  };

  const resilience = twin.resilience[team];
  const penaltySum = resilience ? resilience.scenarios.filter((s) => disruptions.includes(s.id)).reduce((a, b) => a + b.penalty, 0) : 0;
  const liveResilience = resilience ? Math.max(20, resilience.baseline - penaltySum) : 70;
  const bm = twin.similarity[bmIndex];

  return (
    <section
      aria-label="CricField Auction Digital Twin & Simulation Lab"
      className="rounded-[10px] border border-[#1d3456] bg-[linear-gradient(160deg,#0d1c33,#0a1629)] p-4 shadow-[0_6px_24px_#0005] space-y-4"
    >
      {!focused && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1d3456] pb-4">
          <div>
            <div
              className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.18em]"
              style={{ color: "var(--team-accent, #b9ed56)" }}
            >
              <Cpu className="w-3.5 h-3.5" />
              Predictive &amp; Simulation Intelligence · {twin.poolCount} Eligible Players
            </div>
            <h3 className="text-lg font-display font-bold text-white mt-0.5">
              Auction Digital Twin, Monte Carlo Valuation &amp; Squad Simulator
            </h3>
          </div>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Simulation modules">
            {(
              [
                ["twin", "Live Digital Twin", Gavel],
                ["fit", "Fit, Uplift & Monte Carlo", TrendingUp],
                ["similarity", "Replacement Similarity", Sparkles],
                ["resilience", "Squad Stress Test", ShieldAlert],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={subTab === id}
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  subTab === id
                    ? "bg-white/10 text-white"
                    : "border-[#173140] bg-[#04111b] text-muted-foreground hover:text-white"
                }`}
                style={subTab === id ? { borderColor: "var(--team-accent, #b9ed56)", color: "var(--team-accent, #b9ed56)" } : undefined}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {subTab === "twin" && currentPlayer && (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                On The Block ({currentPlayer.set})
              </span>
              <select
                aria-label="Select auction player"
                value={currentPlayer.name}
                onChange={(e) => setSelectedPlayerName(e.target.value)}
                className="rounded-lg border border-white/15 bg-[#0b1020] px-2.5 py-1 text-xs text-white max-w-[210px]"
              >
                {twin.pool.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} ({p.overseas ? "OS" : "IND"} · ₹{p.monteCarlo.p50Cr} Cr) {soldMap.has(p.name) ? "✓" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-base font-bold text-white">
                    {currentPlayer.name} {currentPlayer.overseas && <span className="text-amber-300">✈</span>}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {currentPlayer.archetype} · Base ₹{currentPlayer.basePriceCr} Cr · Quality {currentPlayer.quality}/100
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase text-muted-foreground">Monte Carlo P50</div>
                  <div className="text-base font-mono font-bold text-lime-300">₹{currentPlayer.monteCarlo.p50Cr} Cr</div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-[11px] pt-1">
                <div className="rounded-lg bg-white/5 p-1.5">
                  <div className="text-muted-foreground">Sold Prob.</div>
                  <div className="font-mono font-bold text-white">{(100 - currentPlayer.monteCarlo.unsoldPct).toFixed(1)}%</div>
                </div>
                <div className="rounded-lg bg-white/5 p-1.5">
                  <div className="text-muted-foreground">Likely Buyer</div>
                  <div className="font-bold text-[var(--team-accent,#b9ed56)]">
                    {currentPlayer.monteCarlo.teamProbabilities[0]
                      ? `${currentPlayer.monteCarlo.teamProbabilities[0].team} (${currentPlayer.monteCarlo.teamProbabilities[0].pct}%)`
                      : "Open"}
                  </div>
                </div>
                <div className="rounded-lg bg-white/5 p-1.5">
                  <div className="text-muted-foreground">80% Range</div>
                  <div className="font-mono font-bold text-sky-300">₹{currentPlayer.monteCarlo.p10Cr}–{currentPlayer.monteCarlo.p90Cr}</div>
                </div>
                <div className="rounded-lg bg-white/5 p-1.5">
                  <div className="text-muted-foreground">Advisor ({team})</div>
                  {(() => {
                    const f = currentPlayer.fits.find((x) => x.team === team);
                    const verdict = !f ? "PASS" : f.recommendedMaxBidCr >= currentPlayer.monteCarlo.p50Cr ? "CHASE" : "HOLD";
                    const cls = verdict === "CHASE" ? "text-emerald-300" : verdict === "HOLD" ? "text-amber-300" : "text-rose-300";
                    return <div className={`font-extrabold ${cls}`}>{verdict}</div>;
                  })()}
                </div>
              </div>

              <div className="pt-1">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
                  2,000-Trial Price Distribution (Unsold: {currentPlayer.monteCarlo.unsoldPct}%)
                </div>
                <div className="flex items-end gap-1 h-14">
                  {currentPlayer.monteCarlo.histogram.map((b) => {
                    const maxC = Math.max(1, ...currentPlayer.monteCarlo.histogram.map((h) => h.count));
                    return (
                      <div key={b.range} className="flex-1 flex flex-col items-center gap-0.5 h-full justify-end">
                        <div
                          className="w-full rounded-t bg-lime-400/75"
                          style={{ height: `${Math.max(4, (b.count / maxC) * 100)}%` }}
                          title={`${b.range}: ${b.count} sims`}
                        />
                        <span className="text-[9px] text-muted-foreground truncate max-w-full">{b.range.replace("₹", "").replace(" Cr", "")}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.25"
                  min="0.3"
                  placeholder={`Price ₹ Cr (default ${currentPlayer.monteCarlo.p50Cr})`}
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  className="flex-1 rounded-lg border border-white/15 bg-[#0b1020] px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => sellPlayer("UNSOLD")}
                  className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-white"
                >
                  Pass / Unsold
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {liveTeams.map((lt) => {
                  const disabled = lt.remainingSlots <= 0 || (currentPlayer.overseas && lt.remainingOs <= 0);
                  return (
                    <button
                      key={lt.team}
                      type="button"
                      disabled={disabled}
                      onClick={() => sellPlayer(lt.team)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        disabled
                          ? "border-white/5 bg-white/[0.02] text-white/25 cursor-not-allowed"
                          : lt.team === team
                            ? "border-lime-400/60 bg-lime-400/20 text-lime-100"
                            : "border-white/15 bg-white/5 text-white hover:border-white/40"
                      }`}
                    >
                      Sell → {lt.team}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Live 10-Franchise Digital Twin State ({sales.length} transactions simulated)
              </span>
              {sales.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSales([])}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-white hover:bg-white/10"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[10px] uppercase text-muted-foreground">
                  <tr>
                    <th className="px-2.5 py-1.5">Team</th>
                    <th className="px-2.5 py-1.5">Purse Left</th>
                    <th className="px-2.5 py-1.5">Slots</th>
                    <th className="px-2.5 py-1.5">OS Left</th>
                    <th className="px-2.5 py-1.5">Next Bid Ceiling</th>
                    <th className="px-2.5 py-1.5">Simulated Buys</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {liveTeams.map((lt) => (
                    <tr key={lt.team} className={lt.team === team ? "bg-lime-400/[0.07]" : ""}>
                      <td className="px-2.5 py-2 font-bold text-white">{lt.team}</td>
                      <td className="px-2.5 py-2 font-mono text-lime-300">₹{lt.remainingPurse.toFixed(2)} Cr</td>
                      <td className="px-2.5 py-2 font-mono">{lt.remainingSlots}</td>
                      <td className="px-2.5 py-2 font-mono text-amber-300">{lt.remainingOs}</td>
                      <td className="px-2.5 py-2 font-mono text-sky-300">₹{lt.feasibleCeiling.toFixed(2)} Cr</td>
                      <td className="px-2.5 py-2 text-[11px] text-muted-foreground">
                        {lt.buys.length ? lt.buys.map((b) => `${b.player} (₹${b.priceCr}Cr)`).join(", ") : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === "fit" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#0b1020] px-3 py-1.5 text-xs">
              <Search className="w-3.5 h-3.5 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Filter ${team} fit & pool…`}
                className="bg-transparent outline-none text-white"
              />
            </label>
            <span className="text-xs text-muted-foreground">
              Showing marginal phase uplift &amp; feasible bid ceilings for <b className="text-white">{team}</b>
            </span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/[0.02]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-[10px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Player</th>
                  <th className="px-3 py-2">Archetype</th>
                  <th className="px-3 py-2">Quality</th>
                  <th className="px-3 py-2">Fair / P50</th>
                  <th className="px-3 py-2">{team} Fit</th>
                  <th className="px-3 py-2">{team} Max Bid</th>
                  <th className="px-3 py-2">Marginal Phase Uplift</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {activePool
                  .filter((p) => p.fits.some((f) => f.team === team))
                  .slice(0, 18)
                  .map((p) => {
                    const fit = p.fits.find((f) => f.team === team)!;
                    return (
                      <tr key={p.name}>
                        <td className="px-3 py-2 font-semibold text-white">
                          <Link href={`/players/${playerSlug(p.name)}`} className="hover:underline">
                            {p.name}
                          </Link>{" "}
                          {p.overseas && <span className="text-amber-300">✈</span>}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">{p.archetype}</td>
                        <td className="px-3 py-2 font-mono">{p.quality}</td>
                        <td className="px-3 py-2 font-mono text-sky-300">₹{p.fairValueCr} / ₹{p.monteCarlo.p50Cr} Cr</td>
                        <td className="px-3 py-2 font-mono font-bold text-lime-300">
                          {fit.fitScore}/100 ({fit.priority})
                        </td>
                        <td className="px-3 py-2 font-mono text-white">₹{fit.recommendedMaxBidCr} Cr</td>
                        <td className="px-3 py-2 font-mono text-amber-200">
                          {fit.targetPhase}: {fit.phaseBefore} → <b className="text-lime-300">{fit.phaseAfter}</b>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "similarity" && bm && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {twin.similarity.map((s, idx) => (
              <button
                key={s.benchmark}
                type="button"
                onClick={() => setBmIndex(idx)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  bmIndex === idx
                    ? "border-lime-400/60 bg-lime-400/15 text-lime-200"
                    : "border-white/10 bg-white/5 text-muted-foreground hover:text-white"
                }`}
              >
                {s.benchmark} <span className="text-[10px] opacity-75">({s.team})</span>
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-white">Closest Tactical Replacements for {bm.benchmark}</div>
                <div className="text-xs text-muted-foreground">{bm.role} · Cosine similarity on 5-axis 2024–2026 tactical fingerprint</div>
              </div>
              <div className="text-[11px] font-mono text-sky-300">
                Benchmark Vector [PPBat, DeathBat, PPBowl, MidBowl, DeathBowl]: [{bm.vector.join(", ")}]
              </div>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {bm.candidates.map((c) => (
                <div key={c.name} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">
                      <Link href={`/players/${playerSlug(c.name)}`} className="hover:underline">
                        {c.name}
                      </Link>{" "}
                      {c.overseas && <span className="text-amber-300">✈</span>}
                    </span>
                    <span className="font-mono font-bold text-lime-300">{c.similarity}% match</span>
                  </div>
                  <div className="text-muted-foreground">{c.archetype}</div>
                  <div className="flex justify-between pt-1 text-[11px]">
                    <span className="text-white/75">Est. P50: ₹{c.p50Cr} Cr</span>
                    <span className="font-mono text-sky-300">[{c.vector.join(", ")}]</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === "resilience" && resilience && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Toggle Disruption Scenarios for {team}
            </div>
            {resilience.scenarios.map((sc) => {
              const active = disruptions.includes(sc.id);
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setDisruptions((prev) => (active ? prev.filter((x) => x !== sc.id) : [...prev, sc.id]))}
                  aria-pressed={active}
                  className={`w-full text-left rounded-xl border p-3 text-xs transition-colors ${
                    active ? "border-red-400/50 bg-red-500/15" : "border-white/10 bg-white/[0.03] hover:border-white/25"
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold text-white">
                    <span>{sc.label}</span>
                    <span className={active ? "text-red-300" : "text-muted-foreground"}>−{sc.penalty} pts</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{sc.note}</div>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5 flex flex-col justify-between space-y-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Simulated {team} Squad Resilience
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className={`text-4xl font-display font-bold tabular-nums ${liveResilience >= 70 ? "text-lime-300" : liveResilience >= 50 ? "text-amber-300" : "text-red-400"}`}>
                  {liveResilience}/100
                </span>
                <span className="text-xs text-muted-foreground">(Baseline: {resilience.baseline}/100)</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {disruptions.length === 0
                  ? "Select one or more disruption scenarios to stress-test depth and backup coverage."
                  : liveResilience >= 70
                    ? "Squad retains strong tactical coverage despite selected disruptions."
                    : "Material structural vulnerability exposed — prioritize backup mandates in the auction."}
              </p>
              <p className="mt-2 text-[11px] text-amber-200/80">
                Heuristic simulation: scores reflect role-dependency penalties until full replacement-XI re-simulation is run.
              </p>
            </div>
            {disruptions.length > 0 && (
              <button
                type="button"
                onClick={() => setDisruptions([])}
                className="self-start inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white hover:bg-white/10"
              >
                <Activity className="w-3.5 h-3.5" /> Reset Stress Test
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
