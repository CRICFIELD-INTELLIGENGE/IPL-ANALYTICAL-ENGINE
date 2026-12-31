// Home: "Every Player, Broken Down". Pick a league leader, click a season bar, and the figures and phase
// split below re-filter to that season. Sums of the warehouse aggregates only; no models.
import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "@/components/site-link";
import { PlayerAvatar } from "@/components/player-avatar";
import { PlayerArt } from "@/components/player-art";
import { useTeamTheme } from "@/lib/team-context";
import { playerSlug } from "@/lib/aggregates";
import { IPL, IPL_ACCENT, IPL_ACCENT_HEX, TONES, useLeaders, usePlayerRows, type BatRow, type BowlRow } from "@/lib/league";

const PHASES = [["powerplay", "Powerplay"], ["middle", "Middle"], ["death", "Death"]] as const;
/** "2007/08" -> "07/08", "2009" -> "09": keeps a split-year season apart from the calendar year that ends it. */
const seasonTick = (s: string) => (s.includes("/") ? `${s.slice(2, 4)}/${s.slice(-2)}` : s.slice(-2));
const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + f(r), 0);

export function PlayerBreakdown() {
  const league = IPL;
  const { selectedTeam: team } = useTeamTheme();
  const accent = IPL_ACCENT;
  const [role, setRole] = useState<"bat" | "bowl">("bat");
  const [pick, setPick] = useState<number | null>(null);
  const [season, setSeason] = useState<string | null>(null);

  const leaders = useLeaders(league, role, { limit: 6, team });
  const list = leaders.data?.leaders ?? [];
  useEffect(() => { setPick(null); setSeason(null); }, [league, role, team]);
  const key = pick ?? list[0]?.key ?? null;
  const name = list.find((l) => l.key === key)?.name ?? "";
  const player = usePlayerRows(league, key);
  useEffect(() => { setSeason(null); }, [key]);

  const view = useMemo(() => {
    const all = (role === "bat" ? player.data?.batting : player.data?.bowling) as (BatRow & BowlRow)[] | undefined;
    if (!all?.length) return null;
    const inSel = (r: { season: string }) => !season || r.season === season;
    const overall = all.filter((r) => r.phase === "all");
    const sel = overall.filter(inSel);
    const balls = sum(sel, (r) => r.balls), runs = sum(sel, (r) => r.runs);
    const phase = PHASES.map(([p, label]) => {
      const rows = all.filter((r) => r.phase === p && inSel(r));
      const b = sum(rows, (r) => r.balls), ru = sum(rows, (r) => r.runs);
      return { label, balls: b, value: role === "bat" ? (b ? (ru * 100) / b : null) : (b ? (ru * 6) / b : null) };
    });
    const bars = overall.map((r) => ({ season: r.season, v: role === "bat" ? r.runs : r.wickets }));
    const top = overall.reduce((a, r) => ((role === "bat" ? r.runs : r.wickets) > (role === "bat" ? a.runs : a.wickets) ? r : a), overall[0]);
    const best = role === "bat"
      ? { season: top.season, big: `${top.runs} runs`, rest: top.dismissals ? `at ${(top.runs / top.dismissals).toFixed(1)} average` : "", unit: "runs" }
      : { season: top.season, big: `${top.wickets} wickets`, rest: top.balls ? `at ${((top.runs * 6) / top.balls).toFixed(2)} economy` : "", unit: "wickets" };
    if (role === "bat") {
      const out = sum(sel, (r) => r.dismissals);
      return { bars, phase, kpis: [["Runs", String(runs)], ["Average", out ? (runs / out).toFixed(1) : "–"], ["Strike rate", balls ? ((runs * 100) / balls).toFixed(1) : "–"], ["Sixes", String(sum(sel, (r) => r.sixes))]] as const, matches: sum(sel, (r) => r.matches), best };
    }
    const wk = sum(sel, (r) => r.wickets);
    return { bars, phase, kpis: [["Wickets", String(wk)], ["Economy", balls ? ((runs * 6) / balls).toFixed(2) : "–"], ["Average", wk ? (runs / wk).toFixed(1) : "–"], ["Dot balls", balls ? `${((sum(sel, (r) => r.dots) * 100) / balls).toFixed(0)}%` : "–"]] as const, matches: sum(sel, (r) => r.matches), best };
  }, [player.data, role, season]);

  const max = Math.max(1, ...(view?.bars.map((b) => b.v) ?? [1]));
  const top3 = new Set([...(view?.bars ?? [])].sort((a, b) => b.v - a.v).slice(0, 3).map((b) => b.season));
  const phaseMax = Math.max(1, ...(view?.phase.map((p) => p.value ?? 0) ?? [1]));
  const kpiRows = view?.kpis ?? [["–", "–"], ["–", "–"], ["–", "–"], ["–", "–"]];
  const tab = (on: boolean) => `h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition-colors ${on ? "border-[var(--home-accent,#00D2FF)]/50 bg-[var(--home-accent,#00D2FF)]/15 text-white" : "border-white/10 text-slate-300 hover:bg-white/[0.06]"}`;

  return (
    <section aria-label="Every player, broken down" className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div className="max-w-2xl">
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">Every Player, Broken Down{team ? ` · ${team}` : ""} <span className="ml-1.5 align-middle font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--home-accent,#00D2FF)] bg-[var(--home-accent,#00D2FF)]/10 border border-[var(--home-accent,#00D2FF)]/25 rounded-full px-2.5 py-0.5">Indian Premier League</span></h2>
          <p className="text-sm text-slate-400">Pick a player, then click a season bar to filter everything beside it.</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1">
          {name && <Link href={`/players/${playerSlug(name)}`} className="inline-flex items-center gap-1 text-sm font-semibold text-white hover:text-[var(--home-accent,#00D2FF)]">Open {name.split(" ").slice(-1)[0]}'s full page <ArrowRight size={14} /></Link>}
          <Link href="/stats?tab=batters" className="inline-flex items-center gap-1 text-sm font-semibold text-cyan-300 hover:text-cyan-200">Browse every player <ArrowRight size={14} /></Link>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0C1428] p-3.5 sm:p-4">
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden md:block" style={{ background: `radial-gradient(ellipse 60% 90% at 16% 78%, color-mix(in srgb, ${accent} 46%, transparent), transparent 70%), linear-gradient(120deg, color-mix(in srgb, ${accent} 16%, #0C1428), #0C1428 60%)` }}>
          <svg className="absolute -left-24 -bottom-32 h-[560px] w-[560px] text-white" viewBox="-280 -280 560 560" fill="none" stroke="currentColor">
            {[90, 150, 215].map((r, i) => <circle key={r} r={r} strokeOpacity={0.16 - i * 0.03} strokeDasharray={i === 1 ? "3 7" : undefined} />)}
            {Array.from({ length: 14 }, (_, i) => { const a = (-100 + i * 14) * (Math.PI / 180), l = 160 + ((i * 53) % 110); return <line key={i} x1={Math.cos(a) * 70} y1={Math.sin(a) * 70} x2={Math.cos(a) * l} y2={Math.sin(a) * l} strokeOpacity={0.22} />; })}
          </svg>
        </div>
        <div className="relative">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="flex gap-1.5" role="tablist" aria-label="Discipline">
            <button role="tab" aria-selected={role === "bat"} className={tab(role === "bat")} onClick={() => setRole("bat")}>Batting</button>
            <button role="tab" aria-selected={role === "bowl"} className={tab(role === "bowl")} onClick={() => setRole("bowl")}>Bowling</button>
          </div>
          <div className="flex max-w-full flex-nowrap gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] sm:ml-2 sm:flex-wrap sm:overflow-visible" role="group" aria-label="Players">
            {list.map((l) => <button key={l.key} aria-pressed={l.key === key} className={tab(l.key === key)} onClick={() => setPick(l.key)}>{l.name}</button>)}
          </div>
        </div>

        {leaders.isError || player.isError ? <p className="py-8 text-center text-sm text-slate-400">League data is unavailable right now.</p> : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[minmax(300px,360px)_minmax(0,1fr)] md:gap-8 items-stretch">
            <div className="relative flex min-h-[220px] md:min-h-[400px] w-full flex-col justify-end overflow-hidden rounded-xl border border-white/10 md:overflow-visible md:rounded-none md:border-0 max-md:[background:var(--panel)]" style={{ ["--panel" as string]: `radial-gradient(circle at 50% 30%, color-mix(in srgb, ${accent} 33%, transparent), #0a1120 75%)` }}>
              <div className="absolute inset-x-0 top-2 bottom-16 max-md:right-auto max-md:w-[46%] md:top-0 md:bottom-36 md:-left-3 md:-right-3"><PlayerAvatar name={name || "…"} framing="chest" disableHover className="h-full w-full" imgClassName="" fallback={<PlayerArt role={role} color={IPL_ACCENT_HEX} className="h-[92%]" />} /></div>
              {/* Phone: the four figures sit in the empty space beside the photo (desktop shows them in the tiles to the right). */}
              <div className="absolute bottom-16 right-3 top-3 grid w-[50%] grid-cols-2 content-center gap-1.5 md:hidden">
                {kpiRows.map(([l, v], i) => (
                  <div key={i} className="min-w-0 rounded-lg border border-white/10 bg-black/25 px-2 py-1.5" style={{ borderTop: `2px solid ${[TONES[0], TONES[1], TONES[2], TONES[3]][i]}` }}>
                    <div className="truncate font-mono text-[9px] font-bold uppercase tracking-wider text-slate-400">{l}</div>
                    <div className="text-lg font-black tabular-nums leading-tight text-white">{v}</div>
                  </div>
                ))}
              </div>
              <div className="relative bg-gradient-to-t from-[#0a1120] via-[#0a1120]/90 to-transparent px-4 pb-3.5 pt-10 md:bg-none md:px-0 md:pb-0 md:z-10">
                <div className="text-lg font-black leading-tight text-white md:text-4xl md:tracking-tight">{name ? <Link href={`/players/${playerSlug(name)}`} className="hover:underline" title="Open the full player page">{name}</Link> : "…"}</div>
                <div className="text-xs text-slate-300 md:text-sm">{season ? `Season ${season}` : "All seasons"}{view ? ` · ${view.matches} matches` : ""}</div>
                <div className="mt-3 hidden gap-6 md:flex">
                  {kpiRows.map(([l, v], i) => (
                    <div key={i}><div className="text-3xl font-black tabular-nums leading-none text-white">{v}</div><div className="mt-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: TONES[i] }}>{l}</div></div>
                  ))}
                </div>
              </div>
            </div>

            <div className="min-w-0 space-y-3">
              <div className="md:rounded-2xl md:border md:border-white/10 md:bg-black/30 md:p-4 md:backdrop-blur-sm">
                <div className="mb-1.5 flex items-center justify-between text-xs text-slate-400 md:mb-3 md:text-sm">
                  <span>{role === "bat" ? "Runs" : "Wickets"} by season <span className="ml-1.5 inline-flex items-center gap-1 text-[10px]"><i className="inline-block h-2 w-2 rounded-sm" style={{ background: TONES[5] }} /> best three</span></span>
                  {season && <button className="font-semibold text-cyan-300 hover:text-cyan-200" onClick={() => setSeason(null)}>Show all seasons</button>}
                </div>
                <div className="flex h-28 items-end gap-1" role="group" aria-label="Seasons">
                  {view?.bars.map((b, bi) => (
                    <button key={b.season} aria-pressed={season === b.season} aria-label={`${b.season}: ${b.v}`} title={`${b.season}: ${b.v}`} onClick={() => setSeason(season === b.season ? null : b.season)}
                      className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                      <span className={`text-[10px] tabular-nums ${season === b.season ? "font-bold text-white" : "max-sm:hidden text-slate-500"}`}>{b.v}</span>
                      <span className="w-full rounded-t transition-all" style={{ height: `${Math.max(4, (b.v / max) * 100)}%`, background: top3.has(b.season) ? TONES[5] : accent, opacity: !season || season === b.season ? 1 : 0.3 }} />
                      <span className={`text-[10px] tabular-nums ${season === b.season ? "font-bold text-white" : "text-slate-500"} ${season !== b.season && bi % 3 !== 0 ? "max-sm:invisible" : ""}`}>{seasonTick(b.season)}</span>
                    </button>
                  )) ?? <div className="text-sm text-slate-500">{player.isLoading ? "Loading…" : "No data."}</div>}
                </div>
                {view?.best && (
                  <button onClick={() => setSeason(season === view.best.season ? null : view.best.season)} className="mt-3 hidden w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-left transition-colors hover:bg-white/[0.08] md:flex">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-xs font-black text-[#0C1428]" style={{ background: TONES[5] }}>{`’${seasonTick(view.best.season).slice(-2)}`}</span>
                    <span className="min-w-0 text-sm"><span className="font-bold text-white">Best season · {view.best.big}</span>{view.best.rest && <span className="text-slate-300"> {view.best.rest}</span>}<span className="block text-xs text-slate-400">{name}&rsquo;s highest IPL {role === "bat" ? "run" : "wicket"} aggregate</span></span>
                  </button>
                )}
              </div>

              <div>
                <div className="mb-1.5 text-xs text-slate-400">{role === "bat" ? "Strike rate" : "Economy"} by phase</div>
                <div className="grid grid-cols-3 gap-2.5">
                  {view?.phase.map((p, pi) => (
                    <div key={p.label} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between"><span className="text-xs text-slate-300">{p.label}</span><span className="text-sm font-semibold tabular-nums text-white">{p.value == null ? "–" : p.value.toFixed(role === "bat" ? 1 : 2)}</span></div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${p.value == null ? 0 : (p.value / phaseMax) * 100}%`, background: [TONES[0], TONES[1], TONES[2]][pi] }} /></div>
                      <div className="mt-1 text-[10px] text-slate-500">{p.balls} balls</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </section>
  );
}
