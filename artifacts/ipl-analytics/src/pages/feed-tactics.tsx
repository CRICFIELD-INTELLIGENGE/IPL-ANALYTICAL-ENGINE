import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "@/components/site-link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeftRight, ArrowRight, BarChart3, Bookmark, Brain, Crosshair, Download, Flame, Gavel, History, MapPin, Percent, RefreshCw, Save, Swords, Target, Trophy, TrendingUp, Users, X, Zap } from "lucide-react";
import { Layout } from "@/components/layout";
import { PlayerAvatar } from "@/components/player-avatar";
import { LibraryMedia } from "@/components/dugout/franchise-library";
import { TEAM_REGISTRY } from "@/lib/team-context";
import { HUB_TEAMS, type HubTeam } from "@/lib/ipl-2027";
import { readSaved } from "@/lib/auction-plan";
import { venueImage, venueSlug, venueHref as venueDetailHref } from "@/lib/aggregates";
import { ApiError, readParams, writeParams } from "@/lib/discovery-api";
import { fetchCatalog, fetchOpposition, fetchTeamMatchup, type MatchupWindow, type PhaseBattle, type PlayerBattle, type PressureCard, type Record3, type TeamMatchup } from "@/lib/sim-api";
import { getV2Index } from "@/lib/editorial-v2";
import "./feed-tactics.css";

interface MatchPlan { team: HubTeam; opponent: HubTeam; venue: string; season: number; notes: string; fielders: string[] }
interface SavedPlan extends MatchPlan { id: string; name: string; savedAt: string; winProbability: number | null }
const WORKSPACE = "cf:tactics-workspace:v1";
const SAVED = "cf:tactics-scenarios:v1";
const DEFAULT: MatchPlan = { team: "RCB", opponent: "CSK", venue: "", season: 0, notes: "", fielders: [] };
const WINDOWS: [MatchupWindow, string][] = [["1", "Last season"], ["3", "Last 3 seasons"], ["5", "Last 5 seasons"], ["all", "All seasons"]];
const PHASE_META = [
  { icon: <Zap />, blurb: "Intent, swing and early breakthroughs." },
  { icon: <Target />, blurb: "Control, rotation and momentum building." },
  { icon: <Flame />, blurb: "Execution, finishing and composure." },
];
const LAB_TABS = ["Tools", "Fielding map", "Economy by phase"] as const;
const FIELDERS = [ { name: "Slip", x: 58, y: 31 }, { name: "Third man", x: 74, y: 15 }, { name: "Point", x: 85, y: 40 }, { name: "Cover", x: 80, y: 65 }, { name: "Mid-off", x: 61, y: 78 }, { name: "Mid-on", x: 39, y: 78 }, { name: "Midwicket", x: 19, y: 65 }, { name: "Square leg", x: 16, y: 40 }, { name: "Fine leg", x: 26, y: 15 }, { name: "Deep cover", x: 92, y: 70 }, { name: "Long-on", x: 32, y: 93 } ];
const teamCode =(s: string | null, fallback: HubTeam) => HUB_TEAMS.includes(s as HubTeam) ? s as HubTeam : fallback;
const f1 = (x: number | null | undefined) => (x == null ? "—" : x.toFixed(1));
const f0 = (x: number | null | undefined) => (x == null ? "—" : x.toFixed(0));
const wl = (r: Record3) => `${r.won} – ${r.lost}`;
const winPct = (r: Record3) => (r.won + r.lost ? (r.won / (r.won + r.lost)) * 100 : null);
const accent = (t: string): CSSProperties => ({ ["--c" as string]: TEAM_REGISTRY[t as HubTeam]?.accent ?? "#3aa8ff" });

function initialPlan(): MatchPlan {
  const stored = { ...DEFAULT, ...readSaved<Partial<MatchPlan>>(WORKSPACE, {}) };
  const p = readParams();
  const team = teamCode(p.get("team"), teamCode(stored.team, "RCB"));
  const candidate = teamCode(p.get("opp"), teamCode(stored.opponent, "CSK"));
  const opponent = candidate === team ? team === "CSK" ? "RCB" : "CSK" : candidate;
  const season = Number(p.get("season") ?? stored.season);
  return { ...stored, team, opponent, venue: p.get("venue") ?? stored.venue, season: Number.isFinite(season) ? season : 0 };
}

export default function FeedTacticsPage() {
  const [plan, setPlan] = useState<MatchPlan>(initialPlan);
  const [saved, setSaved] = useState<SavedPlan[]>(() => readSaved(SAVED, []));
  const [window, setWindow] = useState<MatchupWindow>("3");
  const lens = "season" as const;
  const [panel, setPanel] = useState<"saved" | "notes" | "compare" | null>(null);
  const [status, setStatus] = useState("");
  const [labTab, setLabTab] = useState<(typeof LAB_TABS)[number]>("Tools");
  const catalog = useQuery({ queryKey: ["decision-catalog"], queryFn: fetchCatalog, staleTime: 3600000, retry: 2 });
  const season = plan.season || catalog.data?.latestSeason || 2026;
  const venues = catalog.data?.venues ?? [];
  const venue = venues.find(v => v.key === plan.venue || (plan.venue && venueSlug(v.name) === venueSlug(plan.venue.replace(/-/g, " "))))?.key || plan.venue || venues.find(v => /chinnaswamy/i.test(v.name))?.key || "";
  const selectedVenue = venues.find(v => v.key === venue);
  const report = useQuery({ queryKey: ["opposition", plan.team, plan.opponent, venue, season], queryFn: () => fetchOpposition(plan.team, plan.opponent, venue || undefined, season), enabled: Boolean(catalog.data) && plan.team !== plan.opponent, staleTime: 600000, retry: (n, e) => !(e instanceof ApiError && e.code) && n < 2 });
  const matchup = useQuery({ queryKey: ["team-matchup", plan.team, plan.opponent, venue, window, lens], queryFn: () => fetchTeamMatchup(plan.team, plan.opponent, venue || undefined, window, lens), enabled: plan.team !== plan.opponent, staleTime: 600000, retry: 2, placeholderData: prev => prev });
  const noSquad = report.error instanceof ApiError && report.error.code === "squad_unavailable" && !matchup.isError;
  const r = report.data;
  const d = matchup.data && matchup.data.team.short === plan.team && matchup.data.opponent.short === plan.opponent ? matchup.data : null;
  const win = r?.winProbability;
  const profile = r?.venueProfile;
  const theme = TEAM_REGISTRY[plan.team];
  const rival = TEAM_REGISTRY[plan.opponent];
  const vImage = venueImage(selectedVenue?.name) || "/venue-images/m chinnaswamy stadium.webp";
  const context = new URLSearchParams({ team: plan.team, opp: plan.opponent, venue, season: String(season), scenario: "tactical-board" }).toString();
  const engine = (path: string) => `${path}?${context}`;
  const simulator = `/ai-analyst/strategy-sim?${new URLSearchParams({ bowl: plan.team, bat: plan.opponent, venue, season: String(season), scenario: "tactical-board" })}`;
  const weakest = r?.batters.find(b => b.trapSignificant)?.name;
  const weaknessHref = `/ai-analyst/weakness?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(context)), ...(weakest ? { player: weakest } : {}) })}`;
  useEffect(() => {
    try { localStorage.setItem(WORKSPACE, JSON.stringify(plan)); } catch { /* Keep the current in-memory workspace usable. */ }
  }, [plan]);
  const update = (patch: Partial<MatchPlan>) => {
    const next = { ...plan, ...patch };
    if (next.team === next.opponent) next.opponent = HUB_TEAMS.find(t => t !== next.team)!;
    setPlan(next);
    writeParams({ team: next.team, opp: next.opponent, venue: next.venue || venue, season: next.season || season });
  };
  const saveScenario = () => {
    const item: SavedPlan = { ...plan, venue, season, id: crypto.randomUUID(), name: `${plan.team} vs ${plan.opponent}`, savedAt: new Date().toISOString(), winProbability: win?.overall ?? null };
    const next = [item, ...saved].slice(0, 20);
    try { localStorage.setItem(SAVED, JSON.stringify(next)); setSaved(next); setStatus("Match plan saved in this browser."); setPanel("saved"); }
    catch { setStatus("Could not save: browser storage is unavailable."); }
  };
  const loadScenario = (s: SavedPlan) => { update({ team: s.team, opponent: s.opponent, venue: s.venue, season: s.season, notes: s.notes, fielders: s.fielders }); setStatus(`Loaded ${s.name}.`); };
  const download = () => {
    const blob = new Blob([JSON.stringify({ ...plan, venue, season, savedAt: new Date().toISOString(), historicalModel: r ? { winProbability: r.winProbability, tacticalOverview: r.tacticalOverview, rotation: r.rotation } : null }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `cricfield-${plan.team}-${plan.opponent}-tactics.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Match plan exported as JSON.");
  };
  const analyse = () => { report.refetch(); matchup.refetch(); document.getElementById("tb-snapshot")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const stories = getV2Index().filter(a => (a.franchise === plan.team || a.franchise === plan.opponent) && (a.aspect === "tactical" || a.aspect === "data-science")).slice(0, 16);

  return <Layout hideRightPanel><div className="tactical-board">
    <section className="tb-hero">
      <img className="tb-hero-art" src="/assets/tactical-board-hero.png" alt="Illustrated cricket analyst studying tactical boards in a floodlit stadium" />
      <div className="tb-hero-shade" />
      <div className="tb-hero-copy"><span className="tb-edition">IPL 2027</span><h1>THE TACTICAL <em>BOARD</em></h1><h2>Data. Decisions. Match-ups. Winning plans.</h2></div>
      <div className="tb-hero-vs">
        <div style={accent(plan.team)}><img src={theme.logoImg} alt="" /><b>{plan.team}</b></div><span>VS</span><div style={accent(plan.opponent)}><img src={rival.logoImg} alt="" /><b>{plan.opponent}</b></div>
        <p>IPL 2027 · Match Planning</p>
      </div>
    </section>

    <section className="tb-command tb-panel" aria-label="Matchup command bar">
      <h2>MATCHUP<br />COMMAND BAR</h2>
      <TeamSelect label="Team A" value={plan.team} onChange={team => update({ team })} />
      <button className="tb-swap" aria-label="Swap teams" onClick={() => update({ team: plan.opponent, opponent: plan.team })}><ArrowLeftRight size={18} /></button>
      <TeamSelect label="Team B" value={plan.opponent} onChange={opponent => update({ opponent })} />
      <label className="tb-field wide"><span>Venue</span><div><MapPin size={14} /><select value={venue} onChange={e => update({ venue: e.target.value })}>{venues.map(v => <option key={v.key} value={v.key}>{v.name}</option>)}</select></div></label>
      <label className="tb-field"><span>Timeframe</span><div><BarChart3 size={14} /><select value={window} onChange={e => setWindow(e.target.value as MatchupWindow)}>{WINDOWS.map(([w, l]) => <option key={w} value={w}>{l}</option>)}</select></div></label>
      <button className="tb-cta" onClick={analyse} disabled={matchup.isFetching}>{matchup.isFetching ? <RefreshCw size={14} className="animate-spin" /> : null}Analyze Matchup <ArrowRight size={15} /></button>
    </section>
    {noSquad ? <div className="tb-status" role="alert">{plan.team} or {plan.opponent} has no {season} squad on record (the franchise may not have existed yet).<button onClick={() => update({ season: catalog.data?.latestSeason ?? 0 })}>Use {catalog.data?.latestSeason ?? "latest"} squads <RefreshCw size={12} /></button></div>
    : (catalog.isError || report.isError || matchup.isError) && <div className="tb-status" role="alert">{catalog.isError ? "The match catalogue could not load." : "Some match intelligence could not load for this selection."}<button onClick={() => { catalog.refetch(); report.refetch(); matchup.refetch(); }}>Try again <RefreshCw size={12} /></button></div>}
    {status && <div role="status" className="tb-status">{status}<button onClick={() => setStatus("")} aria-label="Dismiss notification"><X size={13} /></button></div>}

    <div className="tb-layout">
      <div className="tb-main">
        <Panel id="tb-snapshot" title="MATCHUP SNAPSHOT" sub={`Key context for ${plan.team} vs ${plan.opponent}${d ? ` · ${d.window.label}` : ""}`}>
          <div className="tb-snapshot">
            <Kpi icon={<Percent />} label="Model win %">{win ? <div className="tb-win"><div><b>{win.overall.toFixed(0)}%</b><small>{plan.team}</small></div><Donut value={win.overall} a={theme.accent} b={rival.accent} /><div><b>{(100 - win.overall).toFixed(0)}%</b><small>{plan.opponent}</small></div></div> : <p className="tb-empty">{report.isError ? "Model unavailable" : "Simulating…"}</p>}<small>{win ? `${season} squads · ${win.sims.toLocaleString()} sims` : ""}</small></Kpi>
            <Kpi icon={<Swords />} label="Head-to-head (all time)">{d ? <><strong>{wl(d.headToHead.allTime)}</strong><small>{lead(d.headToHead.allTime, plan.team, plan.opponent)} · {d.headToHead.allTime.played} matches</small></> : <Dots />}</Kpi>
            <Kpi icon={<MapPin />} label={`At ${shortVenue(d?.venue?.name ?? selectedVenue?.name)}`}>{d?.headToHead.atVenue ? d.headToHead.atVenue.played ? <><strong>{wl(d.headToHead.atVenue)}</strong><small>{plan.team} v {plan.opponent} · {d.headToHead.atVenue.played} matches</small></> : <><strong>—</strong><small>Never met here</small></> : d ? <><strong>—</strong><small>Pick a venue</small></> : <Dots />}</Kpi>
            <Kpi icon={<TrendingUp />} label="Pressure edge">{d ? <PressureEdge d={d} /> : <Dots />}</Kpi>
            <Kpi icon={<History />} label="Last meeting">{d ? d.headToHead.lastMeetings[0] ? <LastMeeting m={d.headToHead.lastMeetings[0]} /> : <><strong>—</strong><small>No completed meeting</small></> : <Dots />}</Kpi>
            <Kpi icon={<Trophy />} label={d ? d.window.label : "Window record"}>{d ? <><strong>{wl(d.headToHead.window)}</strong><small>{plan.team} v {plan.opponent} in window</small></> : <Dots />}</Kpi>
          </div>
        </Panel>

        <Panel title="PHASE BATTLE MATRIX" sub="Phase-wise matchup: batting vs bowling, run rate per over.">
          {d ? <div className="tb-phases">{d.phaseBattles.ab.phases.map((p, i) => <PhaseCard key={p.key} i={i} ab={p} ba={d.phaseBattles.ba.phases[i]} team={plan.team} opp={plan.opponent} />)}</div> : <Loading q={matchup} />}
        </Panel>

        <Panel className="tb-fill" title="PICK ANY DUEL" sub="Any IPL batter against any IPL bowler, ball by ball.">
          {d ? <AnyDuel key={`${plan.team}-${plan.opponent}`} initial={topBattle(d)} /> : <Loading q={matchup} />}
        </Panel>
      </div>

      <aside className="tb-rail">
        <Panel title="VENUE INTELLIGENCE" action={<Link href={selectedVenue ? venueDetailHref(selectedVenue.name) : "/venues"} className="tb-more">Venue page <ArrowRight size={12} /></Link>}>
          <Link href={selectedVenue ? venueDetailHref(selectedVenue.name) : "/venues"} className="tb-venue-id"><img src={vImage} alt="" /><div><b>{selectedVenue?.name || "Choose a venue"}</b><small>{selectedVenue?.city ?? ""} · historical profile</small></div></Link>
          <div className="tb-venue-stats"><Mini label="Matches" value={profile?.matches?.toString() ?? "—"} /><Mini label="Avg 1st inns" value={f0(profile?.avgFirstInnings)} /><Mini label="Pace econ" value={profile?.paceEconomy?.toFixed(2) ?? "—"} /><Mini label="Chasing win%" value={profile?.chasingWinPct == null ? "—" : `${profile.chasingWinPct.toFixed(0)}%`} /></div>
          {profile && <p className="tb-venue-take"><Brain size={15} /><span><b>Venue take:</b> {venueTake(profile)}</span></p>}
        </Panel>
        <Panel className="tb-fill" title="TACTICAL INSIGHTS" sub="Key, actionable insights.">
          {r ? <ul className="tb-insights">{[...r.tacticalOverview.slice(0, 4), ...(d?.vulnerabilities.slice(2, 3).map(v => `Weakness: ${v.title}. ${v.evidence}`) ?? [])].map(t => <Insight key={t} text={t} />)}</ul> :<p className="tb-empty">{report.isError ? "No briefing for this matchup." : "Building the briefing…"}</p>}
        </Panel>
      </aside>
    </div>

    <div className="tb-trio">
      <Panel title="PRESSURE PERFORMANCE" sub="High-pressure balls and close games.">
        {d ? <div className="tb-pressure">{[[plan.team, d.pressure.team], [plan.opponent, d.pressure.opponent]].map(([t, c]) => <PressureTile key={t as string} team={t as string} c={c as PressureCard} />)}</div> : <Loading q={matchup} />}
      </Panel>
      <Panel title="TACTICAL VULNERABILITIES" sub="Evidence-backed weaknesses to target.">
        {d ? d.vulnerabilities.length ? <div className="tb-vulns">{d.vulnerabilities.slice(0, 2).map(v => <div key={v.title} className="tb-vuln"><AlertTriangle size={16} /><b>{v.title}</b><small>{v.evidence}</small><span className={v.severity === "High" ? "high" : "medium"}>{v.severity.toUpperCase()}</span></div>)}</div> : <p className="tb-empty">No weakness in this window clears the sample thresholds. Nothing is shown rather than a guess.</p> : <Loading q={matchup} />}
      </Panel>
      <Panel title="QUICK TOOLS">
        <div className="tb-tools">
          <Tool icon={<Crosshair />} label="Run Matchup (AI)" href={engine("/ai-analyst/opposition-map")} />
          <Tool icon={<Gavel />} label="Auction Watchlist" href={`/feed/auction?team=${plan.team}`} />
          <Tool icon={<Users />} label="Squad Explorer" href={engine("/ai-analyst/squad-dna")} />
          <Tool icon={<Target />} label="Scenario Builder" href={simulator} />
          <Tool icon={<Brain />} label="Player Intelligence" href={weaknessHref} />
          <Tool icon={<TrendingUp />} label="Compare Scenarios" onClick={() => setPanel(panel === "compare" ? null : "compare")} />
        </div>
        <div className="tb-workspace"><button onClick={saveScenario}><Save size={13} /> Save plan</button><button onClick={() => setPanel(panel === "saved" ? null : "saved")}><Bookmark size={13} /> Saved ({saved.length})</button><button onClick={() => setPanel(panel === "notes" ? null : "notes")}>Notes</button><button onClick={download}><Download size={13} /> Export</button></div>
        {panel === "notes" && <textarea aria-label="Match-up planning notes" placeholder="Bowling rotations, matchup traps, alternative plans…" value={plan.notes} onChange={e => setPlan({ ...plan, notes: e.target.value })} />}
        {panel === "saved" && <div className="tb-list">{saved.map(s => <button key={s.id} onClick={() => loadScenario(s)}><span>{s.name}<small>{s.season} · {s.venue || "Neutral"}</small></span><ArrowRight size={12} /></button>)}{!saved.length && <p className="tb-empty">No scenarios saved yet.</p>}</div>}
        {panel === "compare" && <div className="tb-list">{saved.slice(0, 3).map(s => <div key={s.id}><span>{s.name}<small>{s.season} · {s.venue || "Neutral"}</small></span><b>{s.winProbability == null ? "—" : `${s.winProbability.toFixed(0)}%`}</b></div>)}{saved.length < 2 && <p className="tb-empty">Save at least two plans to compare their model estimates.</p>}</div>}
      </Panel>
    </div>

    <div className="tb-layout">
      <div className="tb-main">
        <Panel title="STRATEGY LAB" sub="Advanced tools to plan, test and refine your match strategy." action={<div className="tb-seg">{LAB_TABS.map(t => <button key={t} className={labTab === t ? "on" : ""} onClick={() => setLabTab(t)}>{t}</button>)}</div>}>
          {labTab === "Fielding map" ? <div className="tb-field-workspace"><FieldBoard selected={plan.fielders} onToggle={name => update({ fielders: plan.fielders.includes(name) ? plan.fielders.filter(f => f !== name) : plan.fielders.length < 9 ? [...plan.fielders, name] : plan.fielders })} /><div><h3>Build your field</h3><p>{plan.fielders.length} / 9 outfield positions selected</p><p>An illustrative planning canvas. Tap a position to place or remove a fielder. Saved with your plan.</p><button className="tb-text-link" onClick={() => update({ fielders: [] })}>Reset field <RefreshCw size={11} /></button><small>Bowler and wicketkeeper excluded. This canvas does not enforce competition field restrictions.</small></div></div>
          : labTab === "Economy by phase" ? <div className="tb-field-workspace">{r ? <PhaseChart values={r.rotation.map(p => ({ label: p.phase, value: p.expectedEconomy }))} /> : <p className="tb-empty">{report.isError ? "Model unavailable for this matchup." : "Building the bowling plan…"}</p>}<div><h3>{plan.team} bowling plan vs {plan.opponent}</h3>{r ? <ul className="tb-plan-list">{r.rotation.map(p => <li key={p.phase}><b>{p.phase} ({p.overs})</b><span>{p.bowlers.map(b => b.name).join(", ")}</span><small>{p.mission}</small></li>)}</ul> : null}<small>Model expectation from {season} squads, runs per over. Not a forecast.</small></div></div>
          : <div className="tb-lab">
            <LabCard n="01" title="STRATEGY SIMULATOR" text="Simulate match scenarios and result probabilities." image="/suresh-raina-transparent.png" tone="green" href={simulator} action="Run Simulation" />
            <LabCard n="02" title="OPPOSITION EXPLOIT" text="Find and exploit opponent weaknesses with data." image="/virat-kohli-transparent.png" tone="blue" href={engine("/ai-analyst/opposition-map")} action="Explore Exploits" />
            <LabCard n="03" title="CAPTAIN’S DECISION REPLAY" text="Replay key scenarios and test alternate calls." image="/msd-transparent.png" tone="purple" href="/ai-analyst/decision-replay" action="Watch Replay" />
            <LabCard n="04" title="ALTERNATE XI ENGINE" text="Reconstruct an innings and explore a different ending." image="/sanju-samson-transparent.png" tone="teal" href="/ai-analyst/alt-universe" action="Build XI" />
            <LabCard n="05" title="HIDDEN WEAKNESS DETECTOR" text="Uncover untapped vulnerabilities with pattern analysis." image="/tactical-yorker.jpg" tone="orange" href={weaknessHref} action="Detect Weaknesses" />
          </div>}
        </Panel>
      </div>

      <aside className="tb-rail">
        <Panel className="tb-stories-panel" title="LATEST TACTICAL STORIES" action={<Link href={`/dugout/${plan.team.toLowerCase()}`} className="tb-more">View All <ArrowRight size={12} /></Link>}>
          <div className="tb-stories-wrap"><div className="tb-stories">{stories.map(s => <Link href={`/dugout/articles/${s.slug}`} key={s.id}><div className="tb-story-img"><LibraryMedia imageId={s.id} title={s.title} accent={theme.accent} code={s.franchise} teamName={TEAM_REGISTRY[s.franchise as HubTeam]?.name ?? s.franchise} aspect={s.aspect} /></div><div><b>{s.title}</b><small>{s.aspect === "tactical" ? "Tactical analysis" : "Data story"} · {s.publishedDate}</small></div></Link>)}{!stories.length && <p className="tb-empty">No tactical stories for these teams yet.</p>}</div></div>
        </Panel>
      </aside>
    </div>
    {d && <details className="tb-method"><summary>How these numbers are calculated</summary><ul>{Object.entries(d.method).map(([k, v]) => <li key={k}>{v}</li>)}<li>Completed IPL matches only. The model win % comes from a separate simulation of {season} squads and is not a live forecast.</li></ul></details>}
  </div></Layout>;
}

function Panel({ id, className = "", title, sub, action, children }: { id?: string; className?: string; title: string; sub?: string; action?: ReactNode; children: ReactNode }) {
  return <section id={id} className={`tb-panel tb-block ${className}`}><div className="tb-head"><h2>{title}</h2>{sub && <span>{sub}</span>}{action && <div className="tb-head-action">{action}</div>}</div>{children}</section>;
}
function TeamSelect({ label, value, onChange }: { label: string; value: HubTeam; onChange: (t: HubTeam) => void }) {
  return <label className="tb-field"><span>{label}</span><div><img src={TEAM_REGISTRY[value].logoImg} alt="" /><select value={value} onChange={e => onChange(e.target.value as HubTeam)}>{HUB_TEAMS.map(t => <option key={t}>{t}</option>)}</select></div></label>;
}
function Kpi({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return <div className="tb-kpi"><div className="tb-kpi-head"><span>{icon}</span><small>{label}</small></div>{children}</div>;
}
function Dots() { return <p className="tb-empty">Loading…</p>; }
function Loading({ q }: { q: { isError: boolean } }) { return <p className="tb-empty">{q.isError ? "This section could not load." : "Reading every ball these teams have played…"}</p>; }
function Donut({ value, a, b }: { value: number; a: string; b: string }) {
  const c = 2 * Math.PI * 22;
  return <svg viewBox="0 0 56 56" className="tb-donut" aria-hidden><circle cx="28" cy="28" r="22" stroke={b} strokeWidth="7" fill="none" /><circle cx="28" cy="28" r="22" stroke={a} strokeWidth="7" fill="none" strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 28 28)" /></svg>;
}
function lead(r: Record3, a: string, b: string) { return r.won === r.lost ? "Level" : `${r.won > r.lost ? a : b} leads`; }
function shortVenue(name?: string) { return name ? name.split(",")[0].replace(/^(M\.?\s?|MA\s)/, "") : "venue"; }
function venueTake(p: { avgFirstInnings?: number | null; chasingWinPct?: number | null; paceEconomy?: number | null; spinEconomy?: number | null }) {
  const parts: string[] = [];
  if (p.avgFirstInnings != null) parts.push(`first innings average ${p.avgFirstInnings.toFixed(0)}`);
  if (p.chasingWinPct != null) parts.push(p.chasingWinPct >= 55 ? "chasing sides win more often" : p.chasingWinPct <= 45 ? "defending sides win more often" : "toss decisions split evenly");
  if (p.paceEconomy != null && p.spinEconomy != null) parts.push(`${p.spinEconomy < p.paceEconomy ? "spin" : "pace"} has been cheaper`);
  return parts.length ? parts.join("; ") + "." : "Not enough history.";
}
function LastMeeting({ m }: { m: TeamMatchup["headToHead"]["lastMeetings"][number] }) {
  return <><strong>{m.winner ?? "No result"}</strong><small>{m.winner ? `won${m.margin ? ` by ${m.margin}` : ""} · ` : ""}{m.date.replace(/\//g, "-")}</small></>;
}
function PressureEdge({ d }: { d: TeamMatchup }) {
  const a = winPct(d.pressure.team.results.close), b = winPct(d.pressure.opponent.results.close);
  if (a == null || b == null) return <><strong>—</strong><small>Too few close games</small></>;
  const diff = Math.round(a - b), side = diff >= 0 ? d.team.short : d.opponent.short;
  return <><strong>{diff === 0 ? "Even" : <>{side} <em>+{Math.abs(diff)}%</em></>}</strong><small>Win % in close games</small></>;
}
function PhaseCard({ i, ab, ba, team, opp }: { i: number; ab: PhaseBattle; ba: PhaseBattle; team: string; opp: string }) {
  const meta = PHASE_META[i] ?? PHASE_META[0];
  const score = (ab.edge === "batting" ? 1 : ab.edge === "bowling" ? -1 : 0) + (ba.edge === "bowling" ? 1 : ba.edge === "batting" ? -1 : 0);
  const unknown = ab.edge === "insufficient" && ba.edge === "insufficient";
  const edge = unknown ? null : score > 0 ? team : score < 0 ? opp : "Even";
  const tile = (t: string, role: string, rr: number | null) => <div className="tb-tile" style={accent(t)}><span><b>{t} {role}</b><small>{f1(rr)}</small></span><small>RR</small></div>;
  return <div className="tb-phase">
    <div className="tb-phase-head"><span>{meta.icon}</span><div><h3>{ab.label.toUpperCase()} <small>(Overs {ab.overs})</small></h3><p>{meta.blurb}</p></div></div>
    <div className="tb-vs-row">{tile(team, "Batting", ab.batting.runRate)}<i>vs</i>{tile(opp, "Bowling", ab.bowling.runRate)}</div>
    <div className="tb-vs-row">{tile(opp, "Batting", ba.batting.runRate)}<i>vs</i>{tile(team, "Bowling", ba.bowling.runRate)}</div>
    <div className={`tb-edge ${edge === "Even" ? "even" : ""}`} style={edge && edge !== "Even" ? accent(edge) : undefined}><TrendingUp size={15} /> {edge ? `Tactical Edge: ${edge}` : "Too few balls to call"}</div>
  </div>;
}
const h2hHref = (batter: string, bowler?: string) => `/stats?${new URLSearchParams({ tab: "head2head", p1: batter, ...(bowler ? { p2: bowler } : {}) })}`;
const topBattle = (d: TeamMatchup): PlayerBattle | undefined => (["ab", "ba"] as const).flatMap(k => [...d.playerBattles[k].batterWins, ...d.playerBattles[k].bowlerWins]).sort((x, y) => y.balls - x.balls)[0];

interface DuelResult { batter: string; bowler: string; runs: number; balls: number; dismissals: number; sr: number; dotPct: number; fours: number; sixes: number; bowlerType?: string; phaseSplit?: Record<"powerplay" | "middle" | "death", { runs: number; balls: number; wkts: number; sr: number }> }
const fetchJson = async <T,>(url: string): Promise<T | null> => { const r = await fetch(url); return r.ok && (r.headers.get("content-type") || "").includes("json") ? r.json() : null; };
/** Any batter vs any bowler in IPL history, the same ball-by-ball duel Stats → Head to Head uses. */
function AnyDuel({ initial }: { initial?: PlayerBattle }) {
  const [batter, setBatter] = useState(initial?.batter ?? "V Kohli");
  const [bowler, setBowler] = useState(initial?.bowler ?? "JJ Bumrah");
  const pool = useQuery({ queryKey: ["tactics-player-pool"], queryFn: () => fetchJson<{ batters: { player: string }[]; bowlers: { player: string }[] }>("/api/stats/query"), staleTime: 3600000 });
  const batters = pool.data?.batters.map(p => p.player) ?? [];
  const bowlers = pool.data?.bowlers.map(p => p.player) ?? [];
  const valid = batters.includes(batter) && bowlers.includes(bowler);
  const duel = useQuery({ queryKey: ["tactics-duel", batter, bowler], queryFn: () => fetchJson<DuelResult>(`/api/stats/matchup?${new URLSearchParams({ batter, bowler })}`), enabled: valid, staleTime: 600000 });
  const m = duel.data;
  return <div className="tb-duel">
    <div className="tb-duel-pick"><h3>Pick any duel</h3>
      <label><span>Batter</span><input list="tb-batters" value={batter} onChange={e => setBatter(e.target.value)} placeholder="Search batter…" /></label>
      <button className="tb-swap" aria-label="Swap batter and bowler" onClick={() => { setBatter(bowler); setBowler(batter); }}><ArrowLeftRight size={16} /></button>
      <label><span>Bowler</span><input list="tb-bowlers" value={bowler} onChange={e => setBowler(e.target.value)} placeholder="Search bowler…" /></label>
      <datalist id="tb-batters">{batters.map(p => <option key={p} value={p} />)}</datalist><datalist id="tb-bowlers">{bowlers.map(p => <option key={p} value={p} />)}</datalist>
    </div>
    <div className="tb-duel-body">
      <div className="tb-duel-faces"><Face name={batter} team="" role="Batter" /><span>vs</span><Face name={bowler} team="" role="Bowler" /></div>
      {!pool.data ? <p className="tb-empty">{pool.isError ? "The player list could not load." : "Loading every IPL player…"}</p>
        : !valid ? <p className="tb-empty">Pick a batter and a bowler from the list.</p>
        : !m ? <p className="tb-empty">{duel.isFetching ? "Reading every ball between them…" : "Could not load this duel."}</p>
        : !m.balls ? <p className="tb-empty">{batter} and {bowler} have never faced each other in the IPL.</p>
        : <div className="tb-duel-stats">
            <Mini label="Runs / balls" value={`${m.runs} / ${m.balls}`} /><Mini label="Dismissals" value={String(m.dismissals)} /><Mini label="Strike rate" value={f1(m.sr)} /><Mini label="Dot %" value={`${f0(m.dotPct)}%`} /><Mini label="4s / 6s" value={`${m.fours} / ${m.sixes}`} />
            {m.phaseSplit && <div className="tb-duel-phases">{(["powerplay", "middle", "death"] as const).map(k => <span key={k}><b>{k === "powerplay" ? "PP" : k === "middle" ? "Middle" : "Death"}</b>{m.phaseSplit![k].balls ? `${m.phaseSplit![k].runs} off ${m.phaseSplit![k].balls} · ${m.phaseSplit![k].wkts} out` : "—"}</span>)}</div>}
          </div>}
      <Link href={h2hHref(batter, bowler)} className="tb-more">Full head-to-head <ArrowRight size={12} /></Link>
    </div>
  </div>;
}
function Face({ name, team, role }: { name: string; team: string; role: string }) {
  return <div className="tb-face" style={accent(team)}><div className="tb-face-img"><PlayerAvatar name={name} className="w-full h-full" imgClassName="w-full h-full object-cover object-top" disableHover /></div><b>{name}</b><small>{team ? `${team} · ` : ""}{role}</small></div>;
}
function PressureTile({ team, c }: { team: string; c: PressureCard }) {
  const close = winPct(c.results.close);
  return <div className="tb-press" style={accent(team)}><div className="tb-press-head"><img src={TEAM_REGISTRY[team as HubTeam]?.logoImg} alt="" /><div><b>{team}</b><small>Under pressure</small></div></div>
    <div className="tb-press-stats"><Mini label="Batting RPO" value={f1(c.batting.pressure.runRate)} /><Mini label="Bowling econ" value={f1(c.bowling.pressure.runRate)} /><Mini label="Win% close games" value={close == null ? "—" : `${close.toFixed(0)}%`} /></div>
    <small className="tb-press-note">{c.batting.pressure.balls + c.bowling.pressure.balls} pressure balls · close games {c.results.close.played ? wl(c.results.close) : "—"}</small>
  </div>;
}
const INSIGHT_KINDS: [RegExp, string, string, ReactNode][] = [[/^win chance/i, "Win chance", "green", <Percent />], [/exploitable/i, "Exploit", "blue", <Crosshair />], [/death/i, "Death threat", "red", <Flame />], [/^head to head/i, "Head to head", "gold", <History />], [/^weakness/i, "Weakness", "orange", <AlertTriangle />]];
function Insight({ text }: { text: string }) {
  const [, tag, tone, icon] = INSIGHT_KINDS.find(([re]) => re.test(text)) ?? [null, "Insight", "blue", <Zap />];
  const body = text.replace(/^[^:]{1,30}:\s*/, "");
  const cut = body.search(/\.\s+[A-Z]/);
  const [head, rest] = cut > 0 ? [body.slice(0, cut + 1), body.slice(cut + 2)] : [body, ""];
  return <li className={`tb-insight ${tone}`}><i>{icon}</i><div><small>{tag}</small><b>{head}</b>{rest && <span>{rest}</span>}</div></li>;
}
function Mini({ label, value }: { label: string; value: string }) { return <div className="tb-mini"><small>{label}</small><b>{value}</b></div>; }
function Tool({ icon, label, href, onClick }: { icon: ReactNode; label: string; href?: string; onClick?: () => void }) {
  const body = <><span>{icon}</span><b>{label}</b><ArrowRight size={13} /></>;
  return href ? <Link href={href} className="tb-tool">{body}</Link> : <button className="tb-tool" onClick={onClick}>{body}</button>;
}
function FieldBoard({ selected, onToggle }: { selected: string[]; onToggle: (name: string) => void }) {
  return <svg className="tb-field-svg" viewBox="0 0 110 110" role="group" aria-label="Illustrative field placement canvas"><ellipse cx="55" cy="55" rx="49" ry="51" fill="#0c442f" stroke="#7ac75f" strokeWidth=".7" /><ellipse cx="55" cy="55" rx="31" ry="33" fill="none" stroke="#88b977" strokeDasharray="2 2" strokeWidth=".5" /><rect x="51" y="38" width="8" height="30" fill="#d9c591" opacity=".85" /><path d="M50 43h10M50 63h10" stroke="#eaf3e3" strokeWidth=".8" />{FIELDERS.map((f, i) => { const on = selected.includes(f.name); return <g key={f.name} role="button" tabIndex={0} aria-label={`${on ? "Remove" : "Place"} ${f.name}`} aria-pressed={on} onClick={() => onToggle(f.name)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(f.name); } }} style={{ cursor: "pointer" }}><title>{f.name}</title><circle cx={f.x} cy={f.y} r="6" fill={on ? "#e3263d" : "#0d1c33"} stroke="#d6efbc" strokeWidth=".5" /><text x={f.x} y={f.y + 1.5} textAnchor="middle" fontSize="3.5" fill="#e8eef7">{i + 1}</text></g>; })}</svg>;
}
function PhaseChart({ values }: { values: { label: string; value: number }[] }) {
  const finite = values.filter(v => Number.isFinite(v.value));
  const max = Math.max(12, ...finite.map(v => v.value));
  const pt = (i: number, v: number) => [45 + i * (150 / Math.max(1, finite.length - 1)), 95 - (v / max) * 75];
  return <svg className="tb-phase-chart" viewBox="0 0 230 120" role="img" aria-label="Expected economy by bowling phase"><path d="M25 10V95H220M25 55H220M25 15H220" stroke="#1d3456" strokeWidth=".6" fill="none" /><text x="8" y="98">0</text><text x="4" y="18">{max.toFixed(0)}</text>{finite.length > 1 && <polyline points={finite.map((v, i) => pt(i, v.value).join(",")).join(" ")} fill="none" stroke="#e3263d" strokeWidth="2" />}{finite.map((v, i) => { const [x, y] = pt(i, v.value); return <g key={v.label}><circle cx={x} cy={y} r="3" fill="#e3263d" /><text x={x} y={y - 8} textAnchor="middle">{v.value.toFixed(1)}</text><text x={x} y="111" textAnchor="middle">{v.label.replace(/overs/i, "").trim()}</text></g>; })}</svg>;
}
function LabCard({ n, title, text, image, tone, href, action }: { n: string; title: string; text: string; image: string; tone: string; href: string; action: string }) {
  return <Link href={href} className={`tb-labcard ${tone}`}><div className="tb-lab-top"><i>{n}</i><b>{title}</b></div><img src={image} alt="" /><p>{text}</p><span>{action} <ArrowRight size={13} /></span></Link>;
}
