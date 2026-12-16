import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Flame, Info, Network } from "lucide-react";
import { Sheet } from "@/mobile/shell";
import { TeamLogo } from "@/components/team-logo";
import { PlayerAvatar } from "@/components/player-avatar";
import { cr, fetchNexus, pct, ROLE_LABEL, type Nexus } from "@/lib/auction-nexus";
import { readParams, writeParams } from "@/lib/discovery-api";
import { useLiveFeed } from "@/lib/live-auction-sync";
import { usePulseAuction } from "@/lib/pulse-auction";
import { isTeamCode, useTeamTheme } from "@/lib/team-context";
import { CODE_NAMES } from "@/lib/team-palette";
import { MobileNexusOverview } from "./nexus/overview-view";
import { MobileAuctionStrategy } from "./nexus/strategy-view";
import {
  MobileNexusFranchises,
  MobileNexusPriceLab,
  MobileNexusProjectedSquads,
  MobileNexusSets,
} from "./nexus/market-views";

const PlaybookTimeline = lazy(() => import("@/components/auction/playbook-timeline"));
const LiveWarRoom = lazy(() => import("@/components/auction/live-war-room"));
import { useLiveTeams } from "@/lib/use-live-teams";
const PlanVsActual = lazy(() => import("@/components/auction/plan-vs-actual"));
const RoleMatrix = lazy(() => import("@/components/auction/role-matrix"));
const CompetitionIndex = lazy(() => import("@/components/auction/competition-index"));

type CatId = "overview" | "plan" | "scout" | "market";
type NexusTab =
  | "overview"
  | "strategy"
  | "playbook"
  | "live"
  | "actual"
  | "navigator"
  | "roles"
  | "players"
  | "competition"
  | "market"
  | "teams"
  | "sets"
  | "projected";

const CATEGORIES: { id: CatId; label: string; tabs: { id: NexusTab; label: string }[] }[] = [
  { id: "overview", label: "Overview", tabs: [{ id: "overview", label: "Overview" }] },
  {
    id: "plan",
    label: "Plan",
    tabs: [
      { id: "strategy", label: "Strategy" },
      { id: "playbook", label: "Playbook" },
      { id: "live", label: "Live Room" },
      { id: "actual", label: "Plan vs Actual" },
    ],
  },
  {
    id: "scout",
    label: "Scout",
    tabs: [
      { id: "roles", label: "Role Matrix" },
      { id: "players", label: "Price Lab" },
    ],
  },
  {
    id: "market",
    label: "Market",
    tabs: [
      { id: "competition", label: "Competition" },
      { id: "market", label: "Market" },
      { id: "teams", label: "Franchises" },
      { id: "sets", label: "Sets" },
      { id: "projected", label: "Squads" },
    ],
  },
];

function categoryFor(tab: NexusTab): CatId {
  return CATEGORIES.find((c) => c.tabs.some((t) => t.id === tab))?.id ?? "overview";
}

function parseTab(raw: string | null): NexusTab {
  if (!raw) return "overview";
  const all = CATEGORIES.flatMap((c) => c.tabs.map((t) => t.id));
  if (raw === "pool" || raw === "navigator") return "roles";
  return all.includes(raw as NexusTab) ? (raw as NexusTab) : "overview";
}

export default function MobileAuctionNexus() {
  const p = readParams();
  const [tab, setTab] = useState<NexusTab>(() => parseTab(p.get("tab")));
  const [lastByCat, setLastByCat] = useState<Record<CatId, NexusTab>>({
    overview: "overview",
    plan: "strategy",
    scout: "roles",
    market: "competition",
  });
  const [infoOpen, setInfoOpen] = useState(false);
  const [playerId, setPlayerId] = useState<number | null>(p.get("player") ? Number(p.get("player")) : null);
  const [focus, setFocus] = useState<{ id: string; pos?: string } | null>(
    p.get("role") ? { id: p.get("role")! } : null,
  );

  const { selectedTeam, setSelectedTeam } = useTeamTheme();
  const [team, setTeamState] = useState(p.get("team") ?? selectedTeam ?? "MI");
  const chooseTeam = (t: string) => {
    setTeamState(t);
    if (isTeamCode(t)) setSelectedTeam(t);
    writeParams({ team: t });
  };

  useEffect(() => {
    const u = p.get("team");
    if (u && isTeamCode(u)) setSelectedTeam(u);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (selectedTeam) setTeamState(selectedTeam);
  }, [selectedTeam]);

  const nexusQ = useQuery({
    queryKey: ["auction-nexus"],
    queryFn: fetchNexus,
    staleTime: 15_000,
    refetchInterval: 30_000,
    placeholderData: (prev) => prev,
  });
  const liveFeed = useLiveFeed(true);
  const pulse = usePulseAuction(2027);

  const go = (next: NexusTab, extra: Record<string, string | null> = {}) => {
    setTab(next);
    const cat = categoryFor(next);
    setLastByCat((prev) => ({ ...prev, [cat]: next }));
    writeParams({ tab: next === "overview" ? null : next, ...extra });
  };

  const openPlayer = (id: number) => {
    setPlayerId(id);
    go("players", { player: String(id) });
  };

  const activeCat = categoryFor(tab);
  const currentCatDef = CATEGORIES.find((c) => c.id === activeCat)!;
  const n = useLiveTeams(nexusQ.data);
  const byId = useMemo(() => new Map((n?.players ?? []).map((x) => [x.id, x])), [n]);

  return (
    <div className="px-3 pb-24 pt-2 space-y-3 min-w-0">
      {/* Single Compact Header */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Network className="w-5 h-5 text-amber-400 shrink-0" />
          <h1 className="text-[21px] font-black tracking-tight text-white truncate">Auction Nexus</h1>
          {liveFeed.data?.auctionStarted && !liveFeed.data.auctionCompleted && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-black text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> LIVE
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setInfoOpen(true)}
          aria-label="Methodology and glossary"
          className="min-w-[40px] min-h-[40px] rounded-xl border border-white/10 bg-white/[0.04] flex items-center justify-center text-slate-300"
        >
          <Info className="w-4 h-4" />
        </button>
      </header>

      {/* Single Persistent Franchise Selector */}
      {n && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar" role="tablist" aria-label="Select franchise">
          {n.teams.map((t) => {
            const on = t.team === team;
            return (
              <button
                key={t.team}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => chooseTeam(t.team)}
                className={`min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                  on
                    ? "border-amber-400 bg-amber-400/15 text-white"
                    : "border-white/10 bg-[#081322] text-slate-300"
                }`}
              >
                <TeamLogo team={t.team} size="w-4 h-4 shrink-0" />
                <span>{t.team}</span>
                <span className="font-mono text-[10px] text-emerald-400">{cr(t.purseLakh)}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Primary 4-Category Navigation: Overview | Plan | Scout | Market */}
      <nav aria-label="Auction Nexus navigation" className="space-y-2">
        <div className="grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-[#081322] p-1" role="tablist">
          {CATEGORIES.map((c) => {
            const on = c.id === activeCat;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => go(lastByCat[c.id] ?? c.tabs[0].id)}
                className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-black transition ${
                  on ? "bg-amber-400 text-slate-950" : "text-slate-300 hover:bg-white/5"
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        {/* Contextual Secondary Sub-Nav (omitted on Overview) */}
        {currentCatDef.tabs.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar" role="tablist" aria-label={`${currentCatDef.label} modules`}>
            {currentCatDef.tabs.map((sub) => {
              const on = sub.id === tab;
              return (
                <button
                  key={sub.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => go(sub.id)}
                  className={`min-h-[38px] shrink-0 rounded-full border px-3.5 py-1 text-xs font-bold transition ${
                    on
                      ? "border-amber-400/60 bg-amber-400/15 text-amber-300"
                      : "border-white/10 bg-white/[0.03] text-slate-300"
                  }`}
                >
                  {sub.label}
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* Active Intelligence Module */}
      {nexusQ.isLoading && !n ? (
        <div className="rounded-2xl border border-white/10 bg-[#081322] p-6 text-center text-xs text-slate-400">
          Loading Auction Nexus…
        </div>
      ) : nexusQ.isError || !n ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300">
          Auction Nexus is unavailable right now.
        </div>
      ) : (
        <Suspense
          fallback={
            <div className="rounded-2xl border border-white/10 bg-[#081322] p-6 text-center text-xs text-slate-400">
              Loading module…
            </div>
          }
        >
          {tab === "overview" && (
            <MobileNexusOverview
              n={n}
              team={team}
              liveFeed={liveFeed.data}
              pulse={pulse}
              onGo={(next) => go(parseTab(next))}
            />
          )}
          {tab === "strategy" && (
            <MobileAuctionStrategy
              team={team}
              onPlaybook={() => go("playbook")}
              onNavigator={(deptId) => {
                setFocus({ id: deptId });
                go("roles", { role: deptId });
              }}
            />
          )}
          {tab === "playbook" && (
            <PlaybookTimeline team={team} teamName={CODE_NAMES[team] ?? team} />
          )}
          {tab === "live" && <LiveWarRoom players={n.players} team={team} />}
          {tab === "actual" && <PlanVsActual team={team} />}
          {(tab === "roles" || tab === "navigator") && (
            <RoleMatrix
              open={openPlayer}
              team={team}
              focus={focus}
              onClearFocus={() => {
                setFocus(null);
                writeParams({ role: null });
              }}
            />
          )}
          {tab === "players" && (
            <MobileNexusPriceLab
              n={n}
              team={team}
              id={playerId}
              setId={(id) => {
                setPlayerId(id);
                writeParams({ player: id ? String(id) : null });
              }}
            />
          )}
          {tab === "competition" && (
            <CompetitionIndex
              open={openPlayer}
              team={team}
              onPosition={(pos, t) => {
                chooseTeam(t);
                setFocus({ id: "", pos });
                go("roles", { team: t });
              }}
            />
          )}
          {tab === "market" && <MobileNexusMarket n={n} team={team} openPlayer={openPlayer} />}
          {tab === "teams" && (
            <MobileNexusFranchises
              n={n}
              team={team}
              pulse={pulse}
              onPickTeam={chooseTeam}
              onOpenStrategy={(t) => {
                chooseTeam(t);
                go("strategy", { team: t });
              }}
            />
          )}
          {tab === "sets" && (
            <MobileNexusSets n={n} pulse={pulse} byId={byId} onOpenPlayer={openPlayer} />
          )}
          {tab === "projected" && <MobileNexusProjectedSquads team={team} pulse={pulse} />}
        </Suspense>
      )}

      {/* Methodology & Glossary Bottom Sheet */}
      {infoOpen && (
        <Sheet title="Auction Nexus Methodology" onClose={() => setInfoOpen(false)}>
          <div className="space-y-2.5 text-xs text-slate-300 pb-4">
            <p>
              Auction Nexus combines the canonical IPL 2027 registry, 24 approved tactical ranking boards,
              10,000 simulated auctions, and live confirmed results from the Upstash ledger.
            </p>
            <div className="space-y-1.5 border-t border-white/10 pt-2">
              <div><b className="text-white">Regular Window (Sets 1–12):</b> Full set presentation in auction order.</div>
              <div><b className="text-white">Accelerated Window (Sets 13–40):</b> Nomination-based &amp; recall rounds.</div>
              <div><b className="text-white">P0–P3 Priorities:</b> P0 critical structure, P1 high priority, P2 backup, P3 opportunistic.</div>
              <div><b className="text-white">Confirmed vs Forecast:</b> Confirmed hammer prices and team purses always override model ranges.</div>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function MobileNexusMarket({
  n,
  team,
  openPlayer,
}: {
  n: Nexus;
  team: string;
  openPlayer: (id: number) => void;
}) {
  const hot = n.players
    .filter((x) => !team || x.buyers.some((b) => b.team === team))
    .sort((a, b) => b.heat - a.heat || b.sold - a.sold)
    .slice(0, 10);
  const roles = n.roles.filter((r) => r !== "unknown" && r !== "bowler");

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2">
        <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
          <Flame className="w-3.5 h-3.5 text-rose-400" /> Hotcake Radar ({team})
        </h3>
        <div className="space-y-1.5">
          {hot.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => openPlayer(x.id)}
              className="w-full flex items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-2.5 py-2 text-left text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <PlayerAvatar pool="auction-2027" name={x.name} auctionLot={x.id} className="w-8 h-8 rounded-lg overflow-hidden shrink-0 bg-white/10" imgClassName="w-full h-full object-cover object-top" disableHover />
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{x.name}</div>
                  <div className="text-[10px] text-slate-400">{x.set} · {pct(x.sold)} sold · Heat {x.heat}</div>
                </div>
              </div>
              <span className="font-mono font-bold text-amber-300 shrink-0">
                {x.price ? cr(x.price.p50) : cr(x.reserve)}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2">
        <h3 className="text-xs font-black uppercase tracking-wider text-white">League Role Gaps (P0–P2)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] tabular-nums">
            <thead>
              <tr className="text-slate-400">
                <th className="sticky left-0 bg-[#081322] pr-2 text-left">Role</th>
                {n.teams.map((t) => (
                  <th key={t.team} className="px-1.5 text-center">{t.team}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {roles.map((r) => (
                <tr key={r}>
                  <td className="sticky left-0 bg-[#081322] pr-2 py-1 text-slate-300 whitespace-nowrap">{ROLE_LABEL[r] ?? r}</td>
                  {n.teams.map((t) => (
                    <td key={t.team} className="px-1.5 py-1 text-center font-bold text-white">
                      {t.need[r] || "·"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
