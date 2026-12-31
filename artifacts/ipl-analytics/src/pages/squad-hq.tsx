import { withSignings, type Signed } from "@/lib/with-signings";
import { apiGet } from "@/lib/discovery-api";
/**
 * Squad HQ 2.0: /squad-hq/:team?tab=overview|official|tactical|builder (Auction Strategy lives on the Auction War Room page)
 * One franchise context shared by four tabs. Official facts come from the published retention release;
 * recruitment from Scout Lab 3 (official 282-player registry); My Squad Builder is a local simulation.
 * Retention decisions, predictions and the retention board live on /retentions.
 */
import "./recruitment-workspace.css";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useRoute } from "wouter";
import { Link } from "@/components/site-link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BarChart3, Gavel, LayoutGrid, Plane, Search, ShieldCheck, Users, Wallet, Wrench, Layers } from "lucide-react";
import { Layout } from "@/components/layout";
import { TeamLogo } from "@/components/team-logo";
import { HUB_EVENTS, HUB_TEAMS } from "@/lib/ipl-2027";
import { usePulseAuction, type PulseTeam } from "@/lib/pulse-auction";
import { isTeamCode, TEAM_REGISTRY, useTeamTheme, type TeamCode } from "@/lib/team-context";
import { fetchOfficialRoom, formatPurse, type OfficialRoom } from "@/lib/retention-official-api";
import { publishedOfficialRoom } from "@/lib/retention-published";
import { errorText } from "@/lib/discovery-api";
import { inkOn, isActive, loadScenarios, newScenario, officialSquadSnapshot, saveScenarios, strategyHref, vivid, type ScenarioV2 } from "@/lib/squad-hq-model";
import { useRoleDna } from "@/components/squad-hq/hq-shared";
import { useFranchiseIntelligence, useTacticalDna } from "@/lib/franchise-intelligence-api";

const OverviewTab = lazy(() => import("@/components/squad-hq/tab-overview"));
const OfficialTab = lazy(() => import("@/components/squad-hq/tab-official"));
const TacticalTab = lazy(() => import("@/components/squad-hq/tab-tactical"));
const BuilderTab = lazy(() => import("@/components/squad-hq/tab-builder"));

export const TABS = [
  { id: "official", label: "Squad 2027", icon: ShieldCheck },
  { id: "overview", label: "Auction overview", icon: LayoutGrid },
  { id: "tactical", label: "Tactical Intelligence", icon: BarChart3 },
  { id: "builder", label: "Squad Builder", icon: Wrench },
] as const;
export type TabId = (typeof TABS)[number]["id"];
const isTab = (v: string | null): v is TabId => TABS.some((t) => t.id === v);

/** URL state: tab is a history entry (Back returns to the previous tab); filters replace in place. */
export type HqUrl = { tab: TabId; role?: string; need?: string };
function useHqUrl(): [HqUrl, (patch: Partial<HqUrl>, push?: boolean) => void] {
  const read = (): HqUrl => {
    const q = new URLSearchParams(window.location.search);
    const tab = q.get("tab");
    return { tab: isTab(tab) ? tab : "official", role: q.get("role") ?? undefined, need: q.get("need") ?? undefined };
  };
  const [s, setS] = useState(read);
  useEffect(() => { const on = () => setS(read()); window.addEventListener("popstate", on); return () => window.removeEventListener("popstate", on); }, []);
  const set = useCallback((patch: Partial<HqUrl>, push = false) => setS((cur) => {
    const next = { ...cur, ...patch };
    const q = new URLSearchParams(window.location.search); // keeps the Team page's view and filters
    q.set("tab", next.tab);
    q.delete("role"); q.delete("need");
    if (next.role) q.set("role", next.role);
    if (next.need) q.set("need", next.need);
    window.history[push ? "pushState" : "replaceState"](null, "", `${window.location.pathname}?${q}`);
    return next;
  }), []);
  return [s, set];
}

export interface ScenarioStore {
  list: ScenarioV2[]; active: ScenarioV2; dirty: boolean; snapshot: string | null;
  update: (fn: (s: ScenarioV2) => ScenarioV2) => void;
  select: (id: string) => void; save: () => boolean; create: () => void; duplicate: () => void; reset: () => void; remove: () => void;
}
function useScenarioStore(team: string, snapshot: string | null): ScenarioStore {
  const [list, setList] = useState<ScenarioV2[]>([]);
  const [active, setActive] = useState<ScenarioV2>(() => newScenario(team, snapshot));
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    const saved = loadScenarios(team, snapshot);
    setList(saved);
    setActive(saved[0] ?? newScenario(team, snapshot));
    setDirty(false);
    // snapshot is only stamped on new scenarios; a changed snapshot must not reload the user's work.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team]);
  const persist = (next: ScenarioV2[]) => { setList(next); return saveScenarios(team, next); };
  return {
    list, active, dirty, snapshot,
    update: (fn) => { setActive((s) => ({ ...fn(s), updatedAt: new Date().toISOString() })); setDirty(true); },
    select: (id) => { const s = list.find((x) => x.id === id); if (s) { setActive(s); setDirty(false); } },
    save: () => { const ok = persist([active, ...list.filter((x) => x.id !== active.id)]); if (ok) setDirty(false); return ok; },
    create: () => { setActive(newScenario(team, snapshot, `${team} plan ${list.length + 1}`)); setDirty(true); },
    duplicate: () => { const now = new Date().toISOString(); setActive({ ...newScenario(team, active.snapshotVersion), ...structuredClone(active), id: newScenario(team, null).id, name: `${active.name} (copy)`, createdAt: now, updatedAt: now }); setDirty(true); },
    reset: () => { setActive({ ...newScenario(team, snapshot, active.name), id: active.id, createdAt: active.createdAt }); setDirty(true); },
    remove: () => { const rest = list.filter((x) => x.id !== active.id); persist(rest); setActive(rest[0] ?? newScenario(team, snapshot)); setDirty(false); },
  };
}

export interface TabProps {
  team: TeamCode; official?: OfficialRoom; url: HqUrl; setUrl: (patch: Partial<HqUrl>, push?: boolean) => void;
  dna: ReturnType<typeof useRoleDna>; scenarios: ScenarioStore; mobile: boolean;
  /** Inside the Team page: panels shown elsewhere on that page are hidden. */
  embedded?: boolean;
  intelData?: ReturnType<typeof useFranchiseIntelligence>["data"];
  tacticalDna?: ReturnType<typeof useTacticalDna>["data"];
  tacticalError?: unknown;
  onRetryTactical?: () => void;
}

/** `embeddedTeam`: rendered as a tab of the Team page — team comes from there, no page header or franchise strip. */
export default function SquadHqPage({ mobile = false, embeddedTeam, part, pastSeason, pastView }: { mobile?: boolean; embeddedTeam?: TeamCode; part?: "squad" | "tactics"; pastSeason?: number; pastView?: React.ReactNode }) {
  const [, squadParams] = useRoute("/squad-hq/:team");
  const [, legacyParams] = useRoute("/retention-room/:team");
  const [, go] = useLocation();
  const [url, setUrl] = useHqUrl();
  const requested = (embeddedTeam ?? squadParams?.team ?? legacyParams?.team ?? "").toUpperCase();
  const { selectedTeam, setSelectedTeam } = useTeamTheme();
  const team: TeamCode = isTeamCode(requested) ? requested : selectedTeam ?? "RCB";
  useEffect(() => { if (selectedTeam !== team) setSelectedTeam(team); }, [team, selectedTeam, setSelectedTeam]);
  // Old links to the Auction Strategy tab go to its new home.
  const movedStrategy = new URLSearchParams(window.location.search).get("tab") === "recruitment";
  useEffect(() => { if (movedStrategy) go(strategyHref(team), { replace: true }); }, [movedStrategy, team, go]);

  const official = useQuery({ queryKey: ["retention-official", 2027, team], queryFn: () => fetchOfficialRoom(2027, team), staleTime: 300_000, initialData: () => publishedOfficialRoom(team), initialDataUpdatedAt: 0, retry: false });
  const signed = useQuery({ queryKey: ["auction", "plan-vs-actual"], queryFn: () => apiGet<{ teams: (Signed & { team: string })[] }>("/api/auction-plan/plan-vs-actual"), refetchInterval: 60_000 });
  const mine = signed.data?.teams.find((t) => t.team === team);
  const room = useMemo(() => (official.data && mine?.signings?.length ? withSignings(official.data, mine) : official.data), [official.data, mine]);
  const dna = useRoleDna();
  const intel = useFranchiseIntelligence(team);
  const tactical = useTacticalDna(team);
  const pulse = usePulseAuction(2027);
  const scenarios = useScenarioStore(team, officialSquadSnapshot(official.data));
  const theme = TEAM_REGISTRY[team];
  // One current state for purse, squad size and overseas: the canonical tracker Pulse also shows. The retention
  // snapshot is only the fallback before that tracker loads.
  const tracker = mine?.signings?.length ? undefined : pulse.model?.teams.find((t) => t.code === team);
  const auctionBuys = tracker?.purchases.length ?? 0;
  const auctionHeld = !!mine?.signings?.length || (pulse.model?.teams ?? []).some((t) => t.purchases.length > 0);

  const switchTeam = (t: TeamCode) => go(`/squad-hq/${t}?tab=${url.tab}`);
  // Embedded in the Team page: "squad" shows the roster/plan/builder tabs, "tactics" shows only the intelligence tab.
  const tabs = embeddedTeam ? TABS.filter((t) => (t.id === "tactical") === (part === "tactics")) : TABS;
  const curTab = tabs.some((t) => t.id === url.tab) ? url.tab : tabs[0].id;
  const props: TabProps = {
    team,
    official: room,
    url: { ...url, tab: curTab },
    setUrl,
    dna,
    scenarios,
    mobile,
    embedded: !!embeddedTeam,
    intelData: intel.data,
    tacticalDna: tactical.data,
    tacticalError: tactical.isError ? tactical.error : null,
    onRetryTactical: () => { void tactical.refetch(); },
  };

  const content = (
    <div className={`squad-hq recruitment-workspace hq-workspace mx-auto ${embeddedTeam ? "" : "min-h-screen px-4 pb-7 pt-3.5 sm:px-[18px]"} max-w-[1900px] space-y-4 text-[#e8eef7]`}
      style={{ "--team-accent": vivid(theme.accent), "--team-ink": inkOn(vivid(theme.accent)), background: embeddedTeam ? undefined : "radial-gradient(ellipse at 50% 0, #0d1f3a 0, #050c18 55%)" } as React.CSSProperties}>
      {!embeddedTeam && <Header mobile={mobile} official={room} auctionHeld={auctionHeld} squadSize={tracker?.squad ?? (room?.players.filter(isActive).length ?? 0) + auctionBuys} />}

      {!embeddedTeam && <nav aria-label="Franchise" className="hq-franchises overflow-x-auto rounded-[10px] border border-[#1d3456] bg-[linear-gradient(160deg,#0d1c33,#0a1629)] px-3 py-2.5 no-scrollbar">
        <div className="flex w-max items-center gap-2">
          <span className="mr-1 text-[11px] font-extrabold uppercase tracking-[1px] text-[#8fa2bc]">Franchise</span>
          {HUB_TEAMS.map((t) => (
            <button key={t} type="button" aria-pressed={team === t} onClick={() => switchTeam(t)}
              className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-extrabold transition-colors ${team === t ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15 text-white" : "border-[#2a4468] bg-[#081325]/60 text-[#8fa2bc] hover:border-[#3aa8ff]/60 hover:text-white"}`}>
              <TeamLogo team={t} size="w-6 h-6" /><span>{t}</span>
            </button>
          ))}
        </div>
      </nav>}

      {!embeddedTeam && <Banner team={team} official={room} auctionBuys={auctionBuys} tracker={tracker} signatureTactic={intel.data?.team?.signatureTactic} />}
      {official.isError && <p role="alert" className="text-[12px] text-amber-300">Live enrichment unavailable ({errorText(official.error)}); showing the published release.</p>}

      {tabs.length > 1 && <nav aria-label="Squad HQ sections" className={`hq-section-nav sticky z-30 -mx-1 px-1 py-1 ${mobile ? "top-[calc(var(--m-top,56px)+env(safe-area-inset-top,0px))]" : "top-[64px]"}`}>
        <div role="tablist" className="hq-section-tabs flex overflow-x-auto no-scrollbar rounded-xl border border-[#1d3456] bg-[#091528]/95 p-1 sm:p-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.45)] backdrop-blur-xl">
          {tabs.map(({ id, label, icon: Icon }) => {
            const on = curTab === id;
            return (
              <button key={id} id={`hq-tab-${id}`} type="button" role="tab" aria-selected={on} aria-controls="hq-panel" onClick={() => setUrl({ tab: id, role: undefined, need: undefined }, true)}
                className={`flex flex-1 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 text-[11px] sm:text-[12px] font-extrabold uppercase tracking-[0.4px] sm:tracking-[0.6px] transition-all ${on ? "bg-[var(--team-accent)] text-[var(--team-ink,#fff)] shadow-[0_4px_14px_rgba(0,0,0,0.35)]" : "text-[#8fa2bc] hover:bg-[#122544]/70 hover:text-white"}`}>
                <Icon className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${on ? "" : "text-[var(--team-accent)]/80"}`} />
                <span className="hq-tab-desktop">{id === "official" && pastSeason ? `Squad ${pastSeason}` : label}</span><span className="hq-tab-mobile">{id === "tactical" ? "Intelligence" : id === "builder" ? "Builder" : id === "official" && pastSeason ? `Squad ${pastSeason}` : label}</span>
                {id === "builder" && scenarios.dirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-label="unsaved changes" />}
              </button>
            );
          })}
        </div>
      </nav>}

      <div id="hq-panel" role="tabpanel" aria-labelledby={`hq-tab-${curTab}`}>
        <Suspense fallback={<p className="text-[12px] text-white/60">Loading…</p>}>
          {curTab === "overview" && <OverviewTab {...props} />}
          {curTab === "official" && (pastView ?? <OfficialTab {...props} />)}
          {curTab === "tactical" && <TacticalTab {...props} />}
          {curTab === "builder" && <BuilderTab {...props} />}
        </Suspense>
      </div>
    </div>
  );
  return mobile || embeddedTeam ? content : <Layout hideRightPanel>{content}</Layout>;
}

const day = (iso: string | null | undefined) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");

function Header({ mobile, official, auctionHeld, squadSize }: { mobile?: boolean; official?: OfficialRoom; auctionHeld: boolean; squadSize: number }) {
  const auction = HUB_EVENTS.find((e) => e.id === "auction");
  // Each stage turns on only from a published fact: the retention release, recorded auction sales, a legal squad.
  const steps = [
    { label: "Retentions Announced", when: day(official?.announcedOn), done: Boolean(official?.announcedOn) },
    { label: "Auction Preparation", when: auction?.date ? `Auction ${day(auction.date)}${auction.status === "reported" ? " (reported)" : ""}` : "Date pending", done: auctionHeld },
    { label: "Auction Completed", when: auctionHeld ? "Sales recorded" : "Not yet", done: auctionHeld },
    { label: "Squad Ready", when: auctionHeld && squadSize >= 18 ? `${squadSize} players` : "After the auction", done: auctionHeld && squadSize >= 18 },
  ];
  const current = steps.findIndex((s) => !s.done);
  if (mobile) {
    return (
      <header className="flex items-center justify-between gap-2 rounded-xl border border-[#1d3456] bg-[#091528]/90 px-3 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-[18px] font-black tracking-tight text-white">Squad HQ</h1>
            <span className="rounded-md bg-[var(--team-accent)]/20 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-[var(--team-accent)]">IPL 2027</span>
          </div>
        </div>
        <span className="truncate text-[11px] font-semibold text-[#8fa2bc]">
          {current >= 0 ? steps[current].label : "Squad ready"}
        </span>
      </header>
    );
  }
  return (
    <header className="hq-masthead hq-hero">
      <div>
        <span className="hq-edition">IPL 2027</span>
        <h1>Squad <em>HQ</em></h1>
        <p className="workspace-deck">Know your core. Find the gaps. Plan the next move.</p>
      </div>
      <ol aria-label="IPL 2027 journey" className="hq-journey">
        {steps.map((s, i) => (
          <li key={s.label} aria-current={i === current ? "step" : undefined} data-complete={s.done}>
            <span className="hq-step-marker" aria-hidden="true">{s.done ? "✓" : String(i + 1).padStart(2, "0")}</span>
            <div><strong>{s.label}</strong><span>{s.when}</span></div>
          </li>
        ))}
      </ol>
      <p className="hq-mobile-stage"><span />{current >= 0 ? steps[current].label : "Squad ready"} · {current >= 0 ? steps[current].when : "All stages complete"}</p>
    </header>
  );
}

function Banner({ team, official, auctionBuys, tracker, signatureTactic }: { team: TeamCode; official?: OfficialRoom; auctionBuys: number; tracker?: PulseTeam; signatureTactic?: string }) {
  const theme = TEAM_REGISTRY[team];
  const active = official?.players.filter(isActive) ?? [];
  const size = tracker?.squad ?? active.length + auctionBuys;
  const purse = tracker?.remaining ?? official?.purse.valueLakh ?? null;
  const overseasLeft = tracker?.overseas != null ? Math.max(0, 8 - tracker.overseas) : official ? official.summary.overseasSlots ?? Math.max(0, 8 - active.filter((p) => p.overseas).length) : null;
  const known = !!official || tracker?.squad != null;
  const stats = [
    { icon: Wallet, k: "Purse Remaining", v: purse != null ? formatPurse(purse) : "—", note: tracker?.remaining == null && official && official.purse.status !== "verified" ? official.purse.status : undefined },
    { icon: Users, k: "Squad Size", v: known ? `${size} / 25` : "—" },
    { icon: Layers, k: "Vacancies", v: known ? `${tracker?.slots ?? Math.max(0, 25 - size)}` : "—" },
    { icon: Plane, k: "Overseas Slots", v: overseasLeft != null ? `${overseasLeft} / 8` : "—" },
  ];
  return (
    <section aria-label={`${theme.name} summary`} className="hq-team-summary relative overflow-hidden rounded-xl border border-[#1d3456] border-l-4 p-4 shadow-[0_10px_32px_rgba(0,0,0,0.4)] sm:p-5"
      style={{ borderLeftColor: vivid(theme.accent), background: `radial-gradient(110% 130% at 0% 0%, ${theme.accent}2e, transparent 58%), linear-gradient(160deg, #0e1e38, #081325)` }}>
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
        <div className="flex items-center gap-4 min-w-0 xl:max-w-[460px]">
          <TeamLogo team={team} size="w-16 h-16 sm:w-20 sm:h-20" className="shrink-0 drop-shadow-[0_0_18px_rgba(250,204,21,0.22)]" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[var(--team-accent)]/40 bg-[var(--team-accent)]/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[var(--team-accent)]">
                Squad HQ · IPL 2027 {auctionBuys || official?.players.some((p) => p.decision === "bought") ? "Post-Auction" : "Pre-Auction"}
              </span>
              <Link href="/auction" className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold text-[#dbe4f0] hover:border-[var(--team-accent)] hover:text-white">
                <Gavel className="h-3 w-3 text-[var(--team-accent)]" /> Auction Arena
              </Link>
            </div>
            <h2 className="mt-1.5 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{theme.name}</h2>
            {signatureTactic && <p className="mt-2 text-[13px] leading-relaxed text-[#aebfd3]">{signatureTactic}</p>}
          </div>
        </div>
        <dl className="hq-team-stats grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4">
          {stats.map(({ icon: Icon, k, v, note }) => (
            <div key={k} className="rounded-xl border border-[#233c60] bg-[#071222]/75 px-3.5 py-2.5 text-center backdrop-blur">
              <dt className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9fb2cc]"><Icon className="h-4 w-4 shrink-0 text-[var(--team-accent)]" />{k}{note && <span className="text-amber-300">· {note}</span>}</dt>
              <dd className="mt-1 text-[22px] font-black leading-none tabular-nums text-white sm:text-[26px]">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
