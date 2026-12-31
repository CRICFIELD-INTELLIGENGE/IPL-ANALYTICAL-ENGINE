import { useMemo, useState } from "react";
import { Link } from "wouter";
import { AlertCircle, ArrowRight, ChevronLeft, ChevronRight, UserMinus, BarChart3, BookOpen, CheckCircle2, Compass, Crosshair, Search, Swords, Target } from "lucide-react";
import { PlayerAvatar } from "@/components/player-avatar";
import { playerSlug } from "@/lib/aggregates";
import { formatPurse, roleLabel } from "@/lib/retention-official-api";
import { isActive } from "@/lib/squad-hq-model";
import type { TabProps } from "@/pages/squad-hq";
import { ExpectedXi } from "./expected-xi";
import { btn, COMPOSITION, Donut, panel, Title } from "./hq-shared";
import { strategyHref } from "@/lib/squad-hq-model";


function scoreTone(score: number) {
  if (score >= 70) return { text: "text-emerald-300", bar: "bg-emerald-400" };
  if (score >= 45) return { text: "text-amber-300", bar: "bg-amber-400" };
  return { text: "text-rose-400", bar: "bg-rose-500" };
}

export default function OverviewTab({ team, official, setUrl, intelData, tacticalDna, embedded }: TabProps) {
  const active = useMemo(() => official?.players.filter(isActive) ?? [], [official]);
  const parts = COMPOSITION.map((c) => ({
    ...c,
    count: active.filter((p) => c.groups.includes(p.group)).length,
  })).filter((c) => c.count > 0 || c.key !== "bowler");

  const top = [...active].sort((a, b) => (b.contractLakh ?? -1) - (a.contractLakh ?? -1)).slice(0, 4);
  const intel = intelData?.team;
  const dna2026 = tacticalDna?.windows["2026"] ?? tacticalDna?.windows["2025_2026"];
  const brain = tacticalDna?.brainMap;
  const xi = intel?.preferredXI ?? [];
  const xiFilled = xi.filter((s) => !s.vacant).length;
  const xiVacant = xi.filter((s) => s.vacant).length;
  const [xiView, setXiView] = useState<"xi" | "impact">("xi");
  const impactOpts = intel?.impactOptions ?? [];
  // Biggest 2026 contributions that left the squad: share of the side's runs and of its overs by phase.
  const lost = [...(tacticalDna?.departureImpact ?? [])]
    .map((d) => ({ ...d, total: d.batRunSharePct + d.ppBowlSharePct + d.midBowlSharePct + d.deathBowlSharePct }))
    .filter((d) => d.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 4);
  const xiOverseas = xi.filter((s) => !s.vacant && s.overseas).length;
  const priorityMandates = (intel?.mandates ?? []).slice(0, 5);

  const strengths = (intel?.tacticalCoverage ?? []).filter((c) => /strong|excellent|well|elite|covered/i.test(c.assessment));
  const concerns = (intel?.tacticalCoverage ?? []).filter((c) => !/strong|excellent|well|elite|covered/i.test(c.assessment));

  return (
    <div className="space-y-4">
      <ExpectedXi team={team} />

      {/* 01. Executive Verdict & Key Numbers */}
      <div className="grid gap-4 lg:grid-cols-12">
        {intel && (
          <section className={`${panel} lg:col-span-7`} aria-label="Executive verdict">
            <Title
              right={
                <div className={`flex gap-1.5 ${embedded ? "hidden" : ""}`}>
                  <Link href={`/team/${team}?view=history`} className={btn}>
                    <BookOpen className="h-3 w-3" /> Team Dugout
                  </Link>
                  <button type="button" className={btn} onClick={() => setUrl({ tab: "tactical" }, true)}>
                    Tactical Dossier <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              }
            >
              Executive Verdict
            </Title>
            <p className="mt-2 text-sm font-bold text-white">{intel.signatureTactic}</p>
            <p className="mt-1 text-xs text-[#a7b9d1]">{intel.philosophy}</p>
          </section>
        )}

        <section className={`${panel} lg:col-span-5`} aria-label="Key numbers IPL 2026">
          <Title>Key Numbers (IPL 2026)</Title>
          {dna2026 ? (
            <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="rounded-lg border border-white/10 bg-black/25 p-2">
                <div className="text-[10px] text-white/55">Win %</div>
                <div className="text-lg font-black text-white tabular-nums">{dna2026.winPct}%</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/25 p-2">
                <div className="text-[10px] text-white/55">Avg 1st Inns</div>
                <div className="text-lg font-black text-sky-300 tabular-nums">{dna2026.avgFirstInns}</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/25 p-2">
                <div className="text-[10px] text-white/55">PP Bat RR</div>
                <div className={`text-lg font-black tabular-nums ${scoreTone(dna2026.phaseScores.ppBat).text}`}>{dna2026.bat.pp.rr}</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/25 p-2">
                <div className="text-[10px] text-white/55">Death Econ</div>
                <div className={`text-lg font-black tabular-nums ${scoreTone(dna2026.phaseScores.deathBowl).text}`}>{dna2026.bowl.death.econ}</div>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-white/55">Loading 2026 season numbers…</p>
          )}
        </section>
      </div>

      {/* 02. Squad Composition | Tactical Phase Performance | Franchise Brain Map */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className={`${panel} ${embedded ? "lg:col-span-12 lg:grid lg:grid-cols-2 lg:gap-x-8 [&>*:first-child]:lg:col-span-2" : "lg:col-span-4"}`} aria-label="Squad composition">
          <Title right={<button type="button" className={btn} onClick={() => setUrl({ tab: "official" }, true)}>Official Squad <ArrowRight className="h-3 w-3" /></button>}>
            Squad Composition ({active.length})
          </Title>
          <div className="mt-3 flex items-center gap-4">
            <Donut parts={parts} total={active.length} />
            <ul className="flex-1 space-y-1.5 text-xs">
              {parts.map((c) => (
                <li key={c.key} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ background: c.color }} />
                  <span className="flex-1 text-white/80">{c.label}</span>
                  <strong className="tabular-nums">{c.count}</strong>
                </li>
              ))}
            </ul>
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-1.5">
            {top.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/20 px-2 py-1.5">
                <PlayerAvatar name={p.name} teamId={team} className="h-7 w-7 shrink-0 rounded-full" disableHover />
                <span className="min-w-0 flex-1">
                  <Link href={`/players/${playerSlug(p.name)}`} className="block truncate text-[11px] font-bold hover:underline">{p.name}</Link>
                  <span className="block text-[9px] text-white/55">{formatPurse(p.contractLakh)} · {roleLabel(p.group)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${panel} lg:col-span-5 ${embedded ? "hidden" : ""}`} aria-label="Tactical phase performance">
          <Title right={<button type="button" className={btn} onClick={() => setUrl({ tab: "tactical" }, true)}>Full analysis <BarChart3 className="h-3 w-3" /></button>}>
            Tactical Phase Performance (2026)
          </Title>
          {dna2026 ? (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
              {(
                [
                  ["Powerplay (1–6)", dna2026.phaseScores.ppBat, `${dna2026.bat.pp.rr} RR`, dna2026.phaseScores.ppBowl, `${dna2026.bowl.pp.econ} Ec`],
                  ["Middle (7–15)", dna2026.phaseScores.midBat, `${dna2026.bat.mid.rr} RR`, dna2026.phaseScores.midBowl, `${dna2026.bowl.mid.econ} Ec`],
                  ["Death (16–20)", dna2026.phaseScores.deathBat, `${dna2026.bat.death.rr} RR`, dna2026.phaseScores.deathBowl, `${dna2026.bowl.death.econ} Ec`],
                ] as const
              ).map(([title, bScore, bSub, wScore, wSub]) => {
                const bTone = scoreTone(bScore);
                const wTone = scoreTone(wScore);
                return (
                  <div key={title} className="rounded-lg border border-white/10 bg-black/25 p-2.5 space-y-2.5">
                    <div className="text-[11px] font-bold text-white/90">{title}</div>
                    <div>
                      <div className="text-[10px] text-white/55">Batting (Ptile)</div>
                      <div className="flex items-baseline justify-between">
                        <span className={`text-xl font-black tabular-nums ${bTone.text}`}>{bScore}</span>
                        <span className="text-[10px] font-mono text-white/70">{bSub}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className={`h-full ${bTone.bar}`} style={{ width: `${bScore}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-white/55">Bowling (Ptile)</div>
                      <div className="flex items-baseline justify-between">
                        <span className={`text-xl font-black tabular-nums ${wTone.text}`}>{wScore}</span>
                        <span className="text-[10px] font-mono text-white/70">{wSub}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className={`h-full ${wTone.bar}`} style={{ width: `${wScore}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
          {dna2026 && <p className="mt-2.5 text-[11px] text-[#a7b9d1]">{dna2026.diagnosis}</p>}
        </section>

        <section className={`${panel} lg:col-span-3 ${embedded ? "hidden" : ""}`} aria-label="Franchise Brain Map snapshot">
          <Title right={<Link href={`/team/${team}?view=history`} className={btn}>Team history <ArrowRight className="h-3 w-3" /></Link>}>
            Franchise Brain Map
          </Title>
          {brain ? (
            <div className="mt-2.5 space-y-2.5 text-xs">
              <div className="rounded-lg border border-white/10 bg-black/25 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-[var(--team-accent)] font-bold">{brain.archetype}</div>
                <p className="mt-1 text-[11px] text-white/75">{brain.summary}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-lg border border-white/10 bg-black/20 p-2">
                  <div className="text-[10px] text-white/50">Retention Rate</div>
                  <div className="font-mono font-bold text-white">{brain.retentionRatePct}%</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/20 p-2">
                  <div className="text-[10px] text-white/50">Recent Win %</div>
                  <div className="font-mono font-bold text-sky-300">{brain.recentWinPct}%</div>
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-white/55">Loading Brain Map…</p>
          )}
        </section>
      </div>

      {/* 03. Preferred Playing XI | Key Strengths & Concerns | Top Recruitment Priorities */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className={`${panel} lg:col-span-4`} aria-label="Canonical preferred XI">
          <Title right={
            impactOpts.length > 0 ? (
              <button type="button" onClick={() => setXiView(xiView === "xi" ? "impact" : "xi")} aria-pressed={xiView === "impact"}
                className="inline-flex items-center gap-0.5 rounded-md border border-[var(--team-accent)]/50 bg-[var(--team-accent)]/10 px-2 py-1 text-[11px] font-bold text-white hover:bg-[var(--team-accent)]/20">
                {xiView === "xi" ? <>Impact options <ChevronRight className="h-3.5 w-3.5" /></> : <><ChevronLeft className="h-3.5 w-3.5" /> Playing XI</>}
              </button>
            ) : <span className="text-[11px] text-white/60">{xiFilled}/11 · {xiOverseas} OS</span>
          }>
            {xiView === "xi" ? "Pre-auction Preferred XI" : "Impact Player Options"}
          </Title>
          {xiView === "impact" ? (
            <>
              <ol className="mt-2.5 space-y-1.5">
                {impactOpts.map((o, i) => (
                  <li key={o.option} className={`rounded-md border px-2.5 py-1.5 ${i === 0 ? "border-[var(--team-accent)]/50 bg-[var(--team-accent)]/[0.08]" : "border-white/10 bg-black/20"}`}>
                    <div className="flex items-center gap-2">
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-black ${i === 0 ? "bg-[var(--team-accent)] text-black" : "bg-white/10 text-white/70"}`}>{o.option}</span>
                      <b className="truncate text-[12px] text-white">{o.player}</b>
                      {i === 0 ? <span className="ml-auto shrink-0 rounded bg-[var(--team-accent)]/20 px-1.5 py-0.5 text-[9px] font-black uppercase text-[var(--team-accent)]">First choice</span>
                        : /^new /i.test(o.player) ? <span className="ml-auto shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-200">Auction target</span> : null}
                    </div>
                    <div className="mt-0.5 pl-7 text-[11px] leading-snug text-white/60">{o.purpose}</div>
                  </li>
                ))}
              </ol>
              <div className="mt-2 flex items-center justify-between text-[10px] text-white/55">
                <span>{xiOverseas < 4 ? "A 4th overseas player can come in as the Impact Player" : "Four overseas in the XI: the Impact Player must be Indian"}</span>
                <Link href={`/team/${team}?view=tactics&sec=impact`} className="text-[var(--team-accent)] font-bold hover:underline">Full analysis →</Link>
              </div>
            </>
          ) : (
            <>
          <ol className="mt-2.5 space-y-1">
            {xi.map((slot) => (
              <li
                key={slot.pos}
                className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1 text-[11px] ${
                  slot.vacant ? "border-dashed border-amber-400/50 bg-amber-500/[0.08]" : "border-white/10 bg-black/20"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-4 font-mono text-white/45">{slot.pos}</span>
                  {slot.vacant ? (
                    <strong className="truncate text-amber-200">{slot.player}</strong>
                  ) : (
                    <Link href={`/players/${playerSlug(slot.player)}`} className="truncate font-bold text-white hover:underline">
                      {slot.player} {slot.overseas && <span className="text-amber-300">✈</span>}
                    </Link>
                  )}
                </span>
                <span className="shrink-0 text-[10px] text-white/55 truncate max-w-[110px]">{slot.role}</span>
              </li>
            ))}
          </ol>
          <div className="mt-2 flex items-center justify-between text-[10px] text-white/55">
            <span>{xiVacant} starting XI {xiVacant === 1 ? "vacancy" : "vacancies"}</span>
            <button type="button" onClick={() => setUrl({ tab: "builder" }, true)} className="text-[var(--team-accent)] font-bold hover:underline">
              Explore alternatives →
            </button>
          </div>
            </>
          )}
        </section>

        {/* Absolute on desktop so this column never makes the row taller than the XI / Priorities panels. */}
        <div className="relative lg:col-span-4">
          <div className="flex flex-col gap-3 lg:absolute lg:inset-0">
          <section className={panel} aria-label="Key strengths and concerns">
            <div className="grid grid-cols-2 gap-3">
              {([
                ["Key Strengths", strengths.length ? strengths : (intel?.tacticalCoverage ?? []).slice(0, 2), CheckCircle2, "text-emerald-400"],
                ["Key Concerns", concerns.length ? concerns : (intel?.tacticalCoverage ?? []).slice(-2), AlertCircle, "text-rose-400"],
              ] as const).map(([label, rows, Icon, tone]) => (
                <div key={label} className="min-w-0">
                  <h3 className={`flex items-center gap-1 text-[11px] font-black uppercase tracking-wide ${tone}`}><Icon className="h-3.5 w-3.5" /> {label}</h3>
                  <ul className="mt-1.5 space-y-1.5 text-[11px] leading-snug">
                    {rows.map((c) => (
                      <li key={c.department} className="text-white/85" title={c.assessment}>
                        <b className="block text-white">{c.department}</b>
                        <span className="line-clamp-2 text-white/65">{c.assessment}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {lost.length > 0 && (
            <section className={`${panel} flex-1`} aria-label="What left with the departures">
              <Title right={<span className="text-[10px] text-white/50">share of 2026 output</span>}>
                <span className="inline-flex items-center gap-1.5"><UserMinus className="h-4 w-4 text-rose-300" /> What left</span>
              </Title>
              <ul className="mt-2 space-y-1.5">
                {lost.map((d) => {
                  const parts = [
                    d.batRunSharePct > 0 && `${d.batRunSharePct}% of runs`,
                    d.ppBowlSharePct > 0 && `${d.ppBowlSharePct}% PP overs`,
                    d.midBowlSharePct > 0 && `${d.midBowlSharePct}% middle`,
                    d.deathBowlSharePct > 0 && `${d.deathBowlSharePct}% death`,
                  ].filter(Boolean);
                  return (
                    <li key={d.player} className="flex items-center justify-between gap-2 text-[11px]">
                      <b className="truncate text-white">{d.player}</b>
                      <span className="shrink-0 font-mono text-[10px] text-white/60">{parts.join(" · ")}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          </div>
        </div>

        {intel && (
          <section className={`${panel} lg:col-span-4`} aria-label="Top recruitment priorities">
            <Title right={<Link href={strategyHref(team)} className={btn}>Full strategy <Target className="h-3 w-3" /></Link>}>
              Top Priorities ({intel.vacancies} vacancies)
            </Title>
            <ul className="mt-2.5 space-y-2">
              {priorityMandates.map((m) => (
                <li key={m.id} className="rounded-lg border border-white/10 bg-black/25 p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-black ${m.priority === "P0" ? "bg-rose-500/20 text-rose-300" : "bg-amber-500/20 text-amber-200"}`}>
                        {m.priority}
                      </span>
                      <strong className="truncate text-white">{m.role}</strong>
                    </span>
                    <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-white/80">{m.nationality}</span>
                  </div>
                  <div className="mt-1 text-[10px] text-white/55 truncate">{m.deployment} · {m.replacing}</div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Go Deeper — Connected CricField Workspaces */}
      <section className={panel} aria-label="Connected CricField workspaces">
        <Title>Go Deeper · Connected Workspaces</Title>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { href: `/team/${team}?view=history`, icon: BookOpen, t: "Team Dugout", d: "Brain Map, coaching eras & history", own: true },
            { href: `/team/${team}?view=ai&ai=map`, icon: Swords, t: "Opposition Map", d: "Squad-vs-squad counterstrategy", own: true },
            { href: `/team/${team}?view=tactics`, icon: Crosshair, t: "Tactical Board", d: "Match-day XI & bowling plans" },
            { href: `/scout?team=${team}&mode=fit`, icon: Search, t: "Scout Lab", d: "Match candidates to mandates" },
            { href: `/auction?team=${team}`, icon: Compass, t: "Auction Room", d: "Digital Twin & price forecasts" },
          ].filter((x) => !(embedded && (x as { own?: boolean }).own)).map(({ href, icon: Icon, t, d }) => (
            <Link key={t} href={href} className="group flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-3 hover:border-[var(--team-accent)]/60">
              <Icon className="h-4 w-4 shrink-0 text-[var(--team-accent)]" />
              <span className="min-w-0">
                <strong className="block text-[12px] text-white">{t}</strong>
                <span className="block text-[10px] text-white/55">{d}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
