/**
 * AUCTION NEXUS — the 2027 auction as a market. Ten rule-based franchise agents bid through the official
 * 39-set list 10,000 times (api-server/src/services/auction-nexus). This page only reads the published runs.
 */
import "./recruitment-workspace.css";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Dices, Flame, Gauge, Layers, Network, Search, Shuffle, Users } from "lucide-react";
import { Layout } from "@/components/layout";
import { useLiveTeams } from "@/lib/use-live-teams";
import { AuctionGlossary, AuctionTabs, auctionSection } from "@/components/auction/auction-guide";
import { TeamLists } from "@/components/auction/team-lists";
import { SourcedEvidence } from "@/components/auction/sourced-evidence";
import { ledgerBySr, useTargetLedger } from "@/lib/target-ledger";
import { Card, ErrorBanner, Loading, ModuleHeader, Pill, SectionTitle, Segmented, Select, Tile } from "@/components/decision/module-shell";
import { PlayerAvatar } from "@/components/player-avatar";
import { TeamLogo } from "@/components/team-logo";
import { CODE_NAMES, paletteForCode } from "@/lib/team-palette";
import { readParams, writeParams } from "@/lib/discovery-api";
import { ROLE_LABEL, cr, fetchNexus, fetchNexusRun, pct, type Nexus, type NexusPlayer } from "@/lib/auction-nexus";
import { PLANS, useTeamAuctionPlan, type PlanKey } from "@/lib/auction-plan-api";
import { useFranchiseRanks } from "@/lib/franchise-rank";
import { useFranchiseIntelligence } from "@/lib/franchise-intelligence-api";
import { inkOn, vivid } from "@/lib/squad-hq-model";
import { isTeamCode, useTeamTheme, type TeamCode } from "@/lib/team-context";
import { useScenarioEvents } from "@/lib/scenario-events";
import { apiPost } from "@/lib/discovery-api";
import { SetOpportunities } from "@/components/auction/set-opportunities";

const StrategyOverview = lazy(() => import("@/components/auction/strategy-overview"));
const PlaybookTimeline = lazy(() => import("@/components/auction/playbook-timeline"));
const RoleMatrix = lazy(() => import("@/components/auction/role-matrix"));
const CompetitionIndex = lazy(() => import("@/components/auction/competition-index"));
const ShowcaseCard = lazy(() => import("@/components/auction/player-showcase").then((m) => ({ default: m.ShowcaseCard })));
const AuctionPlayerPool = lazy(() => import("@/components/auction/auction-player-pool").then((m) => ({ default: m.AuctionPlayerPool })));
const LiveWarRoom = lazy(() => import("@/components/auction/live-war-room"));
const PlanVsActual = lazy(() => import("@/components/auction/plan-vs-actual"));

type Tab = "pool" | "live" | "actual" | "playbook" | "strategy" | "navigator" | "roles" | "competition" | "market" | "teams" | "sets" | "players";
const TIER_TONE: Record<string, "bad" | "info" | "neutral" | "good"> = { Hotcake: "bad", "High demand": "info", Selective: "neutral", "Low demand": "neutral" };
const accent = (t: string) => paletteForCode(t)?.accent ?? "#94a3b8";

export default function AuctionNexusPage() {
  const p = readParams();
  const [tab, setTab] = useState<Tab>((auctionSection(p.get("tab") ?? "")?.[0] as Tab) || "strategy");
  // One franchise across the site: this page follows the site-wide team, and a pick here updates it.
  const { selectedTeam, setSelectedTeam } = useTeamTheme();
  const [team, setTeamState] = useState(p.get("team") ?? selectedTeam ?? "MI");
  const setTeam = (t: string) => { setTeamState(t); if (isTeamCode(t)) setSelectedTeam(t); };
  useEffect(() => { const u = p.get("team"); if (u && isTeamCode(u)) setSelectedTeam(u); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (selectedTeam) { setTeamState(selectedTeam); writeParams({ team: selectedTeam }); } }, [selectedTeam]);
  // Player-finding sections can look across the whole league; team-plan sections always need one franchise.
  const [allTeams, setAllTeams] = useState(p.get("scope") === "all");
  const sel = allTeams ? "" : team; // "" = whole league
  const chooseTeam = (t: string) => { setAllTeams(false); setTeam(t); writeParams({ team: t, scope: null }); };
  // A role clicked on Auction Strategy: Navigator lists everyone for that team role, in list order.
  const [focus, setFocus] = useState<{ id: string; pos?: string } | null>(p.get("role") ? { id: p.get("role")! } : null);
  const [player, setPlayer] = useState<number | null>(p.get("player") ? Number(p.get("player")) : null);
  const q = useQuery({ queryKey: ["auction-nexus"], queryFn: fetchNexus, staleTime: 15_000, refetchInterval: 30_000, placeholderData: (prev) => prev });
  const events = useScenarioEvents();
  const scen = useQuery({ queryKey: ["auction-competition", events], queryFn: () => apiPost<{ players: { listSrNo: number; price: { p10: number; p50: number; p90: number; scenario: unknown } }[] }>("/api/auction-2027/competition", { events }), enabled: events.length > 0, staleTime: 30_000, placeholderData: (prev) => prev });
  // Saved what-if scenario: prices that moved with demand replace the simulated range; the baseline file is untouched.
  const merged = useMemo(() => {
    if (!q.data || !events.length || !scen.data) return q.data;
    const moved = new Map(scen.data.players.filter((x) => x.price.scenario).map((x) => [x.listSrNo, x.price]));
    return { ...q.data, players: q.data.players.map((x) => { const m = moved.get(x.id); return m && x.price ? { ...x, price: { ...x.price, p10: m.p10, p50: m.p50, p90: m.p90 } } : x; }) };
  }, [q.data, scen.data, events.length]);
  const n = useLiveTeams(merged);
  const byId = useMemo(() => new Map((n?.players ?? []).map((x) => [x.id, x])), [n]);
  const go = (t: Tab, extra: Record<string, string | null> = {}) => { setTab(t); writeParams({ tab: t, ...extra }); };
  const openPlayer = (id: number) => { setPlayer(id); go("players", { player: String(id) }); };

  const pickTeam = (t: string) => { setTeam(t); writeParams({ team: t }); };

  return (
    <Layout hideRightPanel>
      <div className="recruitment-workspace nexus-workspace pb-24 max-w-7xl mx-auto w-full min-w-0">
        {/* Header as at commit 3f09a3e. */}
        <ModuleHeader phase="IPL 2027 · Auction" title="Auction Nexus" tagline="Every player. Every franchise. Ten thousand simulated auctions." icon={<Network className="w-5 h-5 text-amber-400" />}>
          <Link href="/ai-analyst/auction-valuation" className="text-xs text-amber-300 hover:text-amber-200 underline-offset-2 hover:underline">Player valuations →</Link>
        </ModuleHeader>
        {events.length > 0 && <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300">Showing your what-if scenario ({events.length} result{events.length === 1 ? "" : "s"} entered in Live room, saved in this browser): plans, target lists, competition and prices use it. Official data is unchanged.</p>}
        {q.isError && <ErrorBanner error={q.error} />}
        {q.isLoading && <Loading label="Loading simulated auctions…" />}
        {n && (
          <div className="nexus-shell">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              <Tile label="Players for sale" value={String(n.market.candidates)} />
              <Tile label="Sale groups (sets)" value={String(n.market.sets)} />
              <Tile label="Squad places to fill" value={String(n.market.slots)} sub={`${n.market.overseasSlots} overseas`} />
              <Tile label="Money all 10 teams have" value={cr(n.market.purseLakh)} />
              <Tile label="Simulated auctions" value={n.runs.valid.toLocaleString("en-IN")} />
              <Tile label="Likely to be sold" value={`~${n.market.expectedSold}`} sub={`of ${n.market.candidates} players`} />
              <Tile label="Likely total spend" value={cr(n.market.expectedSpendLakh)} sub="typical simulated auction" />
            </div>
            <AuctionTabs value={tab} onChange={(t) => go(t)} team={team} />
            <section aria-label="Auction workspace" className="nexus-main space-y-4 min-w-0">
              <FranchiseBar n={n} team={team} all={allTeams} setTeam={(t) => { if (t) chooseTeam(t); else { setAllTeams(true); writeParams({ scope: "all" }); } }} />
            {allTeams && NEEDS_TEAM.has(tab) && <PickTeam n={n} onPick={chooseTeam} />}
            {!(allTeams && NEEDS_TEAM.has(tab)) && <>
            {tab === "strategy" && <Strategy n={n} team={team} playerSrNo={player} onPlaybook={() => { go("playbook"); window.scrollTo({ top: 0 }); }} onRole={(id, pos) => { setFocus({ id, pos }); go("roles", { role: id }); window.scrollTo({ top: 0 }); }} />}
            {tab === "playbook" && <Suspense fallback={<Loading label="Loading strategy playbook…" />}>
              <button type="button" className="min-h-11 px-3 text-sm font-semibold underline underline-offset-4" onClick={() => { go("strategy", { team }); window.scrollTo({ top: 0 }); }}>View {team} strategy routes</button>
              <div style={{ "--team-accent": vivid(accent(team)) } as React.CSSProperties}><PlaybookTimeline team={team} teamName={CODE_NAMES[team] ?? team} /></div>
            </Suspense>}
            {tab === "live" && <Suspense fallback={<Loading label="Loading live war room…" />}><LiveWarRoom players={n.players} team={team} /></Suspense>}
            {tab === "actual" && <Suspense fallback={<Loading label="Loading comparison…" />}><PlanVsActual team={allTeams ? undefined : team} /></Suspense>}
            {tab === "pool" && <Suspense fallback={<Loading label="Loading player pool…" />}><AuctionPlayerPool key={allTeams ? "all" : team} initialLot={Number(readParams().get("lot")) || null} initialTeam={allTeams ? undefined : team} onLot={(lot) => writeParams({ lot })} /></Suspense>}
            {tab === "competition" && <Suspense fallback={<Loading label="Loading competition index…" />}><CompetitionIndex open={openPlayer} team={sel} onPosition={(pos, t) => { chooseTeam(t); setFocus({ id: "", pos }); go("roles", { team: t }); window.scrollTo({ top: 0 }); }} /></Suspense>}
            {(tab === "roles" || tab === "navigator") && <Suspense fallback={<Loading label="Loading role matrix…" />}><RoleMatrix open={openPlayer} team={allTeams ? "" : team} focus={focus} onClearFocus={() => { setFocus(null); writeParams({ role: null }); }} /></Suspense>}
            {tab === "market" && <Market n={n} team={sel} open={openPlayer} pickTeam={(t) => { chooseTeam(t); go("teams", { team: t }); }} />}
            {tab === "teams" && (allTeams ? <LeagueTable n={n} onPick={chooseTeam} /> : <Teams n={n} team={team} byId={byId} open={openPlayer} />)}
            {tab === "sets" && <Sets n={n} team={sel} byId={byId} open={openPlayer} />}
            {tab === "players" && <PriceLab n={n} team={sel} id={player} setId={(id) => { setPlayer(id); writeParams({ player: id ? String(id) : null }); }} />}
            </>}
              <AuctionGlossary />
            </section>
          </div>
        )}
      </div>
    </Layout>
  );
}

function PlayerLine({ x, onClick, right }: { x: NexusPlayer; onClick: () => void; right?: React.ReactNode }) {
  return (
    <button onClick={onClick} className="nexus-player-line w-full flex items-center gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:border-amber-400/50 px-3 py-2 text-left min-w-0">
      <div className="w-9 h-9 shrink-0 rounded-lg overflow-hidden bg-slate-200 dark:bg-white/10"><PlayerAvatar pool="auction-2027" name={x.name} auctionLot={x.id} className="w-full h-full" imgClassName="w-full h-full object-cover object-top" disableHover /></div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{x.name}</div>
        <div className="text-[11px] text-slate-500 dark:text-muted-foreground truncate">{x.set} · {x.role.toLowerCase()} · {x.overseas ? x.country : "India"} · reserve {cr(x.reserve)}</div>
      </div>
      {right}
    </button>
  );
}
const PriceRange = ({ x }: { x: NexusPlayer }) => x.tier === "Withdrawn" ? (
  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Withdrawn</span>
) : (
  <div className="text-right shrink-0">
    <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">{x.price ? cr(x.price.p50) : `${cr(x.reserve)}`}</div>
    <div className="text-[10px] text-slate-500 dark:text-muted-foreground tabular-nums">{x.price ? `${cr(x.price.p10)}–${cr(x.price.p90)}` : "reserve · likely unsold"}</div>
  </div>
);
const Buyers = ({ x, n = 3 }: { x: NexusPlayer; n?: number }) => (
  <div className="flex gap-1 shrink-0">{x.buyers.slice(0, n).map((b) => <span key={b.team} title={`${b.team} buys in ${pct(b.share)} of runs`} className="rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: accent(b.team) }}>{b.team} {pct(b.share)}</span>)}</div>
);

// ---- Market ----------------------------------------------------------------------------------------
function Market({ n, team, open, pickTeam }: { n: Nexus; team: string; open: (id: number) => void; pickTeam: (t: string) => void }) {
  const [cohort, setCohort] = useState<"all" | "indian" | "overseas" | "uncapped">("all");
  const hot = n.players.filter((x) => (!team || x.buyers.some((b) => b.team === team)) && (cohort === "all" || (cohort === "indian" ? !x.overseas : cohort === "overseas" ? x.overseas : x.capped === "Uncapped"))).sort((a, b) => b.heat - a.heat || b.sold - a.sold).slice(0, 10);
  const gems = n.players
    .filter((x) => {
      const f = team ? x.fit[team] : null;
      const fitsNeed = team ? Boolean(f?.enters || (f && f.rpm >= 0)) : Object.values(x.fit).some((v) => v.enters || v.rpm >= 0);
      return fitsNeed && x.sold < 0.65 && x.sold > 0;
    })
    .sort((a, b) => a.sold - b.sold || (b.id > 87 ? 1 : 0) - (a.id > 87 ? 1 : 0))
    .slice(0, 8);
  const roles = n.roles.filter((r) => r !== "unknown" && r !== "bowler");
  const maxNeed = Math.max(1, ...n.teams.flatMap((t) => roles.map((r) => t.need[r] ?? 0)));
  return (
    <div className="grid lg:grid-cols-5 gap-5">
      <Card className="lg:col-span-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionTitle icon={<Flame className="w-4 h-4 text-rose-400" />} title="Hotcake radar" sub="most contested players" />
          <Segmented label="Cohort" value={cohort} onChange={setCohort} options={[{ value: "all", label: "All" }, { value: "indian", label: "Indian" }, { value: "overseas", label: "Overseas" }, { value: "uncapped", label: "Uncapped" }]} />
        </div>
        <div className="mt-3 space-y-2">
          {hot.map((x) => <PlayerLine key={x.id} x={x} onClick={() => open(x.id)} right={<div className="flex items-center gap-3"><div className="hidden sm:block"><Buyers x={x} n={2} /></div><PriceRange x={x} /></div>} />)}
        </div>
      </Card>
      <div className="lg:col-span-2 space-y-5">
        <Card>
          <SectionTitle icon={<Gauge className="w-4 h-4 text-amber-400" />} title="Role gaps" sub="open P0–P2 priority roles" />
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-[11px] tabular-nums">
              <thead><tr><th />{n.teams.map((t) => <th key={t.team} className="px-1 pb-1"><button onClick={() => pickTeam(t.team)} className="font-bold" style={{ color: accent(t.team) }}>{t.team}</button></th>)}</tr></thead>
              <tbody>
                {roles.map((r) => (
                  <tr key={r}>
                    <td className="sticky left-0 z-10 bg-white dark:bg-[#0b1220] pr-2 py-0.5 text-slate-500 dark:text-muted-foreground whitespace-nowrap">{ROLE_LABEL[r] ?? r}</td>
                    {n.teams.map((t) => { const v = t.need[r] ?? 0; return <td key={t.team} className="p-0.5"><div title={`${t.team}: ${v} open priority role${v === 1 ? "" : "s"} (${ROLE_LABEL[r] ?? r}); buys ${t.sim.roleBuys[r] ?? 0} on average in the simulation`} className="h-6 rounded flex items-center justify-center font-bold text-slate-900 dark:text-white" style={{ background: v ? `rgba(245, 158, 11, ${0.12 + 0.6 * v / maxNeed})` : "transparent" }}>{v || "·"}</div></td>; })}
                  </tr>
                ))}
                <tr><td className="pr-2 pt-1 text-slate-500 dark:text-muted-foreground">Purse</td>{n.teams.map((t) => <td key={t.team} className="text-center pt-1 font-semibold text-slate-700 dark:text-slate-200">{(t.purseLakh / 100).toFixed(0)}</td>)}</tr>
                <tr><td className="pr-2 text-slate-500 dark:text-muted-foreground">Slots</td>{n.teams.map((t) => <td key={t.team} className="text-center text-slate-700 dark:text-slate-200">{t.slots}<span className="text-slate-400">/{t.overseasSlots}</span></td>)}</tr>
              </tbody>
            </table>
            <div className="text-[10px] text-slate-500 dark:text-muted-foreground mt-1">Purse in ₹ Cr · slots / overseas slots</div>
          </div>
        </Card>
        {gems.length > 0 && (
          <Card>
            <SectionTitle icon={<Search className="w-4 h-4 text-emerald-400" />} title="Unsold gems" sub="Fit vacancies with low sale odds or wait-sequence timing — options for the think tank" />
            <div className="mt-3 space-y-2">{gems.map((x) => <PlayerLine key={x.id} x={x} onClick={() => open(x.id)} right={<span className="text-xs font-bold tabular-nums text-emerald-500">{pct(x.sold)} sold · {x.id > 87 ? "Wait / Accel" : "Value"}</span>} />)}</div>
          </Card>
        )}
      </div>
    </div>
  );
}

// ---- Franchises ------------------------------------------------------------------------------------
function Teams({ n, team, byId, open }: { n: Nexus; team: string; byId: Map<number, NexusPlayer>; open: (id: number) => void }) {
  const t = n.teams.find((x) => x.team === team) ?? n.teams[0];
  const roles = n.roles.filter((r) => r !== "bowler" && (t.need[r] ?? 0) > 0);
  const share = (id: number) => t.sim.targets.find((x) => x.id === id)?.share ?? 0;
  // Same mandates and Plan A/B/C as Squad HQ's Auction Strategy; the role view below is the fallback when that API is unreachable.
  const [pk, setPk] = useState<PlanKey>("A");
  const ap = useTeamAuctionPlan(t.team, "balanced", "", pk);
  const planInfo = PLANS.find((p) => p.key === pk)!;
  const mandates = ap.data?.plan.mandates.filter((m) => m.status === "open" && m.plans.length) ?? null;
  const plans = roles.map((r) => ({ r, picks: n.players.filter((x) => x.groups[0] === r || (r !== "bowler" && x.groups.includes(r))).map((x) => ({ x, s: x.buyers.find((b) => b.team === t.team)?.share ?? 0 })).filter((y) => y.s > 0).sort((a, b) => b.s - a.s).slice(0, 4) }));
  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-3 gap-5">
        <Card>
          <div className="flex items-center gap-3"><TeamLogo team={t.team} size="w-12 h-12" /><div><div className="font-display font-bold text-lg text-slate-900 dark:text-white">{t.team}</div><div className="text-xs text-slate-500 dark:text-muted-foreground">{t.squad} in squad · {t.overseas} overseas</div></div></div>
          <div className="grid grid-cols-2 gap-2 mt-4">
            <Tile label="Purse" value={cr(t.purseLakh)} />
            <Tile label="Slots" value={String(t.slots)} sub={`${t.overseasSlots} overseas`} />
            <Tile label="Likely spend" value={cr(t.sim.spend.p50)} sub={`${cr(t.sim.spend.p10)}–${cr(t.sim.spend.p90)}`} />
            <Tile label="Fills all 25" value={pct(t.sim.squad.full)} />
          </div>
          <div className="mt-4 text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">Past mini auctions</div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <Tile label="Buys" value={String(t.dna.buys)} sub={`${t.dna.auctions} auctions`} />
            <Tile label="Median buy" value={cr(t.dna.medianPriceLakh)} />
            <Tile label="Top buy share" value={t.dna.topBuyShare == null ? "—" : pct(t.dna.topBuyShare)} sub="of each auction's spend" />
            <Tile label="Overseas spend" value={t.dna.overseasSpendShare == null ? "—" : pct(t.dna.overseasSpendShare)} />
          </div>
        </Card>
        <Card className="lg:col-span-2">
          {mandates ? (<>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <SectionTitle icon={<Users className="w-4 h-4 text-amber-400" />} title="Auction priorities" sub={`Plan ${pk} target first, then who to go for if missed · % = runs in which ${t.team} signs him`} />
            <select value={pk} onChange={(e) => setPk(e.target.value as PlanKey)} aria-label="Recruitment plan" className="min-h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-100">
              {PLANS.map((p) => <option key={p.key} value={p.key}>Plan {p.key} · {p.name}</option>)}
            </select>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-muted-foreground">{planInfo.text} Budget split {planInfo.split}.</p>
          <div className="mt-3 grid sm:grid-cols-2 gap-4">
            {mandates.map((m) => (
              <div key={m.req.mandateId}>
                <div className="text-xs font-bold text-slate-900 dark:text-white mb-1.5"><span className="text-amber-500">{m.req.priority}</span> {m.req.role}</div>
                <div className="space-y-1.5">
                  {m.plans.slice(0, 3).map((c, i) => { const x = byId.get(c.srNo); const s = x?.buyers.find((b) => b.team === t.team)?.share ?? 0; return (
                    <button key={c.srNo} onClick={() => open(c.srNo)} className="w-full flex items-center gap-2 text-left text-xs rounded-lg bg-slate-50 dark:bg-white/5 px-2 py-1.5 hover:bg-amber-400/10">
                      <span className={`w-4 font-bold ${i ? "text-slate-400" : "text-amber-500"}`} title={i ? "If the plan target is missed" : `Plan ${pk} target`}>{i ? "↳" : pk}</span>
                      <span className="flex-1 truncate text-slate-800 dark:text-slate-100">{c.name}</span>
                      <span className="text-slate-500 dark:text-muted-foreground">{c.set}</span>
                      <span className="tabular-nums font-semibold text-right whitespace-nowrap" title={x?.price ? `Median price; 80% of runs ${cr(x.price.p10)}–${cr(x.price.p90)}` : "Almost never sold in the simulation: reserve price"}>{x?.price ? cr(x.price.p50) : x ? `${cr(x.reserve)} if picked` : "—"}</span>
                      <span className="tabular-nums w-9 text-right text-slate-500">{pct(s)}</span>
                    </button>); })}
                </div>
              </div>
            ))}
          </div>
          </>) : (<>
          <SectionTitle icon={<Users className="w-4 h-4 text-amber-400" />} title="Targets by role" sub={`Plan A → D, by how often ${t.team} buys them`} />
          <div className="mt-3 grid sm:grid-cols-2 gap-4">
            {plans.map(({ r, picks }) => (
              <div key={r}>
                <div className="text-xs font-bold text-slate-900 dark:text-white mb-1.5">{ROLE_LABEL[r] ?? r} <span className="font-normal text-slate-500 dark:text-muted-foreground">· {t.need[r]} short</span></div>
                <div className="space-y-1.5">
                  {picks.length ? picks.map(({ x, s }, i) => (
                    <button key={x.id} onClick={() => open(x.id)} className="w-full flex items-center gap-2 text-left text-xs rounded-lg bg-slate-50 dark:bg-white/5 px-2 py-1.5 hover:bg-amber-400/10">
                      <span className="w-4 font-bold text-amber-500">{"ABCD"[i]}</span>
                      <span className="flex-1 truncate text-slate-800 dark:text-slate-100">{x.name}</span>
                      <span className="text-slate-500 dark:text-muted-foreground">{x.set}</span>
                      <span className="tabular-nums font-semibold w-14 text-right">{x.price ? cr(x.price.p50) : cr(x.reserve)}</span>
                      <span className="tabular-nums w-9 text-right text-slate-500">{pct(s)}</span>
                    </button>
                  )) : <div className="text-xs text-slate-500 dark:text-muted-foreground">No regular target in the runs</div>}
                </div>
              </div>
            ))}
          </div>
          </>)}
          <div className="mt-5 text-xs font-bold text-slate-900 dark:text-white">Most likely signings</div>
          <div className="mt-2 flex flex-wrap gap-1.5">{t.sim.targets.slice(0, 10).map((x) => { const pl = byId.get(x.id); return pl ? <button key={x.id} onClick={() => open(x.id)} className="rounded-full border border-slate-200 dark:border-white/10 px-2.5 py-1 text-[11px] hover:border-amber-400/60"><span className="text-slate-800 dark:text-slate-100">{pl.name}</span> <span className="tabular-nums text-slate-500">{pct(share(x.id))}</span></button> : null; })}</div>
        </Card>
      </div>
    </div>
  );
}

// ---- Sets ------------------------------------------------------------------------------------------
function Sets({ n, team, byId, open }: { n: Nexus; team: string; byId: Map<number, NexusPlayer>; open: (id: number) => void }) {
  const [sn, setSn] = useState(n.sets[0].setNo);
  const s = n.sets.find((x) => x.setNo === sn)!;
  const ranks = useFranchiseRanks()?.get(team);
  const rk = (id: number) => ranks?.get(id)?.rank ?? 999;
  const ps = s.players.map((id) => byId.get(id)!).sort((a, b) => (team ? rk(a.id) - rk(b.id) : 0) || b.heat - a.heat);
  const ledgerQ = useTargetLedger();
  const lsr = useMemo(() => ledgerBySr(ledgerQ.data), [ledgerQ.data]);
  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto pb-1">{n.sets.map((x) => (
        <button key={x.setNo} onClick={() => setSn(x.setNo)} aria-pressed={x.setNo === sn} className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-bold tabular-nums ${x.setNo === sn ? "border-amber-400 bg-amber-400/15 text-slate-900 dark:text-white" : "border-slate-200 dark:border-white/10 text-slate-500 dark:text-muted-foreground"}`}>
          {x.setNo}<span className="font-normal opacity-70"> {x.code}</span>
        </button>
      ))}</div>
      <Card>
        <div className="flex flex-wrap items-center gap-3 justify-between">
          <SectionTitle icon={<Layers className="w-4 h-4 text-amber-400" />} title={`Set ${s.setNo} · ${s.code}`} sub={team ? `${s.players.length} players, in ${team}'s order. A high rank means ${team} would look at him first, not that it will bid.` : `${s.players.length} players`} />
          <div className="flex gap-2"><Tile label="Likely sold" value={s.expectedSold.toFixed(1)} /><Tile label="Likely spend" value={cr(s.expectedSpendLakh)} /></div>
        </div>
        {/* Mobile compact set list (< 768px) */}
        <div className="mt-3 space-y-2 md:hidden">
          {ps.map((x) => (
            <button key={x.id} type="button" onClick={() => open(x.id)} className="w-full flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-2.5 text-left text-xs">
              <div className="min-w-0">
                <div className="font-bold text-slate-900 dark:text-white truncate">
                  {team && ranks?.get(x.id)?.rank != null ? `#${ranks.get(x.id)!.rank} ` : ""}{x.name} {x.overseas ? <span className="text-[10px] text-slate-500">({x.country})</span> : null}
                </div>
                <div className="text-[10.5px] text-slate-500">
                  Reserve {cr(x.reserve)} · Sold {pct(x.sold)} · Heat {x.heat}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-bold tabular-nums text-slate-900 dark:text-white">{x.price ? cr(x.price.p50) : cr(x.reserve)}</div>
                {x.price && <div className="text-[10px] text-slate-500">{cr(x.price.p10)}–{cr(x.price.p90)}</div>}
              </div>
            </button>
          ))}
        </div>

        <div className="mt-3 hidden md:block overflow-x-auto">
          <table className="w-full text-xs tabular-nums min-w-[640px]">
            <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground"><tr className="text-left">{team && <th className="py-1.5 pr-2" title="His place in this team's order">{team} rank</th>}<th className="py-1.5">Player</th><th>Reserve</th><th>Sold</th><th>Price (80%)</th><th title="His place on each team's target list (A/B/C = first to third choice, list = good fit lower down, maybe = outside option) and how often that team buys him in simulated auctions">On team lists</th><th title="Median price if he comes up in the first half of the set, then the second half">Early → late</th><th>Heat</th></tr></thead>
            <tbody>{ps.map((x) => (
              <tr key={x.id} className="border-t border-slate-200 dark:border-white/5 hover:bg-amber-400/5 cursor-pointer" onClick={() => open(x.id)}>
                {team && <td className="py-1.5 pr-2 whitespace-nowrap" title={ranks?.get(x.id)?.note}><b className="text-slate-900 dark:text-white">#{ranks?.get(x.id)?.rank ?? "…"}</b></td>}
                <td className="py-1.5 pr-2"><span className="font-semibold text-slate-900 dark:text-white">{x.name}</span> <span className="text-slate-500">{x.overseas ? x.country : ""}</span></td>
                <td>{cr(x.reserve)}</td><td>{pct(x.sold)}</td>
                <td>{x.price ? <><b>{cr(x.price.p50)}</b> <span className="text-slate-500">{cr(x.price.p10)}–{cr(x.price.p90)}</span></> : <span className="text-slate-500">{cr(x.reserve)} if picked</span>}</td>
                <td><TeamLists teams={lsr.get(x.id)?.teams ?? []} max={4} /></td>
                <td>{x.order.earlyPrice && x.order.latePrice ? <span className={x.orderSensitivity && Math.abs(x.orderSensitivity) >= 0.1 ? "font-bold text-amber-500" : ""}>{cr(x.order.earlyPrice)} → {cr(x.order.latePrice)}</span> : "—"}</td>
                <td><Pill tone={TIER_TONE[x.tier] ?? "neutral"}>{x.heat}</Pill></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
      {team && <SetOpportunities team={team} setNo={sn} onOpen={open} />}
    </div>
  );
}

// ---- Price lab -------------------------------------------------------------------------------------
function PriceLab({ n, team, id, setId }: { n: Nexus; team: string; id: number | null; setId: (id: number | null) => void }) {
  const [q, setQ] = useState("");
  const plan = useTeamAuctionPlan(team, "balanced");
  // The team's first choice for each open role, in priority order.
  const picks = (plan.data?.plan.mandates ?? []).filter((m) => m.status === "open" && m.plans[0]).map((m) => ({ m, x: n.players.find((y) => y.id === m.plans[0].srNo) })).filter((p) => p.x);
  const [nat, setNat] = useState(""), [kind, setKind] = useState(""), [capped, setCapped] = useState(""), [maxP, setMaxP] = useState("");
  const filtered = !!(q || nat || kind || capped || maxP);
  const list = n.players.filter((x) => (!q || x.name.toLowerCase().includes(q.toLowerCase())) && (!nat || (nat === "OS") === x.overseas) && (!kind || x.role === kind)
    && (!capped || x.capped === capped) && (!maxP || (x.price?.p50 ?? x.reserve) <= Number(maxP))).sort((a, b) => b.heat - a.heat);
  const x = n.players.find((y) => y.id === (id ?? picks[0]?.x?.id)) ?? null;
  const max = x?.price ? x.price.p90 * 1.1 : 1;
  const fits = x ? Object.entries(x.fit).filter(([, f]) => f.enters).sort((a, b) => b[1].rpm - a[1].rpm) : [];
  return (
    <div className="grid lg:grid-cols-5 gap-5">
      <Card className="lg:col-span-2">
        <label className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1020] px-2.5"><Search className="w-3.5 h-3.5 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an auction player" aria-label="Find player" className="flex-1 bg-transparent outline-none py-2 text-sm text-slate-900 dark:text-white min-w-0" />
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <Select label="Nationality" value={nat} onChange={setNat} options={[{ value: "", label: "All" }, { value: "IND", label: "Indian" }, { value: "OS", label: "Overseas" }]} />
          <Select label="Type" value={kind} onChange={setKind} options={[{ value: "", label: "All" }, { value: "BATTER", label: "Batter" }, { value: "WICKETKEEPER", label: "Wicketkeeper" }, { value: "ALL-ROUNDER", label: "All-rounder" }, { value: "BOWLER", label: "Bowler" }]} />
          <Select label="Status" value={capped} onChange={setCapped} options={[{ value: "", label: "All" }, { value: "Capped", label: "Capped" }, { value: "Uncapped", label: "Uncapped" }, { value: "Associate", label: "Associate" }]} />
          <Select label="Likely price" value={maxP} onChange={setMaxP} options={[{ value: "", label: "Any" }, { value: "50", label: "Up to ₹50 L" }, { value: "100", label: "Up to ₹1 Cr" }, { value: "200", label: "Up to ₹2 Cr" }, { value: "500", label: "Up to ₹5 Cr" }]} />
        </div>
        {team && !filtered && picks.length > 0 && <div className="mt-3">
          <div className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{team} priority picks</div>
          <div className="space-y-1.5">{picks.map(({ m, x: y }) => <div key={m.req.mandateId}>
            <div className="px-1 text-[10px] text-slate-500">{m.req.priority} · {m.req.role}{m.budget ? ` · plan ${cr(m.budget.recommended)}, stop ${cr(m.plans[0]?.maxBidLakh ?? m.budget.maximum)}` : ""}</div>
            <PlayerLine x={y!} onClick={() => setId(y!.id)} right={<PriceRange x={y!} />} />
          </div>)}</div>
        </div>}
        <p className="mt-3 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{filtered ? `${list.length} of ${n.players.length} players match` : `Most wanted in the pool · ${n.players.length} players`}</p>
        <div className="mt-2 space-y-1.5">{(filtered ? list : list.slice(0, 12)).map((y) => <PlayerLine key={y.id} x={y} onClick={() => setId(y.id)} right={<PriceRange x={y} />} />)}</div>
      </Card>
      <Card className="lg:col-span-3">
        {!x ? <div className="text-sm text-slate-500 dark:text-muted-foreground">Pick a player to see his simulated price and buyers.</div> : (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 shrink-0 rounded-xl overflow-hidden bg-slate-200 dark:bg-white/5"><PlayerAvatar pool="auction-2027" name={x.name} auctionLot={x.id} className="w-full h-full" imgClassName="w-full h-full object-cover object-top" disableHover /></div>
              <div className="min-w-0">
                <div className="font-display font-bold text-xl text-slate-900 dark:text-white">{x.name}</div>
                <div className="text-xs text-slate-500 dark:text-muted-foreground">{x.role.toLowerCase()} · {x.country ?? "—"} · {x.capped.toLowerCase()} · set {x.set} (#{x.setNo})</div>
                <div className="mt-1.5"><Pill tone={TIER_TONE[x.tier] ?? "neutral"}>{x.tier} · heat {x.heat}</Pill></div>
              </div>
            </div>
            {x.valueSource === "history" && x.tier !== "Withdrawn" && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                This estimate uses auction prices for comparable reserve bands, capped status and Indian or overseas classification.
              </p>
            )}
            {x.tier === "Withdrawn" ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">Withdrawn at the December 15 pre-auction briefing.</p>
            ) : <>
            <div className="flex flex-wrap gap-2">
              <Tile label="Reserve" value={cr(x.reserve)} />
              <Tile label="Sold in" value={pct(x.sold)} sub="of runs" />
              <Tile label="Median price" value={x.price ? cr(x.price.p50) : `${cr(x.reserve)} if picked`} />
              <Tile label="Bidders at the end" value={x.bidders ? x.bidders.toFixed(1) : "—"} />
              <Tile label="Bidding wars" value={pct(x.war)} sub="3+ teams" />
            </div>
            {x.price && (
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground mb-2">Price if sold</div>
                <div className="relative h-8 rounded-lg bg-slate-100 dark:bg-white/5">
                  <div className="absolute inset-y-1 rounded bg-amber-400/40" style={{ left: `${100 * x.price.p10 / max}%`, width: `${100 * (x.price.p90 - x.price.p10) / max}%` }} />
                  <div className="absolute inset-y-0 w-0.5 bg-amber-400" style={{ left: `${100 * x.price.p50 / max}%` }} />
                  <div className="absolute inset-y-0 w-0.5 bg-slate-400" style={{ left: `${100 * x.reserve / max}%` }} title="Reserve" />
                </div>
                <div className="flex justify-between text-[11px] tabular-nums text-slate-500 dark:text-muted-foreground mt-1"><span>{cr(x.price.p10)}</span><span className="text-amber-500 font-bold">{cr(x.price.p50)}</span><span>{cr(x.price.p90)}</span></div>
              </div>
            )}
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground mb-2">Who buys him</div>
              <div className="space-y-1.5">{x.buyers.map((b) => (
                <div key={b.team} className="flex items-center gap-2 text-xs"><span className="w-10 font-bold" style={{ color: accent(b.team) }}>{b.team}</span>
                  <div className="flex-1 h-2.5 rounded bg-slate-100 dark:bg-white/5"><div className="h-full rounded" style={{ width: `${100 * b.share}%`, background: accent(b.team) }} /></div>
                  <span className="w-10 text-right tabular-nums">{pct(b.share)}</span></div>
              ))}{!x.buyers.length && <div className="text-xs text-slate-500">Unsold in every run</div>}</div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3">
                <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white"><Shuffle className="w-3.5 h-3.5 text-amber-400" /> Order effect</div>
                <div className="mt-1.5 text-slate-600 dark:text-slate-300">Early in set: <b>{cr(x.order.earlyPrice)}</b> · Late: <b>{cr(x.order.latePrice)}</b></div>
                {x.order.earlySold != null && x.order.lateSold != null && <div className="text-slate-500 dark:text-muted-foreground">Sold {pct(x.order.earlySold)} early, {pct(x.order.lateSold)} late</div>}
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3">
                <div className="font-bold text-slate-900 dark:text-white">Makes the best XII of</div>
                <div className="mt-1.5 flex flex-wrap gap-1">{fits.length ? fits.map(([t, f]) => <span key={t} className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: accent(t) }}>{t} +{f.rpm.toFixed(1)}</span>) : <span className="text-slate-500 dark:text-muted-foreground">{Object.keys(x.fit).length ? "No team" : "Not rated"}</span>}</div>
              </div>
            </div>
            <Suspense fallback={null}><ShowcaseCard srNo={x.id} /></Suspense>
            <SourcedEvidence srNo={x.id} />
            <Link href={`/ai-analyst/player-pool?lot=${x.id}`} className="inline-block text-xs text-amber-500 hover:underline">Recent form and dossier in Player Pool →</Link>
            </>}
          </div>
        )}
      </Card>
    </div>
  );
}

/** Persistent franchise context: every section reads the same selected team. */
function FranchiseBar({ n, team, all, setTeam }: { n: Nexus; team: string; all: boolean; setTeam: (t: string) => void }) {
  const t = n.teams.find((x) => x.team === team) ?? n.teams[0];
  return (
    <section aria-label="Selected franchise" className="nexus-franchise-bar" style={{ "--team-accent": vivid(accent(t.team)) } as React.CSSProperties}>
      <label>
        <span>Franchise</span>
        {!all && <TeamLogo team={t.team} size="w-7 h-7" />}
        <select value={all ? "" : t.team} onChange={(e) => setTeam(e.target.value)}>
          <option value="">All teams</option>
          {n.teams.map((x) => <option key={x.team} value={x.team}>{CODE_NAMES[x.team] ?? x.team} ({x.team})</option>)}
        </select>
      </label>
      {!all && <dl>
        <div><dt>Squad</dt><dd>{t.squad}</dd></div>
        <div><dt>Slots</dt><dd>{t.slots}</dd></div>
        <div><dt>Overseas slots</dt><dd>{t.overseasSlots}</dd></div>
        <div><dt>Purse</dt><dd>{cr(t.purseLakh)}</dd></div>
      </dl>}
    </section>
  );
}


/** Auction Strategy: the executive overview for the selected franchise; detail lives in the playbook. */
function Strategy({ n, team, playerSrNo, onPlaybook, onRole }: { n: Nexus; team: string; playerSrNo?: number | null; onPlaybook: () => void; onRole: (id: string, pos?: string) => void }) {
  const t = (n.teams.find((x) => x.team === team) ?? n.teams[0]).team as TeamCode;
  const a = vivid(accent(t));
  return (
    <div className="space-y-4" style={{ "--team-accent": a, "--team-ink": inkOn(a) } as React.CSSProperties}>
      <Suspense fallback={<Loading label="Loading auction strategy…" />}>
        <StrategyOverview team={t} teamName={CODE_NAMES[t] ?? t} playerSrNo={playerSrNo} onPlaybook={onPlaybook} onRole={onRole} />
      </Suspense>
    </div>
  );
}

const NEEDS_TEAM = new Set<string>(["strategy", "playbook", "live"]);

/** Team-plan sections need one franchise; with "All teams" selected, ask for one. */
function PickTeam({ n, onPick }: { n: Nexus; onPick: (t: string) => void }) {
  return (
    <section className="strategy-card">
      <p className="strategy-muted">This section plans for one franchise. Pick one:</p>
      <div className="nexus-pick-team">{n.teams.map((t) => (
        <button key={t.team} type="button" onClick={() => onPick(t.team)}><TeamLogo team={t.team} size="w-6 h-6" /> {t.team}</button>
      ))}</div>
    </section>
  );
}

/** Franchises with "All teams": one comparison row per team; click a row to open that team. */
function LeagueTable({ n, onPick }: { n: Nexus; onPick: (t: string) => void }) {
  const sorted = [...n.teams].sort((a, b) => b.purseLakh - a.purseLakh);
  return (
    <section className="strategy-card">
      <div className="space-y-2 md:hidden">
        {sorted.map((t) => (
          <button key={t.team} type="button" onClick={() => onPick(t.team)} className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-3 text-left text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <TeamLogo team={t.team} size="w-7 h-7 shrink-0" />
              <div className="min-w-0">
                <div className="font-bold text-slate-900 dark:text-white truncate">{CODE_NAMES[t.team] ?? t.team}</div>
                <div className="text-[10.5px] text-slate-500">{t.slots} slots ({t.overseasSlots} OS) · {pct(t.sim.squad.full)} fills 25</div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-bold tabular-nums text-emerald-500">{cr(t.purseLakh)}</div>
              <div className="text-[10px] text-slate-500">Est. {cr(t.sim.spend.p50)}</div>
            </div>
          </button>
        ))}
      </div>
      <div className="strategy-table hidden md:block"><table>
        <thead><tr><th>Franchise</th><th>Purse</th><th>Slots</th><th>Overseas slots</th><th>Likely spend</th><th>Fills all 25</th></tr></thead>
        <tbody>{[...n.teams].sort((a, b) => b.purseLakh - a.purseLakh).map((t) => (
          <tr key={t.team} className="strategy-board-row" tabIndex={0} onClick={() => onPick(t.team)} onKeyDown={(e) => { if (e.key === "Enter") onPick(t.team); }}>
            <td><span className="inline-flex items-center gap-2"><TeamLogo team={t.team} size="w-6 h-6" /><b>{CODE_NAMES[t.team] ?? t.team}</b></span></td>
            <td><b>{cr(t.purseLakh)}</b></td><td>{t.slots}</td><td>{t.overseasSlots}</td>
            <td>{cr(t.sim.spend.p50)} <span className="strategy-muted">({cr(t.sim.spend.p10)}–{cr(t.sim.spend.p90)})</span></td><td>{pct(t.sim.squad.full)}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </section>
  );
}
