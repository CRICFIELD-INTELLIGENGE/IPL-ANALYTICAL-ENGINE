import { useTeamTheme, TEAM_REGISTRY } from "@/lib/team-context";
import { vivid } from "@/lib/squad-hq-model";
import { TeamLogo } from "@/components/team-logo";
import { venueTone } from "@/lib/home-grounds";
import { useMemo, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { Link } from "@/components/site-link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronRight, Database, Flag, MapPin, Moon, Play, Search, Shield, Sun, Swords, Trophy } from "lucide-react";
import { ResponsiveContainer, LineChart, Line, Legend, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell } from "recharts";
import { PlayerAvatar } from "@/components/player-avatar";
import { displayPlayerName, normalizeVenueName, playerSlug, usePlayerDisplayNames, useVenueAnalytics, useVenues, venueHref, venueHubHref, venueImage, venueSlug, type MatchSummary } from "@/lib/aggregates";
import { fetchVenueIntel } from "@/lib/sim-api";
import { apiGet } from "@/lib/discovery-api";
import { teamCodeOf } from "@/lib/legacy-team-links";
import { useTheme } from "@/lib/theme";
import "./venue-stadium-dashboard.css";

export interface VenueSummary {
  venue: string; city?: string; matches: number;
  avg1stInn?: number; avg2ndInn?: number; battingFirstWinPct?: number; chasingWinPct?: number; tossDecisionFieldPct?: number;
}
const fmt = (n: number | undefined | null, digits = 0) => typeof n === "number" && Number.isFinite(n) ? n.toFixed(digits) : "—";
const COLORS = ["var(--vd-purple)", "#b9f05b"];
const tooltip = { backgroundColor: "#061725", border: "1px solid #31526b", borderRadius: 7, fontSize: 11, color: "#e0edf7" };
const CITY: Record<string, string> = { "wankhede-stadium": "Mumbai", "eden-gardens": "Kolkata", "ma-chidambaram-stadium": "Chennai", "m-chinnaswamy-stadium": "Bengaluru", "arun-jaitley-stadium": "Delhi", "narendra-modi-stadium": "Ahmedabad", "rajiv-gandhi-intl-stadium": "Hyderabad", "sawai-mansingh-stadium": "Jaipur", "ekana-cricket-stadium": "Lucknow", "is-bindra-stadium": "Mohali", "mca-stadium": "Pune" };

export function VenueStadiumDashboard({ summary, matches }: { summary: VenueSummary; matches: MatchSummary[] }) {
  const [, navigate] = useLocation();
  const { selectedTeam } = useTeamTheme();
  // Home club's colour blended with the colour the visitor picked, in place of the fixed purple.
  const tone = venueTone(summary.venue, selectedTeam);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const gridStroke = isDark ? "#1e3647" : "#e2e8f0";
  const axisStroke = isDark ? "#728da2" : "#64748b";
  const chartTooltip = isDark
    ? tooltip
    : { backgroundColor: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 7, fontSize: 11, color: "#0f172a", boxShadow: "0 4px 12px rgba(0,0,0,0.08)" };
  const pieStroke = isDark ? "#04101e" : "#ffffff";
  const name = summary.venue;
  const slug = venueSlug(name);
  const city = summary.city || CITY[slug] || "IPL venue";
  const image = venueImage(name);
  const [range, setRange] = useState("all");
  const [start, setStart] = useState<"all" | "evening" | "afternoon">("all");
  const [teamF, setTeamF] = useState("");
  const [oppF, setOppF] = useState("");
  const [parOver, setParOver] = useState(10);
  const [active, setActive] = useState("overview");
  const [historySearch, setHistorySearch] = useState("");
  const [historySeason, setHistorySeason] = useState("all");
  const [historyLimit, setHistoryLimit] = useState(12);
  const [comparison, setComparison] = useState<"recent" | "all">("recent");
  const [allTeams, setAllTeams] = useState(false);
  // Phones show one of four leader panels at a time (desktop shows all of them).
  const [lead, setLead] = useState<"runs" | "wkts" | "teams" | "impact">("runs");
  const [pit, setPit] = useState<"a" | "b">("a");
  const [impactRole, setImpactRole] = useState<"bat" | "bowl">("bat");
  const venues = useVenues();
  const names = usePlayerDisplayNames();
  const seasons = [...new Set(matches.map(m => Number(m.season)).filter(Number.isFinite))].sort((a, b) => b - a);
  const latest = seasons[0] ?? 2026;
  const only = range.startsWith("only:") ? Number(range.slice(5)) : null;
  const from = only ?? (range === "recent" ? latest - 4 : range !== "all" ? Number(range) : null);
  const to = only ?? (range !== "all" ? latest : null);
  const franchises = [...new Set(matches.flatMap(m => [m.team1, m.team2]))].sort();
  const scoped = useMemo(() => matches.filter(m => (!teamF || m.team1 === teamF || m.team2 === teamF) && (!oppF || m.team1 === oppF || m.team2 === oppF)), [matches, teamF, oppF]);
  const all = useVenueAnalytics(name);
  const data = useVenueAnalytics(name, { from, to, timeOfDay: start, team: teamF || null, opponent: oppF || null });
  const intel = useQuery({ queryKey: ["intel-venue", name], queryFn: () => fetchVenueIntel(name), staleTime: 1800000, retry: 1 });
  const d = data.data;
  const impactQs = `role=${impactRole}&venue=${encodeURIComponent(name)}&limit=6${teamF && teamCodeOf(teamF) ? `&team=${teamCodeOf(teamF)}` : ""}${oppF && teamCodeOf(oppF) ? `&opponent=${teamCodeOf(oppF)}` : ""}${from != null ? `&from=${from}` : ""}${to != null ? `&to=${to}` : ""}`;
  const impact = useQuery({ queryKey: ["venue-impact", impactQs], queryFn: () => apiGet<{ qualified: number; top: { player: string; impact: number; per100: number; balls: number; matches: number }[] }>(`/api/impact/leaderboard?${impactQs}`), staleTime: 600000, placeholderData: (p) => p });
  // each franchise's record here, from the match list this page already holds (same season range as the pitch filters)
  const teamRows = useMemo(() => {
    const runsOf = (t?: string) => { const m = /^(\d+)/.exec(t ?? ""); return m ? Number(m[1]) : null; };
    const acc = new Map<string, { m: number; w: number; hi: number; lo: number }>();
    for (const m of scoped) {
      const yr = Number(m.season);
      if ((from != null && yr < from) || (to != null && yr > to) || !m.winner) continue;
      for (const [team, score] of [[m.team1, m.team1Score], [m.team2, m.team2Score]] as const) {
        const a = acc.get(team) ?? { m: 0, w: 0, hi: 0, lo: 999 };
        a.m++; if (m.winner === team) a.w++;
        const r = runsOf(score); if (r != null) { a.hi = Math.max(a.hi, r); a.lo = Math.min(a.lo, r); }
        acc.set(team, a);
      }
    }
    return [...acc.entries()].map(([team, a]) => ({ team, ...a, pct: a.m ? (100 * a.w) / a.m : 0 })).sort((x, y) => y.m - x.m || y.pct - x.pct);
  }, [scoped, from, to]);
  // ground records, from the same match list and season range as the team rows (innings order = score order)
  const records = useMemo(() => {
    const runsOf = (t?: string) => { const m = /^(\d+)/.exec(t ?? ""); return m ? Number(m[1]) : null; };
    type R = { v: number; team: string; opp: string; season: string; id: string };
    let hi: R | null = null, lo: R | null = null, chase: R | null = null, win: R | null = null;
    for (const m of scoped) {
      const yr = Number(m.season);
      if ((from != null && yr < from) || (to != null && yr > to) || !m.winner) continue;
      const inn = [[m.team1, m.team2, m.team1Score], [m.team2, m.team1, m.team2Score]] as const;
      for (const [team, opp, sc] of inn) {
        const r = runsOf(sc); if (r == null) continue;
        const rec: R = { v: r, team, opp, season: m.season, id: m.id };
        if (!hi || r > hi.v) hi = rec;
        if (/\/10\b/.test(sc ?? "") && (!lo || r < lo.v)) lo = rec;
      }
      const wScore = runsOf(m.winner === m.team1 ? m.team1Score : m.team2Score), by = /^(\d+)\s*(runs|wkts?)/i.exec(m.margin ?? "");
      if (by && /wk/i.test(by[2]) && wScore != null && (!chase || wScore > chase.v)) chase = { v: wScore, team: m.winner, opp: m.winner === m.team1 ? m.team2 : m.team1, season: m.season, id: m.id };
      if (by && /runs/i.test(by[2]) && (!win || Number(by[1]) > win.v)) win = { v: Number(by[1]), team: m.winner, opp: m.winner === m.team1 ? m.team2 : m.team1, season: m.season, id: m.id };
    }
    return [
      { k: "Highest total", r: hi, fmt: (v: number) => `${v}` },
      { k: "Highest chase", r: chase, fmt: (v: number) => `${v} chased` },
      { k: "Biggest win", r: win, fmt: (v: number) => `${v} runs` },
      { k: "Lowest total", r: lo, fmt: (v: number) => `${v} all out` },
    ];
  }, [scoped, from, to]);
  // The same ground, seasons, team and opponent, carried to the Stats page for the full ranked list.
  const statsHref = (tab: "batters" | "bowlers") => {
    const q = new URLSearchParams({ tab, "f.venue": name });
    if (from != null) q.set("f.seasonFrom", String(from));
    if (to != null) q.set("f.seasonTo", String(to));
    // The Stats page keeps team filters as short codes (MI, CSK), so pass codes, not franchise names.
    if (teamF) q.set("f.team", teamCodeOf(teamF) ?? teamF);
    if (oppF) q.set("f.opposition", teamCodeOf(oppF) ?? oppF);
    return `/stats?${q}`;
  };
  const venueKey = intel.data?.key || slug;
  const context = `venue=${encodeURIComponent(venueKey)}`;
  const selectedLabel = (only != null ? `${only} only` : range === "all" ? "All seasons" : range === "recent" ? `${latest - 4}–${latest}` : `${range}–${latest}`) + (teamF ? ` · ${teamCodeOf(teamF) ?? teamF}` : "") + (oppF ? ` vs ${teamCodeOf(oppF) ?? oppF}` : "");
  const par = d?.parByOver.find(p => p.over === parOver);
  const surface = d?.surface ?? [];
  const pace = surface.find(s => /pace|fast/i.test(s.kind));
  const spin = surface.find(s => /spin/i.test(s.kind));
  const firstWin = summary.battingFirstWinPct;
  const chaseWin = summary.chasingWinPct;
  const choseField = summary.tossDecisionFieldPct;
  const browse = useMemo(() => [...new Set((venues.data ?? []).map(v => normalizeVenueName(v.venue)))].sort(), [venues.data]);
  const history = scoped.filter(m => (from == null || Number(m.season) >= from) && (to == null || Number(m.season) <= to) && (historySeason === "all" || String(m.season) === historySeason) && `${m.team1} ${m.team2} ${m.winner ?? ""}`.toLowerCase().includes(historySearch.toLowerCase()));
  const jump = (id: string) => { setActive(id); (() => { const el = document.getElementById(`vd-${id}`); return el && el.offsetHeight > 0 ? el : document.querySelector(".vd-lead-chips:not(.vd-pit-chips)") ?? el; })()?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const comparisonRows = [
    { label: "Matches", recent: fmt(intel.data?.recent.matches), all: fmt(intel.data?.allTime.matches) },
    { label: "Avg first innings", recent: fmt(intel.data?.recent.avgFirstInnings), all: fmt(intel.data?.allTime.avgFirstInnings) },
    { label: "Chasing side won", recent: `${fmt(intel.data?.recent.chasingWinPct)}%`, all: `${fmt(intel.data?.allTime.chasingWinPct)}%` },
    { label: "Pace economy", recent: fmt(intel.data?.recent.paceEconomy, 2), all: fmt(intel.data?.allTime.paceEconomy, 2) },
    { label: "Spin economy", recent: fmt(intel.data?.recent.spinEconomy, 2), all: fmt(intel.data?.allTime.spinEconomy, 2) },
  ];
  return <div className="venue-dashboard" id="vd-overview" data-lead={lead} data-pit={pit} style={tone ? ({ "--vd-purple": tone } as React.CSSProperties) : undefined}>
    <div className="vd-breadcrumb"><Link href="/venues">Venues</Link><ChevronRight size={11} /><span>{name}</span><label>EXPLORE A GROUND<select aria-label="Switch venue" value={name} onChange={e => navigate(venueHref(e.target.value))}>{browse.map(v => <option key={v}>{v}</option>)}</select></label></div>
    <section className="vd-hero"><div className="vd-hero-background" style={image ? { backgroundImage: `url("${image}")` } : { background: "radial-gradient(ellipse at 65% 30%,color-mix(in oklab, var(--vd-purple) 55%, #071120),#071120)" }} /><div className="vd-hero-shade" /><div className="vd-hero-copy"><div className="vd-chips"><span>IPL VENUE</span><span><MapPin size={11} />{city}</span></div><span className="vd-kicker">EVERY GROUND HAS A DIFFERENT GAME.</span><h1>{name}</h1><p><b>{summary.matches}</b> historical matches <i />{seasons.length} seasons of cricket intelligence</p><span className="vd-hero-caption">Read the surface. Decode the patterns. Build your advantage.</span></div><aside className="vd-snapshot"><div className="vd-snapshot-top"><Flag size={17} /><h2>VENUE SNAPSHOT</h2><span>ALL TIME</span></div><StadiumSketch /><div className="vd-snapshot-grid"><Snapshot label="Avg 1st innings" value={fmt(all.data?.innings.firstAvg ?? summary.avg1stInn)} /><Snapshot label="Avg 2nd innings" value={fmt(all.data?.innings.secondAvg ?? summary.avg2ndInn)} /><Snapshot label="Bat first win" value={`${fmt(firstWin, 1)}%`} /><Snapshot label="Chase win" value={`${fmt(chaseWin, 1)}%`} /></div></aside></section>
    <nav className="vd-tabs" aria-label="Venue sections">{[["overview", "Overview"], ["pitch", "Pitch analytics"], ["teams", "Teams & impact"], ["groundrec", "Ground records"], ["history", "Match history"], ["innings", "Innings profile"], ["records", "Player records"]].map(([id, label]) => <button key={id} onClick={() => jump(id)} className={active === id ? "active" : ""}>{label}</button>)}<Link href={`/feed/tactics?${context}`}>Tactics & sim <Swords size={12} /></Link><Link href={`/ai-analyst/opposition-map?${context}`}>Opposition brief <ArrowRight size={12} /></Link><Link href={venueHubHref(name)}>Venue hub & stories <ArrowRight size={12} /></Link></nav>

    <div className="vd-summary-grid"><section className="vd-panel vd-identity"><div className="vd-identity-image" style={image ? { backgroundImage: `url("${image}")` } : undefined} /><div><span className="vd-eyebrow">THE GROUND FILE</span><h2>{name}</h2><span className="vd-city"><MapPin size={12} />{city}</span><p>{summary.matches} matches. {seasons.length} seasons. A venue profile built from every available innings, spell and match result.</p><div className="vd-ground-tags"><span>{all.data ? `${fmt(all.data.innings.firstAvg)} avg first innings` : "Historical data"}</span><span>{chaseWin != null ? chaseWin > 50 ? "Chase edge" : "Bat-first edge" : "Win trends"}</span><span>{pace && spin ? spin.economy < pace.economy ? "Spin control" : "Pace control" : "Pace vs spin"}</span></div></div></section><section className="vd-panel vd-intelligence"><div className="vd-section-head"><h2>VENUE INTELLIGENCE</h2><div className="vd-pills"><button onClick={() => setComparison("recent")} className={comparison === "recent" ? "active" : ""}>Last 5 seasons</button><button onClick={() => setComparison("all")} className={comparison === "all" ? "active" : ""}>All seasons</button></div></div><table><thead><tr><th>Metric</th><th className={comparison === "recent" ? "vd-highlight" : ""}>Last 5 seasons</th><th className={comparison === "all" ? "vd-highlight" : ""}>All seasons</th></tr></thead><tbody>{comparisonRows.map(row => <tr key={row.label}><td>{row.label}</td><td className={comparison === "recent" ? "vd-highlight" : ""}>{row.recent}</td><td className={comparison === "all" ? "vd-highlight" : ""}>{row.all}</td></tr>)}</tbody></table><small>Recent sample is relative to the latest warehouse season.</small>{intel.isError && <button className="vd-retry" onClick={() => intel.refetch()}>Intelligence unavailable — retry</button>}</section><div className="vd-tool-stack"><button className="vd-tool vd-panel" onClick={() => jump("history")}><Database size={32} /><div><h2>MATCH & BALL-BY-BALL ARCHIVE</h2><p>Open a match at {name} to explore its scorecard and commentary.</p><span>Explore match archive <ArrowRight size={12} /></span></div></button><Link href={`/ai-analyst/strategy-sim?${context}`} className="vd-tool purple vd-panel"><Swords size={34} /><div><h2>SIMULATE A CHASE HERE</h2><p>Choose a target and bowling plan in the Strategy Simulator.</p><span>Launch chase simulator <ArrowRight size={12} /></span></div></Link></div></div>

    <section className="vd-filter-bar" id="vd-pitch"><div><span className="vd-eyebrow">PITCH ANALYTICS</span><h2>What this ground rewards</h2></div><label>SEASONS<select aria-label="Venue analytics seasons" value={range} onChange={e => setRange(e.target.value)}><option value="all">All seasons</option><option value="recent">Last 5 seasons</option>{seasons.map(s => <option key={s} value={s}>{s}–{latest}</option>)}<optgroup label="One season only">{seasons.map(s => <option key={`o${s}`} value={`only:${s}`}>{s} only</option>)}</optgroup></select></label><label>TEAM<select aria-label="Venue analytics team" value={teamF} onChange={e => setTeamF(e.target.value)}><option value="">All teams</option>{franchises.map(t => <option key={t} value={t}>{t}</option>)}</select></label><label>OPPONENT<select aria-label="Venue analytics opponent" value={oppF} onChange={e => setOppF(e.target.value)}><option value="">Any opponent</option>{franchises.filter(t => t !== teamF).map(t => <option key={t} value={t}>{t}</option>)}</select></label><div className="vd-pills" aria-label="Match start time">{(["all", "evening", "afternoon"] as const).map(s => <button key={s} className={start === s ? "active" : ""} aria-pressed={start === s} onClick={() => setStart(s)}>{s === "all" ? "All starts" : s === "evening" ? "Evening" : "Afternoon"}</button>)}</div><span className="vd-sample">{d ? `${d.matches} matches · ${selectedLabel}` : data.isError ? "Sample could not load" : "Loading historical sample…"}</span>{(range !== "all" || teamF || oppF || start !== "all") && <button type="button" className="vd-clear" onClick={() => { setRange("all"); setTeamF(""); setOppF(""); setStart("all"); }}>CLEAR FILTERS</button>}</section>
    {data.isError && <div role="alert" className="vd-alert">Pitch analytics could not load. <button onClick={() => data.refetch()}>Try again</button></div>}
    {data.isLoading && <div className="vd-alert" role="status">Reading the pitch and ball-by-ball history…</div>}
    {d?.matches === 0 && <div className="vd-alert">No matches in this filter. Try all seasons or another start time.</div>}

    <div className="vd-chart-row" id="vd-innings"><Panel title="INNINGS RUN PROFILE" subtitle="Historical mean total by completed over · first innings" className="vd-run-profile"><div className="vd-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={d?.parByOver ?? []} margin={{ top: 10, right: 12, left: -22, bottom: 0 }}><defs><linearGradient id="venue-runs-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--vd-purple)" stopOpacity={.38} /><stop offset="100%" stopColor="var(--vd-purple)" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke={gridStroke} strokeDasharray="2 3" /><XAxis dataKey="over" stroke={axisStroke} fontSize={9} tickLine={false} /><YAxis stroke={axisStroke} fontSize={9} tickLine={false} /><Tooltip contentStyle={chartTooltip} labelFormatter={v => `Over ${v}`} /><Area dataKey="par" name="Mean runs" type="monotone" stroke="var(--vd-purple)" strokeWidth={2} fill="url(#venue-runs-area)" dot={{ r: 2 }} /></AreaChart></ResponsiveContainer></div><div className="vd-chart-footer"><span>Overs completed</span><span>First innings <i className="purple" /></span></div></Panel><Panel title="INNINGS IDENTITY" subtitle="Mean totals and wickets for the selected sample"><div className="vd-innings-comparison">{[{ label: "Batting first", value: d?.innings.firstAvg, wkts: d?.innings.firstWkts, color: COLORS[0] }, { label: "Chasing", value: d?.innings.secondAvg, wkts: d?.innings.secondWkts, color: COLORS[1] }].map(i => <div key={i.label}><div><span>{i.label}</span><strong>{fmt(i.value)}<small> / {fmt(i.wkts, 1)} wkts</small></strong></div><div className="vd-total-bar"><i style={{ width: `${Math.min(100, (i.value ?? 0) / 250 * 100)}%`, background: i.color }} /></div></div>)}</div><p className="vd-footnote">Chases can end early once the target is reached. A lower mean does not measure pitch difficulty.</p></Panel><Panel title="CAPTAIN’S TOSS DECISIONS" subtitle="All-time choice after winning the toss"><div className="vd-toss"><div className="vd-donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={choseField == null ? [] : [{ name: "Field first", value: choseField }, { name: "Bat first", value: 100 - choseField }]} dataKey="value" innerRadius="68%" outerRadius="95%" stroke={pieStroke} paddingAngle={2}>{COLORS.map(c => <Cell key={c} fill={c} />)}</Pie><Tooltip contentStyle={chartTooltip} formatter={v => `${fmt(Number(v), 1)}%`} /></PieChart></ResponsiveContainer></div><div className="vd-toss-legend"><span><i className="purple" />Chose to field<strong>{fmt(choseField, 1)}%</strong></span><span><i className="lime" />Chose to bat<strong>{choseField == null ? "—" : fmt(100 - choseField, 1)}%</strong></span></div></div></Panel></div>

    {intel.data?.par?.latest && (() => { const par = intel.data.par!, L = par.latest!; const gap = Math.round((L.par - L.leaguePar) * 10) / 10; return (
      <div id="vd-par" style={{ scrollMarginTop: 70, marginBottom: 16 }}>
        <Panel title="PAR SCORE" subtitle="Expected first-innings total here each season, with small samples pulled towards the season average. Shows every season, whatever the season filter says.">
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,220px) minmax(0,1fr)", gap: 16, alignItems: "center" }}>
            <div style={{ display: "grid", gap: 10 }}>
              <ParTile label={`${L.season} PAR`} value={String(L.par)} />
              <ParTile label="VS SEASON AVERAGE" value={`${gap > 0 ? "+" : ""}${gap}`} />
              <ParTile label="BATTING RANK" value={par.rank ? `${par.rank} of ${par.of} grounds` : "n/a"} />
              <ParTile label="FIRST INNINGS" value={`${par.matches} matches`} />
            </div>
            <div className="vd-chart" style={{ height: 230 }}><ResponsiveContainer width="100%" height="100%"><LineChart data={par.seasons} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid stroke={gridStroke} strokeDasharray="2 3" /><XAxis dataKey="season" stroke={axisStroke} fontSize={9} tickLine={false} /><YAxis stroke={axisStroke} fontSize={9} tickLine={false} domain={[(m: number) => Math.floor(m / 10) * 10 - 10, (m: number) => Math.ceil(m / 10) * 10 + 10]} />
              <Tooltip contentStyle={chartTooltip} formatter={(v: number, n: string) => [v, n]} labelFormatter={(v) => `IPL ${v}`} /><Legend wrapperStyle={{ fontSize: 10 }} />
              <Line dataKey="par" name="Par at this ground" type="monotone" stroke="var(--vd-purple)" strokeWidth={2.5} dot={{ r: 3 }} />
              <Line dataKey="leaguePar" name="Season average" type="monotone" stroke="#1eb4ff" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
              <Line dataKey="raw" name="Raw average" type="monotone" stroke="rgba(255,255,255,.35)" strokeWidth={1} dot={{ r: 2 }} />
            </LineChart></ResponsiveContainer></div>
          </div>
          <p style={{ marginTop: 8, fontSize: 10, opacity: .5 }}>Method after Himanish Ganjoo, T20 Metrics: A Primer. Ours is IPL first innings only. A ground with few matches in a season sits closer to the season average than its raw average. A home side that is weak at batting can pull a ground's par down.</p>
        </Panel>
      </div>); })()}
    <div className="vd-lead-chips vd-pit-chips" role="tablist" aria-label="Pitch panels">{([["a", "Pace, spin & start"], ["b", "Par by over"]] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={pit === k} onClick={() => setPit(k)}>{l}</button>)}</div>
    <div className="vd-phase-row"><Panel title="PHASE PROFILE" subtitle="Scoring rate and wickets by stage of the innings" className="vd-phase-profile"><div className="vd-phase-layout"><div className="vd-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={d?.phases ?? []} margin={{ top: 12, right: 0, left: -24, bottom: 0 }}><CartesianGrid stroke={gridStroke} strokeDasharray="2 3" vertical={false} /><XAxis dataKey="phase" stroke={axisStroke} fontSize={8} tickLine={false} /><YAxis yAxisId="rate" stroke={axisStroke} fontSize={8} tickLine={false} /><YAxis yAxisId="wkts" orientation="right" stroke={axisStroke} fontSize={8} tickLine={false} /><Tooltip contentStyle={chartTooltip} /><Bar yAxisId="rate" dataKey="runRate" name="Run rate" fill="#1eb4ff" radius={[3, 3, 0, 0]} /><Bar yAxisId="wkts" dataKey="wickets" name="Wickets" fill="var(--vd-purple)" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div><div className="vd-phase-cards">{d?.phases.map((p, i) => <div key={p.phase} className={`phase-${i}`}><h3>{p.phase}</h3><strong>{fmt(p.runRate, 2)}<small> rpo</small></strong><span>{fmt(p.boundaryPct, 1)}% boundary</span><small>{fmt(p.dotPct, 1)}% dots</small><small>{p.wickets} wickets</small></div>)}</div></div></Panel><Panel className="vd-hoist vd-hoist-a vd-combo" title="PACE, SPIN & START TIME" subtitle="What the surface rewards and how chases shift"><div className="vd-combo-surface">{surface.map(s => <div key={s.kind} className={/spin/i.test(s.kind) ? "spin" : "pace"}><span><Shield size={13} />{s.kind}</span><strong>{fmt(s.economy, 2)}<small> econ</small></strong><em>avg {fmt(s.average, 1)} · SR {fmt(s.strikeRate, 1)}</em></div>)}</div><p className="vd-footnote">{pace && spin ? `${pace.economy > spin.economy ? "Spin" : "Pace"} concedes ${Math.abs(pace.economy - spin.economy).toFixed(2)} fewer runs per over here.` : "Rates require qualifying bowling data."}</p><div className="vd-combo-shifts">{[{ name: "Evening starts", icon: Moon, sample: d?.dew.evening, swing: d?.dew.eveningSwing }, { name: "Afternoon starts", icon: Sun, sample: d?.dew.afternoon, swing: d?.dew.afternoonSwing }].map(x => <div key={x.name}><x.icon size={15} /><span>{x.name}<small>1st {fmt(x.sample?.first)} → 2nd {fmt(x.sample?.second)} · {x.sample?.matches ?? 0} matches</small></span><b>{x.swing != null && x.swing > 0 ? "+" : ""}{fmt(x.swing, 2)}</b></div>)}</div></Panel><Panel className="vd-hoist vd-hoist-b" title="PAR SCORE BY OVER" subtitle="Explore the mean first-innings trajectory"><div className="vd-par-readout"><span>AFTER {parOver} OVERS</span><strong>{fmt(par?.par)}</strong><small>historical mean runs</small></div><input aria-label="Par score over" type="range" min={1} max={20} value={parOver} onChange={e => setParOver(Number(e.target.value))} /><div className="vd-range-labels"><span>1 over</span><span>20 overs</span></div><p className="vd-footnote">A historical benchmark, not a guaranteed competitive total.</p></Panel></div>

    <div className="vd-lead-chips" role="tablist" aria-label="Ground leaders">{([["runs", "Most runs"], ["wkts", "Most wickets"], ["teams", "Teams"], ["impact", "Impact"]] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={lead === k} onClick={() => setLead(k)}>{l}</button>)}</div>
    <div className="vd-record-row" id="vd-records"><Panel className="vd-lead vd-lead-runs" title="MOST RUNS HERE" subtitle="Across innings played at this ground" action={<Link href={statsHref("batters")} className="vd-view-all">View all in Stats <ArrowRight size={11} /></Link>}><div className="vd-leaders">{d?.topBatters.slice(0, 5).map((p, i) => <Leader key={p.player} rank={i + 1} player={p.player} label={displayPlayerName(p.player, names)} stat={p.runs} max={d.topBatters[0]?.runs || 1} detail={`${p.matches} matches · SR ${fmt(p.strikeRate, 1)}`} />)}</div></Panel><Panel className="vd-lead vd-lead-wkts" title="MOST WICKETS HERE" subtitle="Across spells bowled at this ground" action={<Link href={statsHref("bowlers")} className="vd-view-all">View all in Stats <ArrowRight size={11} /></Link>}><div className="vd-leaders">{d?.topBowlers.slice(0, 5).map((p, i) => <Leader key={p.player} rank={i + 1} player={p.player} label={displayPlayerName(p.player, names)} stat={p.wickets} max={d.topBowlers[0]?.wickets || 1} detail={`${p.matches} matches · econ ${fmt(p.economy, 2)}`} />)}</div></Panel></div>

    <div className="vd-pair-row" id="vd-teams">
      <Panel className="vd-lead vd-lead-teams" title="TEAMS AT THIS GROUND" subtitle={`Win record of every franchise here · ${selectedLabel}. Open a team to see its own record here.`} action={teamRows.length > 8 ? <button onClick={() => setAllTeams(!allTeams)}>{allTeams ? "Top eight" : "View all"} <ArrowRight size={11} /></button> : undefined}>
        <div className="vd-leaders">{teamRows.slice(0, allTeams ? undefined : 8).map((t, i) => {
          const code = teamCodeOf(t.team);
          const row = <><span className="vd-rank">{i + 1}</span><div className="vd-player-avatar" style={{ display: "grid", placeItems: "center", fontSize: 8, fontWeight: 800 }}>{code ? <TeamLogo team={code} size="h-full w-full p-1" /> : t.team.slice(0, 3).toUpperCase()}</div><div><b>{t.team}</b><small>{t.w}W {t.m - t.w}L · high {t.hi || "—"} · low {t.lo < 999 ? t.lo : "—"}</small></div><div className="vd-leader-bar"><i style={{ width: `${t.pct}%` }} /></div><strong>{Math.round(t.pct)}%</strong></>;
          return code ? <Link key={t.team} href={`/team/${code}?view=performance&venue=${encodeURIComponent(name.split(",")[0].toLowerCase())}`} className="vd-leader">{row}</Link> : <div key={t.team} className="vd-leader">{row}</div>;
        })}{teamRows.length === 0 && <p className="vd-footnote">No completed matches in this selection.</p>}</div>
      </Panel>
      <Panel className="vd-lead vd-lead-impact" title="IMPACT LEADERS HERE" subtitle={`Runs and wickets above an average player, ball by ball · ${selectedLabel}`} action={<span className="vd-toggle">{(["bat", "bowl"] as const).map(r => <button key={r} aria-pressed={impactRole === r} onClick={() => setImpactRole(r)}>{r === "bat" ? "Batters" : "Bowlers"}</button>)}</span>}>
        <div className="vd-leaders">{impact.data?.top.map((p, i) => <Leader key={p.player} rank={i + 1} player={p.player} label={displayPlayerName(p.player, names)} stat={Math.round(p.impact)} max={Math.max(1, impact.data!.top[0]?.impact ?? 1)} detail={`${p.matches} matches · ${p.per100 > 0 ? "+" : ""}${p.per100.toFixed(1)} per 100 balls`} />)}
          {impact.isLoading && <p className="vd-footnote">Reading every ball bowled here…</p>}{impact.isError && <p className="vd-footnote">Impact ratings could not load.</p>}</div>
        <p className="vd-footnote">Counts only players with enough balls at this ground. See Methodology → Ball-by-ball impact.</p>
      </Panel>
    </div>

    <div id="vd-groundrec" style={{ scrollMarginTop: 70 }}><Panel title="GROUND RECORDS" subtitle={`Extremes in completed matches here · ${selectedLabel}. Open one for its scorecard.`} className="vd-records">
      <div className="vd-record-grid">{records.map(({ k, r, fmt }) => r ? <Link key={k} href={`/match/${r.id}`} className="vd-record"><small>{k}</small><b>{fmt(r.v)}</b><span>{teamCodeOf(r.team) ?? r.team} vs {teamCodeOf(r.opp) ?? r.opp} · {r.season}</span></Link> : <div key={k} className="vd-record"><small>{k}</small><b>—</b></div>)}</div>
    </Panel></div>
    <section className="vd-panel vd-history" id="vd-history"><div className="vd-section-head"><div><h2>MATCH HISTORY AT {name.toUpperCase()}</h2><p>Open any match to continue into scorecards and ball-by-ball commentary.</p></div><span>{history.length} matches</span></div><div className="vd-history-filters"><label><Search size={13} /><input aria-label="Search venue matches" value={historySearch} onChange={e => { setHistorySearch(e.target.value); setHistoryLimit(12); }} placeholder="Search teams or winners…" /></label><select aria-label="Match history season" value={historySeason} onChange={e => { setHistorySeason(e.target.value); setHistoryLimit(12); }}><option value="all">All seasons</option>{seasons.map(s => <option key={s}>{s}</option>)}</select></div><div className="vd-match-list">{history.slice(0, historyLimit).map(m => <Link href={`/match/${m.id}`} key={m.id} className={winColor(m.winner) ? "vd-won" : undefined} style={winColor(m.winner) ? ({ "--win": winColor(m.winner) } as React.CSSProperties) : undefined}><span className="vd-match-date">{new Date(m.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}<small>{m.season}</small></span><div><strong className="vd-teams"><TeamLogo team={m.team1} size="h-5 w-5 shrink-0" />{m.team1} <span>vs</span> <TeamLogo team={m.team2} size="h-5 w-5 shrink-0" />{m.team2}</strong><small>{m.team1Score || ""}{m.team2Score ? ` · ${m.team2Score}` : ""}</small></div><span className="vd-match-result">{m.winner ? <><TeamLogo team={m.winner} size="h-4 w-4 shrink-0" />{`${m.winner} won`}</> : "No result"}<small>{m.margin}</small></span><ArrowRight size={14} /></Link>)}{!history.length && <p className="vd-footnote">No matches match this search.</p>}</div>{history.length > historyLimit && <button className="vd-load-more" onClick={() => setHistoryLimit(historyLimit + 12)}>Show more matches <ArrowRight size={13} /></button>}</section>
    <div className="vd-bottom-links"><Link href={venueHubHref(name)}><MapPin size={18} /><span>Stories & venue tools<b>Explore {name} in the venue hub</b></span><ArrowRight size={15} /></Link><Link href={`/feed/tactics?${context}`}><Swords size={18} /><span>Your next match plan<b>Take this ground to the Tactical Board</b></span><ArrowRight size={15} /></Link></div>
  </div>;
}

/** The winning club's colour, for tinting a match row. */
function winColor(winner?: string | null): string | undefined { const c = teamCodeOf(winner); return c ? vivid(TEAM_REGISTRY[c].accent) : undefined; }

function Panel({ title, subtitle, action, className = "", children }: { title: string; subtitle?: string; action?: ReactNode; className?: string; children: ReactNode }) { return <section className={`vd-panel vd-card ${className}`}><div className="vd-section-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>{children}</section>; }
function ParTile({ label, value }: { label: string; value: string }) { return <div style={{ display: "flex", flexDirection: "column", gap: 2 }}><span style={{ fontSize: 9, letterSpacing: ".12em", opacity: .5 }}>{label}</span><strong style={{ fontSize: 22, lineHeight: 1.1 }}>{value}</strong></div>; }
function Snapshot({ label, value }: { label: string; value: string }) { return <div><span>{label}</span><strong>{value}</strong></div>; }
function Leader({ rank, player, label, stat, max, detail }: { rank: number; player: string; label: string; stat: number; max: number; detail: string }) { return <Link href={`/players/${playerSlug(player)}`} className="vd-leader"><span className="vd-rank">{rank}</span><PlayerAvatar name={player} className="vd-player-avatar" disableHover /><div><b>{label}</b><small>{detail}</small></div><div className="vd-leader-bar"><i style={{ width: `${stat / max * 100}%` }} /></div><strong>{stat}</strong></Link>; }
function StadiumSketch() { return <svg className="vd-stadium-sketch" viewBox="0 0 230 65" aria-hidden="true"><ellipse cx="115" cy="33" rx="94" ry="25" fill="none" stroke="currentColor" strokeWidth="1.3" /><ellipse cx="115" cy="32" rx="73" ry="16" fill="none" stroke="currentColor" strokeWidth=".8" /><ellipse cx="115" cy="32" rx="51" ry="12" fill="none" stroke="currentColor" strokeWidth=".7" /><path d="M22 32v15q94 36 186 0V32M28 43q87 29 174 0M46 24v23M70 14v22M160 14v22M184 24v23M108 27h14v10h-14zM40 6v20M34 6h12M190 6v20M184 6h12" fill="none" stroke="currentColor" strokeWidth=".8" /></svg>; }
