/**
 * AUCTION NEXUS — the 2027 auction as a market. Ten rule-based franchise agents bid through the official
 * 39-set list 10,000 times (api-server/src/services/auction-nexus). This page only reads the published runs.
 */
import "./recruitment-workspace.css";
import { RecruitmentAssurance } from "@/components/auction/recruitment-assurance";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Dices, Flame, Gauge, Layers, Network, Search, Shuffle, Users } from "lucide-react";
import { Layout } from "@/components/layout";
import { AuctionGlossary, AuctionTabs } from "@/components/auction/auction-guide";
import { TeamLists } from "@/components/auction/team-lists";
import { ledgerBySr, useTargetLedger } from "@/lib/target-ledger";
import { Card, ErrorBanner, Loading, Pill, SectionTitle, Segmented, Select, Tile } from "@/components/decision/module-shell";
import { PlayerAvatar } from "@/components/player-avatar";
import { TeamLogo } from "@/components/team-logo";
import { paletteForCode } from "@/lib/team-palette";
import { readParams, writeParams } from "@/lib/discovery-api";
import { ROLE_LABEL, cr, fetchNexus, fetchNexusRun, pct, type Nexus, type NexusPlayer } from "@/lib/auction-nexus";
import { useTeamAuctionPlan } from "@/lib/auction-plan-api";
import { useFranchiseIntelligence } from "@/lib/franchise-intelligence-api";
import { inkOn, vivid } from "@/lib/squad-hq-model";
import { isTeamCode, useTeamTheme, type TeamCode } from "@/lib/team-context";

const RecruitmentTab = lazy(() => import("@/components/squad-hq/tab-recruitment"));
const RoleMatrix = lazy(() => import("@/components/auction/role-matrix"));
const CompetitionIndex = lazy(() => import("@/components/auction/competition-index"));
const RecruitmentNavigator = lazy(() => import("@/components/auction/recruitment-navigator"));
const LiveWarRoom = lazy(() => import("@/components/auction/live-war-room"));
const StrategyPlaybook = lazy(() => import("@/components/auction/strategy-playbook"));

type Tab = "live" | "playbook" | "strategy" | "navigator" | "roles" | "competition" | "market" | "teams" | "sets" | "players" | "squads" | "method";
const TIER_TONE: Record<string, "bad" | "info" | "neutral" | "good"> = { Hotcake: "bad", "High demand": "info", Selective: "neutral", "Low demand": "neutral" };
const accent = (t: string) => paletteForCode(t)?.accent ?? "#94a3b8";

export default function AuctionNexusPage() {
  const p = readParams();
  const [tab, setTab] = useState<Tab>((p.get("tab") as Tab) || "strategy");
  // One franchise for the whole site: the page follows the site-wide team pick, and a pick here updates it.
  const { selectedTeam, setSelectedTeam } = useTeamTheme();
  const [team, setTeamState] = useState(p.get("team") ?? selectedTeam ?? "MI");
  // A shared ?team= link wins on arrival, then becomes the site-wide pick.
  useEffect(() => { const u = p.get("team"); if (u && isTeamCode(u)) setSelectedTeam(u); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (selectedTeam) setTeamState(selectedTeam); }, [selectedTeam]);
  const setTeam = (t: string) => { setTeamState(t); writeParams({ team: t }); if (isTeamCode(t)) setSelectedTeam(t); };
  const [navRole, setNavRole] = useState<string | null>(p.get("role"));
  const [player, setPlayer] = useState<number | null>(p.get("player") ? Number(p.get("player")) : null);
  const q = useQuery({ queryKey: ["auction-nexus"], queryFn: fetchNexus, staleTime: 5 * 60_000 });
  const n = q.data;
  const byId = useMemo(() => new Map((n?.players ?? []).map((x) => [x.id, x])), [n]);
  const go = (t: Tab, extra: Record<string, string | null> = {}) => { setTab(t); writeParams({ tab: t, ...extra }); };
  const openPlayer = (id: number) => { setPlayer(id); go("players", { player: String(id) }); };

  return (
    <Layout hideRightPanel hideAnalystWorkspace>
      <div className="recruitment-workspace nexus-workspace space-y-5 pb-24 max-w-[1440px] mx-auto w-full min-w-0">
        <header className="nexus-masthead">
          <div>
            <p className="workspace-eyebrow"><Network aria-hidden="true" size={14} /> CricField / Auction intelligence / 2027</p>
            <h1>Auction <span>Nexus</span><span className="workspace-period">.</span></h1>
            <p className="workspace-deck">Find your edge before the bidding starts.</p>
          </div>
          <div className="nexus-header-links">
            <Link href="/squad-hq">Squad HQ ↗</Link>
            <Link href="/ai-analyst/auction-valuation">Player valuations ↗</Link>
            <Link href="/ai-analyst">Analyst tools ↗</Link>
          </div>
        </header>
        {q.isError && <ErrorBanner error={q.error} />}
        {q.isLoading && <Loading label="Loading simulated auctions…" />}
        {n && (
          <>
            <section aria-label="Auction market snapshot" className="nexus-market-summary">
              <div className="nexus-primary-metrics">
                <Tile label="Players in the pool" value={String(n.market.candidates)} sub={`${n.market.sets} auction sets`} />
                <Tile label="Open squad slots" value={String(n.market.slots)} sub={`${n.market.overseasSlots} overseas slots`} />
                <Tile label="Combined purse" value={cr(n.market.purseLakh)} sub="Across all 10 franchises" />
              </div>
              <details className="nexus-market-context">
                <summary>Market context <span>Simulation estimates, not auction results</span></summary>
                <div>
                  <Tile label="Simulated auctions" value={n.runs.valid.toLocaleString("en-IN")} />
                  <Tile label="Projected sales" value={`~${n.market.expectedSold}`} sub={`of ${n.market.candidates} players`} />
                  <Tile label="Projected spend" value={cr(n.market.expectedSpendLakh)} sub="Typical simulated auction" />
                </div>
              </details>
            </section>
            <AuctionTabs value={tab} onChange={(t) => go(t)} />
            <AuctionGlossary />
            {tab !== "live" && <RecruitmentAssurance team={team} onTeamChange={setTeam} currentId={player ?? undefined} />}
            {tab === "strategy" && <Strategy n={n} team={team} setTeam={setTeam} onOpenRole={(id) => { setNavRole(id); go("navigator", { role: id }); }} />}
            {tab === "playbook" && <Suspense fallback={<Loading label="Loading strategy playbook…" />}><StrategyPlaybook initialTeam={team} /></Suspense>}
            {tab === "live" && <Suspense fallback={<Loading label="Loading live war room…" />}><LiveWarRoom players={n.players} team={team} /></Suspense>}
            {tab === "navigator" && <Suspense fallback={<Loading label="Loading recruitment navigator…" />}><RecruitmentNavigator open={openPlayer} role={navRole} onClearRole={() => { setNavRole(null); writeParams({ role: null }); }} /></Suspense>}
            {tab === "competition" && <Suspense fallback={<Loading label="Loading competition index…" />}><CompetitionIndex open={openPlayer} /></Suspense>}
            {tab === "roles" && <Suspense fallback={<Loading label="Loading role matrix…" />}><RoleMatrix open={openPlayer} /></Suspense>}
            {tab === "market" && <Market n={n} open={openPlayer} pickTeam={(t) => { setTeam(t); go("teams", { team: t }); }} />}
            {tab === "teams" && <Teams n={n} team={team} setTeam={setTeam} byId={byId} open={openPlayer} />}
            {tab === "sets" && <Sets n={n} byId={byId} open={openPlayer} />}
            {tab === "players" && <PriceLab n={n} id={player} setId={(id) => { setPlayer(id); writeParams({ player: id ? String(id) : null }); }} />}
            {tab === "squads" && <Squads n={n} byId={byId} open={openPlayer} />}
            {tab === "method" && <Method n={n} />}
          </>
        )}
      </div>
    </Layout>
  );
}

function PlayerLine({ x, onClick, right }: { x: NexusPlayer; onClick: () => void; right?: React.ReactNode }) {
  return (
    <button onClick={onClick} className="nexus-player-line w-full flex items-center gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:border-amber-400/50 px-3 py-2 text-left min-w-0">
      <div className="w-9 h-9 shrink-0 rounded-lg overflow-hidden bg-slate-200 dark:bg-white/10"><PlayerAvatar name={x.name} className="w-full h-full" imgClassName="w-full h-full object-cover object-top" disableHover /></div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{x.name}</div>
        <div className="text-[11px] text-slate-500 dark:text-muted-foreground truncate">{x.set} · {x.role.toLowerCase()} · {x.overseas ? x.country : "India"} · reserve {cr(x.reserve)}</div>
      </div>
      {right}
    </button>
  );
}
const PriceRange = ({ x }: { x: NexusPlayer }) => (
  <div className="text-right shrink-0">
    <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">{x.price ? cr(x.price.p50) : "—"}</div>
    <div className="text-[10px] text-slate-500 dark:text-muted-foreground tabular-nums">{x.price ? `${cr(x.price.p10)}–${cr(x.price.p90)}` : "rarely sold"}</div>
  </div>
);
const Buyers = ({ x, n = 3 }: { x: NexusPlayer; n?: number }) => (
  <div className="flex gap-1 shrink-0">{x.buyers.slice(0, n).map((b) => <span key={b.team} title={`${b.team} buys in ${pct(b.share)} of runs`} className="rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: accent(b.team) }}>{b.team} {pct(b.share)}</span>)}</div>
);

// ---- Market ----------------------------------------------------------------------------------------
function Market({ n, open, pickTeam }: { n: Nexus; open: (id: number) => void; pickTeam: (t: string) => void }) {
  const [cohort, setCohort] = useState<"all" | "indian" | "overseas" | "uncapped">("all");
  const hot = n.players.filter((x) => cohort === "all" || (cohort === "indian" ? !x.overseas : cohort === "overseas" ? x.overseas : x.capped === "Uncapped")).sort((a, b) => b.heat - a.heat || b.sold - a.sold).slice(0, 10);
  const gems = n.players.filter((x) => Object.values(x.fit).some((f) => f.enters) && x.sold < 0.5).sort((a, b) => a.sold - b.sold).slice(0, 6);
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
          {hot.map((x) => <PlayerLine key={x.id} x={x} onClick={() => open(x.id)} right={<div className="hidden sm:flex items-center gap-3"><Buyers x={x} n={2} /><PriceRange x={x} /></div>} />)}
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
                    <td className="pr-2 py-0.5 text-slate-500 dark:text-muted-foreground whitespace-nowrap">{ROLE_LABEL[r] ?? r}</td>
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
            <SectionTitle icon={<Search className="w-4 h-4 text-emerald-400" />} title="Unsold gems" sub="make a best XII, often go unsold" />
            <div className="mt-3 space-y-2">{gems.map((x) => <PlayerLine key={x.id} x={x} onClick={() => open(x.id)} right={<span className="text-xs font-bold tabular-nums text-emerald-500">{pct(x.sold)} sold</span>} />)}</div>
          </Card>
        )}
      </div>
    </div>
  );
}

// ---- Franchises ------------------------------------------------------------------------------------
function Teams({ n, team, setTeam, byId, open }: { n: Nexus; team: string; setTeam: (t: string) => void; byId: Map<number, NexusPlayer>; open: (id: number) => void }) {
  const t = n.teams.find((x) => x.team === team) ?? n.teams[0];
  const roles = n.roles.filter((r) => r !== "bowler" && (t.need[r] ?? 0) > 0);
  const share = (id: number) => t.sim.targets.find((x) => x.id === id)?.share ?? 0;
  // Same mandates and Plan A/B/C as Squad HQ's Auction Strategy; the role view below is the fallback when that API is unreachable.
  const ap = useTeamAuctionPlan(t.team, "balanced");
  const mandates = ap.data?.plan.mandates.filter((m) => m.status === "open" && m.plans.length) ?? null;
  const plans = roles.map((r) => ({ r, picks: n.players.filter((x) => x.groups[0] === r || (r !== "bowler" && x.groups.includes(r))).map((x) => ({ x, s: x.buyers.find((b) => b.team === t.team)?.share ?? 0 })).filter((y) => y.s > 0).sort((a, b) => b.s - a.s).slice(0, 4) }));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">{n.teams.map((x) => (
        <button key={x.team} onClick={() => setTeam(x.team)} aria-pressed={x.team === t.team} className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold ${x.team === t.team ? "border-amber-400 bg-amber-400/10 text-slate-900 dark:text-white" : "border-slate-200 dark:border-white/10 text-slate-500 dark:text-muted-foreground"}`}>
          <TeamLogo team={x.team} size="w-5 h-5" /> {x.team}
        </button>
      ))}</div>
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
          <SectionTitle icon={<Users className="w-4 h-4 text-amber-400" />} title="Auction priorities" sub={`Plan A → C as in Squad HQ · % = runs in which ${t.team} signs him`} />
          <div className="mt-3 grid sm:grid-cols-2 gap-4">
            {mandates.map((m) => (
              <div key={m.req.mandateId}>
                <div className="text-xs font-bold text-slate-900 dark:text-white mb-1.5"><span className="text-amber-500">{m.req.priority}</span> {m.req.role}</div>
                <div className="space-y-1.5">
                  {m.plans.slice(0, 3).map((c, i) => { const x = byId.get(c.srNo); const s = x?.buyers.find((b) => b.team === t.team)?.share ?? 0; return (
                    <button key={c.srNo} onClick={() => open(c.srNo)} className="w-full flex items-center gap-2 text-left text-xs rounded-lg bg-slate-50 dark:bg-white/5 px-2 py-1.5 hover:bg-amber-400/10">
                      <span className="w-4 font-bold text-amber-500">{"ABC"[i]}</span>
                      <span className="flex-1 truncate text-slate-800 dark:text-slate-100">{c.name}</span>
                      <span className="text-slate-500 dark:text-muted-foreground">{c.set}</span>
                      <span className="tabular-nums font-semibold text-right" title="80% range across runs">{x?.price ? `${cr(x.price.p10)}–${cr(x.price.p90)}` : "—"}</span>
                      <span className="tabular-nums w-9 text-right text-slate-500">{pct(s)}</span>
                    </button>); })}
                </div>
              </div>
            ))}
          </div>
          <Link href={`/ai-analyst/auction-war-room?tab=strategy&team=${t.team}`} className="mt-3 inline-block text-[11px] text-amber-500 hover:underline">Full plan, budgets and set roadmap in Squad HQ →</Link>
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
                      <span className="tabular-nums font-semibold w-14 text-right">{x.price ? cr(x.price.p50) : "—"}</span>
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
function Sets({ n, byId, open }: { n: Nexus; byId: Map<number, NexusPlayer>; open: (id: number) => void }) {
  const [sn, setSn] = useState(n.sets[0].setNo);
  const s = n.sets.find((x) => x.setNo === sn)!;
  const ps = s.players.map((id) => byId.get(id)!).sort((a, b) => b.heat - a.heat);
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
          <SectionTitle icon={<Layers className="w-4 h-4 text-amber-400" />} title={`Set ${s.setNo} · ${s.code}`} sub={`${s.players.length} players`} />
          <div className="flex gap-2"><Tile label="Likely sold" value={s.expectedSold.toFixed(1)} /><Tile label="Likely spend" value={cr(s.expectedSpendLakh)} /></div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-xs tabular-nums min-w-[640px]">
            <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground"><tr className="text-left"><th className="py-1.5">Player</th><th>Reserve</th><th>Sold</th><th>Price (80%)</th><th title="His place on each team's target list (A/B/C = first to third choice, list = good fit lower down, maybe = outside option) and how often that team buys him in simulated auctions">On team lists</th><th title="Median price if he comes up in the first half of the set, then the second half">Early → late</th><th>Heat</th></tr></thead>
            <tbody>{ps.map((x) => (
              <tr key={x.id} className="border-t border-slate-200 dark:border-white/5 hover:bg-amber-400/5 cursor-pointer" onClick={() => open(x.id)}>
                <td className="py-1.5 pr-2"><span className="font-semibold text-slate-900 dark:text-white">{x.name}</span> <span className="text-slate-500">{x.overseas ? x.country : ""}</span></td>
                <td>{cr(x.reserve)}</td><td>{pct(x.sold)}</td>
                <td>{x.price ? <><b>{cr(x.price.p50)}</b> <span className="text-slate-500">{cr(x.price.p10)}–{cr(x.price.p90)}</span></> : "—"}</td>
                <td><TeamLists teams={lsr.get(x.id)?.teams ?? []} max={4} /></td>
                <td>{x.order.earlyPrice && x.order.latePrice ? <span className={x.orderSensitivity && Math.abs(x.orderSensitivity) >= 0.1 ? "font-bold text-amber-500" : ""}>{cr(x.order.earlyPrice)} → {cr(x.order.latePrice)}</span> : "—"}</td>
                <td><Pill tone={TIER_TONE[x.tier] ?? "neutral"}>{x.heat}</Pill></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ---- Price lab -------------------------------------------------------------------------------------
function PriceLab({ n, id, setId }: { n: Nexus; id: number | null; setId: (id: number | null) => void }) {
  const [q, setQ] = useState("");
  const list = n.players.filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.heat - a.heat).slice(0, q ? 30 : 12);
  const x = n.players.find((y) => y.id === id) ?? null;
  const max = x?.price ? x.price.p90 * 1.1 : 1;
  const fits = x ? Object.entries(x.fit).filter(([, f]) => f.enters).sort((a, b) => b[1].rpm - a[1].rpm) : [];
  return (
    <div className="grid lg:grid-cols-5 gap-5">
      <Card className="lg:col-span-2">
        <label className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1020] px-2.5"><Search className="w-3.5 h-3.5 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find any of the 282 players" aria-label="Find player" className="flex-1 bg-transparent outline-none py-2 text-sm text-slate-900 dark:text-white min-w-0" />
        </label>
        <div className="mt-3 space-y-1.5">{list.map((y) => <PlayerLine key={y.id} x={y} onClick={() => setId(y.id)} right={<PriceRange x={y} />} />)}</div>
      </Card>
      <Card className="lg:col-span-3">
        {!x ? <div className="text-sm text-slate-500 dark:text-muted-foreground">Pick a player to see his simulated price and buyers.</div> : (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 shrink-0 rounded-xl overflow-hidden bg-slate-200 dark:bg-white/5"><PlayerAvatar name={x.name} className="w-full h-full" imgClassName="w-full h-full object-cover object-top" disableHover /></div>
              <div className="min-w-0">
                <div className="font-display font-bold text-xl text-slate-900 dark:text-white">{x.name}</div>
                <div className="text-xs text-slate-500 dark:text-muted-foreground">{x.role.toLowerCase()} · {x.country ?? "—"} · {x.capped.toLowerCase()} · set {x.set} (#{x.setNo})</div>
                <div className="mt-1.5"><Pill tone={TIER_TONE[x.tier] ?? "neutral"}>{x.tier} · heat {x.heat}</Pill></div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Tile label="Reserve" value={cr(x.reserve)} />
              <Tile label="Sold in" value={pct(x.sold)} sub="of runs" />
              <Tile label="Median price" value={x.price ? cr(x.price.p50) : "—"} />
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
            <Link href={`/ai-analyst/player-pool?lot=${x.id}`} className="inline-block text-xs text-amber-500 hover:underline">Recent form and dossier in Player Pool →</Link>
          </div>
        )}
      </Card>
    </div>
  );
}

// ---- Projected squads -----------------------------------------------------------------------------
function Squads({ n, byId, open }: { n: Nexus; byId: Map<number, NexusPlayer>; open: (id: number) => void }) {
  const [i, setI] = useState(0);
  const s = n.scenarios[i];
  if (!s) return null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Scenario" value={String(i)} onChange={(v) => setI(Number(v))} options={n.scenarios.map((x, k) => ({ value: String(k), label: x.label }))} />
        <span className="text-xs text-slate-500 dark:text-muted-foreground">One complete simulated auction decides who goes where · {cr(s.totalSpend)} spent in it. Prices shown are each player's median across all runs, the same figure as every other page; a single run's price is noted when it differs a lot.</span>
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-3">{n.teams.map((t) => { const x = s.teams[t.team]; return (
        <Card key={t.team}>
          <div className="flex items-center gap-2"><TeamLogo team={t.team} size="w-7 h-7" /><span className="font-bold text-slate-900 dark:text-white">{t.team}</span><span className="ml-auto text-[11px] text-slate-500 tabular-nums">{x.squad}/25 · {cr(x.purseLeft)} left</span></div>
          <div className="mt-2 space-y-1">{x.buys.map((b) => { const pl = byId.get(b.id); return (
            <button key={b.id} onClick={() => open(b.id)} className="w-full flex justify-between gap-2 text-[11px] hover:text-amber-500"><span className="truncate text-left text-slate-700 dark:text-slate-200">{pl?.name}{pl?.overseas ? " ✈" : ""}</span><span className="tabular-nums shrink-0">{pl?.price ? cr(pl.price.p50) : cr(b.price)}{pl?.price && (b.price > 1.5 * pl.price.p50 || b.price < pl.price.p50 / 1.5) && <span className="ml-1 text-[10px] text-slate-500" title="Price in this one simulated run">(this run {cr(b.price)})</span>}</span></button>
          ); })}{!x.buys.length && <div className="text-[11px] text-slate-500">No signings</div>}</div>
        </Card>
      ); })}</div>
    </div>
  );
}

// ---- Method ----------------------------------------------------------------------------------------
function Method({ n }: { n: Nexus }) {
  const [seed, setSeed] = useState(7);
  const [runs, setRuns] = useState(200);
  const run = useMutation({ mutationFn: () => fetchNexusRun(runs, seed) });
  const b = n.backtest;
  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Card>
        <SectionTitle icon={<Gauge className="w-4 h-4 text-amber-400" />} title="How it works" sub={`snapshot ${n.version}`} />
        <ul className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
          <li>Starts from each franchise's official purse, squad and overseas count, and the 282-player list in its 39 sets.</li>
          <li>Each player gets a value: the player model where he has an IPL record, otherwise what similar players fetched at past auctions (same reserve, capped status, nationality).</li>
          <li>A team bids only if it has a slot, can still afford a full squad of {n.config.minSquad}, and needs the role or the player makes its best XII. Rich teams with few slots bid harder; good alternatives still to come make them wait.</li>
          <li>The highest bidder pays one step above the runner-up ({n.rules.increments}). Sets run in official order; order inside a set is shuffled each run. Unsold players get one accelerated round.</li>
          <li>{n.runs.valid.toLocaleString("en-IN")} runs, all within purse, squad and overseas limits. Sale rates moved at most {pct(n.runs.convergence.maxSaleRateDrift)} between the first and second half of the runs.</li>
        </ul>
      </Card>
      <Card>
        <SectionTitle icon={<Layers className="w-4 h-4 text-amber-400" />} title="Price check on past auctions" sub={`${b.tested} sold players, 2016–2026`} />
        <div className="flex flex-wrap gap-2 mt-3">
          <Tile label="Typical miss" value={cr(b.maeLakh)} sub={`reserve alone: ${cr(b.reserveBaselineMaeLakh)}`} />
          <Tile label="80% range held" value={pct(b.coverage80)} sub="of real prices" />
        </div>
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">As a single number the price guide is no better than the reserve price. Its range is what's useful.</p>
        <table className="w-full mt-3 text-[11px] tabular-nums">
          <thead className="text-slate-500 dark:text-muted-foreground"><tr className="text-left"><th>Auction</th><th>Players</th><th>Miss</th><th>Reserve miss</th><th>In range</th></tr></thead>
          <tbody>{b.byYear.map((y) => <tr key={y.year} className="border-t border-slate-200 dark:border-white/5"><td className="py-1">{y.year}</td><td>{y.n}</td><td>{cr(y.maeLakh)}</td><td>{cr(y.reserveMaeLakh)}</td><td>{pct(y.coverage80)}</td></tr>)}</tbody>
        </table>
      </Card>
      <Card className="lg:col-span-2">
        <SectionTitle icon={<Dices className="w-4 h-4 text-amber-400" />} title="Run it yourself" sub="a fresh batch with your own random seed" />
        <div className="flex flex-wrap items-end gap-3 mt-3">
          <Select label="Runs" value={runs} onChange={setRuns} options={[100, 200, 500].map((v) => ({ value: v, label: String(v) }))} />
          <label className="flex flex-col gap-1 text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">Seed
            <input type="number" min={0} value={seed} onChange={(e) => setSeed(Math.max(0, Math.floor(Number(e.target.value) || 0)))} className="w-28 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1020] px-2 py-1.5 text-sm text-slate-900 dark:text-white normal-case" />
          </label>
          <button onClick={() => run.mutate()} disabled={run.isPending} className="rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold px-4 py-2 disabled:opacity-60">{run.isPending ? "Running…" : "Run"}</button>
        </div>
        {run.isError && <div className="mt-3"><ErrorBanner error={run.error} /></div>}
        {run.data && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              <Tile label="Runs" value={String(run.data.runs.valid)} sub={`${run.data.runs.ms} ms`} />
              <Tile label="Players sold" value={`~${run.data.market.expectedSold}`} sub={`published: ~${n.market.expectedSold}`} />
              <Tile label="Money spent" value={cr(run.data.market.expectedSpendLakh)} sub={`published: ${cr(n.market.expectedSpendLakh)}`} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">{n.teams.map((t) => <div key={t.team} className="rounded-lg bg-slate-50 dark:bg-white/5 px-2 py-1.5"><b style={{ color: accent(t.team) }}>{t.team}</b> <span className="tabular-nums">{cr(run.data!.teams[t.team].spend.p50)}</span> <span className="text-slate-500">vs {cr(t.sim.spend.p50)}</span></div>)}</div>
          </div>
        )}
      </Card>
    </div>
  );
}

/** Auction Strategy (moved here from Squad HQ): the franchise's priorities, budget, alternatives and scenarios. */
function Strategy({ n, team, setTeam, onOpenRole }: { n: Nexus; team: string; setTeam: (t: string) => void; onOpenRole: (roleId: string) => void }) {
  const t = (n.teams.find((x) => x.team === team) ?? n.teams[0]).team as TeamCode;
  const intel = useFranchiseIntelligence(t);
  const a = vivid(accent(t));
  return (
    <div className="space-y-3">
      <div className="nexus-franchise-strip flex flex-wrap gap-1.5" role="group" aria-label="Franchise">{n.teams.map((x) => (
        <button key={x.team} onClick={() => setTeam(x.team)} aria-pressed={x.team === t} className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold ${x.team === t ? "border-amber-400 bg-amber-400/10 text-slate-900 dark:text-white" : "border-slate-200 dark:border-white/10 text-slate-500 dark:text-muted-foreground"}`}>
          <TeamLogo team={x.team} size="w-5 h-5" /> {x.team}
        </button>
      ))}</div>
      <div className="squad-hq rounded-xl p-3 sm:p-4 text-[#e8eef7]" style={{ "--team-accent": a, "--team-ink": inkOn(a), background: "radial-gradient(ellipse at 50% 0, #0d1f3a 0, #050c18 55%)" } as React.CSSProperties}>
        <Suspense fallback={<p className="text-[12px] text-white/60">Loading…</p>}>
          <RecruitmentTab team={t} intelData={intel.data} onOpenRole={onOpenRole} />
        </Suspense>
      </div>
    </div>
  );
}
