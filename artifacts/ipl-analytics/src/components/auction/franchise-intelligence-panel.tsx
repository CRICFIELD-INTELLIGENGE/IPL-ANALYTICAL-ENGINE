import { useState } from "react";
import { Link } from "wouter";
import { Activity, ArrowLeftRight, ArrowRight, Shield, Target, Users, Zap } from "lucide-react";
import { playerSlug } from "@/lib/aggregates";
import { useFranchiseIntelligence, useTacticalDna } from "@/lib/franchise-intelligence-api";

const PRIORITY_STYLE: Record<string, string> = {
  P0: "bg-red-500/15 text-red-300 border-red-500/35",
  P1: "bg-amber-500/15 text-amber-300 border-amber-500/35",
  P2: "bg-sky-500/15 text-sky-300 border-sky-500/35",
  P3: "bg-white/10 text-white/70 border-white/20",
};

export function FranchiseIntelligencePanel({
  team,
  defaultTab = "xi",
  focused = false,
  hideMandates = false,
}: {
  team: string;
  /** The page shows the mandates itself (Auction Nexus › Strategy), so the brief's own mandates tab is left out. */
  hideMandates?: boolean;
  defaultTab?: "xi" | "mandates" | "dna" | "coverage" | "rivalries";
  focused?: boolean;
}) {
  const { data, isLoading, isError } = useFranchiseIntelligence(team);
  const { data: dna } = useTacticalDna(team);
  const [shedgeBrarCase, setShedgeBrarCase] = useState<"case_a" | "case_b">("case_a");
  const [miPlan, setMiPlan] = useState<"plan_a" | "plan_b">("plan_a");
  const [dnaWindow, setDnaWindow] = useState<"2026" | "2025_2026" | "2008_2026">("2026");
  const [tab, setTab] = useState<"xi" | "mandates" | "dna" | "coverage" | "rivalries">(defaultTab);

  if (isLoading) {
    return (
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-muted-foreground">
        Loading {team} pre-auction intelligence…
      </section>
    );
  }
  if (isError || !data?.team) return null;

  const t = data.team;
  const isShedgeBrarTeam = t.team === "GT" || t.team === "PBKS";
  const isMi = t.team === "MI";

  const sbOverride = isShedgeBrarTeam ? t.scenarioOverrides?.shedgeBrar?.[shedgeBrarCase] : undefined;
  const miOverride = isMi ? t.scenarioOverrides?.miStrategy?.[miPlan] : undefined;

  const effectivePurseCr = sbOverride?.purseCr ?? t.purseCr;
  const effectivePurseStatus = sbOverride?.purseStatus ?? t.purseStatus;
  const effectiveXI = miOverride?.preferredXI ?? t.preferredXI;
  const effectiveImpact = miOverride?.impactOptions ?? t.impactOptions;
  const effectiveMandates = miOverride?.mandates ?? t.mandates;

  const sbScenarioMeta = data.scenarios.shedgeBrar.options.find((o) => o.id === shedgeBrarCase);
  const miScenarioMeta = data.scenarios.miStrategy.options.find((o) => o.id === miPlan);

  return (
    <section
      aria-label={`${t.team} Pre-Auction Intelligence`}
      className="rounded-[9px] border border-[#173140] bg-gradient-to-br from-[#06121e] to-[#030c13] p-4 sm:p-5 space-y-4"
    >
      {!focused && (
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#173140] pb-4">
          <div className="space-y-1 max-w-2xl">
            <div
              className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.18em]"
              style={{ color: "var(--team-accent, #b9ed56)" }}
            >
              <Target className="w-3.5 h-3.5" />
              IPL 2027 Pre-Auction Intelligence · {t.name}
            </div>
            <h3 className="text-lg font-display font-bold text-white">{t.signatureTactic}</h3>
            <p className="text-xs text-muted-foreground">{t.philosophy}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center shrink-0">
            <div className="rounded-[7px] border border-[#1b3340] bg-[#0b1721]/80 px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Purse</div>
              <div className="text-base font-bold tabular-nums" style={{ color: "var(--team-accent, #b9ed56)" }}>₹{effectivePurseCr.toFixed(2)} Cr</div>
              <div className="text-[10px] text-muted-foreground capitalize">{effectivePurseStatus}</div>
            </div>
            <div className="rounded-[7px] border border-[#1b3340] bg-[#0b1721]/80 px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Squad</div>
              <div className="text-base font-bold text-white tabular-nums">{t.existingCount}/25</div>
              <div className="text-[10px] text-muted-foreground">{t.vacancies} open</div>
            </div>
            <div className="rounded-[7px] border border-[#1b3340] bg-[#0b1721]/80 px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Indian</div>
              <div className="text-base font-bold text-sky-300 tabular-nums">{t.indianSlots}</div>
              <div className="text-[10px] text-muted-foreground">slots</div>
            </div>
            <div className="rounded-[7px] border border-[#1b3340] bg-[#0b1721]/80 px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Overseas</div>
              <div className="text-base font-bold text-amber-300 tabular-nums">{t.overseasSlots}</div>
              <div className="text-[10px] text-muted-foreground">slots</div>
            </div>
          </div>
        </div>
      )}

      {isShedgeBrarTeam && (!focused || tab === "mandates") && (
        <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200">
              <ArrowLeftRight className="w-3.5 h-3.5" />
              {data.scenarios.shedgeBrar.label}
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Shedge Brar trade scenario">
              {data.scenarios.shedgeBrar.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setShedgeBrarCase(opt.id as "case_a" | "case_b")}
                  aria-pressed={shedgeBrarCase === opt.id}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    shedgeBrarCase === opt.id
                      ? "border-amber-300/70 bg-amber-400/20 text-amber-100"
                      : "border-white/10 bg-white/5 text-muted-foreground hover:text-white"
                  }`}
                >
                  {opt.id === "case_a" ? "Trade completed (9 Dec): Shedge → GT, Brar → PBKS" : "Before the trade"}
                </button>
              ))}
            </div>
          </div>
          {sbOverride?.retainedDelta && (
            <p className="text-xs text-amber-100/90 font-medium">{sbOverride.retainedDelta}</p>
          )}
          {sbScenarioMeta && <p className="text-[11px] text-muted-foreground">{sbScenarioMeta.summary}</p>}
        </div>
      )}

      {isMi && (!focused || tab === "mandates") && (
        <div className="rounded-xl border border-sky-400/25 bg-sky-500/[0.06] p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-200">
              <Zap className="w-3.5 h-3.5" />
              {data.scenarios.miStrategy.label}
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="MI tactical blueprint">
              {data.scenarios.miStrategy.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMiPlan(opt.id as "plan_a" | "plan_b")}
                  aria-pressed={miPlan === opt.id}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    miPlan === opt.id
                      ? "border-sky-300/70 bg-sky-400/20 text-sky-100"
                      : "border-white/10 bg-white/5 text-muted-foreground hover:text-white"
                  }`}
                >
                  {opt.id === "plan_a" ? "Plan A: All-Rounder (Pollard/Hardik)" : "Plan B: Two-Spinner (Ghazanfar)"}
                </button>
              ))}
            </div>
          </div>
          {miScenarioMeta && <p className="text-[11px] text-muted-foreground">{miScenarioMeta.summary}</p>}
        </div>
      )}

      {!focused && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Franchise intelligence sections">
          {(
            [
              ["xi", "Preferred XI & Impact", Users],
              ...(hideMandates ? [] : [["mandates", `Recruitment Mandates (${effectiveMandates.length})`, Target] as const]),
              ["dna", "Tactical DNA & Deployment", Activity],
              ["coverage", "Coverage & Stacking", Shield],
              ["rivalries", `Bidding Rivalries (${data.biddingRivalries.length})`, Zap],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === id
                  ? "bg-white/10 text-white"
                  : "border-[#173140] bg-[#04111b] text-muted-foreground hover:text-white"
              }`}
              style={tab === id ? { borderColor: "var(--team-accent, #b9ed56)", color: "var(--team-accent, #b9ed56)" } : undefined}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      )}

      {tab === "xi" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2 overflow-x-auto rounded-xl border border-white/10 bg-white/[0.02]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Player</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {effectiveXI.map((slot) => (
                  <tr key={slot.pos} className={slot.vacant ? "bg-amber-500/[0.07]" : ""}>
                    <td className="px-3 py-2 font-mono text-muted-foreground">{slot.pos}</td>
                    <td className="px-3 py-2 font-medium text-white">
                      {slot.player} {slot.overseas && <span className="text-amber-300">✈</span>}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{slot.role}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          slot.vacant
                            ? "border-amber-400/40 bg-amber-400/15 text-amber-200"
                            : "border-white/10 bg-white/5 text-white/75"
                        }`}
                      >
                        {slot.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Five Impact Player Options
            </div>
            <ul className="space-y-2">
              {effectiveImpact.map((imp) => (
                <li key={imp.option} className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-xs">
                  <div className="font-semibold text-white">
                    {imp.option}. {imp.player}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{imp.purpose}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === "mandates" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {effectiveMandates.length} recruitment mandates for {t.name}
            </span>
            <Link
              href={`/scout?team=${t.team}&mode=fit`}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#173140] bg-[#04111b] px-3 py-1 text-xs font-semibold hover:border-white/30"
              style={{ color: "var(--team-accent, #b9ed56)" }}
            >
              Find Suitable Players in Scout Lab <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/[0.02]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-3 py-2">ID</th>
                <th className="px-3 py-2">Priority</th>
                <th className="px-3 py-2">Nat</th>
                <th className="px-3 py-2">Required Profile</th>
                <th className="px-3 py-2">Replacing / Upgrade</th>
                <th className="px-3 py-2">Deployment</th>
                <th className="px-3 py-2">Gap Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {effectiveMandates.map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-2 font-mono text-white/80">{m.id}</td>
                  <td className="px-3 py-2">
                    <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${PRIORITY_STYLE[m.priority] ?? ""}`}>
                      {m.priority}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-semibold text-white/80">{m.nationality}</td>
                  <td className="px-3 py-2 font-medium text-white">{m.role}</td>
                  <td className="px-3 py-2 text-muted-foreground">{m.replacing}</td>
                  <td className="px-3 py-2 text-muted-foreground">{m.deployment}</td>
                  <td className="px-3 py-2 text-white/75">{m.gapType}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {tab === "dna" && dna && (() => {
        const wData = dna.windows[dnaWindow] ?? dna.windows["2025_2026"] ?? dna.windows["2008_2026"];
        const depWindow = dnaWindow === "2008_2026" ? "2025_2026" : dnaWindow;
        const depData = dna.deployment[depWindow] ?? dna.deployment["2025_2026"];
        if (!wData) return null;
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-muted-foreground">
                Computed from <span className="text-white/90 font-medium">{dna.sourceDb}</span> · {wData.matches} matches ({wData.winPct}% win)
              </div>
              <div className="flex gap-1.5" role="group" aria-label="Analytical window">
                {(
                  [
                    ["2026", "2026 Season"],
                    ["2025_2026", "2025–2026 Cycle"],
                    ["2008_2026", "2008–2026 Identity"],
                  ] as const
                ).map(([wKey, wLabel]) => (
                  <button
                    key={wKey}
                    type="button"
                    onClick={() => setDnaWindow(wKey)}
                    aria-pressed={dnaWindow === wKey}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      dnaWindow === wKey
                        ? "border-lime-400/60 bg-lime-400/15 text-lime-200"
                        : "border-white/10 bg-white/5 text-muted-foreground hover:text-white"
                    }`}
                  >
                    {wLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Team Tactical Phase Map (League Percentile 0–100)
                </span>
                <span className="text-xs text-amber-200 font-medium">{wData.diagnosis}</span>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                {(
                  [
                    ["Powerplay (1–6)", wData.phaseScores.ppBat, wData.bat.pp.rr, wData.phaseScores.ppBowl, wData.bowl.pp.econ],
                    ["Middle (7–15)", wData.phaseScores.midBat, wData.bat.mid.rr, wData.phaseScores.midBowl, wData.bowl.mid.econ],
                    ["Death (16–20)", wData.phaseScores.deathBat, wData.bat.death.rr, wData.phaseScores.deathBowl, wData.bowl.death.econ],
                  ] as const
                ).map(([label, batScore, batRr, bowlScore, bowlEcon]) => (
                  <div key={label} className="rounded-lg border border-white/10 bg-white/[0.03] p-3 space-y-2 text-xs">
                    <div className="font-semibold text-white">{label}</div>
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-sky-300">Batting ({batRr} RR)</span>
                        <span className="font-mono font-bold text-white">{batScore}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-sky-400" style={{ width: `${batScore}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-lime-300">Bowling ({bowlEcon} Econ)</span>
                        <span className="font-mono font-bold text-white">{bowlScore}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-lime-400" style={{ width: `${bowlScore}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                10-Dimension Franchise Intelligence Scorecard
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {wData.scorecard.map((s) => (
                  <div key={s.dimension} className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-xs">
                    <div className="text-[11px] text-muted-foreground truncate">{s.dimension}</div>
                    <div className="mt-1 flex items-baseline justify-between">
                      <span className="font-mono text-base font-bold text-white">{s.score}</span>
                      <span className="text-[10px] text-white/70">{s.raw}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {dna.departureImpact.length > 0 && (
              <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.04] p-3.5 space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-amber-200">
                  Departure Workload Impact (2025–2026 Team Share Lost)
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {dna.departureImpact.map((d) => (
                    <div key={d.player} className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-xs space-y-1">
                      <Link href={`/players/${playerSlug(d.player)}`} className="font-semibold text-white hover:underline block">{d.player}</Link>
                      <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                        {d.batRunSharePct > 0 && <span>Bat Runs: <b className="text-sky-300">{d.batRunSharePct}%</b></span>}
                        {d.ppBowlSharePct > 0 && <span>PP Overs: <b className="text-lime-300">{d.ppBowlSharePct}%</b></span>}
                        {d.midBowlSharePct > 0 && <span>Mid Overs: <b className="text-lime-300">{d.midBowlSharePct}%</b></span>}
                        {d.deathBowlSharePct > 0 && <span>Death Overs: <b className="text-amber-300">{d.deathBowlSharePct}%</b></span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {depData && (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/[0.02]">
                  <div className="px-3 py-2 border-b border-white/10 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Batting Deployment ({depWindow === "2026" ? "2026" : "2025–2026"})
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-[10px] uppercase text-muted-foreground">
                      <tr>
                        <th className="px-2.5 py-1.5">Batter</th>
                        <th className="px-2.5 py-1.5">Runs</th>
                        <th className="px-2.5 py-1.5">SR</th>
                        <th className="px-2.5 py-1.5">Entry Ov</th>
                        <th className="px-2.5 py-1.5">Death SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {depData.batters.slice(0, 7).map((b) => (
                        <tr key={b.name}>
                          <td className="px-2.5 py-1.5 font-medium text-white">
                            <Link href={`/players/${playerSlug(b.name)}`} className="hover:underline">{b.name}</Link>
                          </td>
                          <td className="px-2.5 py-1.5 font-mono">{b.runs}</td>
                          <td className="px-2.5 py-1.5 font-mono text-sky-300">{b.sr}</td>
                          <td className="px-2.5 py-1.5 font-mono text-muted-foreground">{b.avgEntryOver}</td>
                          <td className="px-2.5 py-1.5 font-mono text-amber-300">{b.deathSR ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/[0.02]">
                  <div className="px-3 py-2 border-b border-white/10 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Bowling Over-Utilization ({depWindow === "2026" ? "2026" : "2025–2026"})
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-[10px] uppercase text-muted-foreground">
                      <tr>
                        <th className="px-2.5 py-1.5">Bowler</th>
                        <th className="px-2.5 py-1.5">Wkts</th>
                        <th className="px-2.5 py-1.5">Econ</th>
                        <th className="px-2.5 py-1.5">PP/Mid/Death</th>
                        <th className="px-2.5 py-1.5">Overs 1–20 Heatmap</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {depData.bowlers.slice(0, 7).map((bw) => {
                        const maxOv = Math.max(1, ...bw.overHeatmap);
                        return (
                          <tr key={bw.name}>
                            <td className="px-2.5 py-1.5 font-medium text-white">
                              <Link href={`/players/${playerSlug(bw.name)}`} className="hover:underline">{bw.name}</Link>
                            </td>
                            <td className="px-2.5 py-1.5 font-mono">{bw.wickets}</td>
                            <td className="px-2.5 py-1.5 font-mono text-lime-300">{bw.econ}</td>
                            <td className="px-2.5 py-1.5 font-mono text-muted-foreground">
                              {bw.ppOvers}/{bw.midOvers}/{bw.deathOvers}
                            </td>
                            <td className="px-2.5 py-1.5">
                              <div className="flex gap-0.5" title="Overs 1 to 20 usage">
                                {bw.overHeatmap.map((v, idx) => (
                                  <span
                                    key={idx}
                                    className="w-1.5 h-3 rounded-[1px]"
                                    style={{
                                      backgroundColor:
                                        v === 0
                                          ? "rgba(255,255,255,0.06)"
                                          : `rgba(185, 237, 86, ${0.25 + (v / maxOv) * 0.75})`,
                                    }}
                                    title={`Over ${idx + 1}: ${v} overs`}
                                  />
                                ))}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {tab === "coverage" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Department Tactical Coverage
            </div>
            <div className="space-y-2">
              {t.tacticalCoverage.map((c) => (
                <div key={c.department} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                  <span className="text-white/85 font-medium">{c.department}</span>
                  <span className="text-muted-foreground text-right">{c.assessment}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              25-Player Squad Stacking
            </div>
            <div className="space-y-2">
              {t.squadStacking.map((s) => (
                <div key={s.department} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                  <span className="text-white/85">{s.department}</span>
                  <span className="font-mono font-bold text-lime-300">{s.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "rivalries" && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {data.biddingRivalries.map((r) => (
            <div key={r.profile} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">{r.profile}</span>
                <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-amber-300">
                  {r.intensity}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {r.teams.map((code) => (
                  <span
                    key={code}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      code === t.team ? "bg-lime-400/25 text-lime-200 border border-lime-400/50" : "bg-white/5 text-muted-foreground"
                    }`}
                  >
                    {code}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
