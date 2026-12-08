/**
 * Squad HQ 2.0: /squad-hq/:team?tab=overview|official|recruitment|builder
 * One franchise context shared by four tabs. Official facts come from the published retention release;
 * recruitment from Scout Lab 3 (official 282-player registry); My Squad Builder is a local simulation.
 * Retention decisions, predictions and the retention board live on /retentions.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BarChart3, Gavel, LayoutGrid, Plane, Search, ShieldCheck, Users, Wallet, Wrench, Layers } from "lucide-react";
import { Layout } from "@/components/layout";
import { TeamLogo } from "@/components/team-logo";
import { HUB_EVENTS, HUB_TEAMS } from "@/lib/ipl-2027";
import { usePulseAuction } from "@/lib/pulse-auction";
import { isTeamCode, TEAM_REGISTRY, useTeamTheme, type TeamCode } from "@/lib/team-context";
import { fetchOfficialRoom, formatPurse, type OfficialRoom } from "@/lib/retention-official-api";
import { publishedOfficialRoom } from "@/lib/retention-published";
import { errorText } from "@/lib/discovery-api";
import { isActive, loadScenarios, newScenario, officialSquadSnapshot, saveScenarios, type ScenarioV2 } from "@/lib/squad-hq-model";
import { useRoleDna } from "@/components/squad-hq/hq-shared";
import { useAuctionDigitalTwin, useFranchiseIntelligence, useTacticalDna } from "@/lib/franchise-intelligence-api";

const OverviewTab = lazy(() => import("@/components/squad-hq/tab-overview"));
const OfficialTab = lazy(() => import("@/components/squad-hq/tab-official"));
const TacticalTab = lazy(() => import("@/components/squad-hq/tab-tactical"));
const RecruitmentTab = lazy(() => import("@/components/squad-hq/tab-recruitment"));
const BuilderTab = lazy(() => import("@/components/squad-hq/tab-builder"));

export const TABS = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "official", label: "Official Squad", icon: ShieldCheck },
  { id: "tactical", label: "Tactical Intelligence", icon: BarChart3 },
  { id: "recruitment", label: "Recruitment Strategy", icon: Search },
  { id: "builder", label: "My Squad Builder", icon: Wrench },
] as const;
export type TabId = (typeof TABS)[number]["id"];
const isTab = (v: string | null): v is TabId => TABS.some((t) => t.id === v);

/** URL state: tab is a history entry (Back returns to the previous tab); filters replace in place. */
export type HqUrl = { tab: TabId; role?: string; need?: string };
function useHqUrl(): [HqUrl, (patch: Partial<HqUrl>, push?: boolean) => void] {
  const read = (): HqUrl => {
    const q = new URLSearchParams(window.location.search);
    const tab = q.get("tab");
    return { tab: isTab(tab) ? tab : "overview", role: q.get("role") ?? undefined, need: q.get("need") ?? undefined };
  };
  const [s, setS] = useState(read);
  useEffect(() => { const on = () => setS(read()); window.addEventListener("popstate", on); return () => window.removeEventListener("popstate", on); }, []);
  const set = useCallback((patch: Partial<HqUrl>, push = false) => setS((cur) => {
    const next = { ...cur, ...patch };
    const q = new URLSearchParams();
    q.set("tab", next.tab);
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
  intelData?: ReturnType<typeof useFranchiseIntelligence>["data"];
  tacticalDna?: ReturnType<typeof useTacticalDna>["data"];
  digitalTwin?: ReturnType<typeof useAuctionDigitalTwin>["data"];
}

export default function SquadHqPage({ mobile = false }: { mobile?: boolean }) {
  const [, squadParams] = useRoute("/squad-hq/:team");
  const [, legacyParams] = useRoute("/retention-room/:team");
  const [, go] = useLocation();
  const [url, setUrl] = useHqUrl();
  const requested = (squadParams?.team ?? legacyParams?.team ?? "").toUpperCase();
  const { selectedTeam, setSelectedTeam } = useTeamTheme();
  const team: TeamCode = isTeamCode(requested) ? requested : selectedTeam ?? "RCB";
  useEffect(() => { if (selectedTeam !== team) setSelectedTeam(team); }, [team, selectedTeam, setSelectedTeam]);

  const official = useQuery({ queryKey: ["retention-official", 2027, team], queryFn: () => fetchOfficialRoom(2027, team), staleTime: 300_000, initialData: () => publishedOfficialRoom(team), initialDataUpdatedAt: 0, retry: false });
  const dna = useRoleDna();
  const intel = useFranchiseIntelligence(team);
  const tactical = useTacticalDna(team);
  const twin = useAuctionDigitalTwin();
  const pulse = usePulseAuction(2027);
  const scenarios = useScenarioStore(team, officialSquadSnapshot(official.data));
  const theme = TEAM_REGISTRY[team];
  const auctionBuys = pulse.model?.teams.find((t) => t.code === team)?.purchases.length ?? 0;
  const auctionHeld = (pulse.model?.teams ?? []).some((t) => t.purchases.length > 0);

  const switchTeam = (t: TeamCode) => go(`/squad-hq/${t}?tab=${url.tab}`);
  const props: TabProps = { team, official: official.data, url, setUrl, dna, scenarios, mobile, intelData: intel.data, tacticalDna: tactical.data, digitalTwin: twin.data };

  const content = (
    <div className="squad-hq mx-auto min-h-screen max-w-[1900px] space-y-4 px-4 pb-7 pt-3.5 text-[#e8eef7] sm:px-[18px]"
      style={{ "--team-accent": vivid(theme.accent), "--team-ink": inkOn(vivid(theme.accent)), background: "radial-gradient(ellipse at 50% 0, #0d1f3a 0, #050c18 55%)" } as React.CSSProperties}>
      <Header official={official.data} auctionHeld={auctionHeld} squadSize={(official.data?.players.filter(isActive).length ?? 0) + auctionBuys} />

      <nav aria-label="Franchise" className="overflow-x-auto rounded-[10px] border border-[#1d3456] bg-[linear-gradient(160deg,#0d1c33,#0a1629)] px-3 py-2.5 no-scrollbar">
        <div className="flex w-max items-center gap-2">
          <span className="mr-1 text-[11px] font-extrabold uppercase tracking-[1px] text-[#8fa2bc]">Franchise</span>
          {HUB_TEAMS.map((t) => (
            <button key={t} type="button" aria-pressed={team === t} onClick={() => switchTeam(t)}
              className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-extrabold transition-colors ${team === t ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15 text-white" : "border-[#2a4468] bg-[#081325]/60 text-[#8fa2bc] hover:border-[#3aa8ff]/60 hover:text-white"}`}>
              <TeamLogo team={t} size="w-6 h-6" /><span>{t}</span>
            </button>
          ))}
        </div>
      </nav>

      <Banner team={team} official={official.data} auctionBuys={auctionBuys} />
      {official.isError && <p role="alert" className="text-[12px] text-amber-300">Live enrichment unavailable ({errorText(official.error)}); showing the published release.</p>}

      <Link href="/auction" className="group relative flex items-center gap-3 overflow-hidden rounded-[10px] border border-[#1d3456] bg-[#081322] px-4 py-2.5 shadow-[0_6px_24px_#0005]">
        <img src="/assets/auction-war-room-hero.png" alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 transition-transform duration-500 group-hover:scale-105" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#081322] via-[#081322]/85 to-transparent" />
        <div className="relative hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--team-accent)]/40 bg-[var(--team-accent)]/10 text-[var(--team-accent)] sm:flex"><Gavel className="h-4 w-4" /></div>
        <div className="relative min-w-0 flex-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-[var(--team-accent)]">Auction Arena · </span>
          <span className="text-[13px] font-bold text-white">Simulate {team}&apos;s IPL 2027 auction within the purse</span>
        </div>
        <span className="relative inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[var(--team-accent)] px-2.5 py-1.5 text-[11px] font-extrabold uppercase text-[var(--team-ink,#fff)] group-hover:brightness-110">Play now <ArrowRight className="h-3.5 w-3.5" /></span>
      </Link>

      <nav aria-label="Squad HQ sections" className={`sticky z-30 -mx-1 px-1 py-1 ${mobile ? "top-[calc(var(--m-top,56px)+env(safe-area-inset-top,0px))]" : "top-[64px]"}`}>
        <div role="tablist" className="flex overflow-x-auto no-scrollbar rounded-[10px] border border-[#1d3456] bg-[#0a1629]/95 p-1 shadow-[0_6px_24px_#0005] backdrop-blur-xl">
          {TABS.map(({ id, label, icon: Icon }) => {
            const on = url.tab === id;
            return (
              <button key={id} id={`hq-tab-${id}`} type="button" role="tab" aria-selected={on} aria-controls="hq-panel" onClick={() => setUrl({ tab: id, role: undefined, need: id === "recruitment" ? url.need : undefined }, true)}
                className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md border-b-2 px-3 py-2.5 text-[13px] font-extrabold uppercase tracking-[0.5px] transition-colors ${on ? "border-[var(--team-accent)] bg-[#0d1c33] text-white" : "border-transparent text-[#8fa2bc] hover:bg-[#0d1c33]/60 hover:text-white"}`}>
                <Icon className={`h-4 w-4 ${on ? "text-[var(--team-accent)]" : ""}`} />{label}
                {id === "builder" && scenarios.dirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-label="unsaved changes" />}
              </button>
            );
          })}
        </div>
      </nav>

      <div id="hq-panel" role="tabpanel" aria-labelledby={`hq-tab-${url.tab}`}>
        <Suspense fallback={<p className="text-[12px] text-white/60">Loading…</p>}>
          {url.tab === "overview" && <OverviewTab {...props} />}
          {url.tab === "official" && <OfficialTab {...props} />}
          {url.tab === "tactical" && <TacticalTab {...props} />}
          {url.tab === "recruitment" && <RecruitmentTab {...props} />}
          {url.tab === "builder" && <BuilderTab {...props} />}
        </Suspense>
      </div>
    </div>
  );
  return mobile ? content : <Layout hideRightPanel>{content}</Layout>;
}

/** Black or white text, whichever reads better on the team colour. */
const luma = (hex: string) => { const n = parseInt(hex.slice(1, 7), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); };
const inkOn = (hex: string) => (luma(hex) > 150 ? "#000" : "#fff");
/** Lifts a dark team colour (e.g. MI navy) toward white until it reads on the navy page; light colours pass through. */
const vivid = (hex: string) => {
  let [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16));
  const out = () => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  for (let i = 0; i < 10 && luma(out()) < 120; i++) [r, g, b] = [r, g, b].map((v) => v + (255 - v) * 0.15);
  return out();
};

const day = (iso: string | null | undefined) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");

function Header({ official, auctionHeld, squadSize }: { official?: OfficialRoom; auctionHeld: boolean; squadSize: number }) {
  const auction = HUB_EVENTS.find((e) => e.id === "auction");
  // Each stage turns on only from a published fact: the retention release, recorded auction sales, a legal squad.
  const steps = [
    { label: "Retentions Announced", when: day(official?.announcedOn), done: Boolean(official?.announcedOn) },
    { label: "Auction Preparation", when: auction?.date ? `Auction ${day(auction.date)}${auction.status === "reported" ? " (reported)" : ""}` : "Date pending", done: auctionHeld },
    { label: "Auction Completed", when: auctionHeld ? "Sales recorded" : "Not yet", done: auctionHeld },
    { label: "Squad Ready", when: auctionHeld && squadSize >= 18 ? `${squadSize} players` : "After the auction", done: auctionHeld && squadSize >= 18 },
  ];
  const current = steps.findIndex((s) => !s.done);
  return (
    <header className="relative grid min-h-[200px] items-center gap-5 overflow-hidden rounded-xl border border-[#1d3456] p-5 sm:p-7 lg:grid-cols-[1fr_1.1fr]"
      style={{ background: "radial-gradient(ellipse at 85% 10%, color-mix(in srgb, var(--team-accent) 22%, transparent), transparent 60%), linear-gradient(90deg, #050c18 0%, #0a1629 55%, #0d1f3a 100%)" }}>
      <div className="flex items-center gap-5">
        <span aria-hidden="true" className="hidden shrink-0 -rotate-[8deg] rounded-[50%] border-2 border-[var(--team-accent)] px-4 py-2 text-center text-[13px] font-black italic leading-tight text-white sm:block">IPL<br />2027</span>
        <div>
          <h1 className="text-[clamp(34px,4.2vw,60px)] font-black italic uppercase leading-[0.95] tracking-[-1.5px]">The Squad <em className="text-[var(--team-accent)]">HQ</em></h1>
          <p className="mt-2 text-[15px] font-bold text-[#e8eef7] sm:text-[17px]">Official squads. Strategic recruitment. Smarter team building.</p>
          <span aria-hidden="true" className="mt-2 block h-[3px] w-[90px] bg-[var(--team-accent)]" />
        </div>
      </div>
      <ol aria-label="IPL 2027 journey" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.label} aria-current={i === current ? "step" : undefined}
            className={`rounded-lg border px-3 py-2 ${s.done ? "border-[#39d06c]/60 bg-[#39d06c]/10" : i === current ? "border-[var(--team-accent)] bg-[var(--team-accent)]/10" : "border-[#2a4468] bg-[#081325]/60"}`}>
            <span className={`block text-[10px] font-bold uppercase tracking-[1px] ${s.done ? "text-[#39d06c]" : i === current ? "text-[var(--team-accent)]" : "text-[#8fa2bc]"}`}>{s.done ? "✓ Done" : i === current ? "● Now" : `Step ${i + 1}`}</span>
            <strong className="block text-[12px] leading-tight">{s.label}</strong>
            <span className="block text-[10px] text-[#8fa2bc]">{s.when}</span>
          </li>
        ))}
      </ol>
    </header>
  );
}

function Banner({ team, official, auctionBuys }: { team: TeamCode; official?: OfficialRoom; auctionBuys: number }) {
  const theme = TEAM_REGISTRY[team];
  const active = official?.players.filter(isActive) ?? [];
  const size = active.length + auctionBuys;
  const overseas = active.filter((p) => p.overseas).length;
  const stats = [
    { icon: Wallet, k: "Purse remaining", v: official ? formatPurse(official.purse.valueLakh) : "—", note: official && official.purse.status !== "verified" ? official.purse.status : undefined },
    { icon: Users, k: "Squad size", v: official ? `${size} / 25` : "—" },
    { icon: Layers, k: "Slots open", v: official ? `${Math.max(0, 25 - size)}` : "—" },
    { icon: Plane, k: "Overseas slots", v: official ? `${official.summary.overseasSlots ?? Math.max(0, 8 - overseas)}` : "—" },
  ];
  return (
    <section aria-label={`${theme.name} summary`} className="relative overflow-hidden rounded-[10px] border border-[#1d3456] border-l-4 p-4 shadow-[0_6px_24px_#0005] sm:p-5"
      style={{ borderLeftColor: vivid(theme.accent), background: `radial-gradient(120% 140% at 0% 0%, ${theme.accent}26, transparent 55%), linear-gradient(160deg, #0d1c33, #0a1629)` }}>
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
        <div className="flex items-center gap-4">
          <TeamLogo team={team} size="w-16 h-16 sm:w-24 sm:h-24" className="drop-shadow-[0_0_18px_rgba(250,204,21,0.25)]" />
          <div className="min-w-0">
            <h2 className="text-2xl font-black italic uppercase leading-none tracking-tight sm:text-4xl">{theme.name}</h2>
          </div>
        </div>
        <dl className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4">
          {stats.map(({ icon: Icon, k, v, note }) => (
            <div key={k} className="rounded-lg border border-[#2a4468] bg-[#081325]/60 px-3 py-2.5 text-center">
              <dt className="flex items-center justify-center gap-1.5 text-[12px] font-semibold text-[#dbe4f0]"><Icon className="h-5 w-5 shrink-0 text-[var(--team-accent)]" />{k}{note && <span className="text-amber-300">· {note}</span>}</dt>
              <dd className="mt-1 text-[22px] font-extrabold leading-none tabular-nums sm:text-[26px]">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
