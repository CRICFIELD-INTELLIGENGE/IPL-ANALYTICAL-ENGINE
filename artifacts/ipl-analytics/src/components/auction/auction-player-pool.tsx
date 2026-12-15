// IPL 2027 auction player pool: all 282 official players with the jobs they actually do, last-10 form,
// base vs expected price and fit to each franchise's real 2027 retained squad, plus a full dossier.
// Everything comes from /api/auction-2027/registry (built from the warehouse + intelligence snapshot).
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, ChevronLeft, ChevronRight, Gauge, Search, Shield, SlidersHorizontal, Target, TrendingUp, Users } from "lucide-react";
import { Card, ErrorBanner, Loading, SectionTitle, Tile } from "@/components/decision/module-shell";
import { PlayerAvatar } from "@/components/player-avatar";
import { useFranchiseRanks, type FranchiseRank } from "@/lib/franchise-rank";
import { useTargetLedger } from "@/lib/target-ledger";
import { RoleChips, ShowcaseCard } from "./player-showcase";
import { COVERAGE_LABEL, JOBS, fetchDossier, fetchRegistry, lakhLabel, type Dossier, type Job, type RegistryFilters, type RegistryRow } from "@/lib/auction-2027-registry";

const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"] as const;
const SORTS = [["showcase", "Balanced (owner showcase)"], ["showcaseForm", "Current form"], ["youngTalent", "Young talent"], ["stalwarts", "Stalwarts"], ["value", "Highest expected price"], ["fit", "Biggest help to a team"], ["runs", "Most runs, last 10"], ["wickets", "Most wickets, last 10"], ["age", "Youngest"], ["reserve", "Highest base price"], ["list", "Official list order"]] as const;
const PRICES = [[0, "Any price"], [50, "Up to ₹50 L"], [100, "Up to ₹1 Cr"], [200, "Up to ₹2 Cr"], [500, "Up to ₹5 Cr"], [1000, "Up to ₹10 Cr"]] as const;
const BAT_POS = [["", "Any batting position"], ["Opener", "Opener"], ["No. 3 / top order", "No. 3 / top order"], ["Middle order (4–5)", "Middle order (4–5)"], ["Finisher (6–7)", "Finisher (6–7)"]] as const;
const PACE_PHASES = [["", "Any phase"], ["Pace · powerplay", "Powerplay"], ["Pace · middle overs", "Middle overs"], ["Pace · death", "Death"]] as const;
const SPIN_STYLES = [["", "Any spin style"], ["Leg-spin / wrist spin", "Leg-spin / wrist"], ["Off-spin", "Off-spin"], ["Left-arm spin", "Left-arm spin"]] as const;
const ROLES = [["", "All types"], ["BAT", "Batters"], ["WK", "Wicketkeepers"], ["AR", "All-rounders"], ["BOWL", "Bowlers"]] as const;
const CAPPED_OPTS = [["", "Capped & Uncapped"], ["Capped", "Capped"], ["Uncapped", "Uncapped"], ["Associate", "Associate"]] as const;
const sel = "rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 px-2 py-1.5 text-xs text-slate-800 dark:text-white";
const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}%`);

export function AuctionPlayerPool({ initialLot, initialTeam, onLot }: { initialLot: number | null; initialTeam?: string; onLot: (lot: number | null) => void }) {
  const [f, setF] = useState<RegistryFilters>({ sort: "showcase", fitTeam: TEAMS.includes(initialTeam as never) ? initialTeam : undefined, page: 1, pageSize: 20 });
  const [q, setQ] = useState("");
  const [lot, setLot] = useState<number | null>(initialLot);
  const [wkTick, setWkTick] = useState(false);
  const dossierRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setTimeout(() => setF((x) => ({ ...x, q: q.trim() || undefined, page: 1 })), 250); return () => clearTimeout(t); }, [q]);
  const apiFilters: RegistryFilters = (() => {
    // When a tactical subfilter (e.g. Opener, Pace · powerplay, WK capable) is chosen under Batters/Bowlers,
    // search across all 282 eligible players (including WKs and ARs) rather than locking to registered BAT/BOWL only.
    if (f.role === "BAT" && wkTick) {
      return { ...f, role: undefined, roles: f.roles || "Wicketkeeper-batter" };
    }
    if (f.role === "BAT" && f.roles) {
      return { ...f, role: undefined };
    }
    if (f.role === "BOWL" && (f.bowling || f.roles)) {
      return { ...f, role: undefined };
    }
    return f;
  })();
  const list = useQuery({ queryKey: ["auction27-pool", apiFilters], queryFn: () => fetchRegistry(apiFilters), placeholderData: (p) => p, staleTime: 300_000, retry: 1 });
  const set = (patch: Partial<RegistryFilters>) => setF((x) => ({ ...x, ...patch, page: patch.page ?? 1 }));
  const onTypeChange = (nextRole: string) => {
    setWkTick(false);
    set({
      role: (nextRole || undefined) as RegistryFilters["role"],
      roles: undefined,
      bowling: undefined,
      batHand: undefined,
      bowlArm: undefined,
      job: undefined,
    });
  };
  const open = (n: number) => { setLot(n); onLot(n); setTimeout(() => dossierRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };
  const d = list.data;
  const ranks = useFranchiseRanks();
  const ledgerQ = useTargetLedger();
  const rankOf = (id: number) => TEAMS.map((t) => [t, ranks?.get(t)?.get(id)] as const).filter((x): x is readonly [typeof TEAMS[number], FranchiseRank] => !!x[1]);
  const hasActiveFilter = Boolean(f.role || f.overseas != null || f.capped || f.maxExpected || f.roles || f.bowling || f.batHand || f.bowlArm || wkTick || q.trim());

  return (
    <div className="space-y-5">
      <Card>
        <SectionTitle icon={<Users className="w-4 h-4 text-cyan-400" />} title="Official 2027 auction list" sub={d ? `${d.meta.count} players · BCCI list of 3 Dec 2026` : "BCCI list of 3 Dec 2026"} />
        <div className="flex flex-wrap items-center gap-1.5 mt-3">
          <label className="relative flex items-center"><Search className="w-3.5 h-3.5 absolute left-2 text-slate-400" /><input aria-label="Search players" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search players…" className={`${sel} pl-7 w-40`} /></label>
          <select aria-label="Player type" className={sel} value={f.role ?? ""} onChange={(e) => onTypeChange(e.target.value)}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select aria-label="Nationality" className={sel} value={f.overseas == null ? "" : String(f.overseas)} onChange={(e) => set({ overseas: e.target.value === "" ? undefined : e.target.value === "true" })}><option value="">India & OS</option><option value="false">India</option><option value="true">Overseas</option></select>
          <select aria-label="Capped status" className={sel} value={f.capped ?? ""} onChange={(e) => set({ capped: e.target.value || undefined })}>{CAPPED_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select aria-label="Expected price" className={sel} value={f.maxExpected ?? 0} onChange={(e) => set({ maxExpected: Number(e.target.value) || undefined })}>{PRICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select aria-label="Fit for team" className={sel} value={f.fitTeam ?? ""} onChange={(e) => set({ fitTeam: e.target.value || undefined, sort: !e.target.value && f.sort === "fit" ? "showcase" : f.sort })}><option value="">Any team</option>{TEAMS.map((t) => <option key={t} value={t}>Fit for {t}</option>)}</select>
          <select aria-label="Sort" className={sel} value={f.sort} onChange={(e) => set({ sort: e.target.value as RegistryFilters["sort"] })}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          {hasActiveFilter && (
            <button type="button" className="text-[11px] text-amber-600 dark:text-amber-300 hover:underline px-1.5" onClick={() => { setQ(""); setWkTick(false); set({ role: undefined, overseas: undefined, capped: undefined, maxExpected: undefined, roles: undefined, bowling: undefined, batHand: undefined, bowlArm: undefined, job: undefined }); }}>
              Reset
            </button>
          )}
        </div>

        {(f.role === "BAT" || f.role === "WK") && (
          <div className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center gap-2">
            <select aria-label="Batting position" className={sel} value={f.roles ?? ""} onChange={(e) => set({ roles: e.target.value || undefined })}>{BAT_POS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <select aria-label="Batting hand" className={sel} value={f.batHand ?? ""} onChange={(e) => set({ batHand: (e.target.value || undefined) as "LHB" | "RHB" | undefined })}><option value="">LHB & RHB</option><option value="LHB">Left-handed (LHB)</option><option value="RHB">Right-handed (RHB)</option></select>
            {f.role === "BAT" && (
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none px-1.5">
                <input type="checkbox" checked={wkTick} onChange={(e) => setWkTick(e.target.checked)} className="rounded border-slate-300 accent-amber-400" />
                WK capable
              </label>
            )}
          </div>
        )}

        {f.role === "BOWL" && (
          <div className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center gap-2">
            <select aria-label="Bowling discipline" className={sel} value={f.bowling ?? ""} onChange={(e) => set({ bowling: (e.target.value || undefined) as "pace" | "spin" | undefined, roles: undefined, bowlArm: undefined })}><option value="">Pace or spin</option><option value="pace">Pace</option><option value="spin">Spin</option></select>
            {f.bowling === "pace" && (
              <>
                <select aria-label="Pace phase" className={sel} value={f.roles ?? ""} onChange={(e) => set({ roles: e.target.value || undefined })}>{PACE_PHASES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                <select aria-label="Bowling arm" className={sel} value={f.bowlArm ?? ""} onChange={(e) => set({ bowlArm: (e.target.value || undefined) as "left" | "right" | undefined })}><option value="">Left & Right arm</option><option value="left">Left-arm</option><option value="right">Right-arm</option></select>
              </>
            )}
            {f.bowling === "spin" && (
              <select aria-label="Spin style" className={sel} value={f.roles ?? ""} onChange={(e) => set({ roles: e.target.value || undefined })}>{SPIN_STYLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            )}
          </div>
        )}

        {f.role === "AR" && (
          <div className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center gap-2">
            <select aria-label="All-rounder type" className={sel} value={f.bowling ?? ""} onChange={(e) => set({ bowling: (e.target.value || undefined) as "pace" | "spin" | undefined, roles: undefined, bowlArm: undefined })}><option value="">Pace or spin AR</option><option value="pace">Pace all-rounder</option><option value="spin">Spin all-rounder</option></select>
            <select aria-label="Batting position" className={sel} value={f.roles ?? ""} onChange={(e) => set({ roles: e.target.value || undefined })}>{BAT_POS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <select aria-label="Batting hand" className={sel} value={f.batHand ?? ""} onChange={(e) => set({ batHand: (e.target.value || undefined) as "LHB" | "RHB" | undefined })}><option value="">LHB & RHB</option><option value="LHB">Left-handed (LHB)</option><option value="RHB">Right-handed (RHB)</option></select>
            {f.bowling === "pace" && (
              <select aria-label="Bowling arm" className={sel} value={f.bowlArm ?? ""} onChange={(e) => set({ bowlArm: (e.target.value || undefined) as "left" | "right" | undefined })}><option value="">Left & Right arm</option><option value="left">Left-arm</option><option value="right">Right-arm</option></select>
            )}
          </div>
        )}
        {f.fitTeam && d?.meta.teams2027?.[f.fitTeam] && <TeamNeeds team={f.fitTeam} t={d.meta.teams2027[f.fitTeam]} />}
        {list.isError && <div className="mt-3"><ErrorBanner error={list.error} /></div>}
        {list.isLoading && <Loading label="Loading the official list…" />}
        {d && (
          <div className={`mt-3 transition-opacity ${list.isFetching ? "opacity-60" : ""}`}>
            <p className="text-[11px] text-slate-500 dark:text-muted-foreground mb-2">{d.total} players match.{String(f.sort).match(/^(showcase|showcaseForm|youngTalent|stalwarts)$/) ? " Ordered by the owner's role showcase (role-specific when roles are chosen); unassessed players sit last on the scouting watchlist, in list order." : ""} Expected price, chance sold and team fit are CricField model estimates. Click a player for the full page.</p>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-200 dark:border-white/10 text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground text-left">{["Player", "Main jobs", "Last 10 matches", "Base → expected", "Sold", f.fitTeam ? `${f.fitTeam} rank (of 282)` : "Best team ranks (of 282)"].map((h) => <th key={h} className="py-2 px-2 font-semibold whitespace-nowrap">{h}</th>)}</tr></thead>
                <tbody>{d.rows.map((r) => (
                  <tr key={r.listSrNo} onClick={() => open(r.listSrNo)} className={`border-b border-slate-100 dark:border-white/[0.05] align-top cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03] ${lot === r.listSrNo ? "bg-cyan-500/10" : ""}`}>
                    <td className="py-2 px-2"><button className="font-semibold hover:underline text-left text-slate-900 dark:text-white" onClick={(e) => { e.stopPropagation(); open(r.listSrNo); }}>{r.name}</button>{r.overseas && <span className="ml-1.5 text-[9px] uppercase font-bold text-amber-600 dark:text-amber-300">Overseas</span>}{r.showcase?.unassessed && <span className="ml-1.5 text-[9px] uppercase font-bold text-violet-600 dark:text-violet-300" title="Too little evidence for a showcase score">Watchlist</span>}<div className="text-[11px] text-slate-500 dark:text-muted-foreground">#{r.listSrNo} · {r.setCode} · {styleOf(r)}{r.age != null && ` · ${r.age} yrs`}</div></td>
                    <td className="py-2 px-2 text-xs">
                      <Jobs jobs={r.jobs} coverage={r.coverage} />
                      {r.showcase && <div className="mt-1"><RoleChips roles={Object.fromEntries(r.showcase.roles.map((x) => [x.role, x.status]))} /></div>}
                      {r.v10?.memberships && r.v10.memberships.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {r.v10.memberships.slice(0, 3).map((m) => (
                            <span
                              key={m.boardKey}
                              title={m.isUserAdded ? "Alternative Role · CricField Tactical Ranking" : "Primary Role · CricField Tactical Ranking"}
                              className={`rounded px-1.5 py-px text-[10px] font-semibold border ${m.isUserAdded ? "border-dashed border-amber-400/60 text-amber-600 dark:text-amber-300" : "border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300"}`}
                            >
                              #{m.rank} {m.role} ({m.nationality})
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2"><FormStrip r={r} /></td>
                    <td className="py-2 px-2 text-xs whitespace-nowrap"><span className="text-slate-500 dark:text-muted-foreground">{lakhLabel(r.reservePriceLakh)}</span>{r.expectedLakh != null && <> → <b className="text-slate-900 dark:text-white">{lakhLabel(Math.round(r.expectedLakh))}</b></>}</td>
                    <td className="py-2 px-2 text-xs whitespace-nowrap">{pct(r.soldLikelihood)}</td>
                    <td className="py-2 px-2 text-xs"><RankCell rs={rankOf(r.listSrNo)} team={f.fitTeam} /></td>
                  </tr>))}</tbody>
              </table>
            </div>
            <div className="md:hidden space-y-2">{d.rows.map((r) => (
              <button key={r.listSrNo} onClick={() => open(r.listSrNo)} className={`w-full text-left rounded-xl border p-3 ${lot === r.listSrNo ? "border-cyan-400/60 bg-cyan-500/10" : "border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02]"}`}>
                <div className="flex justify-between gap-2"><span className="font-semibold text-slate-900 dark:text-white">{r.name}{r.overseas && <span className="ml-1.5 text-[9px] uppercase font-bold text-amber-600 dark:text-amber-300">Overseas</span>}</span><span className="text-xs whitespace-nowrap text-slate-500 dark:text-muted-foreground">{lakhLabel(r.reservePriceLakh)}{r.expectedLakh != null && <> → <b className="text-slate-900 dark:text-white">{lakhLabel(Math.round(r.expectedLakh))}</b></>}</span></div>
                <div className="text-[11px] text-slate-500 dark:text-muted-foreground">#{r.listSrNo} · {styleOf(r)}{r.age != null && ` · ${r.age} yrs`}</div>
                <div className="text-xs mt-1.5"><Jobs jobs={r.jobs} coverage={r.coverage} />{r.showcase && <div className="mt-1"><RoleChips roles={Object.fromEntries(r.showcase.roles.map((x) => [x.role, x.status]))} /></div>}</div>
                <div className="mt-1.5"><FormStrip r={r} /></div>
                <div className="text-xs mt-1.5 flex flex-wrap gap-x-3"><span>Sold: {pct(r.soldLikelihood)}</span><RankCell rs={rankOf(r.listSrNo)} team={f.fitTeam} /></div>
              </button>))}</div>
            {!d.rows.length && <p className="text-sm text-slate-500 dark:text-muted-foreground py-6 text-center">No players match these filters.</p>}
            <div className="flex items-center justify-between mt-3 text-xs">
              <button disabled={d.page <= 1} onClick={() => set({ page: d.page - 1 })} className="inline-flex items-center gap-1 disabled:opacity-30"><ChevronLeft className="w-3.5 h-3.5" /> Previous</button>
              <span className="text-slate-500 dark:text-muted-foreground">Page {d.page} of {d.pages}</span>
              <button disabled={d.page >= d.pages} onClick={() => set({ page: d.page + 1 })} className="inline-flex items-center gap-1 disabled:opacity-30">Next <ChevronRight className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        )}
      </Card>
      <div ref={dossierRef} className="scroll-mt-20 space-y-4">{lot != null && <><TeamRankGrid name={ledgerQ.data?.players.find((p) => p.srNo === lot)?.name} rs={rankOf(lot)} team={f.fitTeam} /><ShowcaseCard srNo={lot} /><PlayerDossier lot={lot} /></>}</div>
    </div>
  );
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase();
const styleOf = (r: RegistryRow) => [cap(r.specialism), r.bowlingStyle && cap(r.bowlingStyle)].filter(Boolean).join(" · ");

function Jobs({ jobs, coverage }: { jobs: RegistryRow["jobs"]; coverage: RegistryRow["coverage"] }) {
  if (!jobs) return <span className="text-slate-400 dark:text-muted-foreground">{COVERAGE_LABEL[coverage]}</span>;
  if (!jobs.main.length && !jobs.also.length) return <span className="text-slate-400 dark:text-muted-foreground">Too few matches to tell</span>;
  return <div><span className="font-medium text-slate-800 dark:text-white">{jobs.main.join(", ") || "—"}</span>{jobs.also.length > 0 && <div className="text-[11px] text-slate-500 dark:text-muted-foreground">also {jobs.also.join(", ").toLowerCase()}</div>}</div>;
}

/** Last 10 appearances, newest first: runs and/or wickets, edged by the team result. */
function FormStrip({ r }: { r: RegistryRow }) {
  const s = r.last10Series;
  if (!s?.length) return <span className="text-xs text-slate-400 dark:text-muted-foreground">{COVERAGE_LABEL[r.coverage]}</span>;
  const tone = (o: string | null) => (o === "won" ? "border-emerald-500/70" : o === "lost" ? "border-rose-500/60" : "border-slate-300 dark:border-white/20");
  return (
    <div className="flex gap-0.5" aria-label={`Last ${s.length} matches, newest first`}>
      {s.map((m, i) => (
        <span key={i} title={`${m.runs != null ? `${m.runs} runs` : "did not bat"} · ${m.wickets != null ? `${m.wickets} wkts` : "did not bowl"} · ${m.outcome ?? ""}`} className={`w-7 h-8 rounded border ${tone(m.outcome)} bg-slate-50 dark:bg-white/[0.03] flex flex-col items-center justify-center leading-none text-[9px] tabular-nums`}>
          <span className="text-slate-800 dark:text-white">{m.runs ?? "·"}</span>
          {m.wickets != null && <span className="text-cyan-600 dark:text-cyan-300 mt-0.5">{m.wickets}w</span>}
        </span>
      ))}
    </div>
  );
}

type Ranked = readonly (readonly [string, FranchiseRank])[];
const TIER_NOTE: Record<string, string> = { list: "on their lists", showcase: "owner showcase, not a target", role: "role fit, not a target", watchlist: "unassessed · watchlist" };

/** His number in one team's 1–282 order, or his three best teams when none is picked. */
function RankCell({ rs, team }: { rs: Ranked; team?: string }) {
  if (!rs.length) return <span className="text-slate-400">…</span>;
  if (team) { const x = rs.find(([t]) => t === team)?.[1]; return x ? <span title={x.note}><b className="text-slate-800 dark:text-white">#{x.rank}</b> <span className="text-slate-500">· {TIER_NOTE[x.tier]}</span></span> : null; }
  return <span className="flex flex-wrap gap-x-2">{[...rs].sort((p, q) => p[1].rank - q[1].rank).slice(0, 3).map(([t, x]) => <span key={t} title={x.note} className="whitespace-nowrap"><b className="text-slate-800 dark:text-white">{t}</b> #{x.rank}</span>)}</span>;
}

/** All ten franchises: where he sits in each team's full 1–282 order, and why. */
function TeamRankGrid({ name, rs, team }: { name?: string; rs: Ranked; team?: string }) {
  if (!rs.length) return null;
  return (
    <Card>
      <SectionTitle icon={<Target className="w-4 h-4 text-amber-400" />} title={`Where ${name ?? "he"} sits on each franchise's table`} sub="Every team ranks every listed player: its own targets first (by priority), then everyone else by role fit or the owner's showcase, then the unassessed watchlist in list order" />
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {rs.map(([t, x]) => (
          <div key={t} className={`rounded-lg border px-2.5 py-2 text-xs ${t === team ? "border-amber-400/60 bg-amber-400/5" : "border-slate-200 dark:border-white/10"}`}>
            <div className="font-bold text-slate-900 dark:text-white">{t}</div>
            <div className="mt-1"><span className="text-base font-bold tabular-nums text-slate-900 dark:text-white">#{x.rank}</span> <span className="text-slate-500">of {x.of}</span></div>
            <div className="text-[10px] leading-snug text-slate-500">{x.note}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function FitCell({ r, team }: { r: RegistryRow; team?: string }) {
  // Demand first, from the same auction plans as Auction Strategy; the old IPL-only best-XI figure only when there is none.
  const tg = (r.targets ?? []).filter((x) => !team || x.team === team);
  if (tg.length) return <span className="flex flex-col gap-0.5">{tg.map((x) => <span key={x.team + x.role} className="whitespace-nowrap"><b className="text-slate-800 dark:text-white">{x.team}</b> <span className="text-emerald-600 dark:text-emerald-300">Plan {x.plan}</span> <span className="text-slate-500 dark:text-muted-foreground">· {x.priority} {x.role}</span></span>)}</span>;
  if (!r.fitTop) return <span className="text-slate-400 dark:text-muted-foreground">Not rated</span>;
  if (team) { const t = r.fitTop.find((x) => x.team === team); return t ? <span className="text-emerald-600 dark:text-emerald-300 font-semibold">+{t.runsPerMatch.toFixed(2)} runs/match</span> : <span className="text-slate-400 dark:text-muted-foreground">Open the player page</span>; }
  if (!r.fitTop.length) return <span className="text-slate-400 dark:text-muted-foreground" title="Squad optimiser on IPL record only (2026 snapshot)">No franchise plan names him</span>;
  return <span className="flex flex-wrap gap-x-2">{r.fitTop.map((t) => <span key={t.team} className="whitespace-nowrap"><b className="text-slate-800 dark:text-white">{t.team}</b> <span className="text-emerald-600 dark:text-emerald-300">+{t.runsPerMatch.toFixed(2)}</span></span>)}</span>;
}

function TeamNeeds({ team, t }: { team: string; t: { retained: number; unrated: number; slots: number; overseasSlots: number; strength: number; gaps: string[] } }) {
  return (
    <div className="mt-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-3 py-2 text-xs text-slate-600 dark:text-muted-foreground">
      <b className="text-slate-900 dark:text-white">{team} after retentions:</b> {t.retained} kept · {t.slots} places open ({t.overseasSlots} overseas) · best XII {t.strength.toFixed(1)} runs above replacement per match{t.unrated > 0 && ` · ${t.unrated} retained player${t.unrated > 1 ? "s" : ""} without a rating`}.
      {t.gaps.length > 0 ? <> Gaps: {t.gaps.join("; ")}.</> : " No structural gap in the best XII; signings are upgrades."}
    </div>
  );
}

export function PlayerDossier({ lot }: { lot: number }) {
  const q = useQuery({ queryKey: ["auction27-dossier", lot], queryFn: () => fetchDossier(lot), staleTime: 300_000, retry: 1 });
  if (q.isError) return <ErrorBanner error={q.error} />;
  if (!q.data) return <Loading label="Loading player…" />;
  return <DossierBody d={q.data} />;
}

function DossierBody({ d }: { d: Dossier }) {
  const p = d.player, mk = d.market, ed = mk.editorial, role = p.role, fit = p.fit, form = p.form;
  const league = d.meta.roleDna?.league;
  const best = fit?.teams.find((t) => t.runsPerMatch > 0);
  const maxFit = Math.max(0.01, ...(fit?.teams.map((t) => t.runsPerMatch) ?? [0]));
  const w = form?.windows;
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-gradient-to-br from-cyan-600/10 to-blue-600/5 p-4">
        <div className="flex gap-4 items-start">
          <div className="w-20 h-20 shrink-0 rounded-xl overflow-hidden bg-slate-200 dark:bg-white/5"><PlayerAvatar pool="auction-2027" name={p.displayName} auctionLot={p.listSrNo} className="w-full h-full" imgClassName="w-full h-full object-cover object-top" disableHover /></div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-700 dark:text-cyan-300">On the auction list · #{p.listSrNo} · Set {p.setCode} · Base {lakhLabel(p.reservePriceLakh)}{p.team2026 && ` · 2026 team ${p.team2026}`}</div>
            <h2 className="font-display font-black text-2xl text-slate-900 dark:text-white">{p.displayName}</h2>
            <p className="text-sm text-slate-600 dark:text-muted-foreground">{[cap(p.specialism), p.bowlingStyle && cap(p.bowlingStyle), p.battingHand && `${p.battingHand} bat`].filter(Boolean).join(" · ")}{role?.jobs.main.length ? ` · mainly ${role.jobs.main.join(" and ").toLowerCase()}` : ""}{p.age != null && ` · ${p.age} years old`} · {p.country}{p.country !== "India" && " (overseas)"} · {p.cappedStatus}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 mt-4">
          <Tile label="Base price" value={lakhLabel(p.reservePriceLakh)} sub="Official reserve" />
          <Tile label="Expected price" value={mk.source === "forecast" ? lakhLabel(mk.p50) : "—"} sub={mk.source === "forecast" ? `80% range ${lakhLabel(mk.p10)}–${lakhLabel(mk.p90)}` : "Rarely sold in the simulation"} />
          <Tile label="Chance sold" value={pct(mk.sold)} sub="Auction Nexus simulation (not validated)" />
          {ed && <Tile label="Editorial estimate" value={ed.expectedLowLakh != null && ed.expectedHighLakh != null ? `${lakhLabel(ed.expectedLowLakh)}–${lakhLabel(ed.expectedHighLakh)}` : `up to ${lakhLabel(ed.upperLakh)}`} sub={ed.label} />}
          {d.targets?.length ? <Tile label="Wanted by" value={d.targets.slice(0, 3).map((x) => x.team).join(", ")} sub={`Plan ${d.targets[0].plan} · ${d.targets[0].priority} ${d.targets[0].role}`} />
            : <Tile label="Helps most" value={best ? best.team : "—"} sub={best ? `+${best.runsPerMatch.toFixed(2)} runs/match` : fit ? "No franchise plan names him" : "Not rated"} />}
          <Tile label="Recent form" value={form ? `${w!.last10.matches} matches` : "—"} sub={COVERAGE_LABEL[p.coverage.status]} />
        </div>
      </section>

      {form && form.log.length > 0 && (
        <Card>
          <SectionTitle icon={<Activity className="w-4 h-4 text-emerald-400" />} title="Last 10 T20 matches" sub="Newest first, any competition in the warehouse" />
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/[0.06]">
            {form.log.map((m) => (
              <li key={m.matchId} className="py-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-sm">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white">{[m.batting && `${m.batting.runs}${m.batting.out ? "" : "*"} off ${m.batting.balls}`, m.bowling && `${m.bowling.wickets}/${m.bowling.runs} in ${Math.floor(m.bowling.balls / 6)}${m.bowling.balls % 6 ? `.${m.bowling.balls % 6}` : ""} ov`].filter(Boolean).join(", ") || "Did not bat or bowl"}{m.catches + m.stumpings > 0 && <span className="text-xs font-normal text-slate-500 dark:text-muted-foreground"> · {m.catches ? `${m.catches} ct` : ""}{m.stumpings ? ` ${m.stumpings} st` : ""}</span>}</div>
                  <div className="text-[11px] text-slate-500 dark:text-muted-foreground truncate">{m.team} v {m.opponent} · {m.competition.toUpperCase()} · {m.date}{m.venue && ` · ${m.venue}`}</div>
                </div>
                <span className={`self-center text-[10px] font-bold uppercase ${m.outcome === "won" ? "text-emerald-600 dark:text-emerald-300" : m.outcome === "lost" ? "text-rose-600 dark:text-rose-300" : "text-slate-400"}`}>{m.outcome ?? ""}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        {role && (
          <Card>
            <SectionTitle icon={<Gauge className="w-4 h-4 text-violet-400" />} title="By phase" sub={`${role.window.from} to ${role.window.to} · league = all men's T20, same window`} />
            <table className="w-full text-xs mt-3">
              <thead><tr className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground text-left"><th className="py-1">Phase</th><th className="py-1 text-right">Batting SR (league)</th><th className="py-1 text-right">Economy (league)</th><th className="py-1 text-right">Wkts</th></tr></thead>
              <tbody>{role.phases.map((ph, i) => (
                <tr key={ph.phase} className="border-t border-slate-100 dark:border-white/[0.06]">
                  <td className="py-1.5">{ph.phase}</td>
                  <td className="py-1.5 text-right tabular-nums">{ph.batting ? <><b className={ph.batting.strikeRate >= ph.batting.leagueStrikeRate ? "text-emerald-600 dark:text-emerald-300" : "text-rose-600 dark:text-rose-300"}>{ph.batting.strikeRate}</b> <span className="text-slate-400">({league?.battingStrikeRate[i]}) · {ph.batting.balls}b</span></> : "—"}</td>
                  <td className="py-1.5 text-right tabular-nums">{ph.bowling ? <><b className={ph.bowling.economy <= ph.bowling.leagueEconomy ? "text-emerald-600 dark:text-emerald-300" : "text-rose-600 dark:text-rose-300"}>{ph.bowling.economy}</b> <span className="text-slate-400">({league?.bowlingEconomy[i]}) · {Math.round(ph.bowling.balls / 6)} ov</span></> : "—"}</td>
                  <td className="py-1.5 text-right tabular-nums">{ph.bowling ? ph.bowling.wickets : "—"}</td>
                </tr>))}</tbody>
            </table>
            {role.battingPositions.innings > 0 && <p className="text-[11px] text-slate-500 dark:text-muted-foreground mt-2">Batting position in {role.battingPositions.innings} innings: {[["1-3", role.battingPositions.top], ["4-5", role.battingPositions.middle], ["6-8", role.battingPositions.finisher], ["9-11", role.battingPositions.innings - role.battingPositions.top - role.battingPositions.middle - role.battingPositions.finisher]].filter(([, n]) => Number(n) > 0).map(([k, n]) => `${k} ×${n}`).join(", ")}. Green = better than the league in that phase.</p>}
          </Card>
        )}
        {fit ? (
          <Card>
            <SectionTitle icon={<Target className="w-4 h-4 text-emerald-400" />} title="What he adds to each team" sub="Runs per match added to the team's best XII, on its 2027 retained squad" />
            <ul className="mt-3 space-y-1.5">{fit.teams.map((t) => (
              <li key={t.team} className="grid grid-cols-[44px_minmax(0,1fr)_88px] items-center gap-2 text-xs">
                <b className="text-slate-800 dark:text-white">{t.team}</b>
                <div className="h-2 rounded bg-slate-100 dark:bg-white/5 overflow-hidden"><div className="h-full rounded bg-emerald-500/80" style={{ width: `${Math.max(0, (t.runsPerMatch / maxFit) * 100)}%` }} /></div>
                <span className="text-right tabular-nums" title={t.replaces.length ? `Replaces ${t.replaces.join(", ")}` : undefined}>{t.overseasBlocked ? <span className="text-amber-600 dark:text-amber-300">No overseas slot</span> : t.runsPerMatch > 0 ? `+${t.runsPerMatch.toFixed(2)}` : <span className="text-slate-400">not in best XII</span>}</span>
              </li>))}</ul>
            {best && best.replaces.length > 0 && <p className="text-[11px] text-slate-500 dark:text-muted-foreground mt-2">At {best.team} he would replace {best.replaces.join(", ")} in the best XII.</p>}
            <p className="text-[11px] text-slate-500 dark:text-muted-foreground mt-1">Player ratings come from IPL matches only, so recent T20I or overseas-league form above does not move them. {d.meta.fitModel?.note}</p>
          </Card>
        ) : (
          <Card><SectionTitle icon={<Target className="w-4 h-4 text-emerald-400" />} title="Team fit" sub="" /><p className="text-sm text-slate-500 dark:text-muted-foreground mt-2">Not rated: the fit model needs an IPL record, and {p.displayName} has none in the intelligence snapshot. Missing data is not scored as zero.</p></Card>
        )}
      </div>

      {w && (
        <Card>
          <SectionTitle icon={<TrendingUp className="w-4 h-4 text-cyan-400" />} title="Form windows" sub={`Matches on or before ${d.meta.cutoff}`} />
          <div className="overflow-x-auto mt-3"><table className="w-full text-xs">
            <thead><tr className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground text-left">{["Window", "M", "Runs", "SR", "Avg", "Wkts", "Econ"].map((h) => <th key={h} className="py-1 pr-3">{h}</th>)}</tr></thead>
            <tbody>{([["last5", "Last 5"], ["last10", "Last 10"], ["days90", "90 days"], ["season1", "12 months"], ["season3", "36 months"]] as const).map(([k, l]) => { const x = w[k]; return (
              <tr key={k} className="border-t border-slate-100 dark:border-white/[0.06] tabular-nums"><td className="py-1.5 pr-3">{l}</td><td className="pr-3">{x.matches}</td><td className="pr-3">{x.batting.innings ? x.batting.runs : "—"}</td><td className="pr-3">{x.batting.strikeRate ?? "—"}</td><td className="pr-3">{x.batting.average ?? "—"}</td><td className="pr-3">{x.bowling.innings ? x.bowling.wickets : "—"}</td><td className="pr-3">{x.bowling.economy ?? "—"}</td></tr>); })}</tbody>
          </table></div>
        </Card>
      )}

      <Card>
        <SectionTitle icon={<Shield className="w-4 h-4 text-amber-400" />} title="Pressure and coverage" sub="" />
        <div className="text-xs text-slate-600 dark:text-muted-foreground mt-2 space-y-1">
          {p.pressure.status === "computed" ? (["batting", "bowling"] as const).map((k) => { const x = p.pressure.status === "computed" ? p.pressure[k] : null; return x && <p key={k}><b className="text-slate-800 dark:text-white capitalize">{k} pressure:</b> {x.status === "qualified" ? `${x.adjustedPer100 > 0 ? "+" : ""}${x.adjustedPer100.toFixed(1)} per 100 pressure balls vs expected (${x.pressureBalls} balls, ${x.pressureMatches} matches)` : x.status === "insufficient_sample" ? `sample too small (${x.pressureBalls} pressure balls; needs ${d.meta.pressure.gate.minBalls})` : "no sample"}</p>; }) : <p>Pressure: {p.pressure.reason}</p>}
          <p><b className="text-slate-800 dark:text-white">Coverage:</b> {COVERAGE_LABEL[p.coverage.status]}{p.coverage.daysSinceLastMatch != null && ` · last match ${p.coverage.daysSinceLastMatch} days before the cutoff`}.</p>
          {p.coverage.gaps.map((g) => <p key={g}>· {g}</p>)}
          {p.identity.status !== "matched" && <p>· Identity: {p.identity.note}</p>}
          <p className="pt-1">Source: <a className="underline" href={d.meta.source.articleUrl} target="_blank" rel="noreferrer">{d.meta.source.title}</a> · {d.meta.warehouse.name} · registry {d.meta.version}</p>
        </div>
      </Card>
    </div>
  );
}
