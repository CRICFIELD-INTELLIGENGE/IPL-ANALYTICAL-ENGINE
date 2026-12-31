// Scout Lab 3.0 — IPL 2027 recruitment workspace at /scout. One registry (the official list), eight modes,
// shared URL-synced filters, a shared candidate table and one dossier. Desktop layout; the mobile shell
// renders the same component with `mobile` (stacked, filters and dossier in bottom sheets).
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  Activity, ArrowRight, BarChart3, Check, ChevronLeft, ChevronRight, Compass, Crosshair, Gauge, Gavel, Layers, LayoutGrid, List, Plane, Radar, Search,
  SlidersHorizontal, Star, Target as TargetIcon, Users, Wallet, X,
} from "lucide-react";
import { Layout } from "@/components/layout";
import { TeamLogo } from "@/components/team-logo";
import { TEAM_REGISTRY, useTeamTheme, type TeamCode } from "@/lib/team-context";
import { ScoutLabDossier } from "@/components/scout/scout-lab-dossier";
import { FfiHeatmap, FormPulse, SetRoadmap, TargetLadder, ValueFitScatter, VacancyMap } from "@/components/scout/scout-lab-visuals";
import { JOBS } from "@/lib/auction-2027-registry";
import {
  crore, fetchCandidates, fetchHeatmap, fetchOverview, fetchStrategy, ID_LABEL, MODES, TEAMS,
  type Mode, type ScoutRow, type Target, type Team,
} from "@/lib/scout-lab-3";

// ── URL state ───────────────────────────────────────────────────────────────
const KEYS = ["team", "mode", "q", "role", "set", "origin", "capped", "coverage", "sort", "view", "p", "job", "full", "layout"] as const;
type Url = Partial<Record<(typeof KEYS)[number], string>>;
function useUrlState(): [Url, (patch: Url) => void] {
  const read = () => Object.fromEntries([...new URLSearchParams(window.location.search)].filter(([k]) => (KEYS as readonly string[]).includes(k))) as Url;
  const [s, setS] = useState<Url>(read);
  useEffect(() => { const on = () => setS(read()); window.addEventListener("popstate", on); return () => window.removeEventListener("popstate", on); }, []);
  const set = useCallback((patch: Url) => setS((cur) => {
    const next = { ...cur, ...patch };
    for (const k of Object.keys(next) as (keyof Url)[]) if (!next[k]) delete next[k];
    const qs = new URLSearchParams(next as Record<string, string>).toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
    return next;
  }), []);
  return [s, set];
}

const MODE_SORT: Record<Mode, string> = { sets: "list", roles: "ffi", fit: "ffi", form: "form", pressure: "pressure", domestic: "ffi", moneyball: "value", strategy: "ffi" };
const SORTS = [["list", "List order"], ["ffi", "FFI"], ["ability", "Ability (3 yrs)"], ["form", "Form"], ["pressure", "Pressure"], ["value", "FFI per crore"], ["price", "Expected price"], ["upside", "Upside"], ["model", "Model value"], ["reserve", "Reserve"], ["recent", "Most recent match"]] as const;
// Canonical price if sold (valuation.ts); falls back to the row's own price for older API builds.
const priceOf = (r: ScoutRow) => r.valuation ? r.valuation.priceLakh : (r.price.marketLakh ?? r.reservePriceLakh);
const priceNote = (r: ScoutRow) => r.valuation ? (r.valuation.basis === "reserve" ? "reserve · no estimate" : `if sold · ${Math.round(r.valuation.sold * 100)}% sale chance`) : r.price.basis === "market" ? `market · res ${crore(r.reservePriceLakh)}` : "reserve";
const sel = "rounded-lg border border-white/15 bg-[#0b1628] px-2.5 py-1.5 text-[12px] text-slate-200";
const card = "rounded-2xl border border-cyan-300/15 bg-gradient-to-b from-[#0b1a2e] to-[#07111f] shadow-[0_0_0_1px_rgba(255,255,255,0.02)]";
const MODE_ICON: Record<Mode, React.ComponentType<{ className?: string }>> = { sets: Gavel, roles: Crosshair, fit: TargetIcon, form: Activity, pressure: Gauge, domestic: Radar, moneyball: BarChart3, strategy: Compass };

export default function ScoutLabWorkspace({ mobile = false }: { mobile?: boolean }) {
  const [u, set] = useUrlState();
  const { selectedTeam, setSelectedTeam } = useTeamTheme();
  const team = (TEAMS as readonly string[]).includes(u.team ?? "") ? (u.team as Team) : ((selectedTeam as Team | null) ?? "CSK");
  const mode = (MODES.find(([m]) => m === u.mode)?.[0] ?? "sets") as Mode;
  const sort = u.sort ?? MODE_SORT[mode];
  const analyst = u.view === "analyst";
  const cards = u.layout === "cards";
  const [sheet, setSheet] = useState<"filters" | "dossier" | null>(null);
  const [shortlist, setShortlist] = useState<number[]>(() => { try { return JSON.parse(localStorage.getItem(`scout3-shortlist-${team}`) ?? "[]"); } catch { return []; } });
  useEffect(() => { try { setShortlist(JSON.parse(localStorage.getItem(`scout3-shortlist-${team}`) ?? "[]")); } catch { setShortlist([]); } }, [team]);
  const toggleShort = (sr: number) => setShortlist((cur) => { const next = cur.includes(sr) ? cur.filter((x) => x !== sr) : [...cur, sr]; localStorage.setItem(`scout3-shortlist-${team}`, JSON.stringify(next)); return next; });

  const filters = {
    q: u.q, role: u.role, set: u.set, sort, job: mode === "roles" ? u.job : undefined,
    overseas: u.origin === "overseas" ? "true" : u.origin === "indian" || mode === "domestic" ? "false" : undefined,
    capped: mode === "domestic" ? "Uncapped" : u.capped, coverage: u.coverage,
  };
  const ov = useQuery({ queryKey: ["scout3-overview", team], queryFn: () => fetchOverview(team), staleTime: 60_000 });
  const cand = useQuery({ queryKey: ["scout3-cands", team, filters], queryFn: () => fetchCandidates(team, filters), staleTime: 60_000, placeholderData: (prev) => prev });
  const strat = useQuery({ queryKey: ["scout3-strategy", team], queryFn: () => fetchStrategy(team), staleTime: 60_000 });
  const heat = useQuery({ queryKey: ["scout3-heatmap"], queryFn: fetchHeatmap, staleTime: 300_000, enabled: mode === "fit" });
  const rows = useMemo(() => (cand.data?.rows ?? []).filter((r) => !u.full || r.ffi.status === "full"), [cand.data, u.full]);
  const open = u.p ? Number(u.p) : null;
  const selected = open ?? undefined;
  const pick = (sr: number) => { set({ p: String(sr) }); if (mobile) setSheet("dossier"); };
  const setTeam = (t: Team) => { set({ team: t, p: undefined }); setSelectedTeam?.(t as TeamCode); };
  const marked = useMemo(() => new Set(strat.data?.plans.flatMap((n) => [...n.planA, ...n.planB, ...n.planC].map((t) => t.setCode)) ?? []), [strat.data]);
  const accent = TEAM_REGISTRY[team as TeamCode]?.accent ?? "#22d3ee";
  const m = ov.data?.mandate;

  const content = (
    <div className={`min-h-screen bg-[#050816] text-white ${mobile ? "px-3 pb-24" : "px-4 sm:px-6 pb-28"} py-4 max-w-[1500px] mx-auto space-y-3`} style={{ ["--accent" as string]: accent }}>
      {/* 1 · Franchise strip */}
      <nav aria-label="Franchise" className="flex items-center gap-2 overflow-x-auto pb-1">
        {!mobile && <span className="shrink-0 pr-1 text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400">IPL teams</span>}
        {TEAMS.map((t) => (
          <button key={t} onClick={() => setTeam(t)} aria-pressed={t === team} title={TEAMS_NAME(t)}
            className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-[12px] font-bold transition-colors ${t === team ? "text-white" : "border-white/10 bg-white/[0.02] text-slate-300 hover:border-white/25 hover:text-white"}`}
            style={t === team ? { borderColor: accent, background: `${accent}1f`, boxShadow: `0 0 14px ${accent}33` } : undefined}>
            <TeamLogo team={t} size="w-6 h-6" />{t}
          </button>))}
      </nav>

      {/* 2 · Hero: team mark, title, mandate, four verified stats, radar globe */}
      <section className={`relative overflow-hidden ${card} px-3 py-3 sm:px-4 sm:py-4`} style={{ borderColor: `${accent}55` }}>
        <img src="/scout-globe.jpg" alt="" aria-hidden="true" className="pointer-events-none absolute -right-8 top-1/2 h-[160%] -translate-y-1/2 opacity-25 mix-blend-screen" />
        <div className="relative flex flex-col xl:flex-row xl:items-center gap-2.5 sm:gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            {!mobile && <TeamLogo team={team} size="w-24 h-24" className="rounded-2xl drop-shadow-[0_0_18px_rgba(250,204,21,0.25)]" />}
            <div className="min-w-0 space-y-1 sm:space-y-1.5">
              <div className="text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-[0.14em] sm:tracking-[0.2em] text-cyan-300">Scout Lab 3.0 · IPL 2027<span className="hidden sm:inline"> recruitment intelligence</span></div>
              <h1 className="text-lg sm:text-3xl font-black leading-tight tracking-tight">Recruiting for <span style={{ color: accent }}>{TEAMS_NAME(team)}</span></h1>
              {ov.data && <p className="hidden sm:block text-[11px] text-slate-400"><a className="underline decoration-white/20 hover:text-white" href={ov.data.source.articleUrl} target="_blank" rel="noreferrer">{ov.data.source.title}</a> · Registry {ov.data.version} · Form to {ov.data.cutoff} · Cricsheet (ODC-BY)</p>}
              {m && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5" aria-label="Recruitment mandate">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-slate-300">Mandate</span>
                  {m.mandates.map((n) => (
                    <button key={n.id} onClick={() => set({ mode: "strategy" })} className="rounded-md border px-2 py-0.5 text-[11px]" style={{ borderColor: `${accent}80`, background: `${accent}14`, color: "#fde68a" }}>
                      <span className="font-mono font-bold">{n.priority}</span> {n.role}</button>))}
                  <span className="rounded-md border border-white/20 px-2 py-0.5 text-[11px] text-slate-200">{m.overseasSlots} overseas slot{m.overseasSlots === 1 ? "" : "s"}</span>
                </div>)}
            </div>
          </div>
          {ov.data && m && (
            <dl className="grid grid-cols-4 gap-1.5 sm:gap-2 shrink-0 xl:mr-28">
              <Stat icon={Users} k="Auction pool" v={`${ov.data.counts.players}`} s={`${ov.data.counts.sets} sets · ${ov.data.counts.overseas} overseas`} />
              <Stat icon={Layers} k="League slots" v={`${ov.data.counts.slots}`} s={`${ov.data.counts.overseasSlots} overseas`} />
              <Stat icon={Wallet} k={`${team} purse`} v={m.purseLakh == null ? "Unverified" : crore(m.purseLakh)} s={m.purseStatus} ok={m.purseStatus === "verified"} />
              <Stat icon={Plane} k={`${team} slots`} v={`${m.slots}`} s={`${m.overseasSlots} overseas`} />
            </dl>)}
        </div>
      </section>

      {ov.isError && (
        <div role="alert" className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">
          Scout Lab data could not load: {(ov.error as Error).message}. The API must serve <code>/api/auction-2027/scout/*</code>; restart the API server after updating it.
        </div>)}

      {/* 3 · Mode tabs */}
      <div role="tablist" aria-label="Scout Lab modes" className="flex overflow-x-auto border-b border-white/10">
        {MODES.map(([k, label]) => { const Icon = MODE_ICON[k]; const on = mode === k; return (
          <button key={k} role="tab" aria-selected={on} onClick={() => set({ mode: k, sort: undefined })}
            className={`flex flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-[13px] font-semibold transition-colors ${on ? "text-white" : "border-transparent text-slate-300 hover:text-white"}`}
            style={on ? { borderColor: accent, color: accent, background: `linear-gradient(to top, ${accent}26, transparent)` } : undefined}>
            <Icon className="h-4 w-4" />{label}</button>); })}
      </div>

      {/* 4 · Command bar */}
      {mobile
        ? <button onClick={() => setSheet("filters")} className="flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-[12px]"><SlidersHorizontal className="h-4 w-4" /> Filters & sort</button>
        : <CommandBar u={u} set={set} sort={sort} mode={mode} analyst={analyst} cards={cards} sets={ov.data?.sets ?? []} accent={accent} />}

      {/* 5 · Mode panel + full-width candidate pool; the player opens in a slide-over panel */}
      <div className="space-y-3">
        <div className="min-w-0 space-y-3">
          <ModePanel mode={mode} u={u} set={set} team={team} ov={ov.data} strat={strat.data} heat={heat.data} rows={rows} pick={pick} selected={selected} marked={marked} />
          <section className={`${card} min-w-0 p-2`}>
            <div className="flex items-center gap-3 px-2 pb-2 pt-1">
              <Users className="h-4 w-4 text-slate-300" />
              <h2 className="text-[15px] font-bold">Candidate Pool</h2>
              <span className="text-[11px] text-slate-400">{cand.isLoading ? "Loading…" : `${rows.length} of ${ov.data?.counts.players ?? "all"} players`}{u.full ? " · full FFI only" : ""}{u.set ? ` · set ${u.set}` : ""}</span>
              {cand.isError && <span className="text-[11px] text-rose-300">Candidates unavailable: {(cand.error as Error).message}</span>}
            </div>
            {cards ? <Cards rows={rows} team={team} pick={pick} selected={selected} /> : <Table rows={rows} team={team} mode={mode} analyst={analyst} pick={pick} selected={selected} mobile={mobile} accent={accent} shortlist={shortlist} onStar={toggleShort} />}
          </section>
        </div>
      </div>
      {!mobile && open != null && (
        <PlayerPanel sr={open} team={team} rows={rows} accent={accent} onPick={pick} onClose={() => set({ p: undefined })}
          shortlisted={shortlist.includes(open)} onShortlist={() => toggleShort(open)} />)}

      {/* 8 · Strategy dock */}
      <StrategyDock team={team} shortlist={shortlist} rows={cand.data?.rows ?? []} purse={m?.purseLakh ?? null} slots={m?.slots ?? null} onOpen={() => set({ mode: "strategy" })} pick={pick} mobile={mobile} accent={accent} />

      {mobile && sheet && (
        <div className="fixed inset-0 z-[1000] flex items-end bg-black/60" onClick={() => setSheet(null)}>
          <div className="max-h-[85vh] w-full overflow-y-auto rounded-t-2xl border-t border-white/15 bg-[#081322] p-4 pb-10" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={sheet === "filters" ? "Filters" : "Player dossier"}>
            <div className="mb-2 flex justify-end"><button onClick={() => setSheet(null)} aria-label="Close"><X className="h-4 w-4" /></button></div>
            {sheet === "filters" ? <CommandBar u={u} set={set} sort={sort} mode={mode} analyst={analyst} cards={cards} stacked />
              : selected != null && <ScoutLabDossier sr={selected} team={team} onPick={pick} shortlisted={shortlist.includes(selected)} onShortlist={() => toggleShort(selected)} accent={accent} />}
          </div>
        </div>)}
      <p className="text-[10px] text-slate-500">Old historical pool (IPL 2026 records): <Link href="/scout-lab/historical" className="underline">open</Link> · Global T20 discovery: <Link href="/pressurelab" className="underline">Pressure Lab</Link></p>
    </div>
  );
  return mobile ? content : <Layout hideRightPanel>{content}</Layout>;
}

const TEAMS_NAME = (t: string) => TEAM_REGISTRY[t as TeamCode]?.name ?? t;
const Stat = ({ icon: Icon, k, v, s, ok }: { icon: React.ComponentType<{ className?: string }>; k: string; v: string; s: string; ok?: boolean }) => (
  <div className="min-w-0 sm:min-w-[110px] rounded-xl border border-white/15 bg-[#0a1628]/90 px-1.5 py-1.5 sm:px-3 sm:py-2 text-center backdrop-blur">
    <Icon className="mx-auto hidden h-4 w-4 text-slate-300 sm:block" />
    <dd className="sm:mt-0.5 whitespace-nowrap font-mono text-[12px] sm:text-xl font-black leading-tight">{v}</dd>
    <dt className="truncate text-[8px] sm:text-[9px] font-mono uppercase tracking-wide sm:tracking-wider text-slate-300">{k}</dt>
    <div className={`mt-0.5 hidden sm:flex items-center justify-center gap-1 text-[10px] ${ok ? "text-emerald-300" : "text-slate-400"}`}>{ok && <Check className="h-3 w-3" />}<span className="capitalize">{s}</span></div>
  </div>
);

function CommandBar({ u, set, sort, mode, analyst, cards, stacked, sets = [], accent = "#22d3ee" }: { u: Url; set: (p: Url) => void; sort: string; mode: Mode; analyst: boolean; cards: boolean; stacked?: boolean; sets?: import("@/lib/scout-lab-3").SetInfo[]; accent?: string }) {
  const seg = (on: boolean) => `rounded-full border px-3 py-1 text-[12px] ${on ? "font-bold" : "border-white/15 text-slate-300 hover:text-white"}`;
  const segStyle = (on: boolean) => (on ? { borderColor: accent, color: accent, background: `${accent}1f` } : undefined);
  return (
    <div className={`rounded-2xl border border-cyan-300/15 bg-[#081322] p-2 ${stacked ? "flex flex-col gap-2" : "flex flex-wrap items-center gap-2"}`}>
      <label className="relative min-w-[180px] flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input type="search" value={u.q ?? ""} onChange={(e) => set({ q: e.target.value })} placeholder="Search a player (name, nation, role…)" aria-label="Search player" className={`${sel} w-full pl-9`} />
      </label>
      <select aria-label="Role" className={sel} value={u.role ?? ""} onChange={(e) => set({ role: e.target.value })}><option value="">All roles</option><option value="BAT">Batters</option><option value="WK">Wicketkeepers</option><option value="AR">All-rounders</option><option value="BOWL">Bowlers</option></select>
      <select aria-label="Origin" className={sel} value={mode === "domestic" ? "indian" : u.origin ?? ""} disabled={mode === "domestic"} onChange={(e) => set({ origin: e.target.value })}><option value="">Indian & overseas</option><option value="indian">Indian</option><option value="overseas">Overseas</option></select>
      <select aria-label="Capped status" className={sel} value={mode === "domestic" ? "Uncapped" : u.capped ?? ""} disabled={mode === "domestic"} onChange={(e) => set({ capped: e.target.value })}><option value="">Capped & uncapped</option><option value="Capped">Capped</option><option value="Uncapped">Uncapped</option><option value="Associate">Associate</option></select>
      <select aria-label="Coverage" className={sel} value={u.coverage ?? ""} onChange={(e) => set({ coverage: e.target.value })}><option value="">Any coverage</option><option value="current">Recent form</option><option value="partial">Partial coverage</option><option value="identity_review">Identity in review</option><option value="unavailable">No warehouse record</option></select>
      <select aria-label="Sort" className={sel} value={sort} onChange={(e) => set({ sort: e.target.value })}>{SORTS.map(([k, l]) => <option key={k} value={k}>Sort: {l}</option>)}</select>
      <div className={`flex flex-wrap items-center gap-1.5 ${stacked ? "" : "border-l border-white/10 pl-2"}`}>
        <button onClick={() => set({ set: undefined })} className={seg(!u.set)} style={segStyle(!u.set)}>All sets</button>
        <select aria-label="Auction set" className={`${sel} py-1`} value={u.set ?? ""} onChange={(e) => set({ set: e.target.value })}>
          <option value="">Set…</option>{sets.map((s) => <option key={s.setCode} value={s.setCode}>{s.setNo}. {s.setCode} ({s.players})</option>)}</select>
        <button onClick={() => set({ full: u.full ? undefined : "1" })} aria-pressed={!!u.full} className={seg(!!u.full)} style={segStyle(!!u.full)}>Full FFI only</button>
      </div>
      <div className="ml-auto flex items-center gap-1">
        <button onClick={() => set({ view: analyst ? undefined : "analyst" })} className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px]" aria-pressed={analyst}>{analyst ? "Analyst view" : "Scout view"}</button>
        <div className="flex overflow-hidden rounded-lg border border-white/15">
          <button onClick={() => set({ layout: undefined })} aria-pressed={!cards} aria-label="Table layout" className="p-1.5" style={!cards ? { background: `${accent}26`, color: accent } : undefined}><List className="h-4 w-4" /></button>
          <button onClick={() => set({ layout: "cards" })} aria-pressed={cards} aria-label="Card layout" className="p-1.5" style={cards ? { background: `${accent}26`, color: accent } : undefined}><LayoutGrid className="h-4 w-4" /></button>
        </div>
      </div>
    </div>
  );
}

function ModePanel({ mode, u, set, team, ov, strat, heat, rows, pick, selected, marked }: {
  mode: Mode; u: Url; set: (p: Url) => void; team: Team; ov?: import("@/lib/scout-lab-3").Overview; strat?: import("@/lib/scout-lab-3").Strategy; heat?: import("@/lib/scout-lab-3").Heatmap; rows: ScoutRow[]; pick: (sr: number) => void; selected?: number; marked: Set<string>;
}) {
  const note = (t: React.ReactNode) => <p className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-[11px] text-slate-300">{t}</p>;
  if (mode === "sets" && ov) return <SetRoadmap sets={ov.sets} players={ov.counts.players} marked={marked} active={u.set} onSet={(s) => set({ set: u.set === s ? undefined : s })} />;
  if (mode === "roles") return (
    <div className="flex flex-wrap items-center gap-1.5"><span className="text-[10px] font-mono uppercase text-slate-400">Main job (36 months)</span>
      {JOBS.map((j) => <button key={j} onClick={() => set({ job: u.job === j ? undefined : j })} className={`rounded-full border px-2.5 py-0.5 text-[11px] ${u.job === j ? "border-cyan-400 bg-cyan-400/15" : "border-white/15 text-slate-300"}`}>{j}</button>)}
      <span className="text-[10px] text-slate-500">Jobs come from batting position and phases bowled; players with no ball-by-ball record have none.</span></div>);
  if (mode === "fit") return heat ? <FfiHeatmap data={heat} team={team} ids={rows.map((r) => r.listSrNo)} onPick={pick} /> : null;
  if (mode === "form" && ov) return note(<>Form windows: last 5/10/20 appearances, 30/90/180 days, 12 and 36 months, career (dossier → Form). The pulse shows the last 10 appearances. Form score = pool percentiles over 12 months, gated at {ov.method.formGate.battingInnings} innings or {ov.method.formGate.bowlingBalls} balls. Players below the gate or without records have no score: missing is never poor. {ov.coverage.identity_review + ov.coverage.unavailable} players have no confirmed record; Indian domestic form after SMAT 2024-25 is missing at source.</>);
  if (mode === "pressure" && ov) return note(<>Pressure Reliability Index (RR hackathon engine), career since 2016. Shown only at ≥{ov.method.pressureGate.minBalls} pressure balls and ≥{ov.method.pressureGate.minMatches} matches; below that the player is marked insufficient evidence and sorts last, never ranked low.</>);
  if (mode === "domestic") return note(<>Uncapped Indian players. Their recent SMAT seasons are not published on Cricsheet, so most rows show partial or no form. Use the FFI coverage badge before trusting a rank.</>);
  if (mode === "moneyball" && ov) return (
    <div className="grid gap-3 lg:grid-cols-[3fr_2fr]">
      <ValueFitScatter rows={rows} onPick={pick} selected={selected} />
      <div className="rounded-2xl border border-white/10 bg-[#081322] p-3 text-[11px]">
        <h3 className="mb-2 text-[11px] font-mono font-bold uppercase tracking-widest text-cyan-300">Role scarcity index</h3>
        <table className="w-full"><thead><tr className="text-slate-400"><th className="text-left font-normal">Group</th><th className="font-normal">Departures</th><th className="font-normal">Evidenced pool</th><th className="font-normal">Index</th></tr></thead>
          <tbody>{ov.scarcity.map((s) => <tr key={s.group} className="border-t border-white/5"><td className="capitalize">{s.group}</td><td className="text-center">{s.departures} ({s.teamsNeeding.length} teams)</td><td className="text-center">{s.evidencedSupply}/{s.supply}</td><td className="text-center font-mono">{s.index ?? "—"}</td></tr>)}</tbody></table>
        <p className="mt-2 text-slate-400">Index = verified departures ÷ pool players in the group with any performance evidence. Above 1 means fewer evidenced candidates than departed players.</p>
        {ov.method.priceValidation && <p className="mt-2 text-slate-400">Model price ({ov.method.priceValidation.model}): {ov.method.priceValidation.holdoutSeasons.join("–")} holdout mean error ₹{ov.method.priceValidation.maeCr} Cr; 80% range held {Math.round(ov.method.priceValidation.interval.measured * 100)}%. Only players with an IPL record have one; others show the official reserve. No price forecast beyond that.</p>}
      </div>
    </div>);
  if (mode === "strategy" && ov && strat) return <StrategyPanel team={team} ov={ov} strat={strat} pick={pick} onTeam={(t) => set({ team: t })} />;
  return null;
}

function StrategyPanel({ team, ov, strat, pick, onTeam }: { team: Team; ov: import("@/lib/scout-lab-3").Overview; strat: import("@/lib/scout-lab-3").Strategy; pick: (sr: number) => void; onTeam: (t: Team) => void }) {
  // Scenario builder: local only, it never writes squad or purse records.
  const [purse, setPurse] = useState<number | null>(null), [slots, setSlots] = useState<number | null>(null), [os, setOs] = useState<number | null>(null);
  const [picked, setPicked] = useState<Map<number, Target>>(new Map());
  useEffect(() => { setPicked(new Map()); setPurse(null); setSlots(null); setOs(null); }, [team]);
  const basePurse = purse ?? strat.team.purseLakh ?? 0, baseSlots = slots ?? strat.team.slots, baseOs = os ?? strat.team.overseasSlots;
  const chosen = [...picked.values()];
  const spent = chosen.reduce((s, t) => s + t.priceLakh, 0);
  const left = basePurse - spent, slotsLeft = baseSlots - chosen.length;
  const osUsed = chosen.filter((t) => t.overseas).length;
  const toggle = (t: Target) => setPicked((cur) => { const n = new Map(cur); n.has(t.listSrNo) ? n.delete(t.listSrNo) : n.set(t.listSrNo, t); return n; });
  const num = (v: string) => (v === "" ? null : Math.max(0, Number(v)));
  return (
    <div className="grid gap-3 xl:grid-cols-[3fr_2fr]">
      <div className="space-y-3">
        <TargetLadder plans={strat.plans} picked={new Set(picked.keys())} onToggle={toggle} onPick={pick} />
        <p className="text-[10px] text-slate-400">{strat.note} Plan totals: A {crore(strat.totals.planA)} · B {crore(strat.totals.planB)} · C {crore(strat.totals.planC)}.</p>
      </div>
      <div className="space-y-3">
        <div className="rounded-2xl border border-emerald-400/30 bg-[#081322] p-3 text-[11px]">
          <h3 className="mb-1 text-[11px] font-mono font-bold uppercase tracking-widest text-emerald-300">Scenario builder</h3>
          <p className="mb-2 text-slate-400">Local what-if only. It never changes squad, purse or auction records.</p>
          <div className="grid grid-cols-3 gap-2">
            <label>Purse (₹ L)<input type="number" className={`${sel} w-full`} value={purse ?? strat.team.purseLakh ?? ""} onChange={(e) => setPurse(num(e.target.value))} /></label>
            <label>Slots<input type="number" className={`${sel} w-full`} value={slots ?? strat.team.slots} onChange={(e) => setSlots(num(e.target.value))} /></label>
            <label>Overseas<input type="number" className={`${sel} w-full`} value={os ?? strat.team.overseasSlots} onChange={(e) => setOs(num(e.target.value))} /></label>
          </div>
          <div className="mt-2 space-y-0.5">
            <div>Picked {chosen.length}: {chosen.map((t) => t.name).join(", ") || "tick targets in the ladder"}</div>
            <div className={left < 0 ? "text-rose-300" : ""}>Purse left {crore(Math.max(0, left))}{left < 0 ? ` (over by ${crore(-left)})` : ""} · slots left {slotsLeft}{slotsLeft < 0 ? " (over)" : ""} · overseas slots left {baseOs - osUsed}{baseOs - osUsed < 0 ? " (over)" : ""}</div>
            <div className="text-slate-500">Prices: model estimate where one exists, else reserve. Real bids will differ.</div>
          </div>
        </div>
        <VacancyMap teams={ov.teams} team={team} onTeam={onTeam} />
      </div>
    </div>
  );
}

function FfiBadge({ r }: { r: ScoutRow }) {
  if (r.ffi.score == null) return <span className="rounded-md border border-amber-400/30 px-1.5 py-0.5 text-[10px] text-amber-300" title="No performance evidence: not ranked">n/e</span>;
  return <span className={`inline-block w-14 rounded-full border px-2 py-0.5 text-center font-mono text-[12px] font-bold text-white ${r.ffi.status === "full" ? "border-cyan-300/70 bg-cyan-400/20" : "border-dashed border-cyan-300/50 bg-cyan-400/5"}`} title={`${r.ffi.status} coverage · need ${r.ffi.parts.need ?? "—"}, impact ${r.ffi.parts.impact ?? "—"}, form ${r.ffi.parts.form ?? "—"}, pressure ${r.ffi.parts.pressure ?? "—"}`}>{r.ffi.score}{r.ffi.status === "partial" ? "ᵖ" : ""}</span>;
}
const FEAS = { feasible: "text-emerald-300", unverified: "text-amber-300", blocked: "text-rose-300" } as const;
const FEAS_PILL = { feasible: "border-emerald-400/50 bg-emerald-400/10 text-emerald-300", unverified: "border-amber-400/50 bg-amber-400/10 text-amber-300", blocked: "border-rose-400/50 bg-rose-400/10 text-rose-300" } as const;
const FeasPill = ({ f }: { f: ScoutRow["feasibility"] }) => (
  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${FEAS_PILL[f]}`}>{f === "feasible" ? <Check className="h-3 w-3" /> : f === "blocked" ? <X className="h-3 w-3" /> : null}{f}</span>
);
const pri = (x: { value: number | null; balls: number } | null | undefined) => (x?.value != null ? `${x.value > 0 ? "+" : ""}${x.value}` : x ? `n/e (${x.balls})` : "—");

const PARTS = [["need", "Need"], ["impact", "Impact"], ["form", "Form"], ["pressure", "Pressure"]] as const;
/** One FFI component (0–100). Missing is drawn as missing, never as zero. */
const PartBar = ({ v }: { v: number | null }) => v == null
  ? <span className="text-[10px] text-slate-500" title="Missing: not scored">—</span>
  : <span className="flex items-center gap-1.5" title={`${v}/100`}><span className="h-1.5 w-12 rounded-full bg-white/10"><span className="block h-1.5 rounded-full bg-cyan-300" style={{ width: `${v}%` }} /></span><span className="w-6 font-mono text-[10px] text-slate-300">{v}</span></span>;

function Table({ rows, team, mode, analyst, pick, selected, mobile, accent, shortlist, onStar }: { rows: ScoutRow[]; team: Team; mode: Mode; analyst: boolean; pick: (sr: number) => void; selected?: number; mobile: boolean; accent: string; shortlist: number[]; onStar: (sr: number) => void }) {
  const extra: Record<Mode, [string, (r: ScoutRow) => React.ReactNode]> = {
    sets: ["Reserve", (r) => crore(r.reservePriceLakh)], roles: ["Jobs", (r) => r.jobs?.main.join(", ") || "—"], fit: ["Top fits", (r) => r.fitTop?.map((t) => `${t.team} +${t.runsPerMatch}`).join(" · ") || "—"],
    form: ["Last 10", (r) => (r.windows.last10 ? `${r.windows.last10.m}m · ${r.windows.last10.runs}r ${r.windows.last10.sr ?? ""} · ${r.windows.last10.wk}w ${r.windows.last10.eco ?? ""}` : "—")],
    pressure: ["PRI bat / bowl", (r) => `${pri(r.pressure?.batting)} / ${pri(r.pressure?.bowling)}`], domestic: ["State / last match", (r) => r.lastMatch ? `${r.lastMatch.competition} ${r.lastMatch.date}` : "no record"],
    moneyball: ["FFI per ₹Cr", (r) => r.valuePerCr ?? "—"], strategy: ["Feasibility", (r) => <span className={FEAS[r.feasibility]}>{r.feasibility}</span>],
  };
  const [xh, xf] = extra[mode];
  const th = "px-2 py-2 text-left text-[10px] font-mono uppercase tracking-wider text-slate-400 font-normal whitespace-nowrap";
  return (
    <div className="max-h-[70vh] overflow-auto">
      <table className="w-full border-separate border-spacing-y-0.5 text-[12px]">
        <thead className="sticky top-0 bg-[#091527] z-10"><tr>
          <th className={th}>#</th><th className={th}>Player</th><th className={th}>FFI {team}</th>{!mobile && PARTS.map(([, l]) => <th key={l} className={th} title={`FFI component: ${l}`}>{l}</th>)}{!mobile && <th className={th}>Form pulse <span className="normal-case">(last 10)</span></th>}<th className={th}>{xh}</th>
          {!mobile && <th className={th}>Price</th>}{!mobile && <th className={th}>Status</th>}{!mobile && <th className={th}><span className="sr-only">Shortlist</span></th>}
          {analyst && <><th className={th}>Identity</th><th className={th}>Coverage</th><th className={th}>Last 20 / 180d / career</th></>}
        </tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.listSrNo} onClick={() => pick(r.listSrNo)} aria-selected={r.listSrNo === selected}
            className={`cursor-pointer hover:bg-white/[0.04] ${r.listSrNo === selected ? "bg-cyan-400/10" : "shadow-[inset_0_-1px_0_rgba(255,255,255,0.05)]"}`}
            style={r.listSrNo === selected ? { outline: `1px solid ${accent}`, outlineOffset: -1 } : undefined}>
            <td className="px-2 py-1.5 font-mono text-slate-400">{r.listSrNo}</td>
            <td className="px-2 py-1.5"><div className="font-semibold text-white">{r.name}</div><div className="text-[10px] text-slate-400">{r.role} · {r.country} · {r.setCode}{r.cappedStatus !== "Capped" ? ` · ${r.cappedStatus.toLowerCase()}` : ""}</div></td>
            <td className="px-2 py-1.5"><FfiBadge r={r} /></td>
            {!mobile && PARTS.map(([k]) => <td key={k} className="px-2 py-1.5"><PartBar v={r.ffi.parts[k]} /></td>)}
            {!mobile && <td className="px-2 py-1.5"><FormPulse series={r.last10Series} bowler={r.role === "BOWL"} /></td>}
            <td className="px-2 py-1.5 text-slate-300">{xf(r)}</td>
            {!mobile && <td className="px-2 py-1.5 whitespace-nowrap" title={r.valuation?.why}><div>{crore(priceOf(r))}</div><div className="text-[9px] text-slate-500">{priceNote(r)}</div></td>}
            {!mobile && <td className="px-2 py-1.5 text-[10px]"><FeasPill f={r.feasibility} />{r.auction.status !== "shortlisted" && <div className="text-amber-300">{r.auction.status}</div>}</td>}
            {!mobile && <td className="px-1 py-1.5"><button onClick={(e) => { e.stopPropagation(); onStar(r.listSrNo); }} aria-pressed={shortlist.includes(r.listSrNo)} aria-label={`${shortlist.includes(r.listSrNo) ? "Remove" : "Add"} ${r.name} ${shortlist.includes(r.listSrNo) ? "from" : "to"} shortlist`} className="p-1 text-slate-400 hover:text-white">
              <Star className="h-4 w-4" style={shortlist.includes(r.listSrNo) ? { color: accent, fill: accent } : undefined} /></button></td>}
            {analyst && <>
              <td className="px-2 py-1.5 text-[10px]">{ID_LABEL[r.identityClass]}</td>
              <td className="px-2 py-1.5 text-[10px]">{r.coverage.replace("_", " ")}</td>
              <td className="px-2 py-1.5 font-mono text-[10px]">{(["last20", "days180", "career"] as const).map((k) => (r.windows[k] ? `${r.windows[k]!.m}m ${r.windows[k]!.runs}r ${r.windows[k]!.wk}w` : "—")).join(" / ")}</td>
            </>}
          </tr>))}</tbody>
      </table>
      {!rows.length && <div className="p-6 text-center text-xs text-slate-400">No listed player matches these filters.</div>}
    </div>
  );
}

function Cards({ rows, team, pick, selected }: { rows: ScoutRow[]; team: Team; pick: (sr: number) => void; selected?: number }) {
  return (
    <div className="grid max-h-[70vh] gap-2 overflow-auto sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((r) => (
        <button key={r.listSrNo} onClick={() => pick(r.listSrNo)} className={`rounded-xl border p-2 text-left ${r.listSrNo === selected ? "border-cyan-400/60 bg-cyan-400/10" : "border-white/10 bg-white/[0.02] hover:border-white/25"}`}>
          <div className="flex items-start justify-between gap-2"><div><div className="text-[12px] font-bold text-white">{r.name}</div><div className="text-[10px] text-slate-400">#{r.listSrNo} · {r.role} · {r.country} · {r.setCode}</div></div><FfiBadge r={r} /></div>
          <div className="mt-1.5 flex items-center justify-between"><FormPulse series={r.last10Series} bowler={r.role === "BOWL"} /><span className="text-[10px] text-slate-300" title={r.valuation?.why}>{crore(priceOf(r))} {r.valuation ? (r.valuation.basis === "reserve" ? "reserve" : "if sold") : r.price.basis}</span></div>
          <div className="mt-1 text-[10px] text-slate-400">FFI for {team} · {ID_LABEL[r.identityClass]} · {r.coverage.replace("_", " ")}</div>
        </button>))}
    </div>
  );
}

function StrategyDock({ team, shortlist, rows, purse, slots, onOpen, pick, mobile, accent }: { team: Team; shortlist: number[]; rows: ScoutRow[]; purse: number | null; slots: number | null; onOpen: () => void; pick: (sr: number) => void; mobile: boolean; accent: string }) {
  const list = shortlist.map((sr) => rows.find((r) => r.listSrNo === sr)).filter((r): r is ScoutRow => !!r);
  const cost = list.reduce((s, r) => s + priceOf(r), 0);
  return (
    <div className={`fixed inset-x-0 z-30 border-t border-white/10 bg-[#050816]/95 backdrop-blur ${mobile ? "bottom-14" : "bottom-0"}`}>
      <div className={`mx-auto flex max-w-[1500px] items-center gap-3 overflow-x-auto px-4 py-2.5 text-[12px] ${mobile ? "" : "pr-24"}`}>
        <Star className="h-4 w-4 shrink-0" style={{ color: accent, fill: accent }} />
        <b className="shrink-0 text-white">{team} Shortlist ({list.length})</b>
        <span className="h-4 w-px shrink-0 bg-white/15" />
        {list.length ? list.map((r) => <button key={r.listSrNo} onClick={() => pick(r.listSrNo)} className="shrink-0 rounded-lg border border-white/15 px-2 py-0.5 hover:border-white/40">{r.name} · {r.setCode}</button>)
          : !mobile && <span className="shrink-0 text-slate-400">Star players in the candidate pool or the dossier.</span>}
        <span className="ml-auto shrink-0 whitespace-nowrap text-slate-300">Est. spend: {crore(cost)}{purse != null ? ` of ${crore(purse)}` : ""}</span>
        <span className="h-4 w-px shrink-0 bg-white/15" />
        <span className="shrink-0 whitespace-nowrap text-slate-300">Slots: {list.length}/{slots ?? "?"}</span>
        <button onClick={onOpen} className="flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1 font-bold" style={{ borderColor: accent, color: accent }}>View strategy <ArrowRight className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
}

/** Wide slide-over player panel (desktop). Esc closes; ← / → step through the current candidate list. */
function PlayerPanel({ sr, team, rows, accent, onPick, onClose, shortlisted, onShortlist }: { sr: number; team: Team; rows: ScoutRow[]; accent: string; onPick: (sr: number) => void; onClose: () => void; shortlisted: boolean; onShortlist: () => void }) {
  const i = rows.findIndex((r) => r.listSrNo === sr);
  const prev = i > 0 ? rows[i - 1].listSrNo : null, next = i >= 0 && i < rows.length - 1 ? rows[i + 1].listSrNo : null;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input, select, textarea")) return;
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && prev != null) onPick(prev);
      else if (e.key === "ArrowRight" && next != null) onPick(next);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [prev, next, onClose, onPick]);
  // Lock page scroll once for the panel's lifetime (not per render, or the restore value would be "hidden").
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = o; }; }, []);
  return (
    <div className="fixed inset-0 z-[900]">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-200" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label="Player dossier"
        className={`absolute right-0 top-0 flex h-full w-[min(64vw,1040px)] min-w-[640px] flex-col border-l bg-[#060e1c] shadow-2xl animate-in slide-in-from-right duration-200`} style={{ borderColor: `${accent}66` }}>
        <div className="flex items-center gap-2 border-b border-white/10 px-5 py-2 text-[11px] text-slate-400">
          <button onClick={() => prev != null && onPick(prev)} disabled={prev == null} aria-label="Previous player" className="rounded-md border border-white/15 p-1 disabled:opacity-30 hover:text-white"><ChevronLeft className="h-4 w-4" /></button>
          <button onClick={() => next != null && onPick(next)} disabled={next == null} aria-label="Next player" className="rounded-md border border-white/15 p-1 disabled:opacity-30 hover:text-white"><ChevronRight className="h-4 w-4" /></button>
          <span>{i >= 0 ? `${i + 1} of ${rows.length} in this list` : "Not in the current filter"} · ← → to browse · Esc to close</span>
          <button onClick={onClose} aria-label="Close player panel" className="ml-auto rounded-md border border-white/15 p-1 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <ScoutLabDossier key={sr} sr={sr} team={team} onPick={onPick} shortlisted={shortlisted} onShortlist={onShortlist} accent={accent} wide />
        </div>
      </aside>
    </div>
  );
}
