// The official IPL 2027 auction list (282 players) with recent form, used by the Auction hub,
// the live auction page and Scout Lab. Server-side filtering and paging: one request per page,
// never one per player. React Query keys include every filter, so a slow older response can
// never replace the result of a newer query.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ExternalLink, Search, X } from "lucide-react";
import { COVERAGE_LABEL, fetchDossier, fetchRegistry, lakhLabel, type Coverage, type NeedGroup, type RegistryFilters, type RegistryRow } from "@/lib/auction-2027-registry";

const COVERAGE_TONE: Record<Coverage, string> = {
  current: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  partial: "bg-amber-500/15 text-amber-300 border-amber-400/30",
  no_records: "bg-slate-500/15 text-slate-300 border-slate-400/30",
  identity_review: "bg-violet-500/15 text-violet-300 border-violet-400/30",
  unavailable: "bg-slate-500/15 text-slate-400 border-slate-400/20",
};
const NEED_LABEL: Record<NeedGroup, string> = { batter: "Batter", wicketkeeper: "Wicketkeeper", "all-rounder": "All-rounder", pace: "Pace bowler", spin: "Spinner", bowler: "Any bowler" };
const select = "rounded-md border border-white/15 bg-black/40 px-2 py-1.5 text-xs text-white";

function formCell(r: RegistryRow) {
  if (!r.last10) return <span className="text-slate-500">—</span>;
  const bat = `${r.last10.runs} runs${r.last10.strikeRate != null ? ` · SR ${r.last10.strikeRate.toFixed(0)}` : ""}`;
  const bowl = `${r.last10.wickets} wkts${r.last10.economy != null ? ` · Econ ${r.last10.economy.toFixed(2)}` : ""}`;
  const text = r.role === "BOWL" ? bowl : r.role === "AR" ? `${bat} / ${bowl}` : bat;
  return <span title={`Last ${r.last10.matches} T20 appearances`}>{text}<span className="text-slate-500"> ({r.last10.matches}m)</span></span>;
}

export function OfficialAuctionList({ needs, defaultNeed, title = "Official IPL 2027 auction list", pageSize = 25, scoutMode = false }: {
  /** Need groups to offer as a filter (e.g. from the franchise's post-retention needs). */
  needs?: { role: NeedGroup; label?: string }[];
  defaultNeed?: NeedGroup;
  title?: string;
  pageSize?: number;
  /** Scout Lab: pressure and sample-size filters shown up front. */
  scoutMode?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<RegistryFilters>({ sort: "showcase", need: defaultNeed });
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 250); return () => clearTimeout(t); }, [search]);
  useEffect(() => setPage(1), [q, filters]);
  const query = { ...filters, q: q || undefined, page, pageSize };
  const list = useQuery({ queryKey: ["auction-2027-registry", query], queryFn: () => fetchRegistry(query), placeholderData: (prev) => prev, staleTime: 60_000, retry: 1 });
  const set = <K extends keyof RegistryFilters>(k: K, v: RegistryFilters[K] | "") => setFilters((f) => ({ ...f, [k]: v === "" ? undefined : v }));
  const data = list.data;

  return (
    <section className="rounded-xl border border-white/10 bg-black/30 p-4 text-white" aria-label={title}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-black uppercase tracking-[0.18em]">{title}</h2>
          <p className="mt-1 text-xs text-slate-400">
            {data ? <>{data.meta.count} officially shortlisted players · form to {data.meta.cutoff} · {data.meta.summary.identity.matched} linked to match records</> : "Loading the official list…"}
          </p>
        </div>
        <label className="flex items-center gap-2 rounded-md border border-white/15 bg-black/40 px-2 py-1.5">
          <Search size={13} aria-hidden />
          <input aria-label="Search the official auction list" placeholder="Search players…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-40 bg-transparent text-xs outline-none" />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filters">
        <select aria-label="Auction set" className={select} value={filters.set ?? ""} onChange={(e) => set("set", e.target.value)}>
          <option value="">All sets</option>
          {data?.facets.sets.map((s) => <option key={s.value} value={s.value}>Set {s.setNo} · {s.value}</option>)}
        </select>
        <select aria-label="Role" className={select} value={filters.role ?? ""} onChange={(e) => set("role", e.target.value as RegistryFilters["role"])}>
          <option value="">All roles</option><option value="BAT">Batters</option><option value="WK">Wicketkeepers</option><option value="AR">All-rounders</option><option value="BOWL">Bowlers</option>
        </select>
        {needs?.length ? (
          <select aria-label="Franchise need" className={select} value={filters.need ?? ""} onChange={(e) => set("need", e.target.value as NeedGroup)}>
            <option value="">Any need</option>
            {needs.map((n) => <option key={n.role} value={n.role}>{n.label ?? NEED_LABEL[n.role]}</option>)}
          </select>
        ) : null}
        <select aria-label="Capped status" className={select} value={filters.capped ?? ""} onChange={(e) => set("capped", e.target.value)}>
          <option value="">Capped & uncapped</option><option value="Capped">Capped</option><option value="Uncapped">Uncapped</option><option value="Associate">Associate</option>
        </select>
        <select aria-label="Indian or overseas" className={select} value={filters.overseas == null ? "" : String(filters.overseas)} onChange={(e) => set("overseas", e.target.value === "" ? "" : e.target.value === "true")}>
          <option value="">Indian & overseas</option><option value="false">Indian</option><option value="true">Overseas</option>
        </select>
        <select aria-label="Form coverage" className={select} value={filters.coverage ?? ""} onChange={(e) => set("coverage", e.target.value as Coverage)}>
          <option value="">Any coverage</option>
          {(Object.keys(COVERAGE_LABEL) as Coverage[]).map((c) => <option key={c} value={c}>{COVERAGE_LABEL[c]}</option>)}
        </select>
        {scoutMode && (
          <>
            <select aria-label="Pressure sample" className={select} value={filters.pressure ?? ""} onChange={(e) => set("pressure", e.target.value as RegistryFilters["pressure"])}>
              <option value="">Pressure: any</option><option value="batting">Pressure batting qualified</option><option value="bowling">Pressure bowling qualified</option>
            </select>
            <select aria-label="Minimum matches in 3 years" className={select} value={filters.minMatches ?? ""} onChange={(e) => set("minMatches", e.target.value === "" ? "" : Number(e.target.value))}>
              <option value="">Any sample</option><option value="10">10+ matches (3 yrs)</option><option value="25">25+ matches (3 yrs)</option><option value="50">50+ matches (3 yrs)</option>
            </select>
          </>
        )}
        <select aria-label="Sort" className={select} value={filters.sort ?? "list"} onChange={(e) => set("sort", e.target.value as RegistryFilters["sort"])}>
          <option value="showcase">Balanced (owner showcase)</option><option value="showcaseForm">Current form</option><option value="youngTalent">Young talent</option><option value="stalwarts">Stalwarts</option><option value="list">Official order</option><option value="reserve">Reserve price</option><option value="runs">Runs, last 10</option><option value="wickets">Wickets, last 10</option><option value="recent">Most recent match</option>
          {filters.pressure && <option value="pressure">Pressure value</option>}
        </select>
      </div>

      {/* Phones: one card per player; the table needs ~760px. */}
      <ul className={`mt-3 space-y-2 sm:hidden ${list.isFetching && list.isPlaceholderData ? "opacity-60" : ""}`} aria-busy={list.isFetching}>
        {data?.rows.map((r) => (
          <li key={r.listSrNo}>
            <button className="w-full rounded-lg border border-white/10 bg-white/[0.03] p-3 text-left text-xs" onClick={() => setOpen(r.listSrNo)} aria-label={`Open dossier for ${r.name}`}>
              <div className="flex items-start justify-between gap-2">
                <span><span className="text-slate-400 tabular-nums">{r.listSrNo}. </span><b>{r.name}</b><div className="text-[10px] text-slate-400">{r.country} · {r.specialism.toLowerCase()} · {r.cappedStatus} · Set {r.setNo} ({r.setCode})</div></span>
                <b className="shrink-0 tabular-nums">{lakhLabel(r.reservePriceLakh)}</b>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className={`rounded border px-1.5 py-0.5 text-[10px] ${COVERAGE_TONE[r.coverage]}`}>{COVERAGE_LABEL[r.coverage]}</span>
                <span className="text-slate-300">{formCell(r)}</span>
              </div>
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-3 hidden overflow-x-auto sm:block" aria-busy={list.isFetching}>
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="text-[10px] uppercase tracking-wider text-slate-400">
            <tr><th className="py-2 pr-2">#</th><th className="pr-2">Player</th><th className="pr-2">Set</th><th className="pr-2">Reserve</th><th className="pr-2">Last 10 T20s</th><th className="pr-2">Last match</th><th className="pr-2">Coverage</th><th>Status</th></tr>
          </thead>
          <tbody className={list.isFetching && list.isPlaceholderData ? "opacity-60" : ""}>
            {data?.rows.map((r) => (
              <tr key={r.listSrNo} className="border-t border-white/5 hover:bg-white/5">
                <td className="py-2 pr-2 tabular-nums text-slate-400">{r.listSrNo}</td>
                <td className="pr-2">
                  <button className="text-left font-bold hover:underline" onClick={() => setOpen(r.listSrNo)} aria-label={`Open dossier for ${r.name}`}>{r.name}</button>
                  <div className="text-[10px] text-slate-400">{r.country} · {r.specialism.toLowerCase()} · {r.cappedStatus}{r.age != null ? ` · ${r.age}` : ""}</div>
                </td>
                <td className="pr-2 tabular-nums">{r.setNo} · {r.setCode}</td>
                <td className="pr-2 font-bold tabular-nums">{lakhLabel(r.reservePriceLakh)}</td>
                <td className="pr-2">{formCell(r)}</td>
                <td className="pr-2 text-slate-300">{r.lastMatch ? <>{r.lastMatch.date}<div className="text-[10px] text-slate-500">{r.lastMatch.competition}</div></> : <span className="text-slate-500">—</span>}</td>
                <td className="pr-2"><span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] ${COVERAGE_TONE[r.coverage]}`}>{COVERAGE_LABEL[r.coverage]}</span></td>
                <td className="text-[11px]">{r.auction.status === "sold" ? `Sold · ${r.auction.team} · ${lakhLabel(r.auction.priceLakhs ?? 0)}` : r.auction.status === "conflict" ? <span className="text-red-300" title={r.auction.conflict}>Record conflict</span> : r.auction.status === "shortlisted" ? "Shortlisted" : r.auction.status[0].toUpperCase() + r.auction.status.slice(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        {list.isPending && <p className="py-6 text-center text-xs text-slate-400" role="status">Loading the official list…</p>}
        {list.isError && !data && <div className="py-6 text-center text-xs" role="alert"><p>The official auction list could not load.</p><button className="mt-2 underline" onClick={() => void list.refetch()}>Try again</button></div>}
        {data && !data.rows.length && <p className="py-6 text-center text-xs text-slate-400">No shortlisted player matches these filters.</p>}
      </div>

      {data && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>{data.total} of {data.meta.count} players · page {data.page} of {data.pages}</span>
          <div className="flex gap-1">
            <button className="rounded border border-white/15 px-2 py-1 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft size={13} /></button>
            <button className="rounded border border-white/15 px-2 py-1 disabled:opacity-40" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight size={13} /></button>
          </div>
          <p className="w-full">
            Source: <a className="underline" href={data.meta.source.pdfUrl} target="_blank" rel="noreferrer">{data.meta.source.title}</a> ({data.meta.source.publisher}). Recent form: Cricsheet ball-by-ball T20 and T20I records to {data.meta.cutoff}. "Partial" means a known source gap, not zero performance; players without a confirmed warehouse identity show no form.
          </p>
        </div>
      )}
      {open != null && <DossierPanel listSrNo={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

const WINDOWS = [["last5", "Last 5"], ["last10", "Last 10"], ["days30", "30 days"], ["days90", "90 days"], ["season1", "12 months"], ["season3", "36 months"]] as const;

export function DossierPanel({ listSrNo, onClose }: { listSrNo: number; onClose: () => void }) {
  const d = useQuery({ queryKey: ["auction-2027-dossier", listSrNo], queryFn: () => fetchDossier(listSrNo), staleTime: 60_000 });
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const p = d.data?.player;
  // Portal: an ancestor with a transform would otherwise make `fixed` relative to it and clip the panel.
  return createPortal(
    <div className="fixed inset-0 z-[100] flex justify-end bg-black/60" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label={p ? `${p.displayName} dossier` : "Player dossier"} className="h-full w-full max-w-xl overflow-y-auto border-l border-white/10 bg-[#0b1020] p-5 text-white" onClick={(e) => e.stopPropagation()}>
        <button className="float-right rounded p-1 hover:bg-white/10" onClick={onClose} aria-label="Close dossier" autoFocus><X size={16} /></button>
        {d.isPending && <p role="status" className="text-sm text-slate-400">Loading dossier…</p>}
        {d.isError && <p role="alert" className="text-sm">The dossier could not load.</p>}
        {p && d.data && (
          <div className="space-y-5 text-xs">
            <header>
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">List no. {p.listSrNo} · Set {p.setNo} ({p.setCode})</p>
              <h3 className="mt-1 text-xl font-black">{p.displayName}</h3>
              <p className="text-slate-300">{p.country}{p.stateAssociation ? ` · ${p.stateAssociation}` : ""} · {p.specialism.toLowerCase()} · {[p.battingHand, p.bowlingStyle].filter(Boolean).join(" · ")} · {p.cappedStatus}{p.age != null ? ` · age ${p.age}` : ""}</p>
              <p className="mt-2 text-base font-bold">Reserve {lakhLabel(p.reservePriceLakh)}</p>
              <p className="text-slate-400">Caps on the list: Test {p.testCaps ?? 0} · ODI {p.odiCaps ?? 0} · T20I {p.t20Caps ?? 0} · IPL {p.iplCaps ?? 0}{p.team2026 ? ` · IPL 2026: ${p.team2026}, ${p.ipl2026Matches ?? 0} matches` : ""}</p>
            </header>

            <section>
              <h4 className="font-black uppercase tracking-wider">Recent T20 form</h4>
              <p className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[10px] ${COVERAGE_TONE[p.coverage.status]}`}>{COVERAGE_LABEL[p.coverage.status]}</p>
              <p className="mt-1 text-slate-400">{d.data.meta.definitions.coverage[p.coverage.status]}</p>
              {p.coverage.gaps.map((g) => <p key={g} className="mt-1 text-amber-200/80">{g}</p>)}
              {p.form ? (
                <>
                  <table className="mt-2 w-full text-left">
                    <thead className="text-[10px] uppercase text-slate-400"><tr><th className="py-1">Window</th><th>M</th><th>Runs</th><th>SR</th><th>Avg</th><th>Wkts</th><th>Econ</th><th>Ct/St</th></tr></thead>
                    <tbody>
                      {WINDOWS.map(([k, label]) => { const w = p.form!.windows[k]; return (
                        <tr key={k} className="border-t border-white/5 tabular-nums" title={d.data!.meta.definitions.windows[k]}>
                          <td className="py-1">{label}</td><td>{w.matches}</td><td>{w.batting.innings ? w.batting.runs : "—"}</td><td>{w.batting.strikeRate ?? "—"}</td><td>{w.batting.average ?? "—"}</td>
                          <td>{w.bowling.innings ? w.bowling.wickets : "—"}</td><td>{w.bowling.economy ?? "—"}</td><td>{w.fielding.catches}/{w.fielding.stumpings}</td>
                        </tr>); })}
                    </tbody>
                  </table>
                  <h5 className="mt-3 font-bold">Latest matches</h5>
                  <ul className="mt-1 space-y-1">
                    {p.form.log.map((m) => (
                      <li key={m.matchId} className="flex justify-between gap-2 border-t border-white/5 pt-1">
                        <span>{m.date} · {m.competition.toUpperCase()} {m.season} · {m.team} v {m.opponent}</span>
                        <span className="tabular-nums text-slate-300">{m.batting ? `${m.batting.runs}${m.batting.out ? "" : "*"} (${m.batting.balls})` : "dnb"}{m.bowling ? ` · ${m.bowling.wickets}/${m.bowling.runs} (${Math.floor(m.bowling.balls / 6)}.${m.bowling.balls % 6})` : ""}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : <p className="mt-2 text-slate-400">No form is shown: {p.identity.status === "unmatched" ? "this player has no record in the ball-by-ball warehouse." : "the warehouse identity is not confirmed yet."}</p>}
            </section>

            <section>
              <h4 className="font-black uppercase tracking-wider">Pressure Reliability</h4>
              {p.pressure.status === "unavailable" ? <p className="mt-1 text-slate-400">{p.pressure.reason}</p> : (
                <ul className="mt-1 space-y-1">
                  {(["batting", "bowling"] as const).map((role) => { const x = p.pressure.status === "computed" ? p.pressure[role] : null; return (
                    <li key={role}>{role[0].toUpperCase() + role.slice(1)}: {x?.status === "qualified" ? <><b>{x.adjustedPer100 > 0 ? "+" : ""}{x.adjustedPer100}</b> runs per 100 pressure balls vs expectation (90% range {x.interval90[0]} to {x.interval90[1]}; {x.pressureBalls} balls, {x.pressureMatches} matches)</> : <span className="text-slate-400">not rated ({x?.pressureBalls ?? 0} pressure balls; needs {d.data!.meta.pressure.gate.minBalls} and {d.data!.meta.pressure.gate.minMatches} matches)</span>}</li>); })}
                  <li className="text-slate-500">{d.data.meta.pressure.note}</li>
                </ul>
              )}
            </section>

            <section>
              <h4 className="font-black uppercase tracking-wider">Model valuation</h4>
              {d.data.valuation ? <p className="mt-1">{lakhLabel(Math.round(d.data.valuation.marketLakh))} (range {lakhLabel(Math.round(d.data.valuation.lowLakh))}–{lakhLabel(Math.round(d.data.valuation.highLakh))}). <span className="text-slate-400">{d.data.valuation.label}. {d.data.valuation.modelVersion}</span></p> : <p className="mt-1 text-slate-400">No IPL model valuation for this player.</p>}
            </section>

            <section>
              <h4 className="font-black uppercase tracking-wider">Identity</h4>
              <p className="mt-1">{p.identity.status === "matched" ? <>Linked to Cricsheet <b>{p.identity.registerName}</b> ({p.identity.method}).</> : <>Status: {p.identity.status}.</>} <span className="text-slate-400">{p.identity.note}</span></p>
              <ul className="mt-1 space-y-0.5 text-slate-400">{p.identity.evidence.map((e, i) => <li key={i}>{e.supports === true ? "✓" : e.supports === false ? "✗" : "·"} {e.detail}</li>)}</ul>
            </section>

            <footer className="border-t border-white/10 pt-3 text-slate-400">
              <a className="inline-flex items-center gap-1 underline" href={d.data.meta.source.pdfUrl} target="_blank" rel="noreferrer">{d.data.meta.source.title} (page {p.page}) <ExternalLink size={11} /></a>
              <p>Registry {d.data.meta.version} · form cutoff {d.data.meta.cutoff} · warehouse ingest {d.data.meta.warehouse.lastIngest.slice(0, 10)}</p>
            </footer>
          </div>
        )}
      </aside>
    </div>,
    document.body,
  );
}
