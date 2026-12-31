/**
 * TEAM — one page per franchise; the existing team pages are its tabs, in their own existing designs.
 *   view=profile    Teams profile (pages/team.tsx)          view=squad       Squad HQ (pages/squad-hq.tsx)
 *   view=records    Records & analysis (this file)          view=dugout      Dugout (pages/dugout.tsx)
 *   view=opposition Opposition map (pages/ai-analyst-opposition-map.tsx)
 * Records data: GET /api/team-hub (completed-ball store; nothing computed in the browser except display).
 * URL: /team/RCB?view=records&tab=overover&from=2020&to=2026&opp=MI&venue=<key>&inn=1
 * The old /teams/:slug, /dugout/:team, /squad-hq/:team and /ai-analyst/opposition-map routes still work unchanged.
 */
import { Activity, BarChart3, CalendarDays, Crosshair, Dices, Layers, MapPin, Medal, Shield, Sparkles, Swords, Target, ThumbsDown, ThumbsUp, Trophy, Users } from "lucide-react";
import { PlayerAvatar } from "@/components/player-avatar";
import { playerSlug } from "@/lib/aggregates";
import { Link, Redirect, useLocation, useRoute, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Layout } from "@/components/layout";
import { lazy, Suspense, type ReactNode } from "react";
import { TeamLogo } from "@/components/team-logo";
import { TeamImpact } from "@/components/team-impact";
import "./team-hub.css";
import { apiGet } from "@/lib/discovery-api";
import { TEAM_REGISTRY, useTeamTheme, type TeamCode } from "@/lib/team-context";
import { useEffect, useRef, useState } from "react";
import { card, eyebrow, f, pc, date, resColor, Stat, Heading, TabBar, Table, Player, Venue, Team, entityLink, Vs, BarRow, RankRow, Duel, MatchTile, GOOD, BAD, vsLeague, type N } from "@/components/hub/hub-ui";

interface Rec { played: number; won: number; lost: number }
interface OverRow { over: number; balls: number; runsPerOver: N; leagueRunsPerOver: N; diff: N; ballsPerWicket: N; leagueBallsPerWicket: N; boundaryPct: N; leagueBoundaryPct: N; dotPct: N; leagueDotPct: N; top: { player: string; balls: number; rate: N; wkts: number }[] }
interface Phase { label: string; overs: string; runsPerOver: N; leagueRunsPerOver: N; ballsPerWicket: N; leagueBallsPerWicket: N }
interface Bucket { label: string; played: number; won: number; winPct: N; leagueWinPct: N }
interface Hub {
  team: { short: string; name: string };
  options: { seasons: number[]; opponents: { short: string; name: string }[]; venues: { key: string; name: string }[] };
  sample: number;
  overview: { played: number; won: number; lost: number; noResult: number; winPct: N; chasing: Rec; battingFirst: Rec; avgFirstInnings: N; highestTotal: N; tossWonPct: N; bySeason: (Rec & { season: string; noResult: number; winPct: N })[] };
  players: { batters: { id: number; player: string; matches: number; runs: number; avg: N; strikeRate: N }[]; bowlers: { id: number; player: string; matches: number; wickets: number; overs: number; economy: N; average: N }[]; mostUsed: { id: number; player: string; matches: number; runs: number; wickets: number }[] };
  analysis: { battingPhases: Phase[]; bowlingPhases: Phase[]; chasingByTarget: Bucket[]; defendingByTotal: Bucket[]; toss: (Rec & { label: string; winPct: N })[] };
  overByOver: { batting: OverRow[]; bowling: OverRow[] };
  results: {
    closeGames: Rec & { rows: { id: string; date: string; opp: string; res: string; margin: string | null }[] };
    bigWins: number; heavyDefeats: number;
    bestWinningRun: { len: number; from: string; to: string }; longestLosingRun: { len: number; from: string; to: string }; currentRun: { kind: string; len: number };
    form: string[];
    knockouts: { id: string; date: string; season: string; stage: string; opp: string; res: string }[];
    headToHead: (Rec & { opp: string; noResult: number })[];
    grounds: (Rec & { name: string; winPct: N; battingFirstWinPct: N; chasingWinPct: N; groundChasingWinPct: N; groundMatches: N; avgFirstInnings: N; batFirstInnings: N; par: N; parSeason: N })[];
    recent: { id: string; date: string; season: string; opp: string; venue: string; own: string; theirs: string; res: string; margin: string | null }[];
  };
  notes: string[];
}

const TABS = [["overview", "Overview"], ["players", "Players"], ["analysis", "Analysis"], ["overover", "Over by Over"], ["impact", "Impact"], ["results", "Results"], ["opposition", "Opposition"]] as const;
const STAGE: Record<string, [string, string]> = {
  overview: ["The season so far", "Results, toss and chasing form at a glance"],
  players: ["The squad that delivered", "Top runs, top wickets and who plays most"],
  analysis: ["Reading the game", "How this side wins, phase by phase"],
  overover: ["Twenty overs, one at a time", "Where runs are gained and given away"],
  impact: ["What every ball was worth", "Rated against an average side"],
  results: ["Every match on the record", "Wins, losses and margins"],
  opposition: ["Know the opponent", "Head to head and the war room"],
};
/** The stage behind each section: team-coloured glow, a faint cricket-field motif and the section name as a giant outline. */
function TabStage({ tab, children }: { tab: string; children: ReactNode }) {
  const i = TABS.findIndex(([k]) => k === tab);
  const [title, sub] = STAGE[tab] ?? ["", ""];
  return (
    <div className="team-stage relative isolate mt-3 sm:mt-6 overflow-hidden rounded-2xl sm:rounded-3xl border border-white/10 px-3 py-4 sm:px-7 sm:py-8"
      style={{ background: "radial-gradient(120% 80% at 0% 0%, color-mix(in oklab, var(--team-accent) 22%, transparent), transparent 60%), radial-gradient(90% 70% at 100% 100%, color-mix(in oklab, var(--team-accent) 14%, transparent), transparent 65%), linear-gradient(180deg, #0a1222, #060b16)" }}>
      <svg aria-hidden="true" viewBox="0 0 200 200" fill="none" stroke="var(--team-accent)" strokeWidth="0.8" className="pointer-events-none absolute -right-28 -top-28 -z-10 h-[420px] w-[420px] opacity-[0.12] sm:h-[520px] sm:w-[520px]">
        <circle cx="100" cy="100" r="96" /><circle cx="100" cy="100" r="72" strokeDasharray="3 4" /><circle cx="100" cy="100" r="46" />
        <rect x="92" y="62" width="16" height="76" rx="1" /><path d="M88 70h24M88 130h24" />
      </svg>
      <div aria-hidden="true" className="pointer-events-none absolute right-3 top-1 -z-10 max-w-full select-none whitespace-nowrap font-black uppercase leading-none tracking-tighter text-[clamp(56px,11vw,150px)]"
        style={{ color: "transparent", WebkitTextStroke: "1px color-mix(in oklab, var(--team-accent) 50%, transparent)", opacity: 0.3 }}>{TABS[i]?.[1]}</div>
      <header className="mb-4 flex items-end gap-3 sm:mb-6">
        <span className="h-11 w-1 rounded-full" style={{ background: "var(--team-accent)", boxShadow: "0 0 14px var(--team-accent)" }} />
        <div className="min-w-0">
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.22em]" style={{ color: "var(--team-accent)" }}>{String(i + 1).padStart(2, "0")} / {String(TABS.length).padStart(2, "0")}</div>
          <h2 className="text-xl font-black leading-tight tracking-tight text-white sm:text-3xl">{title}</h2>
          <p className="text-xs text-white/60 sm:text-sm">{sub}</p>
        </div>
      </header>
      {children}
    </div>
  );
}
function OverChart({ rows, side }: { rows: OverRow[]; side: "bat" | "bowl" }) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(14, ...rows.map((r) => Math.max(r.runsPerOver ?? 0, r.leagueRunsPerOver ?? 0))) * 1.05;
  const o = sel != null ? rows[sel] : null;
  return (
    <div>
      <div className="flex h-44 items-end gap-1" role="img" aria-label="Runs per over compared with the league">
        {rows.map((r, i) => (
          <button key={r.over} type="button" onClick={() => setSel(sel === i ? null : i)} onMouseEnter={() => setSel(i)} aria-label={`Over ${r.over}`}
            className="relative flex h-full flex-1 items-end focus:outline-none focus-visible:ring-1 focus-visible:ring-white">
            <span className={`w-full rounded-t ${sel === i ? "ring-1 ring-white" : ""}`} style={{ background: "var(--team-accent)", opacity: r.over <= 6 ? 0.8 : r.over <= 15 ? 0.5 : 1, height: `${((r.runsPerOver ?? 0) / max) * 100}%` }} />
            <span className="absolute left-0 right-0 border-t border-dashed border-white/70" style={{ bottom: `${((r.leagueRunsPerOver ?? 0) / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-1 text-center text-[10px] text-white/30">{rows.map((r) => <span key={r.over} className="flex-1">{r.over}</span>)}</div>
      <p className="mt-2 text-[11px] text-white/30">Bars: runs {side === "bat" ? "scored" : "conceded"} per over. Dashed line: league. Brighter bars = powerplay and death, softer = middle overs. Hover or tap a bar.</p>
      {o && <div className="mt-3 rounded-xl border border-white/10 p-3 text-sm text-white/80">Over {o.over}: <b className="text-white">{f(o.runsPerOver)}</b> an over v league {f(o.leagueRunsPerOver)} · wicket every {o.ballsPerWicket ?? "–"} balls (league {o.leagueBallsPerWicket ?? "–"}) · boundaries {pc(o.boundaryPct)} · dots {pc(o.dotPct)}</div>}
    </div>
  );
}

function overReasons(o: OverRow, side: "bat" | "bowl") {
  const out: ReactNode[] = [];
  if (o.boundaryPct != null && o.leagueBoundaryPct != null && Math.abs(o.boundaryPct - o.leagueBoundaryPct) >= 1) {
    const more = o.boundaryPct > o.leagueBoundaryPct;
    out.push(`${more ? "More" : "Fewer"} boundaries: ${pc(o.boundaryPct)} of balls (league ${pc(o.leagueBoundaryPct)})`);
  }
  if (o.ballsPerWicket != null && o.leagueBallsPerWicket != null && Math.abs(o.ballsPerWicket - o.leagueBallsPerWicket) >= 2)
    out.push(`${side === "bat" ? "Wickets lost" : "Wickets taken"}: one every ${o.ballsPerWicket} balls (league ${o.leagueBallsPerWicket})`);
  if (o.top.length) out.push(<span key="top">{side === "bat" ? "At the crease most" : "Bowled most"}: {o.top.map((t, k) => <span key={t.player}>{k ? ", " : ""}<Player name={t.player} /> ({side === "bat" ? "SR" : "econ"} {f(t.rate, side === "bat" ? 0 : 1)})</span>)}</span>);
  return out;
}
function BestWorst({ rows, side }: { rows: OverRow[]; side: "bat" | "bowl" }) {
  const ranked = rows.filter((r) => r.diff != null && r.balls >= 60).sort((a, b) => (side === "bat" ? b.diff! - a.diff! : a.diff! - b.diff!));
  const block = (title: string, list: OverRow[]) => (
    <div><div className={eyebrow}>{title}</div>
      {list.map((o) => <div key={o.over} className="mt-3"><div className="font-black text-white">Over {o.over}</div>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-300"><li>{side === "bat" ? "Score" : "Concede"} {f(o.runsPerOver)} an over v league {f(o.leagueRunsPerOver)}</li>{overReasons(o, side).map((r, k) => <li key={k}>{r}</li>)}</ul></div>)}
    </div>
  );
  return <div className="grid gap-6 md:grid-cols-2">{block(side === "bat" ? "Best overs with the bat" : "Best overs with the ball", ranked.slice(0, 3))}{block(side === "bat" ? "Toughest overs with the bat" : "Toughest overs with the ball", ranked.slice(-3).reverse())}</div>;
}

/** Own batting-first average against the ground's par. Fewer than 3 innings is shown grey: too few to read as a signal. */
function ParMark({ avg, par, n }: { avg: N; par: N; n: N }) {
  if (avg == null || par == null) return null;
  const d = Math.round((avg - par) * 10) / 10, few = (n ?? 0) < 3, near = Math.abs(d) < 5;
  const color = few || near ? "rgba(255,255,255,.4)" : d > 0 ? GOOD : BAD;
  return <span title={`${n} innings batting first here. Par is the ground's expected first-innings total.`} style={{ color, fontWeight: 800, marginLeft: 6 }}>{near ? "≈ par" : `${d > 0 ? "▲ +" : "▼ "}${d} vs par`}{few ? ` (${n} inn)` : ""}</span>;
}

const FILTER_KEYS = ["from", "to", "opp", "venue", "inn"] as const;
const API_KEY = { from: "from", to: "to", opp: "opponent", venue: "venue", inn: "innings" } as const;
/** The one query string every filtered tab shares. */
const nonSeasonQs = (search: URLSearchParams) => FILTER_KEYS.filter((k) => k !== "from" && k !== "to" && search.get(k)).map((k) => `${API_KEY[k]}=${encodeURIComponent(search.get(k)!)}`).join("&");
const filterQs = (search: URLSearchParams) => FILTER_KEYS.filter((k) => search.get(k)).map((k) => `${API_KEY[k]}=${encodeURIComponent(search.get(k)!)}`).join("&");
function useHub(code: string, search: URLSearchParams) {
  const qs = `team=${code}${filterQs(search) ? `&${filterQs(search)}` : ""}`;
  return useQuery({ queryKey: ["team-hub", qs], queryFn: () => apiGet<Hub>(`/api/team-hub?${qs}`), staleTime: 300_000, enabled: !!code, placeholderData: (p) => p });
}

const FILTER_SCOPE: Record<string, { keys: readonly string[]; note: string }> = {
  overview: { keys: FILTER_KEYS, note: "Headline numbers and season charts follow these filters." },
  performance: { keys: FILTER_KEYS, note: "Every Performance tab follows these filters." },
  tactics: { keys: ["from", "to"], note: "Tactics uses the season range only" },
  squad: { keys: [], note: "Squad shows the current squad. Filters apply on Overview, Performance and Tactics." },
  ai: { keys: [], note: "AI Lab tools run live. Filters apply on Overview, Performance and Tactics." },
  history: { keys: [], note: "History covers the full franchise record. Filters apply on Overview, Performance and Tactics." },
};

/** One filter bar for the whole team page: the choices live in the URL, so every tab and every share link agrees. */
function TeamFilters({ code, view }: { code: string; view: string }) {
  const search = new URLSearchParams(useSearch());
  const [, setLocation] = useLocation();
  const d = useHub(code, search).data;
  const scope = view === "performance" && search.get("tab") === "opposition"
    ? { keys: ["from", "to", "opp"] as readonly string[], note: "The war room follows opposition and season range (latest season if none is set)." }
    : view === "ai" && (search.get("ai") ?? "map") === "map"
    ? { keys: ["from", "to", "opp", "venue"] as readonly string[], note: "The opposition map follows opposition, ground and season (squads come from the last season in your range)." }
    : FILTER_SCOPE[view] ?? FILTER_SCOPE.overview;
  const filtered = FILTER_KEYS.some((k) => search.get(k));
  const [open, setOpen] = useState(false); // phones: the six filters fold into one bar
  const activeCount = FILTER_KEYS.filter((k) => search.get(k)).length;
  const go = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(search);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    // Tactics keeps its own season-range params: mirror the shared range into them.
    if (n.get("from") || n.get("to")) { n.set("sfrom", n.get("from") ?? "2008"); n.set("sto", n.get("to") ?? "2026"); } else { n.delete("sfrom"); n.delete("sto"); }
    setLocation(`/team/${code}?${n}`);
  };
  const sel = "h-9 w-full rounded-lg border border-white/5 bg-white/[0.02] px-2 text-[13px] font-bold text-white/80 [color-scheme:dark] focus:border-white/20 focus:outline-none disabled:opacity-30";
  const lab = "text-[9px] font-black uppercase tracking-widest text-white/30";
  const field = (k: (typeof FILTER_KEYS)[number], label: string, opts: ReactNode, cls = "") => (
    <label className={`${lab} ${cls} ${scope.keys.includes(k) ? "" : "opacity-50"}`}>{label}
      <select className={`${sel} mt-1`} disabled={!scope.keys.includes(k)} value={search.get(k) ?? ""} onChange={(e) => go({ [k]: e.target.value || null })}>{opts}</select>
    </label>
  );
  const years = d?.options.seasons.map((s) => <option key={s} value={s}>{s}</option>);
  return (
    <div>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="sm:hidden flex h-9 w-full items-center gap-2 rounded-2xl border border-white/5 bg-white/[0.02] px-3 text-left">
        <span className={lab}>Filters</span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-white/80">{activeCount ? `${activeCount} applied` : "All seasons · any team"}</span>
        <span aria-hidden className={`text-[10px] text-white/40 transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
      </button>
      <div className={`team-filters ${open ? "grid mt-2" : "hidden"} sm:grid grid-cols-2 gap-x-3 gap-y-2 rounded-2xl border border-white/5 bg-white/[0.02] px-3 py-2.5 sm:grid-cols-3 lg:grid-cols-6`} role="group" aria-label="Filters">
        <label className={`${lab} ${scope.keys.includes("from") ? "" : "opacity-50"}`}>Season
          <select className={`${sel} mt-1`} disabled={!scope.keys.includes("from")} value={search.get("from") && search.get("from") === search.get("to") ? search.get("from")! : ""} onChange={(e) => go({ from: e.target.value || null, to: e.target.value || null })}>
            <option value="">{(search.get("from") || search.get("to")) && search.get("from") !== search.get("to") ? "Custom range" : "All seasons"}</option>{years}
          </select>
        </label>
        {field("from", "Range from", <><option value="">Any</option>{years}</>)}
        {field("to", "Range to", <><option value="">Any</option>{years}</>)}
        {field("inn", "Innings", <><option value="">Both</option><option value="1">Batting first</option><option value="2">Chasing</option></>)}
        {field("opp", "Opposition", <><option value="">Any team</option>{d?.options.opponents.map((o) => <option key={o.short} value={o.short}>{o.name}</option>)}</>)}
        {field("venue", "Ground", <><option value="">Any ground</option>{d?.options.venues.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}</>, "")}
      </div>
      <p className="mt-2 text-[10px] font-medium text-white/35">
        {d ? `${d.sample} matches ${filtered ? "fit your filters" : "in the record"}` : "Loading…"} · {scope.note}
        {filtered && <button type="button" onClick={() => go({ from: null, to: null, opp: null, venue: null, inn: null })} className="ml-2 text-[var(--team-accent)] underline">Clear filters</button>}
      </p>
    </div>
  );
}

function RecordsPanel({ code }: { code: string }) {
  const search = new URLSearchParams(useSearch());
  const [, setLocation] = useLocation();
  const tab = TABS.some(([k]) => k === search.get("tab")) ? search.get("tab")! : "overview";
  const [side, setSide] = useState<"bat" | "bowl">("bat");
  const [obo, setObo] = useState<"chart" | "bw" | "all">("chart");
  const q = useHub(code, search);
  const go = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(search);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    setLocation(`/team/${code}?${n}`);
  };
  const d = q.data;
  const toYear = (k: string) => (search.get(k) ? Number(search.get(k)) : null);
  const range = { from: toYear("from"), to: toYear("to") };

  return (
    <>
      <div>
        <div role="tablist" aria-label="Team sections" className="mt-3 sm:mt-5 flex flex-nowrap sm:flex-wrap overflow-x-auto sm:overflow-visible [scrollbar-width:none] gap-1.5 sm:gap-2">
          {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => go({ tab: k })} className={`shrink-0 whitespace-nowrap rounded-full border px-3 sm:px-4 py-1.5 text-[13px] sm:text-sm font-bold transition-colors ${tab === k ? "border-[var(--team-accent)] text-white" : "border-white/10 text-white/50 hover:border-white/30 hover:text-white"}`} style={tab === k ? { background: "color-mix(in oklab, var(--team-accent) 22%, transparent)", boxShadow: "0 0 18px -6px var(--team-accent)" } : undefined}>{l}</button>)}
        </div>

        <TabStage tab={tab}>
          {q.isLoading && <p className="text-white/40">Loading…</p>}
          {q.isError && <div className={card}><p className="text-sm text-white/80">Couldn’t load this team. The stats service may be unavailable.</p><button type="button" onClick={() => q.refetch()} className="mt-2 text-sm text-[var(--team-accent)] underline">Try again</button></div>}
          {d && d.sample === 0 && <div className={card}><p className="text-white/80">No matches fit these filters. Widen the season range or clear the opposition or ground.</p></div>}
          {d && d.sample > 0 && tab === "overview" && <><Overview d={d} /><div className="mt-6"><TeamPage embeddedTeam={code as TeamCode} part="season" range={range} filters={nonSeasonQs(search) || undefined} /></div><p className="mt-3 text-[10px] font-bold text-white/30">Season charts, record extremes and run totals follow every filter; the figures above.</p></>}
          {d && d.sample > 0 && tab === "players" && <Players d={d} />}
          {d && d.sample > 0 && tab === "analysis" && <><Analysis d={d} /><div className="mt-6"><TeamPage embeddedTeam={code as TeamCode} part="dashboard" range={range} filters={nonSeasonQs(search) || undefined} scope={{ opp: search.get("opp"), venue: search.get("venue") }} /></div></>}
          {d && d.sample > 0 && tab === "overover" && (
            <div className="space-y-6">
              <div className="inline-flex rounded-full border border-white/10 p-0.5 text-xs font-bold">{(["bat", "bowl"] as const).map((s) => <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)} className={`rounded-full px-4 py-1 ${side === s ? "bg-white/15 text-white" : "text-white/40"}`}>{s === "bat" ? "Batting" : "Bowling"}</button>)}</div>
              <Chips<"chart" | "bw" | "all"> label="Over by over sections" value={obo} onChange={setObo} items={[["chart", "Chart"], ["bw", "Best & worst"], ["all", "Every over"]] as const} />
              <section className={`${card} ${obo === "chart" ? "" : "hidden lg:block"}`}><OverChart rows={side === "bat" ? d.overByOver.batting : d.overByOver.bowling} side={side} /></section>
              <section className={`${card} ${obo === "bw" ? "" : "hidden lg:block"}`}><BestWorst rows={side === "bat" ? d.overByOver.batting : d.overByOver.bowling} side={side} /></section>
              <section className={`${card} ${obo === "all" ? "" : "hidden lg:block"}`}><Heading icon={BarChart3} title="Every over v the league" sub="Runs an over and wicket rate, over by over" />
                <Table head={["Over", side === "bat" ? "Scored" : "Conceded", "League", "Diff"]} rows={(side === "bat" ? d.overByOver.batting : d.overByOver.bowling).map((o) => [o.over, f(o.runsPerOver), f(o.leagueRunsPerOver), o.diff == null ? "–" : `${o.diff > 0 ? "+" : ""}${o.diff.toFixed(2)}`])} /></section>
            </div>
          )}
          {d && d.sample > 0 && tab === "impact" && <TeamImpact code={code} qs={filterQs(search)} />}
          {d && d.sample > 0 && tab === "results" && <Results d={d} />}
          {tab === "opposition" && (() => {
            const until = range.to ?? 2026, since = Math.min(range.from ?? until, until);
            return <WarRoom team={code} opponent={search.get("opp")} setOpponent={(o) => go({ opp: o })} since={since} until={until} />;
          })()}
          {d && <p className="mt-6 text-[11px] text-white/30">{d.notes.join(" ")}</p>}
        </TabStage>
      </div>
    </>
  );
}

function Overview({ d }: { d: Hub }) {
  const o = d.overview;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-4 gap-1 sm:gap-4">
        <Stat icon={CalendarDays} label="Played" value={o.played} sub={`${o.noResult} no result`} />
        <Stat icon={Medal} label="Won" tone="good" value={o.won} sub={`${o.lost} lost`} pct={o.played ? (o.won / o.played) * 100 : null} />
        <Stat icon={Target} label="Win %" tone="accent" value={pc(o.winPct)} sub="of matches with a result" pct={o.winPct} />
        <Stat icon={Dices} label="Won the toss" value={pc(o.tossWonPct)} pct={o.tossWonPct} />
        <Stat icon={Crosshair} label="Chasing" value={pc(o.chasing.played ? (o.chasing.won / o.chasing.played) * 100 : null)} sub={`${o.chasing.won} won of ${o.chasing.played}`} pct={o.chasing.played ? (o.chasing.won / o.chasing.played) * 100 : null} />
        <Stat icon={Activity} label="Batting first" value={pc(o.battingFirst.played ? (o.battingFirst.won / o.battingFirst.played) * 100 : null)} sub={`${o.battingFirst.won} won of ${o.battingFirst.played}`} pct={o.battingFirst.played ? (o.battingFirst.won / o.battingFirst.played) * 100 : null} />
        <Stat icon={BarChart3} label="Avg score batting first" value={o.avgFirstInnings ?? "–"} />
        <Stat icon={Shield} label="Highest total" value={o.highestTotal ?? "–"} />
      </div>
    </div>
  );
}

type BoardRow = { id: number; name: string; value: string; unit: string; pct: number; chips: [string, string][] };
/** Top three as photo cards (giant rank behind the figure), the rest as compact rows with a small portrait. */
function PlayerBoard({ rows, wide = false }: { rows: BoardRow[]; wide?: boolean }) {
  const podium = wide ? [] : rows.slice(0, 3), rest = wide ? rows : rows.slice(3);
  return (
    <div className="space-y-3 sm:space-y-4">
      {podium.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-3">
          {podium.map((r, i) => (
            <Link key={r.id} href={`/players/${playerSlug(r.name)}`} className="group relative isolate flex min-h-[150px] overflow-hidden rounded-2xl border transition-transform hover:-translate-y-0.5 sm:min-h-[210px] sm:flex-col"
              style={{ borderColor: i === 0 ? "var(--team-accent)" : "color-mix(in oklab, var(--team-accent) 28%, rgba(255,255,255,0.08))", background: "linear-gradient(160deg, color-mix(in oklab, var(--team-accent) 24%, #0b1426), #070d1a 78%)", boxShadow: i === 0 ? "0 14px 34px -18px var(--team-accent)" : undefined }}>
              <span aria-hidden="true" className="pointer-events-none absolute -left-1 top-0 -z-10 select-none text-[120px] font-black leading-none sm:top-[132px] sm:text-[110px]" style={{ color: "transparent", WebkitTextStroke: "1.5px color-mix(in oklab, var(--team-accent) 55%, transparent)", opacity: 0.45 }}>{i + 1}</span>
              <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-end p-3 sm:p-4">
                <div className="truncate text-sm font-black text-white sm:text-base">{r.name}</div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5"><span className="text-3xl font-black tabular-nums leading-none text-white sm:text-3xl xl:text-4xl" style={{ color: i === 0 ? "var(--team-accent)" : undefined }}>{r.value}</span><span className="text-[10px] font-bold uppercase tracking-wider text-white/50">{r.unit}</span></div>
                <div className="mt-2 flex gap-3">{r.chips.map(([k, v]) => <div key={k}><div className="text-[9px] font-black uppercase tracking-widest text-white/35">{k}</div><div className="text-xs font-bold tabular-nums text-white/85">{v}</div></div>)}</div>
              </div>
              <div className="relative z-10 w-[42%] shrink-0 self-end sm:order-first sm:m-2 sm:h-[124px] sm:w-auto sm:self-stretch sm:overflow-hidden sm:rounded-xl sm:bg-black/25">
                <PlayerAvatar name={r.name} framing="chest" disableHover className="h-[150px] w-full sm:h-full" imgClassName="" />
              </div>
            </Link>
          ))}
        </div>
      )}
      <div className={wide ? "grid gap-2 lg:grid-cols-2" : "space-y-2"}>
        {rest.map((r, i) => (
          <Link key={r.id} href={`/players/${playerSlug(r.name)}`} className="group flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 transition-colors hover:border-white/20">
            <span className="w-5 text-center text-[11px] font-black text-white/30">{i + 1 + podium.length}</span>
            <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-white/10 bg-black/30"><PlayerAvatar name={r.name} framing="avatar" disableHover className="h-full w-full" imgClassName="h-full w-full object-cover" /></span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-bold text-white">{r.name}</div>
              <div className="mt-1 h-1 rounded-full bg-white/5"><div className="h-full rounded-full" style={{ width: `${Math.max(3, r.pct)}%`, background: "var(--team-accent)" }} /></div>
            </div>
            <div className="hidden gap-3 sm:flex">{r.chips.map(([k, v]) => <div key={k} className="text-right"><div className="text-[9px] font-black uppercase tracking-widest text-white/30">{k}</div><div className="text-[12px] font-bold tabular-nums text-white/80">{v}</div></div>)}</div>
            <div className="w-16 text-right"><div className="text-sm font-black tabular-nums text-white">{r.value}</div><div className="text-[9px] font-black uppercase tracking-widest text-white/30">{r.unit}</div></div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function Players({ d }: { d: Hub }) {
  const bat = d.players.batters, bowl = d.players.bowlers, used = d.players.mostUsed;
  const top = (n: number[]) => Math.max(1, ...n);
  const [w, setW] = useState<"runs" | "wkts" | "used">("runs");
  const show = (k: typeof w) => (w === k ? "" : "hidden lg:block");
  return (
    <div className="grid gap-3 sm:gap-6 lg:grid-cols-2">
      <div role="tablist" aria-label="Player lists" className="flex gap-1 lg:hidden">
        {([["runs", "Top runs"], ["wkts", "Top wickets"], ["used", "Most used"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={w === k} onClick={() => setW(k)}
            className={`flex-1 rounded-md border px-2 py-1 text-[11px] font-bold ${w === k ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15 text-white" : "border-[#2a4468] bg-[#081325]/60 text-[#8fa2bc]"}`}>{l}</button>
        ))}
      </div>
      <section className={`${card} ${show("runs")}`}><Heading icon={Trophy} title="Top run-scorers" sub="Most runs for the franchise in this selection" />
        <PlayerBoard rows={bat.map((p) => ({ id: p.id, name: p.player, value: p.runs.toLocaleString(), unit: "runs", pct: (p.runs / top(bat.map((x) => x.runs))) * 100, chips: [["Avg", f(p.avg)], ["SR", f(p.strikeRate)]] }))} /></section>
      <section className={`${card} ${show("wkts")}`}><Heading icon={Crosshair} title="Top wicket-takers" sub="Most wickets for the franchise in this selection" />
        <PlayerBoard rows={bowl.map((p) => ({ id: p.id, name: p.player, value: String(p.wickets), unit: "wkts", pct: (p.wickets / top(bowl.map((x) => x.wickets))) * 100, chips: [["Econ", f(p.economy)], ["Avg", f(p.average)]] }))} /></section>
      <section className={`${card} lg:col-span-2 ${show("used")}`}><Heading icon={Users} title="Most-used players" sub="Matches batted or bowled" />
        <PlayerBoard wide rows={used.map((p) => ({ id: p.id, name: p.player, value: String(p.matches), unit: "matches", pct: (p.matches / top(used.map((x) => x.matches))) * 100, chips: [["Runs", p.runs.toLocaleString()], ["Wkts", String(p.wickets)]] }))} /></section>
    </div>
  );
}

function Chips<T extends string | number>({ items, value, onChange, label }: { items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 lg:hidden">
      {items.map(([k, l]) => (
        <button key={String(k)} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)}
          className={`flex-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-bold ${value === k ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15 text-white" : "border-[#2a4468] bg-[#081325]/60 text-[#8fa2bc]"}`}>{l}</button>
      ))}
    </div>
  );
}

function Analysis({ d }: { d: Hub }) {
  const a = d.analysis;
  const [sw, setSw] = useState<"s" | "w">("s");
  const [ph, setPh] = useState(0);
  const [cd, setCd] = useState<"c" | "d">("c");
  const strengths: string[] = [], weaknesses: string[] = [];
  [...a.battingPhases.map((p) => ({ ...p, k: "batting" as const })), ...a.bowlingPhases.map((p) => ({ ...p, k: "bowling" as const }))].forEach((p) => {
    if (p.runsPerOver == null || p.leagueRunsPerOver == null) return;
    const diff = p.k === "batting" ? p.runsPerOver - p.leagueRunsPerOver : p.leagueRunsPerOver - p.runsPerOver;
    const line = `${p.label} ${p.k}: ${f(p.runsPerOver)} an over v league ${f(p.leagueRunsPerOver)}`;
    if (diff >= 0.3) strengths.push(line); else if (diff <= -0.3) weaknesses.push(line);
  });
  const chips = (rows: string[], none: string, c: string) => rows.length
    ? <div className="space-y-2">{rows.map((r) => <div key={r} className="rounded-xl border bg-white/[0.02] px-3 py-2 text-[13px] font-bold text-white/85" style={{ borderColor: `${c}40` }}>{r}</div>)}</div>
    : <p className="text-sm text-white/40">{none}</p>;
  const split = (rows: Hub["analysis"]["chasingByTarget"]) => rows.map((b) => <BarRow key={b.label} label={b.label} sub={`${b.won} of ${b.played}`} value={pc(b.winPct)} pct={b.winPct} lg={b.leagueWinPct} color={vsLeague(b.winPct, b.leagueWinPct)} />);
  return (
    <div className="space-y-3 sm:space-y-6">
      <Chips<"s" | "w"> label="Strengths or weaknesses" value={sw} onChange={setSw} items={[["s", "Strengths"], ["w", "Weaknesses"]] as const} />
      <div className="grid gap-3 sm:gap-6 md:grid-cols-2">
        <section className={`${card} ${sw === "s" ? "" : "hidden lg:block"}`}><Heading icon={ThumbsUp} title="Strengths" sub="Where the team beats the league" />{chips(strengths, "Nothing stands out above the league.", GOOD)}</section>
        <section className={`${card} ${sw === "w" ? "" : "hidden lg:block"}`}><Heading icon={ThumbsDown} title="Weaknesses" sub="Where the team trails the league" />{chips(weaknesses, "Nothing stands out below the league.", BAD)}</section>
      </div>
      <section className={card}><Heading icon={Layers} title="Phase by phase" sub="Bars: this team. White mark: the league. Green is better than the league, red is worse" />
        <div className="mb-3"><Chips<number> label="Phase" value={ph} onChange={setPh} items={a.battingPhases.map((p, i) => [i, p.label] as const)} /></div>
        <div className="grid gap-4 md:grid-cols-3">
          {a.battingPhases.map((p, i) => { const b = a.bowlingPhases[i]; return (
            <div key={p.label} className={`rounded-2xl border border-white/5 bg-white/[0.02] p-3 sm:p-4 ${ph === i ? "" : "hidden md:block"}`}>
              <div className="mb-2 text-[9px] font-black uppercase tracking-widest text-white/30">{p.label} · overs {p.overs}</div>
              <BarRow label="Batting" sub="runs an over" value={f(p.runsPerOver)} pct={((p.runsPerOver ?? 0) / 14) * 100} lg={((p.leagueRunsPerOver ?? 0) / 14) * 100} color={vsLeague(p.runsPerOver, p.leagueRunsPerOver)} foot={`League ${f(p.leagueRunsPerOver)} · a wicket every ${f(p.ballsPerWicket, 1)} balls (league ${f(p.leagueBallsPerWicket, 1)})`} />
              <BarRow label="Bowling" sub="runs an over" value={f(b.runsPerOver)} pct={((b.runsPerOver ?? 0) / 14) * 100} lg={((b.leagueRunsPerOver ?? 0) / 14) * 100} color={vsLeague(b.runsPerOver, b.leagueRunsPerOver, true)} foot={`League ${f(b.leagueRunsPerOver)} · a wicket every ${f(b.ballsPerWicket, 1)} balls (league ${f(b.leagueBallsPerWicket, 1)})`} />
            </div>); })}
        </div></section>
      <Chips<"c" | "d"> label="Chasing or defending" value={cd} onChange={setCd} items={[["c", "Chasing"], ["d", "Defending"]] as const} />
      <div className="grid gap-3 sm:gap-6 lg:grid-cols-2">
        <section className={`${card} ${cd === "c" ? "" : "hidden lg:block"}`}><Heading icon={Target} title="Chasing, by target" sub="Win % for each size of target. White mark: the league; green is above it, red below" />{split(a.chasingByTarget)}</section>
        <section className={`${card} ${cd === "d" ? "" : "hidden lg:block"}`}><Heading icon={Shield} title="Defending, by total" sub="Win % for each total set. White mark: the league; green is above it, red below" />{split(a.defendingByTotal)}</section>
      </div>
      <section className={card}><Heading icon={Dices} title="The toss" sub="Results by toss outcome and decision" />
        <div className={`grid grid-cols-3 gap-1.5 sm:gap-3 [&_.truncate]:whitespace-normal [&_.truncate]:leading-tight sm:[&_.truncate]:whitespace-nowrap ${a.toss.length > 3 ? "lg:grid-cols-4" : ""}`}>{a.toss.map((t) => <Stat key={t.label} label={t.label} value={pc(t.winPct)} sub={`won ${t.won} of ${t.played}`} pct={t.winPct} tone={t.winPct == null ? undefined : t.winPct >= 50 ? "good" : "bad"} />)}</div></section>
    </div>
  );
}

function Results({ d }: { d: Hub }) {
  const r = d.results;
  const code = d.team.short;
  const [blk, setBlk] = useState<"recent" | "h2h" | "grounds" | "ko">("recent");
  const show = (k: typeof blk) => (blk === k ? "" : "hidden lg:block");
  return (
    <div className="space-y-3 sm:space-y-6">
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <Stat label="Close games won" tone="accent" value={pc(r.closeGames.played ? (r.closeGames.won / r.closeGames.played) * 100 : null)} pct={r.closeGames.played ? (r.closeGames.won / r.closeGames.played) * 100 : null} sub={`${r.closeGames.won} won · ${r.closeGames.lost} lost (≤10 runs or ≤2 wkts)`} />
        <Stat label="Big wins" tone="good" value={r.bigWins} sub="40+ runs or 8+ wickets" />
        <Stat label="Heavy defeats" tone="bad" value={r.heavyDefeats} sub="same margins, against" />
        <Stat label="Best winning run" value={r.bestWinningRun.len} sub={r.bestWinningRun.len ? `${date(r.bestWinningRun.from)} – ${date(r.bestWinningRun.to)}` : undefined} />
      </div>
      <section className={card}><Heading icon={Activity} title="Form" sub="Last 10 results, oldest first" />
        <div className="flex gap-1.5">{r.form.map((x, i) => <span key={i} className={`grid h-8 w-8 place-items-center rounded-lg text-xs font-black ${x === "W" ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"}`}>{x}</span>)}</div>
        <p className="mt-3 text-xs font-bold text-white/40">Current run: {r.currentRun.len} {r.currentRun.kind === "W" ? "wins" : "defeats"} · longest losing run: {r.longestLosingRun.len}</p></section>
      <Chips<"recent" | "h2h" | "grounds" | "ko"> label="Results sections" value={blk} onChange={setBlk} items={[["recent", "Latest"], ["h2h", "Head to head"], ["grounds", "Grounds"], ...(r.knockouts.length > 0 ? [["ko", "Knockouts"] as const] : [])] as const} />
      <section className={`${card} ${show("recent")}`}><Heading icon={CalendarDays} title="Latest matches" sub="Most recent results in this selection" />
        <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">{r.recent.map((m) => <MatchTile key={m.id} href={`/match/${m.id}`} res={m.res} opp={m.opp} when={date(m.date)} score={`${m.own} v ${m.theirs}`} note={m.margin ?? (m.res !== "N" ? "super over" : undefined)} />)}</div></section>
      <section className={`${card} ${show("h2h")}`}><Heading icon={Swords} title="Head-to-head" sub="Wins (green) and defeats (red). Tap a team for its page, Filter to narrow this page to that opponent" />
        <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">{r.headToHead.map((h) => <Duel key={h.opp} label={h.opp} won={h.won} lost={h.lost} filterHref={`/team/${code}?view=performance&opp=${h.opp}&tab=results`} />)}</div></section>
      <section className={`${card} ${show("grounds")}`}><Heading icon={MapPin} title="Record at each ground" sub="Win % at the ground. White mark: the team's overall win %. Par is the ground's expected first-innings total in its latest season. Tap a ground for its page" />
        <div className="grid gap-x-8 gap-y-1 lg:grid-cols-2">{r.grounds.map((g) => <BarRow key={g.name} label={<><Venue name={g.name} /> <Link href={`/team/${code}?view=performance&venue=${encodeURIComponent(g.name.split(",")[0].toLowerCase())}&tab=results`} className="ml-1 text-[10px] font-black uppercase tracking-widest text-white/30 hover:text-[var(--team-accent)]">Filter</Link></>} sub={`${g.won}W ${g.lost}L`} value={pc(g.winPct)} pct={g.winPct} lg={d.overview.winPct} color={vsLeague(g.winPct, d.overview.winPct)} foot={<>{`Bat first ${pc(g.battingFirstWinPct)} · chasing ${pc(g.chasingWinPct)} · own avg 1st innings ${g.avgFirstInnings ?? "–"}${g.par != null ? ` · ground par ${g.par} (${g.parSeason})` : ""}`}<ParMark avg={g.avgFirstInnings} par={g.par} n={g.batFirstInnings} /></>} />)}</div></section>
      {r.knockouts.length > 0 && <section className={`${card} ${show("ko")}`}><Heading icon={Medal} title="Knockouts & finals" sub="Playoff matches in this selection" />
        <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">{r.knockouts.map((k) => <MatchTile key={k.id} href={`/match/${k.id}`} res={k.res} opp={k.opp} when={date(k.date)} note={`${k.stage} · IPL ${k.season}`} />)}</div></section>}
    </div>
  );
}

const TeamPage = lazy(() => import("./team"));
const SquadHq = lazy(() => import("./squad-hq"));
const Dugout = lazy(() => import("./dugout"));
const Opposition = lazy(() => import("./ai-analyst-opposition-map"));
const WarRoom = lazy(() => import("@/components/squad-hq/tactical/war-room"));
const SquadDna = lazy(() => import("./ai-analyst-squad-dna"));
const StrategySim = lazy(() => import("./ai-analyst-strategy-sim"));

// One tab per question a fan or analyst asks about a team. Each stacks the existing sections that answer it.
const VIEWS = [["overview", "Overview"], ["performance", "Performance"], ["squad", "Squad"], ["tactics", "Tactics"], ["ai", "AI Lab"], ["history", "History & Stories"]] as const;
// AI Lab sub-tabs: one tool at a time so the page stays short.
const AI_TABS = [["map", "Opposition map"], ["dna", "How they played"], ["sim", "Strategy simulator"], ["tools", "More tools"]] as const;

const Section = ({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) => (
  <section className="space-y-3">
    <div className="flex items-baseline gap-3 border-b border-white/10 pb-2"><h2 className="text-lg font-black uppercase tracking-wide text-white">{title}</h2>{sub && <span className="text-[11px] text-white/40">{sub}</span>}</div>
    {children}
  </section>
);

/** AI Analyst tools that take a team but are not embedded above: each opens with this franchise preselected. */
const aiLinks = (c: string) => [
  ["Playing XI picker", "/ai-analyst/playing-xi", "Pick the best XI for a match"],
  ["Decision replay", `/ai-analyst/decision-replay?team=${c}`, "Re-run key calls from past matches"],
  ["Alternate universe", `/ai-analyst/alt-universe?team=${c}`, "What if a different call had been made"],
  ["Pressure Lab", "/ai-analyst/pressure", "Who holds up when it matters"],
  ["Auction Nexus", `/ai-analyst/auction-nexus?team=${c}`, "Budget, targets and strategy for the auction"],
  ["Weakness finder", "/ai-analyst/weakness", "Where opponents can be attacked"],
] as const;

export default function TeamHubPage() {
  const [, params] = useRoute("/team/:code");
  const search = new URLSearchParams(useSearch());
  const [, setLocation] = useLocation();
  const raw = (params?.code ?? "").toUpperCase();
  const code = (raw in TEAM_REGISTRY ? raw : "RCB") as TeamCode;
  const t = TEAM_REGISTRY[code];
  const { selectedTeam, setSelectedTeam } = useTeamTheme();
  const prevSel = useRef(selectedTeam);
  // The page's team drives the site theme (header logo); picking another team in the header moves the page too.
  useEffect(() => { setSelectedTeam(code); }, [code]);
  useEffect(() => {
    if (selectedTeam !== prevSel.current && selectedTeam && selectedTeam !== code) setLocation(`/team/${selectedTeam}?${search}`);
    prevSel.current = selectedTeam;
  }, [selectedTeam]);
  const view = VIEWS.some(([k]) => k === search.get("view")) ? search.get("view")! : "overview";
  const ai = AI_TABS.some(([k]) => k === search.get("ai")) ? search.get("ai")! : "map";
  // Hero pills can point at a block inside a tab ("#newsroom"): scroll to it once that tab has rendered.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    const t0 = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 700);
    return () => window.clearTimeout(t0);
  }, [view, code]);
  // Switching tabs keeps the shared filters (and the Tactics season range they drive).
  const tabHref = (v: string) => {
    const n = new URLSearchParams({ view: v });
    ["from", "to", "opp", "venue", "inn", "sfrom", "sto"].forEach((k) => search.get(k) && n.set(k, search.get(k)!));
    return `/team/${code}?${n}`;
  };
  return (
    <Layout hideRightPanel>
      <div className="mx-auto max-w-7xl px-4 py-6 space-y-4">
        <div className="team-embed" style={{ "--team-accent": t.accent } as React.CSSProperties}>
          <Suspense fallback={<div className="h-48" />}>
            <Dugout embeddedTeam={code} part="hero" sections={VIEWS.map(([k, l]) => ({ id: k, label: l, href: tabHref(k), current: view === k }))} switcher={
              <nav aria-label="Choose a team" className="max-w-full min-w-0 flex flex-nowrap sm:flex-wrap overflow-x-auto sm:overflow-visible [scrollbar-width:none] gap-1.5">
            {(Object.keys(TEAM_REGISTRY) as TeamCode[]).map((c) => (
              <Link key={c} href={`/team/${c}?view=${view}`} aria-current={c === code ? "page" : undefined} className={`flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-extrabold ${c === code ? "text-white" : "border-white/10 text-white/40 hover:text-white"}`} style={c === code ? { borderColor: t.accent, background: `${t.accent}25` } : undefined}>
                <TeamLogo team={c} size="w-4 h-4" />{c}
              </Link>
            ))}
          </nav>
            } />
          </Suspense>
        </div>
        <div className="team-embed" style={{ "--team-accent": t.accent } as React.CSSProperties}><TeamFilters code={code} view={view} /></div>
        <Suspense fallback={<p className="py-10 text-center text-sm text-white/40">Loading…</p>}>
          <div className="team-embed space-y-6" key={`${code}-${view}`} style={{ "--team-accent": t.accent } as React.CSSProperties}>
            {view === "overview" && <>
              <TeamPage embeddedTeam={code} part="overview" filters={filterQs(search) || undefined} />
              <Dugout embeddedTeam={code} part="overview" />
            </>}
            {view === "performance" && <RecordsPanel code={code} />}
            {view === "squad" && <>
              {(() => {
                // One roster with a small season select: 2027 squad by default, any past season on request (independent of the filter bar).
                const y = Number(search.get("sq")), pastSeason = y >= 2008 && y <= 2026 ? y : undefined;
                const pick = (v: string) => { const n = new URLSearchParams(search); if (v) n.set("sq", v); else n.delete("sq"); setLocation(`/team/${code}?${n}`); };
                return <>
                  <label className="mb-2 flex items-center justify-end gap-2 text-[11px] font-bold uppercase tracking-wide text-white/45">Squad season
                    <select aria-label="Squad season" value={pastSeason ?? ""} onChange={(e) => pick(e.target.value)} className="h-8 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-[12px] font-bold normal-case text-white/85 [color-scheme:dark] focus:border-white/25 focus:outline-none">
                      <option value="">2027 squad</option>
                      {Array.from({ length: 19 }, (_, i) => 2026 - i).map((yr) => <option key={yr} value={yr}>{yr}</option>)}
                    </select>
                  </label>
                  <SquadHq embeddedTeam={code} part="squad" pastSeason={pastSeason} pastView={pastSeason ? <Dugout embeddedTeam={code} part="squad" forceSeason={pastSeason} /> : undefined} />
                </>;
              })()}
              {search.get("tab") === "overview" && <SquadDna embeddedTeam={code} part="plan" />}
            </>}
            {view === "tactics" && ["opposition", "counterstrategy", "war-room"].includes(search.get("sec") ?? "") && <Redirect replace to={`/team/${code}?view=performance&tab=opposition${search.get("opp") ? `&opp=${search.get("opp")}` : ""}`} />}
            {view === "tactics" && <SquadHq key={`${search.get("from")}-${search.get("to")}`} embeddedTeam={code} part="tactics" />}
            {view === "ai" && <>
              <TabBar label="AI Lab tools" tabs={AI_TABS} active={ai} onPick={(k) => setLocation(`/team/${code}?view=ai&ai=${k}`)} />
              {ai === "map" && <div className="ai-lab-body"><Heading title="Opposition exploit map" sub="Pre-match briefing: traps, matchups, rotation and the toss call" /><Opposition embeddedTeam={code} filters={{ opp: search.get("opp"), venue: search.get("venue"), season: search.get("to") ? Number(search.get("to")) : null }} /></div>}
              {ai === "dna" && <div className="ai-lab-body"><Heading title="How the team actually played" sub="Measured from ball-by-ball data, one season at a time" /><SquadDna embeddedTeam={code} part="dna" forceSeason={Number(search.get("to")) || undefined} /></div>}
              {ai === "sim" && <div className="ai-lab-body"><Heading title="Strategy simulator" sub="Defend a total: the engine plays it out thousands of times under three plans" /><StrategySim embeddedTeam={code} /></div>}
              {ai === "tools" && <div><Heading icon={Sparkles} title="More AI tools" sub="Open with this franchise preselected" />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {aiLinks(code).map(([n, h, d]) => <Link key={n} href={h} className={`${card} block hover:border-[var(--team-accent)]/40`}><div className="text-sm font-black text-white">{n} →</div><div className="mt-1 text-xs text-white/40">{d}</div></Link>)}
                </div></div>}
            </>}
            {view === "history" && <>
              <Dugout embeddedTeam={code} part="history" />
            </>}
          </div>
        </Suspense>
      </div>
    </Layout>
  );
}
