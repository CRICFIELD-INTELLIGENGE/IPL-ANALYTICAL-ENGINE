import { useMemo } from "react";
import { Link } from "wouter";
import { AlertCircle, ArrowRight, BarChart3, BookOpen, CheckCircle2, Compass, Crosshair, Search, Swords, Target } from "lucide-react";
import { PlayerAvatar } from "@/components/player-avatar";
import { playerSlug } from "@/lib/aggregates";
import { formatPurse, roleLabel } from "@/lib/retention-official-api";
import { isActive } from "@/lib/squad-hq-model";
import type { TabProps } from "@/pages/squad-hq";
import { btn, COMPOSITION, Donut, panel, Title } from "./hq-shared";

function scoreTone(score: number) {
  if (score >= 70) return { text: "text-emerald-300", bar: "bg-emerald-400" };
  if (score >= 45) return { text: "text-amber-300", bar: "bg-amber-400" };
  return { text: "text-rose-400", bar: "bg-rose-500" };
}

export default function OverviewTab({ team, official, setUrl, intelData, tacticalDna }: TabProps) {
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
  const xiOverseas = xi.filter((s) => !s.vacant && s.overseas).length;
  const priorityMandates = (intel?.mandates ?? []).slice(0, 5);

  const strengths = (intel?.tacticalCoverage ?? []).filter((c) => /strong|excellent|well|elite|covered/i.test(c.assessment));
  const concerns = (intel?.tacticalCoverage ?? []).filter((c) => !/strong|excellent|well|elite|covered/i.test(c.assessment));

  return (
    <div className="space-y-4">
      {/* 01. Executive Verdict & Key Numbers */}
      <div className="grid gap-4 lg:grid-cols-12">
        {intel && (
          <section className={`${panel} lg:col-span-7`} aria-label="Executive verdict">
            <Title
              right={
                <div className="flex gap-1.5">
                  <Link href={`/dugout/${team}`} className={btn}>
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
        <section className={`${panel} lg:col-span-4`} aria-label="Squad composition">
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

        <section className={`${panel} lg:col-span-5`} aria-label="Tactical phase performance">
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

        <section className={`${panel} lg:col-span-3`} aria-label="Franchise Brain Map snapshot">
          <Title right={<Link href={`/dugout/${team}`} className={btn}>Dugout <ArrowRight className="h-3 w-3" /></Link>}>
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
          <Title right={<span className="text-[11px] text-white/60">{xiFilled}/11 · {xiOverseas} OS</span>}>
            Preferred Playing XI
          </Title>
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
        </section>

        <div className="space-y-4 lg:col-span-4">
          <section className={panel} aria-label="Key strengths">
            <Title>Key Strengths</Title>
            <ul className="mt-2.5 space-y-1.5 text-xs">
              {(strengths.length ? strengths : (intel?.tacticalCoverage ?? []).slice(0, 2)).map((c) => (
                <li key={c.department} className="flex items-start gap-2 text-white/85">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5" />
                  <span><b>{c.department}:</b> {c.assessment}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className={panel} aria-label="Key concerns">
            <Title>Key Concerns</Title>
            <ul className="mt-2.5 space-y-1.5 text-xs">
              {(concerns.length ? concerns : (intel?.tacticalCoverage ?? []).slice(-2)).map((c) => (
                <li key={c.department} className="flex items-start gap-2 text-white/85">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400 mt-0.5" />
                  <span><b>{c.department}:</b> {c.assessment}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {intel && (
          <section className={`${panel} lg:col-span-4`} aria-label="Top recruitment priorities">
            <Title right={<button type="button" className={btn} onClick={() => setUrl({ tab: "recruitment" }, true)}>Full strategy <Target className="h-3 w-3" /></button>}>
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
            { href: `/dugout/${team}`, icon: BookOpen, t: "Team Dugout", d: "Brain Map, coaching eras & history" },
            { href: `/ai-analyst/opposition-map?team=${team}`, icon: Swords, t: "Opposition Map", d: "Squad-vs-squad counterstrategy" },
            { href: `/tactics?team=${team}`, icon: Crosshair, t: "Tactical Board", d: "Match-day XI & bowling plans" },
            { href: `/scout?team=${team}&mode=fit`, icon: Search, t: "Scout Lab", d: "Match candidates to mandates" },
            { href: `/auction?team=${team}`, icon: Compass, t: "Auction Room", d: "Digital Twin & price forecasts" },
          ].map(({ href, icon: Icon, t, d }) => (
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
